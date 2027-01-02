// Supabase Edge Function: /ingest-jobs
//
// Pulls real job openings from public job APIs and upserts them into
// job_postings. Designed to be run on a schedule (see supabase/cron.sql).
//
// Deploy:  supabase functions deploy ingest-jobs --no-verify-jwt
// Secrets: supabase secrets set INGEST_SECRET=pick-a-long-random-string
//          supabase secrets set ADZUNA_APP_ID=...    (optional)
//          supabase secrets set ADZUNA_APP_KEY=...   (optional)
//
// Why these sources: they publish APIs intended for third-party use. Scraping
// LinkedIn or Indeed is against their terms, actively blocked, and would break
// constantly — so it is deliberately not done here.
//
//   remotive   — no key, remote roles
//   arbeitnow  — no key, global incl. visa-sponsored
//   jobicy     — no key, remote with region filters
//   adzuna     — free key, real Singapore listings
//
// Writes with the service_role key, so RLS is bypassed. Authorisation is the
// INGEST_SECRET header (or a service_role bearer token) — see `authorise`.

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { jobicyQueries, mapJobicy, singaporeEligibility, parseJobicyStatuses, type JobicyRaw } from "./jobicy.ts";
import { approvedCompanies, fetchSmartRecruiters } from "./smartrecruiters.ts";
import { parseBoards, fetchEmployerBoards } from "./employer-boards.ts";
import { verifyScheduled } from "./scheduled-auth.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.43.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-ingest-secret, x-ingest-timestamp, x-ingest-signature",
};

/** Per-source cap, so one run can't blow up the table or the function timeout. */
const PER_SOURCE_LIMIT = 40;

// No listings are imported by default. API availability is not permission
// to redistribute or gate listings behind sign-in. Enable only reviewed
// sources in the deployment environment; never from a client request.
const approvedSources = new Set(
  (Deno.env.get("INGEST_APPROVED_SOURCES") ?? "")
    .split(",")
    .map((source) => source.trim().toLowerCase())
    .filter(Boolean),
);

function validExternalUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}

function validProviderId(value: unknown): string {
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return typeof value === "string" ? value.trim() : "";
}

type JobType = "remote" | "hybrid" | "onsite";
type EmploymentType = "full_time" | "part_time" | "contract" | "internship";

interface NormalisedJob {
  source: string;
  external_id: string;
  external_url: string;
  title: string;
  description: string;
  requirements: string[];
  salary_min: number | null;
  salary_max: number | null;
  salary_currency: string;
  location: string;
  job_type: JobType;
  employment_type: EmploymentType;
  industry: string | null;
  company_name: string;
  company_logo_url: string | null;
  status: "draft";
  published_at: string | null;
}

// ---------------------------------------------------------------------------
// Text helpers — these APIs return HTML of wildly varying quality
// ---------------------------------------------------------------------------

const ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&apos;": "'",
  "&nbsp;": " ",
  "&mdash;": "—",
  "&ndash;": "–",
  "&rsquo;": "’",
  "&lsquo;": "‘",
  "&hellip;": "…",
};

function stripHtml(input: string | null | undefined): string {
  if (!input) return "";
  return (
    input
      // Keep paragraph and list breaks as newlines before dropping tags.
      .replace(/<\s*br\s*\/?\s*>/gi, "\n")
      .replace(/<\s*\/\s*(p|div|li|h[1-6])\s*>/gi, "\n")
      .replace(/<\s*li[^>]*>/gi, "• ")
      .replace(/<[^>]+>/g, "")
      .replace(
        /&[a-z#0-9]+;/gi,
        (match) => ENTITIES[match.toLowerCase()] ?? " ",
      )
      .replace(/[ \t]+/g, " ")
      .replace(/\n{3,}/g, "\n\n")
      .trim()
  );
}

function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1).trimEnd()}…`;
}

/**
 * Pulls bullet-shaped lines out of a description to use as requirements.
 * Good enough to give a card something to show; not trying to be clever.
 */
function extractRequirements(description: string): string[] {
  const lines = description
    .split("\n")
    .map((line) => line.replace(/^[•\-*\u2022\s]+/, "").trim())
    .filter((line) => line.length >= 12 && line.length <= 140);

  const bulletish = description
    .split("\n")
    .filter((line) => /^\s*[•\-*\u2022]/.test(line)).length;

  // Only trust this when the description actually looked like a bullet list.
  return bulletish >= 3 ? lines.slice(0, 6) : [];
}

function inferJobType(haystack: string, fallback: JobType): JobType {
  const text = haystack.toLowerCase();
  if (/\bremote\b|work from home|wfh|distributed/.test(text)) return "remote";
  if (/\bhybrid\b/.test(text)) return "hybrid";
  return fallback;
}

function inferEmploymentType(haystack: string): EmploymentType {
  const text = haystack.toLowerCase();
  if (/\bintern(ship)?\b/.test(text)) return "internship";
  if (/\bpart[\s-]?time\b/.test(text)) return "part_time";
  if (/\bcontract\b|\bfreelance\b|\btemporary\b/.test(text)) return "contract";
  return "full_time";
}

/**
 * Sources disagree on salary units: Adzuna and Jobicy quote annual figures,
 * while this app displays monthly. Convert rather than show a number that is
 * 12x wrong.
 */
function annualToMonthly(value: number | null): number | null {
  if (value == null || !Number.isFinite(value) || value <= 0) return null;
  return Math.round(value / 12);
}

function sane(value: unknown): number | null {
  const n =
    typeof value === "string" ? Number.parseFloat(value) : (value as number);
  if (typeof n !== "number" || !Number.isFinite(n) || n <= 0) return null;
  return Math.round(n);
}

function isoDate(value: unknown): string {
  const parsed = value ? new Date(String(value)) : new Date();
  return Number.isNaN(parsed.getTime())
    ? new Date().toISOString()
    : parsed.toISOString();
}

async function fetchJson(url: string, timeoutMs = 15000): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      redirect: /^(https:\/\/(api\.smartrecruiters\.com|api\.lever\.co|boards-api\.greenhouse\.io)\/)/.test(url) ? "error" : "follow",
      headers: {
        Accept: "application/json",
        "User-Agent": "KiasuJobs/1.0 (job aggregator)",
      },
    });
    if (!response.ok)
      throw new Error(`${response.status} ${response.statusText}`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

// ---------------------------------------------------------------------------
// Adapters — one per provider
// ---------------------------------------------------------------------------

async function fetchRemotive(): Promise<NormalisedJob[]> {
  const payload = (await fetchJson(
    `https://remotive.com/api/remote-jobs?limit=${PER_SOURCE_LIMIT}`,
  )) as { jobs?: Record<string, unknown>[] };

  return (payload.jobs ?? []).slice(0, PER_SOURCE_LIMIT).map((raw) => {
    const description = stripHtml(String(raw.description ?? ""));
    return {
      source: "remotive",
      external_id: validProviderId(raw.id),
      external_url: String(raw.url ?? ""),
      title: truncate(String(raw.title ?? "Untitled role"), 200),
      description: truncate(description || "No description provided.", 20000),
      requirements: extractRequirements(description),
      // Remotive's `salary` is free text ("$50k - $70k"), too unreliable to parse.
      salary_min: null,
      salary_max: null,
      salary_currency: "USD",
      location: truncate(
        String(raw.candidate_required_location ?? "Remote"),
        120,
      ),
      job_type: "remote",
      employment_type: inferEmploymentType(String(raw.job_type ?? "")),
      industry: raw.category ? truncate(String(raw.category), 60) : null,
      company_name: truncate(
        String(raw.company_name ?? "Unknown company"),
        120,
      ),
      company_logo_url: raw.company_logo ? String(raw.company_logo) : null,
      status: "draft",
      published_at: isoDate(raw.publication_date),
    };
  });
}

async function fetchArbeitnow(): Promise<NormalisedJob[]> {
  const payload = (await fetchJson(
    "https://www.arbeitnow.com/api/job-board-api",
  )) as {
    data?: Record<string, unknown>[];
  };

  return (payload.data ?? []).slice(0, PER_SOURCE_LIMIT).map((raw) => {
    const description = stripHtml(String(raw.description ?? ""));
    const tags = Array.isArray(raw.tags) ? raw.tags.map(String) : [];
    const jobTypes = Array.isArray(raw.job_types)
      ? raw.job_types.map(String)
      : [];
    const isRemote = raw.remote === true;

    return {
      source: "arbeitnow",
      external_id: validProviderId(raw.slug),
      external_url: String(raw.url ?? ""),
      title: truncate(String(raw.title ?? "Untitled role"), 200),
      description: truncate(description || "No description provided.", 20000),
      requirements: extractRequirements(description),
      salary_min: null,
      salary_max: null,
      salary_currency: "EUR",
      location: truncate(String(raw.location ?? "Unspecified"), 120),
      job_type: isRemote
        ? "remote"
        : inferJobType(String(raw.title ?? ""), "onsite"),
      employment_type: inferEmploymentType(
        jobTypes.join(" ") || String(raw.title ?? ""),
      ),
      industry: tags[0] ? truncate(tags[0], 60) : null,
      company_name: truncate(
        String(raw.company_name ?? "Unknown company"),
        120,
      ),
      company_logo_url: null,
      status: "draft",
      published_at: isoDate(
        typeof raw.created_at === "number"
          ? raw.created_at * 1000
          : raw.created_at,
      ),
    };
  });
}

type FetchResult = { jobs: NormalisedJob[]; received: number; rejected_location: number; rejected_other: number };
async function fetchJobicy(): Promise<FetchResult> {
  const jobs: NormalisedJob[] = [];
  // Prefer internships/part-time, then entry-level full-time/contract.
  let received = 0, rejected_location = 0, rejected_other = 0;
  for (const url of jobicyQueries(100)) {
    const payload = (await fetchJson(url)) as { jobs?: JobicyRaw[]; success?: boolean };
    if (payload.success === false || !Array.isArray(payload.jobs)) {
      throw new Error("Jobicy returned an unexpected response");
    }
    for (const raw of payload.jobs) {
      received++;
      if (!raw || !singaporeEligibility(raw.jobGeo)) { rejected_location++; continue; }
      const job = mapJobicy(raw, stripHtml, extractRequirements);
      if (job) jobs.push(job);
      else rejected_other++;
    }
  }
  const unique = [...new Map(jobs.map((job) => [job.external_id, job])).values()];
  const rank = (job: NormalisedJob) => (singaporeEligibility(job.location) === "singapore" ? 2 : 0) +
    (job.employment_type === "internship" || job.employment_type === "part_time" ? 1 : 0);
  unique.sort((a, b) => rank(b) - rank(a));
  return { jobs: unique.slice(0, PER_SOURCE_LIMIT), received, rejected_location, rejected_other };
}

/**
 * Adzuna remains a disabled candidate. Confirm Singapore coverage and
 * redistribution rights, then provide provider credentials before enabling.
 */
async function fetchAdzuna(country = "sg"): Promise<NormalisedJob[]> {
  const appId = Deno.env.get("ADZUNA_APP_ID");
  const appKey = Deno.env.get("ADZUNA_APP_KEY");
  if (!appId || !appKey) throw new Error("Adzuna credentials unavailable");

  if (country.toLowerCase() !== "sg") throw new Error("Only Singapore is supported by this beta adapter");
  const url =
    `https://api.adzuna.com/v1/api/jobs/${country}/search/1` +
    `?app_id=${encodeURIComponent(appId)}&app_key=${encodeURIComponent(appKey)}` +
    `&results_per_page=${PER_SOURCE_LIMIT}&what_or=internship%20intern%20part-time%20graduate&content-type=application/json`;

  const payload = (await fetchJson(url)) as {
    results?: Record<string, unknown>[];
  };

  return (payload.results ?? []).slice(0, PER_SOURCE_LIMIT).map((raw) => {
    const description = stripHtml(String(raw.description ?? ""));
    const company = (raw.company ?? {}) as { display_name?: string };
    const location = (raw.location ?? {}) as { display_name?: string };
    const category = (raw.category ?? {}) as { label?: string };
    const title = String(raw.title ?? "Untitled role");

    return {
      source: "adzuna",
      external_id: validProviderId(raw.id),
      external_url: String(raw.redirect_url ?? ""),
      title: truncate(stripHtml(title), 200),
      description: truncate(description || "No description provided.", 20000),
      requirements: extractRequirements(description),
      // Adzuna quotes annual salaries.
      salary_min: annualToMonthly(sane(raw.salary_min)),
      salary_max: annualToMonthly(sane(raw.salary_max)),
      salary_currency: country.toLowerCase() === "sg" ? "SGD" : "USD",
      location: truncate(location.display_name ?? "Singapore", 120),
      job_type: inferJobType(`${title} ${description.slice(0, 400)}`, "onsite"),
      employment_type: inferEmploymentType(
        `${title} ${description.slice(0, 400)}`,
      ),
      industry: category.label ? truncate(category.label, 60) : null,
      company_name: truncate(company.display_name ?? "Unknown company", 120),
      company_logo_url: null,
      status: "draft",
      published_at: isoDate(raw.created),
    };
  });
}

// ---------------------------------------------------------------------------
// Authorisation
// ---------------------------------------------------------------------------

function authorise(req: Request): boolean {
  const secret = Deno.env.get("INGEST_SECRET");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

  const header = req.headers.get("x-ingest-secret");
  if (secret && header === secret) return true;

  const auth = req.headers.get("Authorization") ?? "";
  if (serviceKey && auth === `Bearer ${serviceKey}`) return true;

  return false;
}

// ---------------------------------------------------------------------------
// Handler
// ---------------------------------------------------------------------------

serve(async (req: Request) => {
  if (req.method === "OPTIONS")
    return new Response("ok", { headers: corsHeaders });

  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body, null, 2), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  let input: { source?: string; dryRun?: boolean; action?: "import" | "check-status" } = {};
  try {
    const body = await req.text();
    if (body.length > 8192) return json({error: "Request body too large"}, 413);
    if (body.trim()) {
      const parsed = JSON.parse(body);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed) ||
          (parsed.source !== undefined && typeof parsed.source !== "string") ||
          (parsed.dryRun !== undefined && typeof parsed.dryRun !== "boolean") ||
          (parsed.action !== undefined && parsed.action !== "import" && parsed.action !== "check-status")) {
        return json({ error: "Expected an object with optional source, boolean dryRun and action import or check-status" }, 400);
      }
      input = parsed;
    }
  } catch {
    return json({ error: "Invalid JSON body" }, 400);
  }
  if (!authorise(req) && !await verifyScheduled(
    Deno.env.get("INGEST_SECRET") ?? "",
    req.headers.get("x-ingest-timestamp") ?? "",
    req.headers.get("x-ingest-signature") ?? "",
    input,
  )) return json({ error: "Unauthorised ingest request." }, 401);

  const statusCheck = input.action === "check-status";
  const dryRun = statusCheck ? input.dryRun !== false : input.dryRun === true;

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceKey) {
    return json(
      {
        error: "Function is missing SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY.",
      },
      500,
    );
  }

  // service_role bypasses RLS, which is what lets us write ownerless postings.
  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const adapters: { name: string; run: () => Promise<NormalisedJob[] | FetchResult> }[] = [
    { name: "remotive", run: fetchRemotive },
    { name: "arbeitnow", run: fetchArbeitnow },
    { name: "jobicy", run: fetchJobicy },
    { name: "lever", run: () => fetchEmployerBoards("lever",parseBoards(Deno.env.get("INGEST_LEVER_BOARDS") ?? ""),fetchJson) },
    { name: "greenhouse", run: () => fetchEmployerBoards("greenhouse",parseBoards(Deno.env.get("INGEST_GREENHOUSE_BOARDS") ?? ""),fetchJson) },
    { name: "smartrecruiters", run: () => fetchSmartRecruiters(approvedCompanies(Deno.env.get("INGEST_SMARTRECRUITERS_COMPANIES") ?? ""), fetchJson) },
    {
      name: "adzuna",
      run: () => fetchAdzuna(Deno.env.get("ADZUNA_COUNTRY") ?? "sg"),
    },
  ];

  if (input.source && !adapters.some((adapter) => adapter.name === input.source)) {
    return json({ error: "Unknown source" }, 400);
  }
  if (input.source && !approvedSources.has(input.source)) {
    return json({ error: "Source not approved" }, 403);
  }
  if (!dryRun) {
    const { data, error } = await supabase.rpc("external_import_review_ready");
    if (error || data !== true) {
      return json({ error: "Import review guard not ready. Apply upgrade-v6-import-review.sql and upgrade-v7-import-readiness.sql before writing." }, 503);
    }
  }

  if (statusCheck) {
    if (input.source !== "jobicy") return json({ error: "check-status requires source jobicy" }, 400);
    // Read the oldest unchecked rows first. Check at most 100 per call.
    const { data: rows, error } = await supabase.from("job_postings")
      .select("external_id,status,external_status_checked_at")
      .eq("source", "jobicy").is("employer_id", null).in("status", ["published", "draft"])
      .order("external_status_checked_at", { ascending: true, nullsFirst: true })
      .order("id", { ascending: true }).limit(100);
    if (error) return json({ error: "Status check unavailable. Apply upgrade-v8-jobicy-status.sql." }, 503);
    const ids = (rows ?? []).map(row => String(row.external_id)).filter(id => /^[1-9]\d*$/.test(id));
    if (ids.length === 0) return json({ ok: true, action: "check-status", dry_run: dryRun, checked: 0, updated: 0 });
    try {
      const payload = await fetchJson(`https://jobicy.com/api/jobs/status?ids=${ids.join(",")}`);
      const statuses = parseJobicyStatuses(payload, ids);
      const summary = { active: 0, closed: 0, unknown: 0 };
      for (const row of statuses) summary[row.status]++;
      if (dryRun) return json({ ok: true, action: "check-status", dry_run: true, checked: ids.length, updated: 0, summary, statuses });
      const { data, error: updateError } = await supabase.rpc("record_jobicy_statuses", { p_statuses: statuses });
      if (updateError) return json({ error: "Status update failed; inspect the database before retrying." }, 502);
      return json({ ok: true, action: "check-status", dry_run: false, checked: ids.length, updated: data, summary, statuses });
    } catch {
      return json({ error: "Jobicy status check failed or response was incomplete; no listings changed." }, 502);
    }
  }

  const report: Record<
    string,
    { fetched: number; written: number; received?: number; rejected_location?: number; rejected_other?: number; skipped?: string; error?: string; preview?: { title: string; company: string; location: string; url: string }[] }
  > = {};

  // Sequential on purpose: one slow provider shouldn't be able to starve the
  // others of the function's time budget, and the order is meaningful.
  for (const adapter of adapters) {
    if (input.source && adapter.name !== input.source) continue;
    if (!approvedSources.has(adapter.name)) {
      report[adapter.name] = { fetched: 0, written: 0, skipped: "Source not approved" };
      continue;
    }
    try {
      // PostgreSQL rejects a single upsert batch that would update the same
      // row twice. Validate the required fields, then deduplicate per source.
      const result = await adapter.run();
      const details = Array.isArray(result) ? {} : {
        received: result.received, rejected_location: result.rejected_location, rejected_other: result.rejected_other,
      };
      const valid = (Array.isArray(result) ? result : result.jobs).filter(
        (job) => job.external_id && validExternalUrl(job.external_url) &&
          job.title.trim().length >= 2 &&
          (job.salary_min == null || job.salary_max == null || job.salary_max >= job.salary_min),
      );
      const jobs = [...new Map(valid.map((job) => [job.external_id, job])).values()];

      if (jobs.length === 0) {
        report[adapter.name] = { fetched: 0, written: 0, ...details };
        continue;
      }

      if (dryRun) {
        report[adapter.name] = {
          fetched: jobs.length, written: 0, ...details,
          preview: jobs.slice(0, 10).map((job) => ({
            title: job.title, company: job.company_name, location: job.location, url: job.external_url,
          })),
        };
        continue;
      }

      // v6 preserves unchanged reviewed jobs, returns changed jobs to draft, and prevents automated publication.
      const rows = jobs.map((job) => ({
        ...job,
        employer_id: null,
        updated_at: new Date().toISOString(),
      }));

      const { error, count } = await supabase
        .from("job_postings")
        .upsert(rows, { onConflict: "source,external_id", count: "exact" });

      report[adapter.name] = {
        fetched: jobs.length,
        ...details,
        written: error ? 0 : (count ?? jobs.length),
        ...(error ? { error: error.message } : {}),
      };
    } catch (err) {
      report[adapter.name] = {
        fetched: 0,
        written: 0,
        error: err instanceof Error && /^(Jobicy returned an unexpected response|SmartRecruiters requires|SmartRecruiters returned an unexpected response|Duplicate employer identifiers|Adzuna credentials unavailable|Only Singapore is supported by this beta adapter|\d{3} )/.test(err.message) ? err.message.slice(0, 200) : "Provider request failed; check function logs and provider availability.",
      };
    }
  }

  // A small feed is not proof of expiry. Run action check-status separately.
  const closed = 0;

  const written = Object.values(report).reduce(
    (sum, entry) => sum + entry.written,
    0,
  );

  const ok = !Object.values(report).some((entry) => entry.error);
  return json({
    ok,
    ran_at: new Date().toISOString(),
    dry_run: dryRun,
    total_written: written,
    closed_stale: closed,
    sources: report,
    note: Deno.env.get("ADZUNA_APP_ID")
      ? undefined
      : "Adzuna credentials unavailable; verify source rights and country coverage before enabling.",
  }, ok ? 200 : 502);
});

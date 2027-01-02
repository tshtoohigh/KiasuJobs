// Pure Jobicy API adapter. The public URL is retained for provider attribution.
export type JobicyRaw = Record<string, unknown>;

export function jobicyQueries(count: number): string[] {
  const base = `https://jobicy.com/api/jobs?count=${count}&geo=singapore,apac,anywhere`;
  return [
    `${base}&type=internship,part-time`,
    `${base}&level=entry-level,junior&type=full-time,contract`,
  ];
}

const clean = (value: unknown) => typeof value === "string" ? value.trim() : "";

// The upstream APAC filter can return country-only jobs (e.g. Philippines).
// Accept explicit Singapore or an exact broad eligibility label, not country
// names inferred from a region. Broad eligibility still needs human review.
export function singaporeEligibility(value: unknown): "singapore" | "regional" | null {
  const label = clean(value).toLowerCase().replace(/[–—]/g, "-").replace(/\s+/g, " ");
  const regional = new Set(["apac", "asia pacific", "asia-pacific", "asia", "southeast asia",
    "south east asia", "south-east asia", "anywhere", "worldwide", "global"]);
  if (label === "singapore") return "singapore";
  const tokens = label.split(/[,;]/).map((part) => part.trim());
  if (tokens.includes("singapore") && !/\b(except|excluding|exclude|only|not)\b/.test(label)) return "singapore";
  if (regional.has(label)) return "regional";
  return null;
}

export type JobicyStatus = "active" | "closed" | "unknown";
export type JobicyStatusRecord = { id: string; status: JobicyStatus };

// Reject incomplete, malformed or mismatched responses. Missing is not closed.
export function parseJobicyStatuses(payload: unknown, ids: string[]): JobicyStatusRecord[] {
  if (!payload || typeof payload !== "object") throw new Error("Invalid Jobicy status response");
  const body = payload as { success?: boolean; jobs?: unknown[] };
  if (body.success !== true || !Array.isArray(body.jobs)) throw new Error("Invalid Jobicy status response");
  const expected = new Set(ids);
  const seen = new Set<string>();
  const result: JobicyStatusRecord[] = [];
  for (const item of body.jobs) {
    if (!item || typeof item !== "object") throw new Error("Invalid Jobicy status record");
    const row = item as { id?: unknown; status?: unknown };
    const id = typeof row.id === "number" && Number.isSafeInteger(row.id) ? String(row.id) : clean(row.id);
    const status = row.status;
    if (!expected.has(id) || seen.has(id) ||
        (status !== "active" && status !== "closed" && status !== "unknown")) {
      throw new Error("Invalid Jobicy status record");
    }
    seen.add(id);
    result.push({ id, status });
  }
  if (seen.size !== expected.size) throw new Error("Incomplete Jobicy status response");
  return result;
}
function short(text: string, limit: number) {
  return text.length > limit ? text.slice(0, limit - 1).trimEnd() + "…" : text;
}

function monthly(value: unknown, period: string): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return null;
  // Do not convert hourly or weekly amounts using invented working hours.
  const result = period === "yearly" || period === "annual" ? value / 12 :
    period === "monthly" ? value : NaN;
  return Number.isFinite(result) && result <= 2147483647 ? Math.round(result) : null;
}

export function mapJobicy(
  raw: JobicyRaw,
  stripHtml: (value: string) => string,
  extractRequirements: (description: string) => string[],
  now = Date.now(),
) {
  if (!raw || typeof raw !== "object") return null;
  const id = typeof raw.id === "number" && Number.isSafeInteger(raw.id) && raw.id > 0
    ? String(raw.id) : clean(raw.id);
  const title = short(stripHtml(clean(raw.jobTitle)), 140);
  const company = short(stripHtml(clean(raw.companyName)), 120);
  const location = short(clean(raw.jobGeo), 120);
  const url = clean(raw.url);
  const description = short(stripHtml(clean(raw.jobDescription) || clean(raw.jobExcerpt)), 20000);
  if (!/^[1-9]\d*$/.test(id) || title.length < 2 || !company || !singaporeEligibility(raw.jobGeo) || !description) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" || !["jobicy.com", "www.jobicy.com"].includes(parsed.hostname) ||
        parsed.username || parsed.password || parsed.port || !parsed.pathname.startsWith("/jobs/") ||
        parsed.pathname === "/jobs/") return null;
  } catch { return null; }
  const expiry = Date.parse(clean(raw.expiryDate));
  if (Number.isFinite(expiry) && expiry <= now) return null;
  const published = Date.parse(clean(raw.pubDate));
  if (!Number.isFinite(published)) return null;
  const types = Array.isArray(raw.jobTypeSlugs) ? raw.jobTypeSlugs.map(clean) :
    Array.isArray(raw.jobType) ? raw.jobType.map((v) => clean(v).toLowerCase().replace(/ /g, "-")) : [];
  const levels = Array.isArray(raw.jobLevelSlugs) ? raw.jobLevelSlugs.map(clean) :
    [clean(raw.jobLevel).toLowerCase().replace(/ /g, "-")];
  if (!types.includes("internship") && !types.includes("part-time") &&
      !((types.includes("full-time") || types.includes("contract")) &&
        levels.some((level) => ["entry-level", "junior"].includes(level)))) return null;
  // A contradictory seniority marker is not a suitable student candidate.
  if (levels.some((level) => ["senior", "midweight", "manager", "director", "executive"].includes(level)) ||
      /\b(?:senior|principal|director|head of|staff engineer)\b/i.test(title)) return null;
  const currency = clean(raw.salaryCurrency).toUpperCase();
  const validCurrency = /^[A-Z]{3}$/.test(currency);
  // Prefer the current API fields. Only legacy annual-specific fields imply yearly pay.
  const currentPay = raw.salaryMin != null || raw.salaryMax != null;
  const period = currentPay ? clean(raw.salaryPeriod).toLowerCase() : "yearly";
  let min = validCurrency ? monthly(currentPay ? raw.salaryMin : raw.annualSalaryMin, period) : null;
  let max = validCurrency ? monthly(currentPay ? raw.salaryMax : raw.annualSalaryMax, period) : null;
  if (min != null && max != null && max < min) { min = null; max = null; }
  return {
    source: "jobicy",
    external_id: id,
    external_url: url,
    title,
    description,
    requirements: extractRequirements(description),
    salary_min: min,
    salary_max: max,
    salary_currency: validCurrency ? currency : "USD",
    location,
    job_type: "remote" as const,
    employment_type: types.includes("internship") ? "internship" as const :
      types.includes("part-time") ? "part_time" as const :
      types.includes("contract") ? "contract" as const : "full_time" as const,
    industry: Array.isArray(raw.jobIndustry) ? short(clean(raw.jobIndustry[0]), 60) || null : null,
    company_name: company,
    company_logo_url: null,
    status: "draft" as const,
    published_at: new Date(published).toISOString(),
  };
}

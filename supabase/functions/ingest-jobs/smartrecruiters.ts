// Public employer postings only. Enable exclusively with documented permission
// from the employer and applicable provider terms; never use internal credentials.
type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => v && typeof v === "object" && !Array.isArray(v) ? v as Obj : {};
const str = (v: unknown) => typeof v === "string" ? v.trim() : "";
const clean = (v: unknown, max: number) => str(v).replace(/[<>]/g, "").slice(0, max);
const restricted = /\b(?:bartender|barista bartender|casino|gambling|betting|bookmaker|vaping|tobacco|alcohol|nightclub|security officer|armed|firearms|adult entertainment|liquor|spirits|brewery|distillery)\b/i;

export function approvedCompanies(value: string): string[] {
  const ids = [...new Set(value.split(",").map(s => s.trim()).filter(Boolean))];
  if (!ids.length || ids.length > 4 || ids.some(id => !/^[a-zA-Z0-9_-]{1,80}$/.test(id))) {
    throw new Error("SmartRecruiters requires 1–4 authorised employer identifiers");
  }
  if (new Set(ids.map(id => id.toLowerCase())).size !== ids.length) throw new Error("Duplicate employer identifiers");
  return ids;
}

export function studentCandidate(raw: unknown, employer: string) {
  const r = obj(raw), location = obj(r.location), company = obj(r.company);
  const title = clean(r.name, 200);
  const id = str(r.id);
  const type = str(obj(r.typeOfEmployment).label);
  const experience = str(obj(r.experienceLevel).label);
  const industry = clean(obj(r.industry).label, 60);
  const companyName = clean(company.name, 120);
  if (str(location.country).toUpperCase() !== "SG") return { reason: "location" } as const;
  if (!/^[1-9]\d{0,29}$/.test(id) || str(company.identifier).toLowerCase() !== employer.toLowerCase() ||
      !title || !companyName || restricted.test([title, industry, companyName].join(" ")) ||
      /\b(?:senior|principal|director|executive director|head of|mid-senior)\b/i.test(title + " " + experience)) {
    return { reason: "other" } as const;
  }
  const internship = /\bintern(?:ship)?\b/i.test(title + " " + type);
  const partTime = /\bpart[ -]?time\b/i.test(type + " " + title);
  if (!internship && !partTime) return { reason: "other" } as const;
  const released = new Date(str(r.releasedDate));
  if (!Number.isFinite(released.getTime())) return { reason: "other" } as const;
  const locationType = str(location.locationType || r.locationType).toLowerCase();
  const jobType = locationType === "hybrid" ? "hybrid" : locationType === "remote" || location.remote === true ? "remote" : locationType === "onsite" || location.remote === false ? "onsite" : null;
  if (!jobType) return { reason: "other" } as const;
  return { reason: null, id, title, companyName, industry, jobType,
    employmentType: internship ? "internship" : "part_time", released: released.toISOString() } as const;
}

export function approvedApplicationUrl(value: unknown, employer: string, postingId: string): string | null {
  try {
    const u = new URL(str(value));
    const segments = u.pathname.split("/").filter(Boolean);
    if (u.protocol !== "https:" || u.username || u.password || u.port ||
        !["jobs.smartrecruiters.com", "www.smartrecruiters.com", "smartrecruiters.com"].includes(u.hostname) ||
        segments[0]?.toLowerCase() !== employer.toLowerCase() ||
        !(segments[1] === postingId || segments[1]?.startsWith(postingId + "-"))) return null;
    u.hash = "";
    return u.toString();
  } catch { return null; }
}

// Revalidate the detail against the list record; never follow arbitrary API ref URLs.
export function mapSmartRecruiters(raw: unknown, employer: string, expectedId: string) {
  const job = studentCandidate(raw, employer);
  if (obj(raw).active !== true) return null;
  if (job.reason || job.id !== expectedId) return null;
  const url = approvedApplicationUrl(obj(raw).applyUrl, employer, job.id);
  if (!url) return null;
  // Store minimal factual metadata, not the full employer advertisement.
  return {
    source: "smartrecruiters", external_id: employer.toLowerCase() + ":" + job.id,
    external_url: url, title: job.title,
    description: "Employer vacancy in Singapore. Visit the original posting for the role details, eligibility, work arrangement, compensation and application instructions.",
    requirements: [], salary_min: null, salary_max: null, salary_currency: "SGD",
    location: "Singapore", job_type: job.jobType, employment_type: job.employmentType,
    industry: job.industry || null, company_name: job.companyName, company_logo_url: null,
    status: "draft" as const, published_at: job.released,
  };
}

export async function fetchSmartRecruiters(
  companies: string[], fetchJson: (url: string, timeout?: number) => Promise<unknown>,
) {
  const jobs: NonNullable<ReturnType<typeof mapSmartRecruiters>>[] = [];
  let received = 0, rejected_location = 0, rejected_other = 0;
  // Bound network work: 4 employers, 100 listing summaries each, 5 details per employer.
  // No absence-based expiry, since the list may be incomplete.
  await Promise.all(companies.map(async employer => {
    const base = "https://api.smartrecruiters.com/v1/companies/" + encodeURIComponent(employer) + "/postings";
    const payload = obj(await fetchJson(base + "?destination=PUBLIC&country=SG&limit=100&offset=0", 8000));
    if (!Array.isArray(payload.content)) throw new Error("SmartRecruiters returned an unexpected response");
    const candidates = new Map<string, Obj>();
    for (const raw of payload.content) {
      received++;
      const candidate = studentCandidate(raw, employer);
      if (candidate.reason === "location") rejected_location++;
      else if (candidate.reason === "other") rejected_other++;
      else candidates.set(candidate.id, obj(raw));
    }
    await Promise.all([...candidates.entries()].slice(0, 5).map(async ([id, summary]) => {
      const detail = obj(await fetchJson(base + "/" + encodeURIComponent(id), 8000));
      // Detail responses may omit the release date and employment label.
      // Only use list metadata for those two fields; never fall back on identity,
      // country, title, active status or link from the detail.
      const merged = {...detail, releasedDate: detail.releasedDate ?? summary.releasedDate,
        typeOfEmployment: detail.typeOfEmployment ?? summary.typeOfEmployment};
      const mapped = mapSmartRecruiters(merged, employer, id);
      if (mapped) jobs.push(mapped);
      else rejected_other++;
    }));
  }));
  return { jobs: jobs.sort((a, b) => b.published_at.localeCompare(a.published_at) || a.external_id.localeCompare(b.external_id)), received, rejected_location, rejected_other };
}

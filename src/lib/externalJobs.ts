export function safeExternalJobUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url=new URL(value);
    return url.protocol==="https:" && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}

export function providerName(source: string): string {
  const names: Record<string,string> = {adzuna:"Adzuna",remotive:"Remotive",arbeitnow:"Arbeitnow",jobicy:"Jobicy",smartrecruiters:"SmartRecruiters",lever:"Lever",greenhouse:"Greenhouse",jobstreet:"JobStreet",indeed:"Indeed",curated:"Employer website",employer:"Employer website"};
  return names[source] ?? "original website";
}

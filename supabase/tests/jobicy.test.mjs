import { test } from "node:test";
import assert from "node:assert/strict";
import { jobicyQueries, mapJobicy, parseJobicyStatuses } from "../functions/ingest-jobs/jobicy.ts";
const raw = {
  id: 123, url: "https://jobicy.com/jobs/example", jobTitle: "Test intern",
  companyName: "Test company", jobGeo: "Singapore", jobDescription: "Example.",
  jobTypeSlugs: ["internship"], pubDate: "2026-01-01T00:00:00Z",
  salaryMin: 24000, salaryMax: 36000, salaryPeriod: "yearly", salaryCurrency: "SGD"
};
const map = (overrides = {}) => mapJobicy({...raw, ...overrides}, (s) => s, () => [], Date.parse("2026-01-02"));
test("Singapore, APAC and global remote; internships and junior roles", () => {
  const [student, junior] = jobicyQueries(40).map((s) => new URL(s).searchParams);
  assert.equal(student.get("geo"), "singapore,apac,anywhere");
  assert.equal(student.get("type"), "internship,part-time");
  assert.equal(junior.get("level"), "entry-level,junior");
});
test("draft with preserved source link and monthly salary", () => {
  const job = map();
  assert.equal(job.status, "draft");
  assert.equal(job.external_url, raw.url);
  assert.equal(job.salary_min, 2000);
  assert.equal(job.salary_max, 3000);
});
test("monthly pay is not divided; hourly/unknown pay is hidden", () => {
  assert.equal(map({salaryPeriod:"monthly"}).salary_min, 24000);
  assert.equal(map({salaryPeriod:"hourly"}).salary_min, null);
  assert.equal(map({salaryPeriod:""}).salary_min, null);
  assert.equal(map({salaryCurrency:""}).salary_min, null);
});
test("invalid, expired, unsuitable senior full-time, off-domain records rejected", () => {
  for (const overrides of [
    {id:null}, {companyName:""}, {jobGeo:""}, {url:"https://evil.example/jobs/test"},
    {expiryDate:"2026-01-01"}, {jobTypeSlugs:["full-time"], jobLevelSlugs:["senior"]},
    {pubDate:"bad"}
  ]) assert.equal(map(overrides), null);
});
test("junior full-time is accepted and titles fit the schema", () => {
  const job = map({jobTypeSlugs:["full-time"], jobLevelSlugs:["junior"], jobTitle:"a".repeat(400)});
  assert.equal(job.employment_type,"full_time");
  assert.equal(job.title.length,140);
});

test("country-only APAC results are rejected; broad and Singapore labels are candidates", () => {
  for (const geo of ["Philippines", "India", "APAC (Philippines only)", "Singapore excluded", "APAC, excluding Singapore"]) {
    assert.equal(map({jobGeo:geo}), null);
  }
  for (const geo of ["Singapore", "Singapore, Malaysia", "APAC", "Anywhere", "Asia-Pacific"]) {
    assert.ok(map({jobGeo:geo}));
  }
});
test("explicit senior title or level rejected even in part-time/intern feed", () => {
  assert.equal(map({jobTitle:"Senior Software Engineer",jobTypeSlugs:["part-time"]}), null);
  assert.equal(map({jobLevelSlugs:["senior"]}), null);
});
test("status parser validates every requested ID and does not infer closure", () => {
  assert.deepEqual(parseJobicyStatuses({success:true,jobs:[{id:123,status:"active"},{id:456,status:"unknown"},{id:789,status:"closed"}]},["123","456","789"]),
    [{id:"123",status:"active"},{id:"456",status:"unknown"},{id:"789",status:"closed"}]);
  for (const jobs of [[], [{id:999,status:"closed"}], [{id:123,status:"closed"},{id:123,status:"closed"}], [{id:123,status:"expired"}]]) {
    assert.throws(() => parseJobicyStatuses({success:true,jobs},["123"]));
  }
  assert.throws(() => parseJobicyStatuses({success:false,jobs:[{id:123,status:"closed"}]},["123"]));
});

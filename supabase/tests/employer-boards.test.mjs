import test from "node:test";
import assert from "node:assert/strict";
import {parseBoards,mapLever,mapGreenhouse,fetchEmployerBoards} from "../functions/ingest-jobs/employer-boards.ts";
const board={id:"ExampleCo",company:"Example Company",defaultWorkplace:"onsite"};
const lever={id:"12345678-1234-1234-1234-123456789abc",text:"Engineering Intern",country:"SG",categories:{location:"Singapore",commitment:"Internship"},workplaceType:"hybrid",hostedUrl:"https://jobs.lever.co/ExampleCo/12345678-1234-1234-1234-123456789abc"};
const greenhouse={id:12345,internal_job_id:9876,title:"Engineering Intern",location:{name:"Singapore"},absolute_url:"https://job-boards.greenhouse.io/ExampleCo/jobs/12345",first_published:"2026-12-01T00:00:00Z"};
test("only named and validated opt-in boards",()=>{
  assert.deepEqual(parseBoards(JSON.stringify([board])),[board]);
  for(const input of ["[]","{}",'[{"id":"https://localhost","company":"Example"}]','[{"id":"a","company":"Casino"}]'])assert.throws(()=>parseBoards(input));
});
test("Lever maps SG internships as drafts, never invents salary or date",()=>{
  const j=mapLever(lever,board);assert.equal(j.status,"draft");assert.equal(j.job_type,"hybrid");assert.equal(j.published_at,null);assert.equal(j.salary_min,null);
  for(const patch of [{country:"PH"},{text:"Casino intern"},{text:"Senior Engineering Intern"},{hostedUrl:"https://evil.test/ExampleCo/"+lever.id},{categories:{location:"Singapore or London",commitment:"Internship"}}])assert.equal(mapLever({...lever,...patch},board),null);
});
test("Greenhouse detail requires confirmed workplace, employer-hosted provider URL, current deadline",()=>{
  assert.equal(mapGreenhouse(greenhouse,board,"12345").employment_type,"internship");
  for(const patch of [{application_deadline:"2020-01-01"},{internal_job_id:null},{location:{name:"London"}},{absolute_url:"https://job-boards.greenhouse.io/Other/jobs/12345"},{title:"Permanent software engineer"}])assert.equal(mapGreenhouse({...greenhouse,...patch},board,"12345"),null);
  assert.equal(mapGreenhouse(greenhouse,{id:board.id,company:board.company},"12345"),null);
});
test("Greenhouse fetches only fixed origin and deduplicates detail IDs",async()=>{
  const requests=[];
  const result=await fetchEmployerBoards("greenhouse",[board],async url=>{requests.push(url);return url.endsWith("/jobs")?{jobs:[greenhouse,greenhouse]}:greenhouse;});
  assert.equal(requests.length,2);assert.equal(result.jobs.length,1);assert.ok(requests.every(url=>url.startsWith("https://boards-api.greenhouse.io/v1/boards/")));
});
test("Unexpected feeds fail rather than looking like closed jobs",async()=>{
  await assert.rejects(fetchEmployerBoards("lever",[board],async()=>({error:"unavailable"})));
});

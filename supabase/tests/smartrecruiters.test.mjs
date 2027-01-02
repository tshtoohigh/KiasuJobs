import test from 'node:test';
import assert from 'node:assert/strict';
import { approvedCompanies, studentCandidate, mapSmartRecruiters, fetchSmartRecruiters } from '../functions/ingest-jobs/smartrecruiters.ts';
const employer = 'ExampleCo';
const raw = {
  id:'123456', active:true, name:'Software Engineering Intern', company:{identifier:employer,name:'Example Company'},
  location:{country:'SG',city:'Singapore',remote:false}, typeOfEmployment:{label:'Internship'},
  experienceLevel:{label:'Internship'}, releasedDate:'2026-12-15T00:00:00Z',
  applyUrl:'https://jobs.smartrecruiters.com/ExampleCo/123456-software-engineering-intern',
};
test('only configured company identifiers',()=>{
  assert.deepEqual(approvedCompanies('ExampleCo,SecondCo'),['ExampleCo','SecondCo']);
  for (const value of ['', 'A,a','https://example.com','a,b,c,d,e','../anything']) assert.throws(()=>approvedCompanies(value));
});
test('maps Singapore internship without making up salary or copying advert',()=>{
  const job=mapSmartRecruiters(raw,employer,raw.id);
  assert.equal(job.source,'smartrecruiters'); assert.equal(job.external_id,'exampleco:123456');
  assert.equal(job.status,'draft'); assert.equal(job.salary_min,null); assert.equal(job.location,'Singapore');
  assert.equal(job.employment_type,'internship');
});
test('rejects other countries, unsafe role, senior role, wrong employer and unverified URL',()=>{
  for(const patch of [
    {location:{country:'PH'}},{name:'Casino Intern'},{name:'Senior Software Engineering Intern'},
    {company:{identifier:'Other',name:'Other'}},{applyUrl:'https://evil.test/ExampleCo/123456'},
    {applyUrl:'https://jobs.smartrecruiters.com/ExampleCo/9999-other'},
    {applyUrl:'https://jobs.smartrecruiters.com/OtherCo/123456'},
    {name:'Software Developer',typeOfEmployment:{label:'Permanent'}},
    {releasedDate:'not a date'},{active:false}, {location:{country:'SG'}},
  ]) assert.equal(mapSmartRecruiters({...raw,...patch},employer,raw.id),null);
});
test('requests only public SG feed, checks details, rejects locations and deduplicates',async()=>{
  const requests=[];
  const result=await fetchSmartRecruiters([employer],async(url)=>{
    requests.push(url);
    return url.includes('?')?{content:[raw,raw,{...raw,location:{country:'PH'}}]}:{...raw,releasedDate:undefined,typeOfEmployment:undefined};
  });
  assert.equal(requests.length,2);
  assert.match(requests[0],/destination=PUBLIC&country=SG/);
  assert.equal(result.jobs.length,1); assert.equal(result.rejected_location,1); assert.equal(result.received,3);
});
test('provider outage fails, not an empty successful response',async()=>{
  await assert.rejects(fetchSmartRecruiters([employer],async()=>({error:'outage'})));
});

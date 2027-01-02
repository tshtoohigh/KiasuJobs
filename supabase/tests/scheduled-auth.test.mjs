import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { scheduledMessage, verifyScheduled } from '../functions/ingest-jobs/scheduled-auth.ts';
const now=1798850000, ts=String(now), secret='test-secret-not-real';
const input={source:'jobicy',action:'import',dryRun:true};
const sig=createHmac('sha256',secret).update(ts+'.jobicy.import.true').digest('hex');
test('signed scheduler accepts only a timely, unmodified request',async()=>{
  assert.equal(scheduledMessage(ts,input,now),ts+'.jobicy.import.true');
  assert.equal(await verifyScheduled(secret,ts,sig,input,now),true);
  assert.equal(await verifyScheduled(secret,ts,sig,{...input,dryRun:false},now),false);
  assert.equal(await verifyScheduled(secret,ts,sig,input,now+301),false);
  assert.equal(await verifyScheduled(secret,ts,sig,{...input,source:'adzuna'},now),false);
  assert.equal(await verifyScheduled('wrong',ts,sig,input,now),false);
  assert.equal(await verifyScheduled(secret,ts,'bad',input,now),false);
});

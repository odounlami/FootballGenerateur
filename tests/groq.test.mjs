import { test } from 'node:test';
import assert from 'node:assert/strict';
import { completeJson, validMessages } from '../services/groq.ts';
import { upcomingMatches } from '../services/footballApi.ts';

const messages = [{role:'system',content:'Test JSON'},{role:'user',content:'Return JSON'}];
const ok = () => Response.json({choices:[{message:{content:'{"combinations":[]}'}}]});
test('validates message size and roles', () => {
  assert.equal(validMessages(messages), true);
  assert.equal(validMessages([{role:'assistant',content:'x'},messages[1]]),false);
  assert.equal(validMessages([messages[0],{role:'user',content:'x'.repeat(10001)}]),false);
});
test('deprecated configured model falls back to current model', async () => {
  const calls=[];
  const result=await completeJson(messages,'test','retired',async (_,init)=>{
    const body=JSON.parse(init.body);
    calls.push(body.model);
    return calls.length === 1 ? Response.json({error:{code:'model_decommissioned'}},{status:400}) : ok();
  });
  assert.equal(result.status,200);
  assert.deepEqual(calls,['retired','openai/gpt-oss-120b']);
});
test('quota error falls back and malformed JSON is retried', async () => {
  let calls=0;
  const result=await completeJson(messages,'test','custom',async ()=>{
    calls++;
    if(calls===1) return Response.json({}, {status:429});
    if(calls===2) return Response.json({choices:[{message:{content:'not json'}}]});
    return ok();
  });
  assert.equal(result.status,200);
  assert.equal(calls,3);
});
test('authentication error is not retried and does not expose upstream details',async ()=>{
  let calls=0;
  const result=await completeJson(messages,'test',undefined,async ()=>{
    calls++;
    return Response.json({error:{message:'secret upstream information'}},{status:401});
  });
  assert.equal(calls,1);
  assert.equal(result.status,503);
  assert.doesNotMatch(result.error,/secret/);
});
test('only upcoming scheduled fixtures are returned',()=>{
  const now=Date.parse('2026-12-24T10:00:00Z');
  const fixture=(name,date,status)=>({fixture:{date,status:{short:status}},teams:{home:{name},away:{name:'B'}},league:{id:39,name:'Test'}});
  assert.deepEqual(upcomingMatches([
    fixture('Finished','2026-12-24T11:00:00Z','FT'),
    fixture('Past','2026-12-24T09:00:00Z','NS'),
    fixture('Future','2026-12-24T12:00:00Z','NS')
  ],now).map(x=>x.homeTeam),['Future']);
});

import { validateCombinations } from '../services/aiService.ts';
test('maps stable IDs to actual fixture names and recomputes totals',()=>{
  const fixtures = ['Team A','Team B','Team C'].map(homeTeam=>({homeTeam,awayTeam:'Opposition',time:'20:00',league:'Test'}));
  const items = [1,2,3].map(matchId=>({matchId,bet:'Test',odds:1.45}));
  const combos=validateCombinations({combinations:[{matches:items,totalOdds:'999'}]}, fixtures,20,3);
  assert.equal(combos.length,1);
  assert.equal(combos[0].matches[0].match,'Team A vs Opposition');
  assert.equal(combos[0].totalOdds,'3.05');
  assert.equal(validateCombinations({combinations:[{matches:[items[0],items[0],items[2]]}]},fixtures,20,3).length,0);
  assert.equal(validateCombinations({combinations:[{matches:[items[0],items[1],{...items[2],matchId:99}]}]},fixtures,20,3).length,0);
});

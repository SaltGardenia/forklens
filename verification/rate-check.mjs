import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as actual from '../src/github.mjs';
import {normalizeRepository} from '../src/core.mjs';
import {repository,fork,comparison} from '../tests/fixtures.mjs';
const NOW=2_000_000, reset=2001;
const cases=[
 [null,'unknown'],[{observedAt:NOW,remaining:null,reset:null,retryAt:null},'unknown'],
 [{observedAt:NOW,remaining:7,reset:null,retryAt:null},'available'],
 [{observedAt:NOW,remaining:0,reset:null,retryAt:null},'zero'],
 [{observedAt:NOW,remaining:0,reset,retryAt:null},'wait'],
 [{observedAt:NOW,remaining:7,reset:1999,retryAt:null},'expired'],
 [{observedAt:NOW,remaining:0,reset:2000,retryAt:null},'expired'],
 [{observedAt:NOW,remaining:null,reset:null,retryAt:NOW+1},'wait'],
 [{observedAt:NOW,remaining:7,reset,retryAt:NOW-1},'expired'],
 [{observedAt:NOW,remaining:0,reset,retryAt:NOW-1},'wait'],
 [{observedAt:NOW,remaining:0,reset:1999,retryAt:NOW+1},'wait'],
 [{observedAt:NOW,remaining:-1,reset:null,retryAt:null},'unknown'],
 [{observedAt:NaN,remaining:0,reset,retryAt:null},'unknown']
];
function decisionFailures(subject){
 return cases.reduce((sum,[rate,wanted])=>sum+Number(subject.rateDecision(rate,NOW)!==wanted),0);
}
assert.equal(decisionFailures(actual),0);
const headerCases=[
 [{'x-ratelimit-remaining':'0','x-ratelimit-reset':'2001'},200,0,2001,null],
 [{},200,null,null,null],
 [{'x-ratelimit-remaining':'1e3','x-ratelimit-reset':'9999999999999999'},200,null,null,null],
 [{'x-ratelimit-remaining':'-1','x-ratelimit-reset':'2.5'},200,null,null,null],
 [{'retry-after':'7'},429,null,null,NOW+7000],
 [{'retry-after':'7'},200,null,null,null],
 [{'retry-after':'1e3'},403,null,null,null],
 [{'retry-after':'0'},403,null,null,null],
 [{'retry-after':'Mon, 20 Jan 2026 00:00:00 GMT'},429,null,null,null]
];
function headerFailures(subject){
 let bad=0;
 for(const [headers,status,remaining,reset,retryAt] of headerCases){
  const got=subject.rateInfo(new Headers(headers),status,NOW);
  bad+=Number(JSON.stringify(got)!==JSON.stringify({remaining,reset,retryAt,observedAt:NOW}));
 }
 return bad;
}
assert.equal(headerFailures(actual),0);
const upstream=normalizeRepository(repository('acme/widgets')),target=normalizeRepository(fork('forker/widgets'));
const obj=(data,headers={},status=200)=>new Response(JSON.stringify(data),{headers,status});
const knownZero={'x-ratelimit-remaining':'0','x-ratelimit-reset':'2001'},unknownZero={'x-ratelimit-remaining':'0'};
const mock=(subject,responses,clock=()=>NOW,timeoutMs=1000)=>{
 const calls=[];const client=subject.createGitHubClient(async(url,opts)=>{
  calls.push(url);assert.equal(opts.method,'GET');assert.equal(opts.credentials,'omit');
  if(!responses.length)throw Error('Unexpected extra request');
  return responses.shift();
 },{clock,timeoutMs});return {calls,client};
};
const choices={base:{kind:'branch',value:'main'},head:{kind:'sha',value:'c'.repeat(40)}};
const pinnedFirst={status:'ahead',ahead_by:25,behind_by:0,total_commits:25,base_commit:{sha:'a'.repeat(40)},
 commits:Array.from({length:20},(_,i)=>({sha:(i+1).toString(16).padStart(40,'0'),commit:{message:'fixture'}}))};
async function actualFailures(subject){
 let bad=0;
 const prior=await mock(subject,[obj(repository('acme/widgets')),obj(fork('forker/widgets')),
  obj({name:'main',commit:{sha:'a'.repeat(40)}}),obj({sha:'c'.repeat(40)}),obj(pinnedFirst)]).client.comparePrecise(upstream,target,choices);
 for(const mode of ['default','precise','next'])for(const headers of [unknownZero,knownZero]){
  const m=mock(subject,[obj(repository('acme/widgets'),headers),obj(fork('forker/widgets')),obj(comparison())]);
  try{
   if(mode==='default')await m.client.compare(upstream,target);
   else if(mode==='precise')await m.client.comparePrecise(upstream,target,choices);
   else await m.client.nextComparison(prior);
   bad++;
  }catch(error){if(!/rate limit/i.test(error.message))bad++;}
  bad+=Number(m.calls.length!==1);
 }
 let now=NOW;
 const limited=mock(subject,[obj(repository('acme/widgets'),knownZero),obj(repository('acme/widgets'))],()=>now);
 await limited.client.repository(upstream.ref);
 try{await limited.client.repository(upstream.ref);bad++;}catch(error){bad+=Number(!/rate limit/i.test(error.message));}
 bad+=Number(limited.calls.length!==1);
 now=reset*1000;try{await limited.client.repository(upstream.ref);}catch{bad++;}bad+=Number(limited.calls.length!==2);
 const separate=mock(subject,[obj(repository('acme/widgets'),unknownZero),obj(repository('acme/widgets'))]);
 await separate.client.repository(upstream.ref);await separate.client.repository(upstream.ref);
 bad+=Number(separate.calls.length!==2);
 const retry=mock(subject,[obj(repository('acme/widgets'),{'retry-after':'5'},429),obj(repository('acme/widgets'))],()=>NOW);
 try{await retry.client.repository(upstream.ref);bad++;}catch{}
 try{await retry.client.repository(upstream.ref);bad++;}catch{}
 bad+=Number(retry.calls.length!==1);
 // Overlapping primary and Retry-After deadlines use the later bound.
 for(const [resetHeader,retryHeader,early,late] of [['2005','1',NOW+1000,NOW+5000],['2001','5',NOW+1000,NOW+5000]]){
  let t=NOW;
  const overlap=mock(subject,[obj({}, {'x-ratelimit-remaining':'0','x-ratelimit-reset':resetHeader,'retry-after':retryHeader},429),obj(repository('acme/widgets'))],()=>t);
  try{await overlap.client.repository(upstream.ref);}catch{}
  t=early;try{await overlap.client.repository(upstream.ref);bad++;}catch{}
  bad+=Number(overlap.calls.length!==1);
  t=late;try{await overlap.client.repository(upstream.ref);}catch{bad++;}
  bad+=Number(overlap.calls.length!==2);
 }
 return bad;
}
assert.equal(await actualFailures(actual),0);
// Exhaustion can arrive at any step of the actual finite request chain.
// A final response with zero budget is still valid evidence; only a
// subsequent request is refused. Earlier observations prohibit continuation.
const defaultPayloads=()=>[repository('acme/widgets'),fork('forker/widgets'),comparison()];
const precisePayloads=()=>[repository('acme/widgets'),fork('forker/widgets'),{name:'main',commit:{sha:'a'.repeat(40)}},
 {sha:'c'.repeat(40)},pinnedFirst];
const nextPayloads=()=>[repository('acme/widgets'),fork('forker/widgets'),{...pinnedFirst,
 commits:Array.from({length:5},(_,i)=>({sha:i===4?'c'.repeat(40):(21+i).toString(16).padStart(40,'0'),commit:{message:'later'}}))}];
const stagePrior=await mock(actual,precisePayloads().map(x=>obj(x))).client.comparePrecise(upstream,target,choices);
let stageWorlds=0;
for(const [kind,payload] of [['default',defaultPayloads],['precise',precisePayloads],['next',nextPayloads]])
 for(const headers of [unknownZero,knownZero])for(let i=0;i<payload().length;i++){
  const data=payload(),m=mock(actual,data.map((x,n)=>obj(x,n===i?headers:{})));
  let stopped=false;
  try{
   if(kind==='default')await m.client.compare(upstream,target);
   else if(kind==='precise')await m.client.comparePrecise(upstream,target,choices);
   else await m.client.nextComparison(stagePrior);
  }catch(error){stopped=/rate limit/i.test(error.message);assert.equal(stopped,true,error.message);}
  assert.equal(stopped,i<data.length-1);
  assert.equal(m.calls.length,i+1);stageWorlds++;
 }
assert.equal(stageWorlds,22);
async function lateHoldFailures(subject){
 let bad=0,release1,release2,calls=0;
 const c=subject.createGitHubClient(()=>{calls++;return new Promise(resolve=>{
  if(calls===1)release1=resolve;else if(calls===2)release2=resolve;else resolve(obj(repository('acme/widgets')));
 })},{clock:()=>NOW,timeoutMs:1000});
 const a=c.repository(upstream.ref),b=c.repository(upstream.ref);
 release1(obj(repository('acme/widgets'),knownZero));await a;
 release2(obj(repository('acme/widgets'),{'x-ratelimit-remaining':'7'}));
 const late=await b;bad+=Number(late.rate.remaining!==0);
 try{await c.repository(upstream.ref);bad++;}catch{}
 bad+=Number(calls!==2);return bad;
}
assert.equal(await lateHoldFailures(actual),0);
// Independent literal delayed-body oracle: a prior hold may affect display,
// but raw zero always ends the already-running action after that hold expires.
async function rawZeroFailures(subject){
 let bad=0;
 for(const mode of ['default','precise','next','repository','forks'])for(const remaining of ['0','7']){
  let now=NOW, calls=0,sendA,sendB,body,reading;
  const started=new Promise(resolve=>{reading=resolve;});
  const prior=await mock(subject,precisePayloads().map(x=>obj(x))).client.comparePrecise(upstream,target,choices);
  const payload=mode==='forks'?[fork('forker/widgets')]:repository('acme/widgets');
  const c=subject.createGitHubClient(()=>{
   calls++;
   if(calls===1)return new Promise(resolve=>{sendA=resolve;});
   if(calls===2)return new Promise(resolve=>{sendB=resolve;});
   if(calls===3)return Promise.resolve(obj(repository('acme/widgets')));
   return Promise.resolve(obj(fork('forker/widgets')));
  },{clock:()=>now,timeoutMs:1000});
  const a=c.repository(upstream.ref).catch(()=>null);
  const b=(mode==='default'?c.compare(upstream,target):mode==='precise'?c.comparePrecise(upstream,target,choices):mode==='next'?c.nextComparison(prior):mode==='forks'?c.forks(upstream,1):c.repository(upstream.ref)).then(value=>({value}),error=>({error}));
  sendA(obj({}, {'retry-after':'1','x-ratelimit-remaining':'7'},429));await a;
  sendB(new Response(new ReadableStream({start(controller){body=controller;},pull(){reading();return new Promise(()=>{});}}),{headers:{'x-ratelimit-remaining':remaining}}));
  await started;await new Promise(resolve=>setImmediate(resolve));
  now=NOW+1001;body.enqueue(new TextEncoder().encode(JSON.stringify(payload)));body.close();
  const result=await b;
  if(mode==='repository'||mode==='forks'){
   bad+=Number(result.value?.chainStopped!==(remaining==='0')||result.value?.rate.remaining!==7||calls!==2);
  }else if(remaining==='0'){
   bad+=Number(!/rate limit/i.test(result.error?.message||'')||calls!==2);
  }else bad+=Number(calls<=2);
  const before=calls;await c.repository(upstream.ref).catch(()=>null);bad+=Number(calls!==before+1);
 }
 return bad;
}
assert.equal(await rawZeroFailures(actual),0);

async function deadlineFailures(subject){
 let release,calls=0;
 const c=subject.createGitHubClient(()=>{calls++;if(calls>1)return Promise.resolve(obj(repository('acme/widgets')));return new Promise(resolve=>{release=resolve;});},{clock:()=>NOW,timeoutMs:10});
 const pending=c.repository(upstream.ref).then(()=> 'admitted',e=>e.message.includes('timed out')?'timeout':'other');
 const raced=await Promise.race([pending,new Promise(resolve=>setTimeout(()=>resolve('held'),80))]);
 release(obj(repository('acme/widgets'),knownZero));await pending;
 let bad=Number(raced!=='timeout'||calls!==1);
 try{await c.repository(upstream.ref);}catch{bad++;}
 return bad+Number(calls!==2);
}
assert.equal(await deadlineFailures(actual),0);
async function cancelFailures(subject){
 let release,calls=0;
 const c=subject.createGitHubClient(()=>{calls++;if(calls>1)return Promise.resolve(obj(repository('acme/widgets')));
  return new Promise(resolve=>{release=resolve;});},{clock:()=>NOW,timeoutMs:1000});
 const controller=new AbortController();
 const pending=c.repository(upstream.ref,controller.signal).then(()=> 'admitted',e=>e.name==='AbortError'?'canceled':'other');
 controller.abort();
 const raced=await Promise.race([pending,new Promise(resolve=>setTimeout(()=>resolve('held'),80))]);
 release(obj(repository('acme/widgets'),knownZero));await pending;
 let bad=Number(raced!=='canceled'||calls!==1);
 try{await c.repository(upstream.ref);}catch{bad++;}
 return bad+Number(calls!==2);
}
assert.equal(await cancelFailures(actual),0);
// A body read that ignores fetch cancellation still cannot hold the button
// or admit late bytes past the same request deadline.
const bodyClient=actual.createGitHubClient(async()=>new Response(new ReadableStream({start(){},cancel(){}})),{timeoutMs:10});
const keepAlive=setTimeout(()=>{},60);
await assert.rejects(bodyClient.repository(upstream.ref),/timed out/);clearTimeout(keepAlive);
async function stalledCancelFailures(subject){
 let releaseCancel;
 const c=subject.createGitHubClient(async()=>new Response(new ReadableStream({
  start(controller){controller.enqueue(new Uint8Array([255]));},
  cancel(){return new Promise(resolve=>{releaseCancel=resolve;});}
 })),{timeoutMs:1000});
 const pending=c.repository(upstream.ref).then(()=> 'admit',e=>/invalid JSON/.test(e.message)?'invalid':'other');
 const raced=await Promise.race([pending,new Promise(resolve=>setTimeout(()=>resolve('held'),80))]);
 releaseCancel?.();await pending;
 return Number(raced!=='invalid');
}
assert.equal(await stalledCancelFailures(actual),0);
const source=await readFile(new URL('../src/github.mjs',import.meta.url),'utf8');
for(const [before,after,check] of [
 ["if((validTime(rate.retryAt)&&rate.retryAt<=now)||(resetAt!==null&&resetAt<=now))return 'expired';","",decisionFailures],
 ["if(validTime(rate.retryAt)&&rate.retryAt>now)return 'wait';","",decisionFailures],
 ["if(rate.remaining===0&&resetAt!==null&&resetAt>now)return 'wait';","",decisionFailures],
 ["value === null || !/^\\d+$/.test(value)","value === null",headerFailures],
 ["if(action.rate?.remaining===0)","if(false)",actualFailures],
 ["if(hold&&rateDecision(hold,clock())==='wait')","if(false)",actualFailures],
 ["return hold||rate;","return rate;",lateHoldFailures],
 ["action.rate=rawRate;","action.rate=observe(rawRate);",rawZeroFailures],
 ["chainStopped:rawRate.remaining===0","chainStopped:false",rawZeroFailures],
 ["const deadline=AbortSignal.timeout(timeoutMs);","const deadline=new AbortController().signal;",deadlineFailures],
 ["signal.addEventListener('abort',canceled,{once:true});","",cancelFailures],
 ["    void reader.cancel().catch(()=>{});\n    if (error instanceof","    await reader.cancel().catch(()=>{});\n    if (error instanceof",stalledCancelFailures]
]){
 assert.equal(source.split(before).length,2,before);
 const mutated=source.replace(before,after).replace("'./core.mjs'",JSON.stringify(new URL('../src/core.mjs',import.meta.url).href));
 const subject=await import('data:text/javascript;base64,'+Buffer.from(mutated).toString('base64'));
 assert.ok(await check(subject)>0,'undetected '+before);
}
console.log('PASS 13 rate state, 9 header worlds, 22 chain stage worlds plus 6 actual chain stops, explicit reset/Retry-After, late hold, explicit cancel and fetch/body deadline controls, 10 delayed-body overlap worlds, 12/12 source mutants.');

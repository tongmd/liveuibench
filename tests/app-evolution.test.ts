import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createServer} from 'node:http';
import {mockTransport} from '../scripts/liveuibench/mock-runtime.js';
import {createHash} from 'node:crypto';
import {parseArgs, resolveFixturePath, runBenchmark, selectCases} from '../scripts/liveuibench/run.js';
import {checkAssertion, isEchoString} from '../scripts/liveuibench/scorer.js';
import {isTransientApiFailure, parseParallelArgs, runParallel} from '../scripts/liveuibench/parallel.js';

await fs.mkdir('artifacts', {recursive:true});
const tmp = await fs.mkdtemp(path.resolve('artifacts/evolution-test-'));
test.after(() => fs.rm(tmp, {recursive:true, force:true}));
const read = async (file:string) => JSON.parse(await fs.readFile(file, 'utf8'));
const source = await fs.readFile('benchmarks/liveuibench.json', 'utf8');
const dataset = JSON.parse(source);
const smoke = (await read('benchmarks/smoke.json')).cases[0];
const options = parseArgs(['--mock','--split','all','--offset','500','--limit','300']);

test('two in-place patches preserve identity, saved data, previous permissions and version evidence', async () => {
  const [open, submit, revise, reopen] = smoke.episodes;
  function patch(round:number, userMessage:string, value:string|string[], title:string) {
    return {id:'patch-'+round,kind:'evolve',userMessage,assertions:[
      {type:'app_evolved',value:round},{type:'service_integrated',value},{type:'state_persists',value:title},
    ]};
  }
  const episodes = [open,submit,patch(1,'Add an editor to simple_note','simple_note','Weekend plan'),revise,
    patch(2,'Merge Spotify playlists into this notebook',['simple_note','spotify'],'Weekend plan updated'),reopen];
  const cases = path.join(tmp,'mock.json'), out = path.join(tmp,'mock');
  await fs.writeFile(cases,JSON.stringify([{...smoke,episodes}]));
  const report = await runBenchmark(parseArgs(['--mock','--cases',cases,'--out',out]));
  assert.equal(report.status,'passed');
  const group = report.results[0].groups[0];
  const dir = path.join(out,smoke.id,'group-1');
  const generated = await read(path.join(dir,'generation.json'));
  assert.equal(generated.appPackage.manifest.version,'0.1.0');
  for (const [i,note] of ['Weekend plan','Weekend plan updated'].entries()) {
    const response = group.episodes[2+2*i].response;
    assert.equal(response.type,'app_patched');
    assert.equal(response.appPackage.manifest.appId,generated.appPackage.manifest.appId);
    assert.equal(response.appPackage.manifest.version,'0.1.'+(i+1));
    assert.equal(response.appData.notes[0].title,note);
    assert.equal(response.runtimeState.entities[0].title,note);
    assert.deepEqual(response,(await read(path.join(dir,`episode-${3+2*i}.json`))).response);
  }
  const patchResult = group.episodes[2].response;
  const pkg = structuredClone(patchResult.appPackage);
  const ctx = {patchResult,pkg,initialAppId:group.appId};
  const evolved = {type:'app_evolved',value:1};
  for (const invalid of [{patchResult:{}},{initialAppId:'replacement'},{pkg:{manifest:pkg.manifest}}]) {
    assert.equal(checkAssertion(evolved,{...ctx,...invalid}).passed,false);
  }
  for (const version of ['0.1.0','0.1','0.1.','0.1.NaN','0.1.2x']) {
    pkg.manifest.version=version;
    assert.equal(checkAssertion(evolved,ctx).passed,false);
  }
  pkg.manifest.permissions=['tool.appworld.spotify.search_songs'];
  pkg.actions.actions.another={permissions:['TOOL.APPWORLD.Gmail.send_email','tool.appworld.spotify_extra.read']};
  assert.ok(checkAssertion({type:'service_integrated',value:[' GMAIL ','simple_note']},ctx).passed);
  assert.match(checkAssertion({type:'service_integrated',value:['spotify','venmo']},ctx).message!,/spotify, venmo/);
});

test('wire requests use only the current requirement, reject replacement and follow updated routes', async t => {
  const runtime=mockTransport();
  const calls:any[]=[];
  const server=createServer(async (req,res)=>{
    let raw='';
    for await(const chunk of req)raw+=chunk;
    const body=raw?JSON.parse(raw):undefined;
    calls.push({url:req.url,body});
    const value=await runtime.request(req.url!,body);
    if(req.url==='/agent/patch-app'){
      const pkg=value.appPackage;
      if(body.prompt==='Add playlist support'){
        pkg.actions.actions={new_route:pkg.actions.actions.agent_turn_1};
        pkg.ui.meta.agentWorkflow[0].actionRoutes[0].actionId='actions.new_route';
      }else pkg.manifest.appId='different-app';
    }
    res.writeHead(200,{'content-type':'application/json'});
    res.end(JSON.stringify(value));
  });
  await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>new Promise<void>(resolve=>server.close(()=>resolve())));
  const cases=path.join(tmp,'wire.json');
  const patch=(id:string,userMessage:string)=>({id,userMessage,kind:'evolve',assertions:[{type:'app_evolved',value:1}]});
  await fs.writeFile(cases,JSON.stringify([{...smoke,episodes:[smoke.episodes[0],
    patch('first','Add playlist support'),smoke.episodes[1],patch('second','Add a new service')]}]));
  const report=await runBenchmark(parseArgs(['--model','offline-fixture','--world-mode','prepared','--evaluator','behavior','--skip-agent-evaluator',
    '--api-base','http://127.0.0.1:'+(server.address() as any).port,'--cases',cases,'--out',path.join(tmp,'wire')]));
  const episodes=report.results[0].groups[0].episodes;
  assert.deepEqual(calls.map(c=>c.url),['/agent/run','/agent/patch-app','/agent/action','/agent/patch-app']);
  assert.deepEqual(calls[1].body,{appId:'mock-notebook',prompt:'Add playlist support',harness:'native',llm:{model:'offline-fixture'}});
  assert.equal(calls[2].body.actionId,'new_route');
  assert.deepEqual(episodes.map((e:any)=>e.passed),[true,true,true,false]);
  assert.match(episodes.at(-1).error,/same appId/);
});

test('fixture references accept seed IDs, retain boolean semantics and reject unsafe paths', () => {
  for (const ref of ['seed-1.v2',true,false]) {
    const item={...smoke,fixturesRef:ref};
    assert.deepEqual(resolveFixturePath(tmp,item), {
      fixturePath:path.join(tmp,'benchmarks/fixtures',(typeof ref==='string'?ref:smoke.id)+'.json'),
      hasExplicitRef:Boolean(ref),
    });
  }
  for (const fixturesRef of ['','../other','/absolute','a/b','a'.repeat(161)]) {
    assert.throws(()=>resolveFixturePath(tmp,{...smoke,fixturesRef}),/fixture/);
  }
});

test('offset selects the evolution slice after filtering and preserves legacy selection', () => {
  assert.deepEqual(selectCases(dataset,options),dataset.cases.slice(500));
  assert.equal(selectCases(dataset,{split:'all',limit:1})[0].id,dataset.cases[0].id);
  assert.equal(parseArgs(['--mock']).offset,0);
  assert.throws(()=>selectCases(dataset,{...options,offset:800}),/after offset/);
  for (const value of ['-1','0.5','NaN','9007199254740992']) assert.throws(()=>parseArgs(['--mock','--offset',value]),/offset/);
});

test('published bytes, track membership, seed episodes, service coverage and prompt budget', () => {
  const end = [...source.matchAll(/^    }(?=,?$)/gm)][499];
  const prior = source.slice(0,end.index!+end[0].length).replace('"caseCount": 800','"caseCount": 500')+'\n  ]\n}\n';
  assert.equal(createHash('sha256').update(prior).digest('hex'),'26fc400c176c7eb02ff43c0f5d0b60cc091b1f3f34f499dd7aae624d82f00c16');
  const all = dataset.cases;
  assert.equal(all.length,800);
  assert.equal(new Set(all.map((c:any)=>c.id)).size,800);
  const seeds = new Map<string,any>(all.slice(0,319).map((c:any)=>[c.id,c]));
  const seen = new Set(), domains = new Set(), logTitles = new Set();
  const counts:Record<string,number>={};
  let verifiedSingleFollowups = 0;
  for (const [index,c] of all.slice(500).entries()) {
    const seed=seeds.get(c.context.sourceCaseId);
    assert.ok(seed);
    assert.ok(!seen.has(seed.id));
    seen.add(seed.id);
    const single=index<180, companion=!single&&seed.caseType==='single_app';
    const track=single?'single_app_evolution':'cross_app_merge';
    assert.equal(c.context.evolutionTrack,track);
    assert.equal(c.context.evolutionRounds,2);
    assert.equal(c.split,seed.split);
    assert.equal(c.fixturesRef,seed.fixturesRef?seed.id:false);
    assert.deepEqual(c.apps,companion?[...seed.apps,'simple_note']:seed.apps);
    assert.equal(c.intentions.length,1);
    assert.equal(c.episodeGroups,undefined);
    const eps=c.episodes;
    assert.equal(c.intentions[0].horizonTurns,eps.length);
    assert.equal(new Set(eps.map((e:any)=>e.id)).size,eps.length);
    const patches=eps.filter((e:any)=>e.kind==='evolve');
    assert.equal(patches.length,2);
    const prompt=c.intentions[0].intention;
    assert.ok(prompt.length>=150 && prompt.length<=(single?250:240));
    const cumulative=prompt.length+patches.reduce((n:number,e:any)=>n+1+e.userMessage.length,0);
    assert.ok(cumulative<=1000,c.id);
    for (const [i,e] of patches.entries()) {
      assert.ok(e.userMessage.length>=140 && e.userMessage.length<=(i?210:220));
      assert.deepEqual(e.assertions[0],{type:'app_evolved',value:i+1});
      assert.equal(e.assertions[1].type,'service_integrated');
      if(single || i===1) assert.deepEqual(e.assertions[1].value,single&&seed.apps.length===1?seed.apps[0]:c.apps);
    }
    const [a,b]=seed.episodeGroups?.map((g:any)=>g.episodes)??[seed.episodes,seed.episodes];
    const find=(group:any[],kind:string)=>group.find(e=>e.kind===kind);
    const same=(actual:any,original:any)=>{
      assert.equal(actual.userMessage,original.userMessage);
      assert.deepEqual(actual.assertions,original.assertions);
    };
    counts[seed.caseType]=(counts[seed.caseType]??0)+1;
    same(eps[1],find(a,'submit'));
    if(!seed.episodeGroups){
      for(const check of eps[1].assertions){
        const svc=check.type==='appworld_db_changed'?check.value:check.type==='appworld_api_called'&&check.value.includes('.')?check.value.split('.')[0]:null;
        if(svc)assert.ok(prompt.split(' app where')[0].includes(svc),c.id);
      }
      if(seed.caseType==='multi_tool'||single&&seed.apps.length>1){
        const initial=seed.apps.filter((s:string)=>prompt.split(' app where')[0].includes(s));
        for(const svc of patches[0].assertions[1].value)assert.ok(patches[0].userMessage.includes(svc),c.id);
        assert.equal(patches[0].userMessage.startsWith('Merge '),initial.length<seed.apps.length,c.id);
      }
    }
    same(eps.at(-1),find(b,'reopen')??find(a,'reopen'));
    if (seed.episodeGroups) {
      same(eps[2],find(a,'revise'));
      same(eps[4],find(b,'submit'));
      assert.equal(eps[4].id,c.id+'__merged_submit');
    } else {
      assert.deepEqual(eps.map((e:any)=>e.kind),['open','submit','evolve','revise','evolve','followup','reopen']);
      same(eps[3],find(a,'revise'));
      if(seed.caseType==='multi_tool')for(const ep of [eps[1],eps[3]])for(const check of ep.assertions){
        const svc=check.type==='appworld_db_changed'?check.value:check.type==='appworld_api_called'&&check.value.includes('.')?check.value.split('.')[0]:null;
        if(svc)assert.ok(patches[0].assertions[1].value.includes(svc),c.id);
      }
    }
    const follow=find(b,'followup')??(seed.episodeGroups&&find(b,'revise'));
    const last=eps.at(-2);
    if(follow){
      same(last,follow);
      if(single)verifiedSingleFollowups++;
    }else if(companion){
      domains.add(seed.apps[0]);
      const title=last.assertions.at(-1).value;
      assert.ok(last.userMessage.includes(title));
      logTitles.add(title);
    }else{
      const anchor=last.assertions[1].value;
      assert.ok(eps.at(-1).assertions.flatMap((x:any)=>x.value).includes(anchor));
      assert.ok(!isEchoString(anchor,[last.userMessage]));
      assert.ok(!last.userMessage.includes(anchor.slice(0,20)));
    }
  }
  assert.deepEqual(counts,{single_app:186,multi_tool:97,shared_world:17});
  assert.equal(verifiedSingleFollowups,11);
  assert.equal(domains.size,6);
  assert.equal(logTitles.size,6);
});

test('only transport and provider failures are retryable, including nested evidence', () => {
  for (const error of ['HTTP 408','HTTP 529','HTTP 500: orchestrator model request timed out after 60000ms','HTTP 429','HTTP 500','HTTP 502','HTTP 503','HTTP 504','transient 501','failed 529: busy','ETIMEDOUT','ECONNRESET','ECONNREFUSED','EAI_AGAIN','ENOTFOUND','fetch failed','socket hang up','timed out after 300ms','HTTP request deadline exceeded','Job abc timed out','rate-limit']) {
    assert.ok(isTransientApiFailure({status:'failed',error}),error);
    assert.ok(isTransientApiFailure({groups:[{error}]}));
    assert.ok(isTransientApiFailure({groups:[{episodes:[{error}]}]}));
    assert.ok(isTransientApiFailure({groups:[{episodes:[{assertions:[{passed:false,message:error}]}]}]}));
    assert.ok(!isTransientApiFailure({status:'passed',error}));
    assert.ok(!isTransientApiFailure({groups:[{episodes:[{assertions:[{passed:true,message:error}]}]}]}));
  }
  assert.equal(isTransientApiFailure(null),false);
  for (const error of ['HTTP 500: Bad escaped character in JSON at position 10','HTTP 500: agent agents.app exceeded handoff limits','/agent/run: HTTP 500: orchestrator output missing route for agent_turn_1','HTTP 500: orchestrator output must include exactly 3 routes','/agent/action: HTTP 500: native result review rejected: empty playlist','/agent/action: HTTP 500: agent agents.action rejected: ambiguous request','/agent/action: HTTP 502: grounded action did not pass verification: missing entity','/agent/run: HTTP 502: Preview Designer Agent failed to produce a valid preview after 3 attempt(s)','HTTP 500: orchestrator model did not return JSON','orchestrator model did not return JSON','patch failed validation','Generation did not return an app_created package','visible result missing grounded entity','appworld api create_note not called','HTTP 400','HTTP 422']) {
    assert.equal(isTransientApiFailure({status:'failed',groups:[{episodes:[{error}]}]}),false,error);
  }
});

test('parallel resume retains completed reports and retries transient and interrupted workers in isolation',async t=>{
  const out=path.join(tmp,'parallel'), cases=path.join(tmp,'selection.json');
  for(const dir of ['api_docs','base_dbs'])await fs.mkdir(path.join(tmp,'data',dir),{recursive:true});
  // Quarantine fresh runs so real worker startup exercises selection but cannot call a provider.
  const items=['outside','success','validation','outage','crash'].map(id=>({...smoke,id,quarantined:true}));
  await fs.writeFile(cases,JSON.stringify(items));
  const args=['--cases',cases,'--out',out,'--model','offline','--offset','1','--limit','4','--workers','2','--appworld-root',tmp,'--appworld-bin',process.execPath];
  const saved:any[]=[{id:'success',status:'passed',groups:[]},{id:'validation',status:'failed',error:'HTTP 422',groups:[]},{id:'outage',status:'failed',error:'HTTP 502',groups:[]}];
  for(const item of items.slice(1)){
    const dir=path.join(out,'cases',item.id);
    await fs.mkdir(dir,{recursive:true});
    const prior=saved.find(c=>c.id===item.id);
    await fs.writeFile(path.join(dir,'report.json'), !prior?'{':JSON.stringify(item.id==='validation'?{results:[prior],comparable:false}:prior));
  }
  await fs.mkdir(path.join(out,'workers','outage','world','data'),{recursive:true});
  const config=parseParallelArgs(args);
  assert.equal(config.resume,false);
  await assert.rejects(runParallel(config),/EEXIST/);
  const previous=process.env.LIVEUIBENCH_PRESERVE_CASE_FILES;
  t.after(()=>{
    if(previous===undefined)delete process.env.LIVEUIBENCH_PRESERVE_CASE_FILES;
    else process.env.LIVEUIBENCH_PRESERVE_CASE_FILES=previous;
  });
  process.env.LIVEUIBENCH_PRESERVE_CASE_FILES='1';
  const report=await runParallel(parseParallelArgs([...args,'--resume']));
  const evidence=path.join(out,'retry-evidence');
  const attempts=await fs.readdir(evidence);
  assert.equal(attempts.length,2);
  assert.equal(await fs.readFile(path.join(evidence,attempts.find(f=>f.startsWith('crash-'))!,'report.json'),'utf8'),'{');
  assert.deepEqual(await read(path.join(evidence,attempts.find(f=>f.startsWith('outage-'))!,'report.json')),saved[2]);
  assert.equal(report.resumedCompletedCases,2);
  assert.equal(report.retriedApiFailureCases,2);
  assert.equal(report.failedApiAttempts,2);
  for(const {worker} of report.results.slice(2)){
    const remaining=await fs.readdir(worker.storage);
    for(const f of ['worker.json','worker.log','runtime.log'])assert.ok(remaining.includes(f));
    for(const f of ['world','snapshots','apps','evaluations','runtime.db','runtime.db-shm','runtime.db-wal'])assert.ok(!remaining.includes(f));
  }
  assert.equal(report.comparable,false);
  assert.deepEqual(report.results.slice(0,2),saved.slice(0,2));
  assert.deepEqual(report.results.map((r:any)=>r.status),['passed','failed','skipped','skipped']);
  const archived=path.join(out,'failed-api-attempts');
  const files=await fs.readdir(archived);
  assert.equal(files.length,2);
  assert.deepEqual(await read(path.join(archived,files.find(f=>f.startsWith('outage-'))!)),saved[2]);
  const partial=await read(path.join(out,'report.partial.json'));
  assert.deepEqual(partial.metrics,report.metrics);
  assert.deepEqual(partial.results.map((r:any)=>r.id),items.slice(1).map(c=>c.id));
  assert.equal(new Set(report.results.slice(2).map((r:any)=>r.worker.storage)).size,2);
});

test('concurrent resume keeps every score and links worker evidence without duplicating large responses',async()=>{
  const out=path.join(tmp,'concurrent'), cases=path.join(tmp,'many.json');
  const items=Array.from({length:24},(_,i)=>({...smoke,id:'cached-'+i}));
  for(const dir of ['api_docs','base_dbs'])await fs.mkdir(path.join(tmp,'data',dir),{recursive:true});
  await fs.writeFile(cases,JSON.stringify(items));
  await Promise.all(items.map(async({id})=>{
    const dir=path.join(out,'cases',id);
    await fs.mkdir(path.join(dir,id,'group-1'),{recursive:true});
    const episode={id:'patch',kind:'evolve',passed:true,assertions:[{type:'app_evolved',value:1,passed:true}],response:{id,payload:'x'.repeat(50000)}};
    const worker={configuration:{isolationEvidence:{runId:id}},results:[{id,status:'passed',groups:[{episodes:[episode]}]}]};
    await fs.writeFile(path.join(dir,id,'group-1','episode-1.json'),JSON.stringify(episode));
    await fs.writeFile(path.join(dir,'report.json'),JSON.stringify(worker));
  }));
  const report=await runParallel(parseParallelArgs(['--resume','--cases',cases,'--out',out,'--model','offline','--limit','24','--workers','8','--appworld-root',tmp,'--appworld-bin',process.execPath]));
  assert.equal(report.resumedCompletedCases,items.length);
  assert.equal(report.metrics.passedAssertions,items.length);
  assert.equal(report.metrics.passedCases,items.length);
  const partial=await read(path.join(out,'report.partial.json'));
  assert.deepEqual(partial.results.map((r:any)=>r.id),items.map(c=>c.id));
  for(const r of partial.results){
    const episode=r.groups[0].episodes[0];
    assert.equal(episode.response,undefined);
    assert.equal((await read(path.join(out,episode.episodeFile))).response.id,r.id);
  }
  await assert.rejects(fs.access(path.join(out,'workers')),/ENOENT/);
});

test('a completed managed worker interrupted before compaction resumes without re-executing',async()=>{
  const out=path.join(tmp,'compact'), cases=path.join(tmp,'compact.json');
  const id=smoke.id, child=path.join(out,'cases',id), dir=path.join(child,id,'group-1');
  await fs.mkdir(dir,{recursive:true});
  await fs.writeFile(cases,JSON.stringify([smoke]));
  const payload='x'.repeat(2_000_000);
  const appPackage={manifest:{appId:'notes',version:'0.1.0'},ui:payload,frontend:payload};
  const execution={model:'offline',harness:'native'};
  const assertions=[{type:'appworld_api_called',value:'create_note',passed:true}];
  const changes=[{appName:'simple_note',delta:1}];
  const group={appId:'notes',execution,passed:true,episodes:[
    {id:'open',kind:'open',passed:true,assertions:[{type:'input_available',passed:true}]},
    {id:'action',kind:'submit',passed:true,assertions,response:{
      appPackage,trace:[{agent:'orchestrator',status:'ok',output:payload}],toolDbChanges:changes,
      toolResults:{'appworld.simple_note.create_note#1':{result:payload}}}},
  ]};
  const config={evaluator:'behavior',nativeInteraction:'legacy',isolationEvidence:{runId:'existing'}};
  const result={id,split:'dev',elapsedMs:100,status:'passed',groups:[group]};
  await fs.writeFile(path.join(child,'report.json'),JSON.stringify({configuration:config,results:[result]}));
  await fs.writeFile(path.join(dir,'generation.json'),JSON.stringify({execution,appPackage}));
  const intermediate=[path.join(child,'report.partial.json'),path.join(child,id,'http-0001.json')];
  for(const f of intermediate)await fs.writeFile(f,payload);
  for(const d of ['api_docs','base_dbs'])await fs.mkdir(path.join(tmp,'data',d),{recursive:true});
  const args=['--resume','--cases',cases,'--out',out,'--model','offline','--evaluator','behavior','--appworld-root',tmp,'--appworld-bin',process.execPath];
  const report=await runParallel(parseParallelArgs(args));
  assert.equal(report.resumedCompletedCases,1);
  assert.equal(report.results[0].elapsedMs,100);
  const persisted=await read(path.join(out,'report.json'));
  const [open,action]=persisted.results[0].groups[0].episodes;
  assert.equal(open.appVersion,'0.1.0');
  assert.deepEqual(action.calledApis,['simple_note.create_note']);
  assert.deepEqual(action.toolDbChanges,changes);
  assert.deepEqual(action.assertions,assertions);
  assert.deepEqual(action,await read(path.join(dir,'episode-2.json')));
  assert.deepEqual((await read(path.join(dir,'generation.json'))).execution,execution);
  assert.deepEqual((await read(path.join(child,id,'report.json'))).groups[0],await read(path.join(dir,'report.json')));
  for(const f of intermediate)await assert.rejects(fs.access(f),/ENOENT/);
  const files=await fs.readdir(child,{recursive:true,withFileTypes:true});
  let size=0;
  for(const f of files)if(f.isFile())size+=(await fs.stat(path.join(f.parentPath,f.name))).size;
  assert.ok(size<100000);
  assert.deepEqual((await runParallel(parseParallelArgs(args))).results,persisted.results);
});

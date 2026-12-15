import fs from 'node:fs/promises';
import path from 'node:path';
import net from 'node:net';
import {spawn} from 'node:child_process';
import {createHash,randomInt,randomUUID} from 'node:crypto';
import {constants,createReadStream} from 'node:fs';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {parseArgs,selectCases,metrics,summaryPath,type Options} from './run.js';
const root=fileURLToPath(new URL('../../',import.meta.url));
export async function mapPool<T,R>(items:T[],width:number,fn:(item:T,index:number)=>Promise<R>):Promise<R[]> {
 if(!Number.isInteger(width)||width<1||width>32)throw Error('workers must be 1..32');
 const results:R[]=new Array(items.length);let cursor=0;
 await Promise.all(Array.from({length:Math.min(width,items.length)},async()=>{while(cursor<items.length){const index=cursor++;results[index]=await fn(items[index],index);}}));
 return results;
}
export function parseParallelArgs(argv:string[]){
 const ordinary:string[]=[];const extra:Record<string,string>={};
 for(let i=0;i<argv.length;i++){
  if(argv[i]==='--resume'){
   if(extra['--resume'])throw Error('Duplicate --resume');
   extra['--resume']='true';
  }else if(['--workers','--appworld-bin','--appworld-root'].includes(argv[i])){
   const key=argv[i];if(extra[key])throw Error('Duplicate '+key);const value=argv[++i];if(!value||value.startsWith('--'))throw Error('Missing '+key);extra[key]=value;
  }else ordinary.push(argv[i]);
 }
 if(ordinary.some(x=>['--prepare-hook','--world-mode','--api-base','--mock'].includes(x)))throw Error('Managed parallel evaluation owns runtime/world preparation; external api-base, prepare-hook, world-mode, and mock are not allowed');
 const options=parseArgs([...ordinary,'--prepare-hook',path.join(root,'scripts/liveuibench/prepare-appworld.mjs')]);
 const workers=Number(extra['--workers']||2);
 if(!Number.isInteger(workers)||workers<1||workers>32)throw Error('workers must be 1..32');
 if(options.harness!=='native')throw Error('Managed parallel evaluation currently supports native; DSH requires its own isolated backend and has no AppWorld assertion adapter');
 if(!extra['--appworld-bin']||!extra['--appworld-root'])throw Error('--appworld-bin and --appworld-root are required');
 if(process.env.LIVEUIBENCH_AUTHORIZATION)throw Error('Managed local workers must not inherit an authenticated gateway account');
 return {options,workers,resume:Boolean(extra['--resume']),appworldBin:path.resolve(extra['--appworld-bin']),appworldRoot:path.resolve(extra['--appworld-root'])};
}
export function isTransientApiFailure(caseReport:any):boolean{
 if(!caseReport||caseReport.status==='passed')return false;
 const messages=[caseReport.error];
 for(const group of caseReport.groups??[]){
  messages.push(group.error);
  for(const episode of group.episodes??[]){
   messages.push(episode.error);
   for(const assertion of episode.assertions??[])if(!assertion.passed)messages.push(assertion.message);
  }
 }
 // The pinned runtime wraps some deterministic model failures in HTTP 500/502.
 // Do not let the outer status turn a completed capability failure into a retry.
 const modelWrapper=/HTTP 50[02]:\s*(?=(?:UI|Preview|Icon) Designer Agent failed to produce a valid|Router Agent (?:returned invalid intent|chose .* with unknown targetAppId)|agent agents\.[\w.-]+ rejected:|native result review rejected:|orchestrator model did not return JSON|(?:patch|emitted package) failed validation|grounded action did not pass verification|this turn has no verified API evidence)/i;
 const errors=messages.filter(Boolean).map(m=>String(m).replace(modelWrapper,'')).join('\n');
 return /(?:\bHTTP (?:408|429|500|502|503|504)\b|\btransient (?:429|5\d\d)\b|\bfailed (?:429|5\d\d):|ETIMEDOUT|ECONNRESET|ECONNREFUSED|EAI_AGAIN|ENOTFOUND|fetch failed|socket hang up|timed out after \d+ms|HTTP request deadline exceeded|Job [^\s]+ timed out|rate[ _-]?limit)/i.test(errors);
}

// Workers write a one-case benchmark envelope. Also accept a bare case report.
async function resumeCase(out:string,id:string,childOut:string){
 let raw:string|undefined, saved:any;
 try{
  const stat=await fs.lstat(childOut);
  if(!stat.isDirectory())throw Error('Expected case directory for '+id);
 }catch(e:any){if(e.code==='ENOENT')return;throw e;}
 try{
  raw=await fs.readFile(path.join(childOut,'report.json'),'utf8');
  saved=JSON.parse(raw);
 }catch(e:any){if(e.code!=='ENOENT'&&!(e instanceof SyntaxError))throw e;}
 const existing=saved?.id===undefined&&saved?.results?.length===1?saved.results[0]:saved;
 if(existing?.id===id&&(existing.status==='passed'||(existing.status==='failed'&&!isTransientApiFailure(existing)))){
  return {result:existing,comparable:saved.comparable,worker:saved.configuration?.isolationEvidence};
 }
 if(raw!==undefined){
  const archive=path.join(out,'failed-api-attempts');
  await fs.mkdir(archive,{recursive:true});
  await fs.writeFile(path.join(archive,`${id}-${Date.now()}.json`),raw,{flag:'wx'});
 }
 await fs.rm(childOut,{recursive:true,force:true});
 return {retried:true};
}
// A single native response can exceed a megabyte. Embedding every response
// in each 300-case checkpoint can exceed the JS string limit. Keep complete
// evidence in the worker report and link it from the aggregate scorecard.
function workerResult(result:any,worker:any){
 const report=path.join('cases',result.id,'report.json');
 const groups=(result.groups??[]).map((group:any,gi:number)=>({
  ...group,episodes:(group.episodes??[]).map((episode:any,ei:number)=>{
   if(episode.response===undefined)return episode;
   const {response,...score}=episode;
   const episodeFile=path.join('cases',result.id,result.id,`group-${gi+1}`,`episode-${ei+1}.json`);
   return {...score,episodeFile};
  }),
 }));
 return {...result,groups,worker,report};
}
const ports=new Set<number>();
async function freePort(){
 // AppWorld takes several seconds to bind. Avoid the OS ephemeral range:
 // outbound readiness probes can occupy a port returned by listen(0).
 for(let attempt=0;attempt<100;attempt++){
  const port=randomInt(10000,30000);
  if(ports.has(port))continue;
  ports.add(port);
  try{
   await new Promise<void>((resolve,reject)=>{
    const server=net.createServer();
    server.once('error',reject);
    server.listen(port,'127.0.0.1',()=>server.close(e=>e?reject(e):resolve()));
   });
   return port;
  }catch(e:any){if(e.code!=='EADDRINUSE')throw e;}
 }
 throw Error('No available worker port');
}
async function writeJson(file:string,value:any){const tmp=file+'.tmp';await fs.writeFile(tmp,JSON.stringify(value,null,2)+'\n');await fs.rename(tmp,file);}
async function treeIdentity(directory:string){
 const entries:{path:string;sha256:string;bytes:number}[]=[];
 async function visit(current:string){for(const entry of (await fs.readdir(current,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){
  const file=path.join(current,entry.name);if(entry.isDirectory())await visit(file);
  else if(entry.isFile()){const hash=createHash('sha256');for await(const chunk of createReadStream(file))hash.update(chunk);entries.push({path:path.relative(directory,file),sha256:hash.digest('hex'),bytes:(await fs.stat(file)).size});}
  else throw Error('Simulator/build input tree must contain regular files and directories');
 }}
 await visit(directory);return {sha256:createHash('sha256').update(JSON.stringify(entries)).digest('hex'),files:entries.length,bytes:entries.reduce((n,e)=>n+e.bytes,0),entries};
}
export async function runParallel(config:ReturnType<typeof parseParallelArgs>){
 const {options:o,workers,appworldBin,appworldRoot,resume}=config;
 await fs.access(appworldBin);await fs.access(path.join(root,'liveuiagent/dist-server/server/index.js'));
 const source=await fs.readFile(o.cases,'utf8');const cases=selectCases(JSON.parse(source),o);
 for(const dir of ['base_dbs','api_docs'])await fs.access(path.join(appworldRoot,'data',dir));
 await fs.mkdir(path.dirname(o.out),{recursive:true});
 if(resume)await fs.mkdir(o.out,{recursive:true});else await fs.mkdir(o.out);
 const report:any={benchmark:'LiveUIBench',mode:'live',protocol:'managed-isolated-v1',harness:o.harness,model:o.model,workers,plannedCases:cases.length,resumedCompletedCases:0,retriedApiFailureCases:0,
  datasetSha256:createHash('sha256').update(source).digest('hex'),startedAt:new Date().toISOString(),status:'running',comparable:!o.fixtureContacts,results:[],
  limitations:['Scripted workflow assertions are simulator proxies. Independent agent and GUI evaluator results are reported separately.',...(o.fixtureContacts?['Assisted fixture-contact injection enabled; not comparable to unassisted runs.']:[])]};
 const inputs={baseDbs:await treeIdentity(path.join(appworldRoot,'data/base_dbs')),apiDocs:await treeIdentity(path.join(appworldRoot,'data/api_docs')),runtimeBuild:await treeIdentity(path.join(root,'liveuiagent/dist-server')),runnerSource:await treeIdentity(path.join(root,'scripts/liveuibench'))};
 await writeJson(path.join(o.out,'input-manifest.json'),inputs);
 report.inputIdentity=Object.fromEntries(Object.entries(inputs).map(([name,value])=>[name,{sha256:value.sha256,files:value.files,bytes:value.bytes}]));
 const active=new Set<ReturnType<typeof spawn>>();let interrupted=false;
 const stop=()=>{interrupted=true;for(const child of active)child.kill('SIGTERM');};
 process.once('SIGINT',stop);process.once('SIGTERM',stop);
 let checkpoint=Promise.resolve();
 async function completed(result:any,index:number){
  report.results.push({...result,selectionIndex:index});
  // Serialize atomic replacements so concurrent completions cannot lose a case.
  checkpoint=checkpoint.then(async()=>{
   report.results.sort((a:any,b:any)=>a.selectionIndex-b.selectionIndex);
   report.metrics=metrics(report.results);
   await writeJson(path.join(o.out,'report.partial.json'),report);
  });
  await checkpoint;
  process.stdout.write(`${result.id}: ${result.status}\n`);
  return result;
 }
 try{
  const results=await mapPool(cases,workers,async(item,index)=>{
   const childOut=path.join(o.out,'cases',item.id);
   if(resume){
    const prior=await resumeCase(o.out,item.id,childOut);
    if(prior?.result){
     report.resumedCompletedCases++;
     if(prior.comparable===false)report.comparable=false;
     const result=prior.worker?workerResult(prior.result,prior.worker):prior.result;
     return completed(result,index);
    }
    if(prior?.retried)report.retriedApiFailureCases++;
   }
   // Never reuse a crashed worker's database, logs or simulator copy.
   const storage=path.join(o.out,'workers',resume?item.id+'-'+randomUUID():item.id);
   await fs.mkdir(storage,{recursive:true});
   const startedAt=new Date().toISOString();
   let result:any;let childOptions:Options|undefined;
   try{
    if(interrupted)throw Error('Evaluation interrupted before case start');
    // Copy only immutable simulator inputs, never the production runtime DB or apps.
    // Request copy-on-write clones when available. Each worker owns separate files.
    const worldRoot=path.join(storage,'world');await fs.mkdir(path.join(worldRoot,'data'),{recursive:true});
    for(const dir of ['base_dbs','api_docs'])await fs.cp(path.join(appworldRoot,'data',dir),path.join(worldRoot,'data',dir),{recursive:true,dereference:true,errorOnExist:true,force:false,mode:constants.COPYFILE_FICLONE});
    try{await fs.copyFile(path.join(appworldRoot,'data/version.txt'),path.join(worldRoot,'data/version.txt'));}catch(e:any){if(e.code!=='ENOENT')throw e;}
    for(const [dir,expected] of [['base_dbs',inputs.baseDbs],['api_docs',inputs.apiDocs]] as const){if((await treeIdentity(path.join(worldRoot,'data',dir))).sha256!==expected.sha256)throw Error('Copied simulator input identity changed');}
    if(interrupted)throw Error('Evaluation interrupted during simulator preparation');
    const runtimePort=await freePort(),worldPort=await freePort();
    childOptions={...o,only:item.id,offset:0,limit:1,out:childOut,apiBase:`http://127.0.0.1:${runtimePort}`,isolationEvidence:{runId:randomUUID(),runtimePort,worldPort,storage}};
    const cfg=path.join(storage,'worker.json');await writeJson(cfg,{options:childOptions,worldRoot,appworldBin});
    const log=await fs.open(path.join(storage,'worker.log'),'wx');
    if(interrupted){await log.close();throw Error('Evaluation interrupted before worker launch');}
    const child=spawn(process.execPath,['--import','tsx',path.join(root,'scripts/liveuibench/parallel-worker.ts'),cfg],{cwd:root,env:process.env,stdio:['ignore',log.fd,log.fd]});active.add(child);
    const completion=new Promise<number|null>((resolve,reject)=>{child.once('error',reject);child.once('exit',resolve);}).finally(()=>active.delete(child));
    await log.close();const exitCode=await completion;
    const childReport=JSON.parse(await fs.readFile(path.join(childOut,'report.json'),'utf8'));
    result=workerResult(childReport.results[0],{...childOptions.isolationEvidence,startedAt,finishedAt:new Date().toISOString(),exitCode});
    if(exitCode!==0&&result.status==='passed'){result.status='failed';result.error=`Worker exited ${exitCode} after writing its report`;}
    if(!childReport.comparable)report.comparable=false;
   }catch(e:any){
    const groups=item.episodeGroups?.length?item.episodeGroups:[{intentionIndex:0,episodes:item.episodes||[]}];
    result={id:item.id,split:item.split,status:'failed',error:e.message,worker:{...childOptions?.isolationEvidence,startedAt,finishedAt:new Date().toISOString()},groups:groups.map(g=>({...g,passed:false,episodes:g.episodes.map(ep=>({...ep,passed:false,assertions:ep.assertions.map(a=>({...a,passed:false,message:e.message}))}))}))};
   }
   return completed(result,index);
  });
  report.results=results;report.metrics=metrics(results);report.status=results.every(r=>r.status==='passed')?'passed':'failed';report.finishedAt=new Date().toISOString();
  await writeJson(path.join(o.out,'report.json'),report);
  await fs.writeFile(summaryPath(o.out),`# LiveUIBench managed parallel evaluation\n\n${report.metrics.passedCases}/${cases.length} cases passed; ${workers} workers.\n\nModel: ${o.model}. Harness: ${o.harness}. Comparable: ${report.comparable}.\n\nEach case has a separate runtime process, SQLite database, application registry, simulator input copy, AppWorld process, ports and evidence directory.\n`);
  return report;
 }finally{process.removeListener('SIGINT',stop);process.removeListener('SIGTERM',stop);for(const child of active)child.kill('SIGTERM');}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
 if(process.argv.includes('--help'))console.log('Managed parallel LiveUIBench: --workers N --appworld-bin PATH --appworld-root PATH --model MODEL --split dev|public_test|all --offset N --limit N --out DIR [--resume] [normal benchmark options]. Each case gets a fresh isolated native runtime and AppWorld. DSH and external shared servers are refused.');
 else try{const report=await runParallel(parseParallelArgs(process.argv.slice(2)));console.log(JSON.stringify({status:report.status,metrics:report.metrics}));if(report.status!=='passed')process.exitCode=1;}catch(e:any){console.error(e.message);process.exitCode=2;}
}

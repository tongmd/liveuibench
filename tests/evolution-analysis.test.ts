import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {analyze, compare, corpusCoverage, score} from '../scripts/liveuibench/analyze-evolution-300.mjs';
import {isTransientApiFailure} from '../scripts/liveuibench/parallel.js';

const bytes=readFileSync('benchmarks/liveuibench.json');
const tasks=JSON.parse(bytes.toString()).cases.slice(500);
const models=['gpt-6-luna','claude-haiku-5-5','gemini-4-hydrogen'];

function fixture(task:any,fail?:string){
 const episodes=task.episodes.map((e:any)=>{
  const passed=e.id!==task.id+'__'+fail;
  return {...e,passed,calledApis:[],assertions:e.assertions.map((a:any,i:number)=>({...a,passed:passed||i!==0}))};
 });
 return {id:task.id,split:task.split,report:'test',worker:{runId:task.id},
  status:fail?'failed':'passed',groups:[{episodes}]};
}

test('corpus counts episode groups once and respects same-service workflow merges',()=>{
 const c=corpusCoverage();
 assert.equal(c.all.episodes,c.original.episodes+c.authored.episodes+c.evolution.episodes);
 assert.equal(c.evolution.episodes,2117);
 assert.equal(c.evolution.assertions,9357);
 assert.equal(c.crossAppMerge.serviceCounts[1],8);
 assert.equal(c.crossAppMerge.distinctApis,c.crossAppMerge.declaredApis.length);
 const pairs=Object.values(c.crossAppMerge.primaryToMerged).flatMap(r=>Object.values(r));
 assert.equal(pairs.reduce((n,v)=>n+v,0),tasks.slice(180).reduce((n:number,c:any)=>n+c.apps.length-1,0));
});

test('paired statistics reproduce exact discordances, including tie and empty-union cases',()=>{
 const a=[true,true,true,true,false],b=[false,false,false,false,false];
 const stats=compare(a,b);
 assert.deepEqual(stats,compare(a,b));
 assert.equal(stats.fwrDifference,0.8);
 assert.deepEqual(stats.mcnemar,{leftOnly:4,rightOnly:0,exactTwoSidedP:0.125});
 assert.equal(compare(b,b).jaccard,null);
 assert.deepEqual(compare(a,a).ci95,[0,0]);
 assert.equal(compare(a,a).mcnemar.exactTwoSidedP,1);
});

test('shared-world retention follows execution order and requires the merged action',()=>{
 const task=tasks[277];
 const s=score(task,fixture(task,'merged_submit'));
 assert.equal(s.funnel.evolve_1,true);
 assert.equal(s.funnel.revise,false);
 assert.equal(s.funnel.reopen,false);
 assert.equal(s.valid,true);
 assert.equal(s.missed,1);
 assert.equal(score(task,fixture(task,'revise')).funnel.submit,false);
});

test('analysis joins tasks by ID, rejects transient runs and never stitches different models into a solve',()=>{
 const reports=Object.fromEntries(models.map((model,i)=>{
  const results=tasks.map((task:any,j:number)=>fixture(task,i===j?undefined:i===0?'submit':'reopen')).reverse();
  return [model,{model,mode:'live',harness:'native',comparable:true,status:'failed',plannedCases:300,
   datasetSha256:createHash('sha256').update(bytes).digest('hex'),failedApiAttempts:0,retriedApiFailureCases:0,
   results,metrics:{passedCases:1,assertions:9357,passedAssertions:9357-299}}];
 }));
 const {empirical:e}=analyze(reports,isTransientApiFailure);
 assert.equal(e.retention.union.fullWorkflow.count,3);
 assert.equal(e.retention.union.followup.count,300);
 assert.equal(e.nearMiss.universallyUnsolved,297);
 assert.equal(e.nearMiss.missingAtMostOne.count,297);
 assert.deepEqual(Object.values(e.uniqueSolves),[1,1,1]);
 reports[models[0]].results[0].error='HTTP 503';
 assert.throws(()=>analyze(reports,isTransientApiFailure),/incomplete/);
});

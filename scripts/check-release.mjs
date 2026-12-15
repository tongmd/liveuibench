import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';import fs from 'node:fs';
const files=execFileSync('git',['ls-files','--cached','--others','--exclude-standard','-z'],{encoding:'utf8'}).split('\0').filter(Boolean);let n=0;
for(const f of files){if(!fs.existsSync(f)||!fs.statSync(f).isFile())continue;const b=fs.readFileSync(f);if(b.includes(0))continue;const s=b.toString();for(const pattern of [/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,/\bgh[pousr]_[A-Za-z0-9]{30,}/,/\bsk-(?:proj-)?[A-Za-z0-9_-]{24,}/,/https?:\/\/[^\s/:]+:[^\s/@]+@/,/\/(?:Users|home)\/[A-Za-z0-9_.-]+\//])if(pattern.test(s))throw Error('Potential credential or personal path in '+f);n++;}console.log('Source credential/path scan passed: '+n+' text files.');

const {createHash}=await import('node:crypto');
const provenance=JSON.parse(fs.readFileSync('benchmarks/provenance.json','utf8'));
const dataset=fs.readFileSync('benchmarks/liveuibench.json');
const cases=JSON.parse(dataset);const rows=Array.isArray(cases)?cases:cases.cases;
const hash=b=>createHash('sha256').update(b).digest('hex');
if(rows.length!==provenance.caseCount||hash(dataset)!==provenance.datasetSha256||rows.some(c=>!['dev','public_test'].includes(c.split)))throw Error('Dataset provenance mismatch');
for(const fixture of provenance.fixtures)if(hash(fs.readFileSync('benchmarks/fixtures/'+fixture.id+'.json'))!==fixture.sha256)throw Error('Fixture provenance mismatch: '+fixture.id);
console.log('Published dataset and '+provenance.fixtures.length+' fixture hashes verified.');

const longitudinal=JSON.parse(fs.readFileSync('benchmarks/longitudinal.json','utf8'));
const longitudinalProvenance=JSON.parse(fs.readFileSync('benchmarks/longitudinal-provenance.json','utf8'));
if(hash(fs.readFileSync('benchmarks/longitudinal.json'))!==longitudinalProvenance.datasetSha256
 || (provenance.authoredExpansion?.originalDatasetSha256 ?? hash(dataset))!==longitudinalProvenance.originalDatasetSha256
 || longitudinal.caseCount!==longitudinal.cases.length
 || longitudinal.cases.length!==longitudinalProvenance.statistics.cases
 || longitudinal.cases.some(c=>c.source?.kind!=='authored'))throw Error('Longitudinal provenance mismatch');
console.log('Authored longitudinal dataset and original dataset hash verified.');

const expanded=JSON.parse(fs.readFileSync('benchmarks/liveuibench-expanded.json','utf8'));
const expandedProvenance=JSON.parse(fs.readFileSync('benchmarks/liveuibench-expanded.provenance.json','utf8'));
if(hash(dataset)!==expandedProvenance.sourceFileSha256||hash(fs.readFileSync('benchmarks/liveuibench-expanded.json'))!==expandedProvenance.expandedFileSha256||expanded.cases.length!==rows.length)throw Error('Expanded dataset provenance mismatch');
for(let i=0;i<rows.length;i++){const {extensionIds,longitudinalExtensions,...original}=expanded.cases[i];if(JSON.stringify(original)!==JSON.stringify(rows[i])||longitudinalExtensions.length!==rows[i].intentions.length*2)throw Error('Expanded source case changed or missing coverage');}
console.log('Expanded original cases and per-application coverage verified.');

assert.deepEqual(files.filter(f=>/\.md$/i.test(f)).sort(),['README.md','benchmarks/README.md']);
assert.equal(provenance.fixtures.length,230);
assert.equal(fs.readdirSync('benchmarks/fixtures').filter(f=>f.endsWith('.json')).length,230);
assert.equal(cases.caseCount,800);
assert.equal(new Set(rows.map(c=>c.id)).size,800);

const authored=JSON.parse(fs.readFileSync('benchmarks/authored-500-provenance.json','utf8'));
const originals=new Map(rows.slice(0,319).map(c=>[c.id,c]));
assert.equal(authored.originalCaseCount,319);
assert.equal(authored.addedCaseCount,181);
for(const c of originals.values())assert.equal(hash(JSON.stringify(c)),authored.originalCaseSha256[c.id],c.id);
const variants=rows.slice(319,500);
assert.deepEqual(variants.map(c=>c.id),authored.addedCaseIds);
assert.ok(variants.every(c=>c.split==='dev'&&c.fixturesRef===false));
assert.equal(provenance.authoredExpansion.originalDatasetSha256,longitudinalProvenance.originalDatasetSha256);
console.log('Original 319 objects and 181 authored development cases verified.');

const expansion=JSON.parse(fs.readFileSync('benchmarks/evolution-300-provenance.json','utf8'));
const evolution=rows.slice(500,800);
assert.equal(expansion.schemaVersion,'liveuibench.evolution-expansion.v1');
assert.equal(expansion.addedCaseCount,300);
assert.deepEqual(expansion.breakdown,{singleAppEvolution:180,crossAppMerge:120});
assert.deepEqual(expansion.addedCaseIds,evolution.map(c=>c.id));
assert.equal(expansion.expanded800DatasetSha256,hash(dataset));
assert.equal(expansion.base500DatasetSha256,'26fc400c176c7eb02ff43c0f5d0b60cc091b1f3f34f499dd7aae624d82f00c16');
const text=dataset.toString();
const boundary=[...text.matchAll(/^    }(?=,?$)/gm)][499];
const prior=text.slice(0,boundary.index+boundary[0].length).replace('"caseCount": 800','"caseCount": 500')+'\n  ]\n}\n';
assert.equal(hash(prior),expansion.base500DatasetSha256,'Published 500-case prefix changed');
const {schemaVersion,addedCaseIds,sourceCaseMapping,...metadata}=expansion;
assert.deepEqual(provenance.evolutionExpansion,{...metadata,provenanceFile:'evolution-300-provenance.json'});
assert.equal(Object.keys(sourceCaseMapping).length,300);
assert.equal(new Set(evolution.map(c=>c.context.sourceCaseId)).size,300);
for(const [i,c] of evolution.entries()){
 const sourceCaseId=c.context.sourceCaseId,seed=originals.get(sourceCaseId);
 assert.ok(seed,'Unknown seed for '+c.id);
 const track=i<180?'single_app_evolution':'cross_app_merge';
 const fixturesRef=seed.fixturesRef?sourceCaseId:false;
 assert.deepEqual(sourceCaseMapping[c.id],{sourceCaseId,track,split:seed.split,fixturesRef});
 assert.equal(c.id,(i<180?'evolve-app-':'evolve-merge-')+sourceCaseId);
 assert.equal(c.caseType,i<180?'single_app':'multi_tool');
 assert.equal(c.context.evolutionTrack,track);
 assert.equal(c.split,seed.split);
 assert.equal(c.fixturesRef,fixturesRef);
 if(fixturesRef)assert.ok(provenance.fixtures.some(f=>f.id===fixturesRef));
 const patches=c.episodes.filter(ep=>ep.kind==='evolve');
 assert.equal(patches.length,2,c.id);
 const length=c.intentions[0].intention.length+patches.reduce((sum,e)=>sum+1+e.userMessage.length,0);
 assert.ok(length<=1000,'Cumulative sourcePrompt exceeds 1000 characters for '+c.id);
}
console.log('Verified 300 evolution cases, seed references and cumulative prompt lengths.');

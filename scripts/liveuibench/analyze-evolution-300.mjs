import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync, writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {tsImport} from 'tsx/esm/api';

const root = new URL('../../', import.meta.url);
const models = ['gpt-6-luna', 'claude-haiku-5-5', 'gemini-4-hydrogen'];
const domains = ['amazon', 'file_system', 'gmail', 'phone', 'simple_note', 'splitwise', 'spotify', 'todoist', 'venmo'];
const source = readFileSync(new URL('benchmarks/liveuibench.json', root));
const datasetSha256 = createHash('sha256').update(source).digest('hex');
const {cases} = JSON.parse(source);
const tasks = cases.slice(500, 800);
const seeds = new Map(cases.slice(0, 319).map(c => [c.id, c]));
const table = (keys, fn) => Object.fromEntries(keys.map(key => [key, fn(key)]));
const total = values => values.reduce((a, b) => a + b, 0);
const count = (rows, predicate) => rows.filter(predicate).length;
const distinct = values => [...new Set(values)].sort();
const ratio = (n, d) => d ? n / d : null;
const measure = (n, d) => ({count: n, total: d, rate: ratio(n, d)});
const rate = (rows, predicate) => measure(count(rows, predicate), rows.length);
const episodes = c => c.episodeGroups?.length ? c.episodeGroups.flatMap(g => g.episodes) : c.episodes;
const single = c => c.context.evolutionTrack === 'single_app_evolution';
const origin = c => seeds.get(c.context.sourceCaseId).caseType;
const subsets = {
  singleAppEvolution: single,
  crossAppMerge: c => !single(c),
  multiTool: c => origin(c) === 'multi_tool',
  sharedWorld: c => origin(c) === 'shared_world',
  companion: c => !single(c) && origin(c) === 'single_app',
  dev: c => c.split === 'dev',
  publicTest: c => c.split === 'public_test',
};

// Resolve short names from unambiguous declarations across the frozen corpus.
// Companion notes are added to a single-service seed and are already qualified.
// Keep historical declaration spellings, including authored aliases, verbatim.
const known = table(domains, () => new Set());
for (const c of cases) for (const name of c.appworldApis) {
  if (name.includes('.')) {
    const [domain, api] = name.split('.');
    known[domain].add(api);
  } else if (c.apps.length === 1) known[c.apps[0]].add(name);
}
known.amazon.add('add_to_cart');
known.splitwise.add('show_expense');
function qualify(c, name) {
  if (name.includes('.')) return name;
  const apps = seeds.get(c.context?.sourceCaseId)?.apps ?? c.apps;
  const matches = apps.filter(s => known[s].has(name));
  assert.equal(matches.length, 1, c.id + ' ' + name);
  return matches[0] + '.' + name;
}
const declarations = new Map(cases.map(c => [c.id, c.appworldApis.map(name => qualify(c, name))]));
const declared = rows => rows.flatMap(c => declarations.get(c.id));
function corpus(rows, domain) {
  const eps = rows.flatMap(episodes);
  const apis = declared(rows).filter(api => !domain || api.startsWith(domain + '.'));
  return {tasks: rows.length, episodes: eps.length, assertions: total(eps.map(e => e.assertions.length)),
    apiDeclarations: apis.length, distinctApis: new Set(apis).size};
}
function coverage(rows) {
  return {...corpus(rows), byDomain: table(domains, s => corpus(rows.filter(c => c.apps.includes(s)), s))};
}
export function corpusCoverage() {
  const merges = tasks.filter(subsets.crossAppMerge);
  const distribution = Object.groupBy(merges, c => c.apps.length);
  return {
    all: coverage(cases), original: coverage(cases.slice(0, 319)), authored: coverage(cases.slice(319, 500)),
    evolution: coverage(tasks), singleAppEvolution: coverage(tasks.filter(single)),
    crossAppMerge: {...coverage(merges),
      serviceCounts: table(Object.keys(distribution), n => distribution[n].length),
      primaryToMerged: table(domains, a => table(domains, b =>
        count(merges, c => c.apps[0] === a && c.apps.slice(1).includes(b)))),
      declaredApis: distinct(declared(merges))},
  };
}

const stages = ['open', 'submit', 'evolve_1', 'revise', 'evolve_2', 'followup', 'reopen', 'fullWorkflow'];
export function score(c, result) {
  assert.equal(result.id, c.id);
  assert.equal(result.split, c.split);
  assert.ok(['passed', 'failed'].includes(result.status));
  assert.equal(result.groups.length, 1);
  const [group] = result.groups;
  const eps = group.episodes;
  assert.equal(eps.length, c.episodes.length, c.id);
  const passed = {};
  for (const [i, ep] of eps.entries()) {
    const expected = c.episodes[i];
    assert.equal(ep.id, expected.id);
    assert.equal(ep.kind, expected.kind);
    assert.equal(ep.assertions.length, expected.assertions.length);
    for (const [j, a] of ep.assertions.entries()) {
      assert.equal(typeof a.passed, 'boolean');
      assert.equal(a.type, expected.assertions[j].type);
      assert.deepEqual(a.value, expected.assertions[j].value);
    }
    assert.equal(ep.passed, !ep.error && ep.assertions.every(a => a.passed), ep.id);
    passed[ep.id.slice(c.id.length + 2)] = ep.passed;
  }
  const assertions = eps.flatMap(e => e.assertions);
  const hits = count(assertions, a => a.passed);
  const solved = result.status === 'passed';
  assert.equal(solved, eps.every(e => e.passed), c.id);
  const valid = passed.open && passed.evolve_1 && passed.evolve_2;
  const evolved = assertions.filter(a => a.type === 'app_evolved');
  assert.equal(evolved.length, 2);
  // For shared worlds revise occurs before patch 1. The post-patch
  // action is merged_submit. The funnel respects both chronological phases.
  const phases = {...passed, fullWorkflow: solved};
  if ('merged_submit' in passed) {
    phases.submit = passed.submit && passed.revise;
    phases.revise = passed.merged_submit;
  }
  let retained = true;
  const funnel = table(stages, stage => (retained = retained && phases[stage]));
  return {eps, solved, valid, passed, funnel, bothEvolved: evolved.every(a => a.passed),
    hits, assertions: assertions.length, apr: hits / assertions.length, missed: assertions.length - hits};
}

function headline(rows, model, report) {
  const scores = rows.map(r => r[model]);
  const fwr = subset => rate(subset, s => s.solved);
  const actions = scores.filter(s => s.passed.submit);
  const valid = scores.filter(s => s.valid);
  return {overall: fwr(scores),
    ...table(Object.keys(subsets), key => fwr(rows.filter(r => subsets[key](r.task)).map(r => r[model]))),
    episodes: table(stages.slice(0, -1), key => rate(scores, s => s.passed[key])),
    round1Actions: rate(scores, s => s.passed.submit && s.passed.revise),
    reviseGivenSubmit: rate(actions, s => s.passed.revise),
    round1ActionsGivenOpenAndPatch: rate(scores.filter(s => s.passed.open && s.passed.evolve_1),
      s => s.passed.submit && s.passed.revise),
    round2Action: rate(scores, s => s.passed.followup),
    followupGivenValidEvolution: rate(valid, s => s.passed.followup),
    reopenPersistence: rate(scores, s => s.passed.reopen),
    apr: measure(total(scores.map(s => s.hits)), total(scores.map(s => s.assertions))),
    validEvolution: measure(valid.length, scores.length), conditionalFwr: fwr(valid),
    retriedApiFailureCases: report.retriedApiFailureCases, failedApiAttempts: report.failedApiAttempts};
}

const seed = 20261215, resamples = 20000;
function binomialTest(a, b) {
  const n = a + b;
  let term = 2 ** -n, tail = term;
  for (let k = 1; k <= Math.min(a, b); k++) {
    term *= (n - k + 1) / k;
    tail += term;
  }
  return Math.min(1, 2 * tail);
}
export function compare(left, right) {
  const n = left.length;
  assert.equal(n, right.length);
  const diff = left.map((solved, i) => Number(solved) - Number(right[i]));
  const leftOnly = count(diff, x => x === 1), rightOnly = count(diff, x => x === -1);
  const both = count(left, (x, i) => x && right[i]);
  // Reset the xorshift32 stream for each contrast to share all task draws.
  let state = seed;
  const draws = [];
  for (let b = 0; b < resamples; b++) {
    let sum = 0;
    for (let i = 0; i < n; i++) {
      state ^= state << 13;
      state ^= state >>> 17;
      state ^= state << 5;
      sum += diff[Math.floor((state >>> 0) * n / 2 ** 32)];
    }
    draws.push(sum / n);
  }
  draws.sort((a, b) => a - b);
  const quantile = p => draws[Math.ceil(resamples * p) - 1];
  return {fwrDifference: total(diff) / n, ci95: [quantile(0.025), quantile(0.975)],
    mcnemar: {leftOnly, rightOnly, exactTwoSidedP: binomialTest(leftOnly, rightOnly)},
    both, neither: n - both - leftOnly - rightOnly, jaccard: ratio(both, both + leftOnly + rightOnly)};
}

const union = (rows, group) => rate(rows, r => group.some(m => r[m].solved));
function breakdown(rows) {
  const solved = table(models, m => count(rows, r => r[m].solved));
  const best = Math.max(...Object.values(solved));
  return {assigned: rows.length, union: union(rows, models), solved,
    bestSingle: {count: best, models: models.filter(m => solved[m] === best)},
    meanBestApr: ratio(total(rows.map(r => r.bestApr)), rows.length)};
}
function nearMiss(rows) {
  return {universallyUnsolved: rows.length,
    opening: rate(rows, r => models.some(m => r[m].passed.open)),
    bothAppEvolved: rate(rows, r => models.some(m => r[m].bothEvolved)),
    validEvolution: rate(rows, r => models.some(m => r[m].valid)),
    meanBestApr: ratio(total(rows.map(r => r.bestApr)), rows.length),
    aprAtLeast80: rate(rows, r => r.bestApr >= 0.8), aprAtLeast90: rate(rows, r => r.bestApr >= 0.9),
    missingAtMostOne: rate(rows, r => r.minMissed <= 1), missingAtMostTwo: rate(rows, r => r.minMissed <= 2)};
}
function apiCoverage(scores) {
  const eps = scores.flatMap(s => s.eps);
  const calls = e => e.calledApis.filter(api => domains.includes(api.split('.')[0]));
  const exercised = distinct(eps.flatMap(calls));
  const passing = distinct(eps.filter(e => e.passed).flatMap(calls));
  const verified = distinct(eps.flatMap(e => e.assertions
    .filter(a => a.type === 'appworld_api_called' && a.passed)
    .flatMap(a => calls(e).filter(api => api === a.value || api.split('.')[1] === a.value))));
  const onSolvedTasks = distinct(scores.filter(s => s.solved).flatMap(s => s.eps.flatMap(calls)));
  const declaredSet = new Set(declared(tasks));
  const stats = apis => ({distinct: apis.length, declared: measure(count(apis, api => declaredSet.has(api)), declaredSet.size),
    byDomain: table(domains, d => count(apis, api => api.startsWith(d + '.'))), apis});
  return {exercised: stats(exercised), passingEpisodes: stats(passing), passingApiAssertions: stats(verified),
    passingWorkflows: stats(onSolvedTasks)};
}

export function analyze(reports, isTransientApiFailure) {
  const indices = table(models, model => {
    const r = reports[model];
    assert.equal(r.model, model);
    assert.equal(r.datasetSha256, datasetSha256);
    assert.equal(r.mode, 'live');
    assert.equal(r.harness, 'native');
    assert.equal(r.comparable, true);
    assert.ok(['passed','failed'].includes(r.status));
    assert.equal(r.plannedCases, 300);
    assert.equal(r.results.length, 300);
    assert.ok(Number.isInteger(r.failedApiAttempts) && r.failedApiAttempts >= r.retriedApiFailureCases);
    const index = new Map(r.results.map(x => [x.id, x]));
    assert.equal(index.size, 300);
    for (const x of r.results) {
      assert.ok(x.report && x.worker?.runId && !isTransientApiFailure(x), model + ' incomplete ' + x.id);
      assert.ok(!x.error && !x.groups[0]?.error?.startsWith('prepare hook'), model + ' worker failed ' + x.id);
      const execution = x.groups[0]?.execution;
      if (execution) {
        assert.equal(execution.model, model);
        assert.equal(execution.harness, 'native');
      }
      for (const e of x.groups[0].episodes) {
        assert.ok(Array.isArray(e.calledApis) && e.calledApis.every(a => /^\w+\.\w+$/.test(a)), e.id);
      }
    }
    return index;
  });
  const rows = tasks.map(task => {
    const results = table(models, m => score(task, indices[m].get(task.id)));
    return {task, ...results, bestApr: Math.max(...models.map(m => results[m].apr)),
      minMissed: Math.min(...models.map(m => results[m].missed))};
  });
  const headlineResults = table(models, m => {
    const h = headline(rows, m, reports[m]);
    const {metrics} = reports[m];
    assert.equal(h.overall.count, metrics.passedCases);
    assert.equal(h.apr.count, metrics.passedAssertions);
    assert.equal(h.apr.total, metrics.assertions);
    return h;
  });
  const pairs = models.flatMap((m, i) => models.slice(i + 1).map(other => [m, other]));
  const combinations = [...models.map(m => [m]), ...pairs, models];
  const missing = rows.filter(r => !models.some(m => r[m].solved));
  return {
    schemaVersion: 'liveuibench.evolution-results.v1', datasetSha256, models,
    definitions: {
      rates: 'Fractions with null for empty denominators. APR pools all assertion verdicts. FWR requires a complete passing workflow.',
      validEvolution: 'Open and both full patch episodes passed for the same model.',
      actions: 'Round 1 requires submit and revise. Round 2 requires final followup. Episode rates are unconditional.',
      funnel: 'Cumulative same-model prefixes. Shared worlds include pre-patch revise at submit and merged_submit at revise. Union takes any model completing the whole prefix.',
      domains: 'Corpus counts include every task using a domain and all its episodes and assertions. APIs count only that domain. Empirical single-app rows use the first listed service.',
      topology: 'First listed service to each other listed service. Single-service workflow merges have no outgoing pair.',
      declarations: 'Distinct service-qualified names as declared, including historical aliases. Short names resolved from seed services and corpus usage.',
      apiCoverage: 'Unique observed calls in the nine domains. Passing episodes, matched passing API assertions and fully solved workflows are separate sets. Declared coverage uses the evolution API vocabulary.',
      nearMiss: 'Best single run per task. Both app_evolved checks must pass for the same model. Other patch assertions may fail.',
      attempts: 'Archived failed case attempts, including interrupted runs. These counts do not measure individual HTTP requests.',
    },
    headline: headlineResults,
    paired: {seed, resamples, method: 'Task-paired FWR, left minus right, xorshift32 nearest-rank percentile intervals and exact two-sided McNemar tests.',
      comparisons: pairs.map(([left, right]) => ({left, right, ...compare(...[left, right].map(m => rows.map(r => r[m].solved)))}))},
    corpus: corpusCoverage(),
    empirical: {
      all: breakdown(rows),
      byPrimaryDomain: table(domains, d => breakdown(rows.filter(r => single(r.task) && r.task.apps[0] === d))),
      byTrack: table(Object.keys(subsets), name => breakdown(rows.filter(r => subsets[name](r.task)))),
      saturation: combinations.map(group => ({models: group, ...union(rows, group)})),
      uniqueSolves: table(models, m => count(rows, r => r[m].solved && models.every(other => other === m || !r[other].solved))),
      solvedByModelCount: table([0, 1, 2, 3], n => count(rows, r => count(models, m => r[m].solved) === n)),
      retention: table([...models, 'union'], name => table(stages, stage =>
        rate(rows, r => (name === 'union' ? models : [name]).some(m => r[m].funnel[stage])))),
      nearMiss: nearMiss(missing),
      apiCoverage: table([...models, 'union'], name =>
        apiCoverage(rows.flatMap(r => (name === 'union' ? models : [name]).map(m => r[m])))),
    },
  };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const {isTransientApiFailure} = await tsImport('./parallel.ts', import.meta.url);
  const reports = table(models, m => JSON.parse(readFileSync(
    new URL('artifacts/liveuibench/eval300-evolution-' + m + '/report.json', root), 'utf8')));
  const summary = analyze(reports, isTransientApiFailure);
  writeFileSync(new URL('benchmarks/evolution-300-results.json', root), JSON.stringify(summary, null, 2) + '\n');
  console.table(models.map(model => {
    const h = summary.headline[model];
    return {model, passed: h.overall.count, single: h.singleAppEvolution.count, merge: h.crossAppMerge.count,
      APR: h.apr.rate, conditionalFWR: h.conditionalFwr.rate, retries: h.failedApiAttempts};
  }));
}

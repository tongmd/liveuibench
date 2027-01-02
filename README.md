# LiveUIBench

[Website](https://liveuibench.stonezhang.com/) | [Arxiv](https://arxiv.org/abs/2610.27977) | [Dataset and evaluation](benchmarks/README.md) | [LiveUIAgent](https://github.com/tongmd/liveuiagent) | [BibTeX](citation.bib)

LiveUIBench evaluates Agent as App workflows: an application must respond to changing goals, execute service actions, preserve saved information, and remain useful on return visits. This repository contains the evaluation data, fixtures, runners, and metrics. The application runtime is maintained separately in LiveUIAgent and pinned here as the `liveuiagent/` Git submodule.


## Get Started

Requires Node.js 22.19 or later. Clone the runtime together with the benchmark:

```bash
git clone --recurse-submodules https://github.com/tongmd/liveuibench.git
cd liveuibench
npm run setup
npm run build
npm run bench:liveui -- --mock
```

For an existing checkout, run `git submodule update --init --recursive` first. The offline smoke check uses fixture responses and makes no model calls; its report is explicitly marked as a mock run.

## Dataset

The release contains **800 cases** (461 dev and 339 public test). The first 500 cases and all 230 fixtures are unchanged. The [300 new cases](benchmarks/evolution-300-provenance.json) reuse verified workflows from the original 319 seeds. They cover 180 single-app requirement changes and 120 cross-app merges. They inherit the source splits and share scenarios with the original cases.

Each new case has two `evolve` turns. The runner sends each new requirement to `/agent/patch-app`, checks the original app ID, patch version, executable controls and service permissions, then continues using the updated app. A final reopen checks saved state.

- [Cases](benchmarks/liveuibench.json)
- [Fixtures](benchmarks/fixtures/)
- [Dataset provenance](benchmarks/provenance.json)
- [Evaluation guide](benchmarks/README.md)

The published benchmark data and fixture hashes are preserved.

The [expanded dataset](benchmarks/liveuibench-expanded.json) extends all 800 cases and their 817 application groups with 1,634 source-bound Agent Memory and personalized-interface continuations. Original intentions, episodes, assertions, splits, and fixtures are retained. Each continuation runs after the original business workflow in the same owner, world, and application, with new conversations for learning, correction, forgetting, interface adaptation, and preservation checks. Validate with `npm run bench:expanded -- --validate`. See the [evaluation guide](benchmarks/README.md#source-bound-expansion). The earlier 28 standalone probes remain available as development fixtures; they are not the main expansion. No model scores are reported.


## Run Evaluation

Install AppWorld and its data. Export `OPENAI_API_BASE`, `OPENAI_API_KEY`, and your model configuration, then run an isolated evaluation:

```bash
npm run bench:parallel -- \
  --workers 2 \
  --appworld-bin /absolute/path/to/appworld \
  --appworld-root /absolute/path/to/appworld-data \
  --harness native --model YOUR_MODEL \
  --split dev --limit 2 --evaluator both \
  --out artifacts/liveuibench/native-dev
```

The serial runner also supports `--native-interaction visible-gui-v1 --skip-agent-evaluator --gui-max-steps 20 --gui-max-clicks 8 --gui-episode-ms 1200000 --timeout-ms 1200000`. This separate GUI protocol operates actual visible fields and bound buttons using only the current episode message. It requires the matching LiveUIAgent planner endpoint; provider credentials stay on the runtime server. One episode deadline covers all planning and GUI operations. Unknown action outcomes stop further writes. Planner requests, logical inference invocations, GUI clicks and forwarded runtime actions are recorded separately; underlying provider request counts remain unknown unless observed. Original assertions still determine success. These results are separate from legacy API-payload evaluations.

```bash
npm run bench:liveui -- \
  --harness dsh --model YOUR_MODEL --split dev --limit 1 \
  --world-mode isolated --prepare-hook /absolute/path/to/prepare-hook \
  --native-interaction visible-gui-v1 --skip-agent-evaluator \
  --gui-episode-ms 1200000 --gui-max-steps 20 --gui-max-clicks 8 \
  --timeout-ms 1200000 --out artifacts/liveuibench/native-visible-gui
```

Legacy behavior-only evaluation still uses the API-payload transport and does not assess GUI operation.

Each case owns its runtime process, SQLite database, application registry, AppWorld instance, and evidence directory. Use `--split all --offset 500 --limit 300` to select the evolution cases. Start with a fresh output directory. Add `--resume` to the same parallel command to reuse completed cases and retry incomplete or transient API failures. See the [evaluation guide](benchmarks/README.md) for metrics, complete runs, serial evaluation, and diagnostic harnesses.

## Development

```bash
npm test
npm run check:docs
npm run check:release
```

To update the runtime, review the new LiveUIAgent commit, update the submodule pointer, and rerun the tests before committing that pointer. Application UI and runtime changes belong in [LiveUIAgent](https://github.com/tongmd/liveuiagent).

## Citation

```bibtex
@misc{zhang2026liveuibench,
  title = {{LiveUIBench}: Evaluating Agent as App Workflows},
  author = {Zhang, Tong and Cheng, Yuxuan and Zhang, Ruimin and Peng, Yun and Xie, Tao},
  year = {2026},
  eprint = {2610.27977},
  archivePrefix = {arXiv},
  primaryClass = {cs.SE},
  url = {https://arxiv.org/abs/2610.27977}
}
```

[BibTeX](citation.bib) · [CITATION.cff](CITATION.cff) · [Paper PDF](https://arxiv.org/pdf/2610.27977).

This repository is licensed under the [Apache License 2.0](LICENSE). The published paper and figure have a [separate license](https://creativecommons.org/licenses/by/4.0/).

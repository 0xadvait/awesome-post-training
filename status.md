# Project status

Snapshot: 2026-07-13

The Awesome repository is a public working list with a source-backed market map and a separate production visual reader. The accepted evidence corpus, survey manuscript, and versioned release bundle remain incomplete and are not claimed as released.

## Current state at a glance

| Workstream | Current state | Next gate |
| --- | --- | --- |
| Awesome repository | Public updated Awesome-style README generated from structured records; 44 unique papers, 15 linked code artifacts, ten visible taxonomy lanes, and the July 2026 market map as the hero | Keep the working list current while integrating the remaining evidence lanes |
| July 2026 ecosystem atlas | Real 11-lab HTML/SVG atlas complete; current access claims use July 13 first-party sources; desktop, mobile, and GitHub-width QA pass | Reconcile the editorial snapshot with the future accepted organization/model census |
| Evidence corpus | 44 paper records representing 44 unique works; 44 digest-pinned subject-primary paper sources; four duplicate candidates merged losslessly; zero release-accepted claims | Complete all taxonomy lanes and run independent review |
| Visual reader | Separate reader repository deployed at <https://awesome-post-training-reader.vercel.app>; structural, citation, PDF-integrity, route, runtime, and responsive smoke gates pass | Run an independent editorial verifier at the release commit |
| Literature review | Planned title and structured inputs exist; no manuscript or PDF exists | Complete the evidence corpus and organization/model census, then write and build the survey |
| CI and release | Canonical validation and all 102 repository tests pass; generated outputs are current; July 13 network audit reaches 45/45 unique targets with zero warnings | Complete corpus acceptance and the survey, then assemble release `2026.07.0` only after final approval |

## Public presentation

### Completed locally

- The README now follows the intended updated Awesome-list structure rather than an internal governance report.
- The July 13 ecosystem map leads the page.
- All 44 unique working papers appear as source-primary linked, annotated items, sorted within mechanism sections.
- Fifteen code artifacts are exposed in framework/system and task-implementation sections.
- All ten taxonomy lanes remain visible. The three empty lanes are labeled as open rather than padded with invented resources.
- The visual reader, survey lineage, model-recipe atlas, data, methods, contribution guide, citation metadata, and licenses have clear entry points.
- The original `mbzuai-oryx/Awesome-LLM-Post-training` repository and survey are credited as the historical foundation.
- The public front door stays focused on papers, resources, the ecosystem map, and the reader rather than maintenance machinery.
- GitHub Markdown rendering was checked at desktop and mobile widths. All images loaded; no document-level content overflow or broken local links remain.

### Deterministic public surfaces

`ecosystem/data/labs.json` is the source of truth for:

- `ecosystem/index.html`;
- the detailed market-map SVG;
- the simplified GitHub-width SVG;
- short alt text;
- the long description;
- source and methodology documentation.

`scripts/render-awesome-readme.mjs` generates the root README from the structured paper and source shards. Canonical validation enforces one normalized title per paper record, one paper record per arXiv work, a derivable immutable arXiv version, and agreement between identifier, URL, and version fields. Multiple immutable versions may support the same canonical record. Both renderers have `--check` modes that fail on drift.

## July 2026 ecosystem atlas

The map covers 11 labs:

- DeepSeek;
- Alibaba / Qwen;
- Moonshot / Kimi;
- Zhipu / GLM;
- MiniMax;
- Mistral;
- Meta;
- OpenAI;
- Anthropic;
- Google DeepMind;
- SpaceXAI / xAI.

It compares downloadable-weight and closed/API model lines and labels recipe evidence as direct, lineage, or not disclosed. It is an access and disclosure snapshot, not a capability ranking.

The July 13 refresh corrected stale July 12 source data, including:

- Mistral Medium 3.5 in the downloadable-weight column under Modified MIT;
- Qwen3.7-Max and Qwen3.7-Plus as the current API line;
- Kimi K2.7 Code in the downloadable line;
- Muse Spark 1.1 as Meta's current closed model while Llama 4 remains the last documented downloadable family;
- Grok 4.5 with direct first-party post-training disclosure.

The responsive semantic page and both SVG editions passed structural tests and visual inspection. There are no clipping, overlap, footer-collision, or document-overflow defects in the checked desktop/mobile renders.

## Evidence corpus

The raw shards contain 44 category-coded records representing 44 unique scholarly works. Four duplicate candidates from separate implementation lanes were merged into their existing canonical records:

- WebGPT;
- InstructGPT;
- Constitutional AI;
- DeepSeekMath.

The survivor records retain the complementary mechanism categories, technical claims, exact locators, and all nonredundant failure modes. DeepSeekMath's candidate failure mode described the same noisy-reward limitation as the survivor, so it was consolidated rather than duplicated. The three exact-version duplicate sources and obsolete DeepSeekMath v1 source were removed after its relevant passages were reverified against the digest-pinned v3 PDF.

All 44 canonical paper sources now bind to explicit immutable arXiv versions and store SHA-256 digests of the inspected PDF bytes. The 17 feedback-interaction PDFs were downloaded and digest-verified during the July 13 integrity pass.

Current populated primary categories:

| Category | Unique public entries |
| --- | ---: |
| Data and trajectory construction | 7 |
| Off-policy learning | 5 |
| On-policy learning | 8 |
| Rewards, verifiers, and credit assignment | 4 after canonical merging |
| Agentic and interactive learning | 6 after canonical merging |
| Multimodal and embodied learning | 7 |
| Systems and infrastructure | 7 |
| Test-time scaling and adaptive computation | 0 |
| Consolidation and capability preservation | 0 |
| Safety and reliability | 0 |

Every claim remains `publishable: false` until independent review. No release acceptance is implied by inclusion in the working README.

### Source integration

The seven systems records for AWQ, DeepSpeed-Chat, vLLM, SGLang, OpenRLHF, HybridFlow/verl, and AReaL have subject-primary source records bound to exact immutable arXiv versions. All 14 quoted systems locators were checked against their recorded PDF pages. The 17 newly integrated feedback-interaction sources now meet the same digest-pinning standard as the original core and systems corpus.

The canonical project and taxonomy snapshots now advance together to July 13. Generated repository snapshots and deterministic figures were regenerated from the validated corpus.

## Visual reader

- Production: <https://awesome-post-training-reader.vercel.app>
- Public pages: cover, Chapters 1 through 13, references, and terminology.
- Structural checkpoint: 16 of 16 pages passed.
- Paper baseline: 112 arXiv papers with downloaded PDF artifacts.
- Citation checkpoint: 112 arXiv identifiers resolved, 74 other URLs checked, and zero citation-checker problems.
- Visual checkpoint: 32 desktop/mobile renders with zero hard issues, collisions, or clipping.
- Deployment checkpoint: production routes, assets, runtime behavior, citations, and PDF integrity smoke-tested.

The production reader is live and independently smoke-tested; repository publication does not change its deployment.

## Literature review

Planned title: **LLM Post-Training in 2026: Methods, Systems, and an Evidence Map of Model Recipes**.

The manuscript and PDF do not exist yet. The release gate requires:

- at least 60 deeply coded primary-source works;
- coverage across all ten taxonomy categories;
- duplicate, freshness, evidence, and conflict audits;
- an accepted organization and model census;
- generated method, reward, chronology, framework, and reproducibility tables;
- a venue-neutral LaTeX manuscript and built PDF;
- technical, editorial, and adversarial review.

## Pending tasks

### Priority 0: evidence integrity

- [x] Merge the four duplicated works at claim level.
- [ ] Complete test-time scaling, consolidation/capability preservation, and safety/reliability lanes.
- [ ] Reach at least 60 deeply coded primary-source works.
- [ ] Run independent producer/reviewer decisions and mark only accepted claims publishable.
- [ ] Keep canonical validation, generated outputs, and the full suite green as new records land.

### Priority 1: organization and model census

- [ ] Create at least 50 reviewed organization records.
- [ ] Create at least 30 reviewed model or product recipe records.
- [ ] Bind every displayed company/model claim to exact sources and evidence states.
- [ ] Reconcile the July 13 editorial atlas with the accepted census.

### Priority 1: reader and survey

- [x] Complete independent reader verification.
- [ ] Re-run reader gates at the release commit.
- [ ] Generate the survey tables and figures from accepted records.
- [ ] Draft and build the survey manuscript and PDF.
- [ ] Run technical, editorial, and adversarial review.

### Priority 2: release

- [ ] Review and integrate CI/release tooling.
- [ ] Run URL, freshness, checksum, content, privacy, and reproducibility audits.
- [ ] Assemble and verify release `2026.07.0`.
- [x] Publish the working Awesome repository independently of the unreleased survey bundle.
- [ ] Publish the first GitHub release and citation metadata.

## Verification snapshot

Verified on 2026-07-13:

- generated public surfaces: current;
- public README/ecosystem tests: 22 passed, 0 failed;
- full repository tests: 102 passed, 0 failed;
- canonical validation: passed;
- deterministic generated data: 10 files current;
- deterministic figure exports: 12 files current; both SVGs pass rendered visual audit;
- release network audit: 45 of 45 unique source and reader targets reachable, 0 warnings;
- strict assembly preflight: correctly blocked only by the unaccepted corpus (0/60 works, 0/50 organizations, 0/30 models, and no accepted taxonomy coverage);
- README local-link audit: 0 missing targets;
- GitHub desktop/mobile README render: passed;
- ecosystem desktop/mobile browser QA: passed;
- reader production: Ready and smoke-tested;
- paper-source digest coverage: 44 of 44 immutable PDF sources;
- GitHub repository visibility: public.
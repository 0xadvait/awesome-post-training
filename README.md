# Awesome LLM Post-Training

A schema-first, evidence-backed resource map of modern LLM post-training methods, systems, model recipes, organizations, benchmarks, and failure modes.

> This repository is under private construction. Its first public release is planned as `2026.07.0` after the corpus, organization census, survey, and release audits pass.

## Scope

This is the structured resources repository. It contains evidence records, review governance, deterministic generated references, figures, and the survey source. It is separate from the visual **Post-Training: a visual field guide to RL for language models** reader. The reader will be linked here only after its production deployment is verified.

## Visual maps

[![A calendar timeline of post-training releases from 2017 to 2026](figures/reader/decade-of-post-training-2017-2026.png)](figures/reader/decade-of-post-training-2017-2026.png)

*A decade of post-training. Circles are dated releases; diamonds are disclosed aggregate era markers with illustrative horizontal positions.*

[![A conceptual triangle mapping post-training methods to data, reward signal, and compute](figures/reader/three-currencies-of-post-training.png)](figures/reader/three-currencies-of-post-training.png)

*The three currencies of post-training. This is a conceptual map, not a quantitative plot.*

See the [reader visual maps collection](figures/reader/README.md) for long-form descriptions, provenance, dimensions, and checksums.

The release corpus will include:

- at least 60 deeply coded primary-source works across the ten-category taxonomy;
- at least 50 verified organizations and 30 model or product recipes;
- papers, methods, benchmarks, frameworks, environments, and exact supporting sources;
- disclosure and reproducibility assessments independent of evidence confidence;
- a generated method landscape, organization census, dashboards, and dated figures;
- the survey **LLM Post-Training in 2026: Methods, Systems, and an Evidence Map of Model Recipes**.

## Evidence contract

Every publishable structured field must resolve to a typed claim with an exact locator. Evidence state is subject-relative: an official paper may be primary for its method but only secondary for a different organization's implementation. Imported reader material is local-only review staging, remains `unverified`, and cannot enter canonical data without independent review.

Accepted records require two independent reviewers, a digest-bound decision, passing evidence and conflict checks, and current 45-day or 90-day verification. See [CONTRIBUTING.md](CONTRIBUTING.md), [the evidence policy](docs/methodology/evidence-policy.md), and [review governance](docs/governance/review-process.md).

## Local validation

```sh
npm ci
npm test
npm run validate
node scripts/review/validate-decisions.mjs
node scripts/generate.mjs --check
node scripts/render-figures.mjs --check
git diff --check
```

Reader-derived candidate extraction is intentionally ignored by Git. Generate it locally with `node scripts/import-reader.mjs`; review it before promoting any evidence.

## Release policy

The project is not yet ready for citation as a finished survey or dataset. Public release requires schema and governance validation, exact-locator evidence checks, duplicate and freshness audits, deterministic generated outputs, diagram collision audits, a production reader URL, and final human review.

Content, curated data, documentation, diagrams, and paper source are licensed under CC BY 4.0. Code, tests, schemas, and CI are licensed under Apache 2.0. Third-party papers, logos, trademarks, and linked artifacts are not relicensed.

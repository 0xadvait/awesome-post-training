# Disclosure and reproducibility scoring

Disclosure and reproducibility are scored independently. Public detail can be comprehensive without runnable artifacts, and runnable artifacts can exist beside incomplete reporting. Reviewers choose the highest tier whose complete threshold is supported by cited claims. Missing evidence does not receive optimistic credit.

## Disclosure rubric

Assess five domains: training data or trajectory construction, feedback and verifier design, optimization procedure, evaluation design and results, and system or deployment context.

| Tier | Required threshold |
|---|---|
| D0 | No usable technical detail is public in the checked subject-primary sources. |
| D1 | A high-level purpose or recipe is public, but four or more domains lack material detail. |
| D2 | At least two domains contain material design detail, but critical parameters, data provenance, or evaluation controls remain absent. |
| D3 | At least four domains are substantially described, including optimization and evaluation, with remaining omissions named in the rationale. |
| D4 | All five domains are comprehensively described with data provenance, objectives, important parameters, evaluation conditions, limitations, and versioned references. |

The rationale names evidence for satisfied domains and omissions that cap the score. `Not applicable` is allowed only when the record type makes a domain genuinely irrelevant, and it must be explained. Marketing breadth, paper length, or the number of citations does not raise the tier.

## Reproducibility rubric

Assess seven artifact classes: code, data, weights, configuration, environment, evaluation, and documentation. Also assess immutable versioning, license or access terms, and whether instructions form a coherent execution path.

| Tier | Required threshold |
|---|---|
| R0 | No usable implementation, data, or sufficiently detailed procedure is available. |
| R1 | A high-level procedure exists, but critical implementation details or executable artifacts are missing. |
| R2 | Substantial detail or partial artifacts support limited replication, but a critical artifact, configuration, environment, or evaluation path blocks full reproduction. |
| R3 | Versioned code and major artifacts, configuration, environment guidance, and evaluation detail support a serious independent attempt; remaining restrictions are stated. |
| R4 | All seven versioned artifact classes are available, access and licenses are recorded, and end-to-end instructions plus evaluation details support independent reproduction. |

Availability means a reviewer verified the artifact URL and immutable version. Announced, inaccessible, mutable-only, or license-unknown artifacts cannot satisfy R4. A hosted product demo is not an implementation artifact.

## Scoring review

The decision records both the tier present in the record and the reviewer-calculated tier. Acceptance requires equality. A disagreement about one tier step is a blocking finding until the rationale or record changes. Reviewers rescore after material artifact releases, license changes, source loss, new versions, or corrections.

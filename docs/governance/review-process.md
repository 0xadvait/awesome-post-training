# Review governance

## Roles and independence

The producer searches, screens, prepares the record, and answers findings. Two reviewers independently check scope, deduplication, sources, exact locators, evidence states, structured-field coverage, and scores. At least one reviewer must hold the `evidence` role and at least one must hold `methods` or `governance`. One person may not fill both review seats on a decision.

The producer cannot approve their own record. A reviewer discloses authorship, employment, funding, direct collaboration, financial interest, or close personal relationship connected to the subject. A disclosed conflict makes that person advisory only and requires a replacement reviewer.

## Decision lifecycle

1. The producer supplies a schema-valid record and a complete search and screening account.
2. Reviewers bind the decision to the complete record value using the canonical digest algorithm.
3. Reviewers record checks, scores, evidence transitions, and findings.
4. The decision outcome is `accept`, `revise`, `reject`, or `escalated`.
5. Any record change produces a different digest and requires a new decision.

An acceptance is compatible only when the record ID, digest, and `last_verified` date match; all acceptance checks pass; the disclosure and reproducibility tiers match; two eligible reviewers approve; no blocking finding remains; no human escalation is required; and the decision is within the applicable 45-day or 90-day window.

Historical decisions are immutable audit records. A later decision references its predecessor through `supersedes_decision_id`. Only the first decision for a record may leave that field null. Cycles count producer revision attempts within one review episode. After an `accept`, `reject`, or `escalated` outcome, reverification or reconsideration starts a new episode at cycle 1 and supersedes the prior terminal decision. Only one acceptance may be compatible with a current record.

## Three-cycle revision bound

Cycle 1 begins with the first complete reviewer decision. For `revise`, reviewers enumerate blocking findings with stable IDs. The producer response maps every blocking finding to a change, a cited rebuttal, or a declaration that it remains unresolved. Reviewers then issue the next decision against the new digest.

Cycle 2 and cycle 3 follow the same process. Scope may not silently expand between cycles. Newly discovered correctness, safety, provenance, or conflict problems may be added and must explain why they were not previously visible.

There is no producer revision cycle 4. If cycle 3 does not yield acceptance or rejection, the decision outcome is `escalated` and a human maintainer resolves the case. Cosmetic maintainer edits after acceptance are prohibited because they would invalidate the digest.

## Human escalation

Escalation is required for:

- unresolved reviewer disagreement on inclusion, deduplication, primary-source status, evidence state, or tier;
- unresolved blocking findings after cycle 3;
- inability to seat two independent reviewers;
- suspected fabrication, plagiarism, unsafe disclosure, legal restriction, privacy risk, or coordinated manipulation;
- ambiguous retractions, corrections, identity merges, or version histories that could erase material provenance;
- an exception request to a published policy.

The escalated decision records a reason code, summary, owner, and requested action. A human maintainer may accept, reject, request a policy change, or require a fresh review. The maintainer records the rationale in a new decision. Silence never counts as approval.

## Validator contract

The validator reads canonical producer shards and `review/decisions`. It does not write either location. It hashes JSON values after recursively sorting object keys while preserving array order, then prefixes the lowercase SHA-256 value with `sha256:`. Numbers, strings, booleans, and null use JSON serialization.

A curated canonical record with at least one publishable claim is governance-accepted and must have exactly one compatible `accept` decision. Imported or wholly nonpublishable records may have `revise` or `reject` history but do not require acceptance. An `accept` decision for a missing canonical record is invalid.

# Contributing

Contributions are reviewed as evidence-bearing changes, not as list additions. By submitting a contribution, you agree that the repository may preserve the review decision and source metadata needed to reproduce it.

## Before opening a pull request

1. Read [search and screening](docs/methodology/search-and-screening.md), [evidence policy](docs/methodology/evidence-policy.md), and [scoring rubrics](docs/methodology/scoring-rubrics.md).
2. Search canonical records by title, aliases, DOI, arXiv identifier, repository URL, and organization or model name.
3. Record the query families, databases, dates, result counts, and screening disposition in the review decision.
4. Add or update the smallest producer shard needed for the candidate. Do not edit generated files.
5. Cite every material structured field through a claim with a typed exact locator. A URL alone is not evidence.
6. Run the core data validator and the review validator.

## Required pull request content

Every data contribution must provide:

- the affected record IDs and whether each is new, revised, merged as a duplicate, or retired;
- the candidate discovery route and complete search log;
- an inclusion rationale and all considered exclusion criteria;
- stable identifiers and the arXiv or publication version reviewed;
- subject-relative primary sources for claims marked `confirmed_primary`;
- exact locators for every citation;
- an explanation for every inference, conflict, absence claim, promotion, or demotion;
- independently justified disclosure and reproducibility scores;
- artifact versions, licenses, and access dates where applicable;
- disclosure of contributor conflicts, employment, funding, or authorship relationships;
- successful validation output.

The pull request author is the producer and cannot count as either of the two reviewers. Reviewers must disclose conflicts. A conflicted reviewer may provide context but cannot approve acceptance.

## Review and revision

The first review is cycle 1. A producer may respond to blocking findings in at most three producer revision cycles. Each response must map every finding ID to a change, evidence-backed rebuttal, or explicit nonresolution. Reviewers issue a new decision bound to the revised record digest.

If blocking findings remain after cycle 3, if reviewers disagree on inclusion or evidence state, or if a conflict of interest prevents independent review, the case goes to human escalation. Maintainers may reject a contribution earlier when it is out of scope, unverifiable, unsafe to publish, or duplicative without added evidence.

## Validation

Run:

```sh
npm test
node scripts/validate-data.mjs
node scripts/review/validate-decisions.mjs
git diff --check
```

The review validator is read-only. An accepted producer record must have exactly one current compatible acceptance decision. Older decisions remain audit history but do not authorize a changed record.

## Style and licensing

Use direct prose, ISO dates, HTTPS source URLs, stable identifiers, and repository vocabulary. Do not use promotional language, unqualified rankings, em dashes, or unresolved markers. Content and curated data are contributed under CC BY 4.0. Code is contributed under Apache 2.0.

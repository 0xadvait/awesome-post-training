# Evidence policy

## Claim-level evidence

Every material structured value is connected to one or more claims through JSON Pointers in `supports`. Each citation names a registered source, states whether the source supports, contradicts, or contextualizes the claim, and supplies a typed exact locator.

An exact locator identifies the smallest stable source region that lets a reviewer verify the statement:

- PDF: page plus section, figure, table, equation, paragraph, or a short quote;
- repository: immutable revision, path, and inclusive line range;
- HTML: heading or fragment plus a short quote;
- media: start timestamp and, when useful, end timestamp or transcript quote;
- dataset: immutable version and exact key.

Home pages, search snippets, `README`, `documentation`, `abstract`, branch names, `latest`, and similar generic positions are not exact locators. A citation must support the field as represented, not merely discuss the same topic.

## Subject-relative primary sources

Primary status is relative to the record subject and claim. A paper is primary for its own methods and reported results. An official repository is primary for its files and releases. An organization is primary for its own announcement, but not automatically for independent performance or safety claims. A benchmark author is primary for the benchmark definition, while a model developer is primary for its own submitted score and not for the benchmark's general validity.

The source registry records this relation in `primary_for`. `confirmed_primary` requires a supporting exact citation from a source whose `primary_for` includes the record ID. First-party marketing does not become sufficient merely because it is primary. Claims beyond the source's direct knowledge must be qualified, corroborated, or assigned another evidence state.

## Evidence states

- `confirmed_primary`: a subject-primary source directly supports the represented claim at an exact locator.
- `reported_secondary`: a nonprimary source directly reports the claim at an exact locator, and primary confirmation is absent.
- `inferred`: the repository draws a limited analytical conclusion from located evidence, and the qualification explains the reasoning.
- `conflicting`: at least two sources with different positions cannot be reconciled without suppressing a material disagreement.
- `not_disclosed`: a checked subject-primary source omits or explicitly withholds the relevant information, and the qualification identifies what was checked.
- `unverified`: the item has not completed evidence review and is not publishable.

`Not found` is not equivalent to `not_disclosed`. The latter requires an identified primary source, a relevant exact location or documented search region, and an explicit absence qualification.

## Promotion and demotion

Evidence changes state only through a new decision bound to the changed record digest. Each event records the claim ID, previous state, next state, reason, and supporting citation IDs or finding IDs.

Allowed promotions include:

- `unverified` to any reviewed state after full claim review;
- `reported_secondary` to `confirmed_primary` when subject-primary support is located;
- `inferred` to a directly supported state when the direct statement is found;
- `conflicting` to a supported state when the disagreement is resolved and the record preserves the resolution.

Required demotions include:

- `confirmed_primary` to `conflicting` when credible contradictory evidence cannot be reconciled;
- any supported state to `unverified` when its locator breaks, the cited version changes materially, or source identity cannot be re-established;
- `confirmed_primary` to `reported_secondary` when the source was incorrectly classified as primary;
- any state to `inferred` when the source supports premises but not the represented conclusion.

Promotion is never based on source count alone. Demotion does not delete the old decision or conceal the reason.

## Conflicts

A conflicting claim needs at least two distinct sources and at least one supporting and one contradicting position. The qualification states the precise disagreement, comparable conditions, dates, and any likely explanation. Reviewers must not average incompatible results or select a preferred source without a documented basis.

Resolve a conflict only when a later correction, matched-condition analysis, authoritative version history, or explicit retraction explains it. Otherwise retain `conflicting`, keep the claim narrowly worded, and schedule rechecking.

## Staleness

Verification age is measured from `last_verified` to the census or review date. A broken URL, mutable artifact, changed official page, new arXiv version, correction, retraction, or material contradiction makes evidence stale immediately regardless of age.

Records in the organization and model census receive a 45-day check. If no verification occurs by day 45, they are flagged stale and excluded from current census counts until reverified. Other accepted records receive a 90-day check. At day 90, their acceptance is incompatible for current publication until a new review confirms or updates the record. The maintenance process may use shorter intervals for volatile sources.

# Maintenance cadence

All cadence checks use UTC calendar dates and leave an auditable decision or issue reference.

## Weekly

- Run schema, review-decision, exact-locator, and link validation.
- Triage new candidates, contested exclusions, broken sources, corrections, and retractions.
- Check for new arXiv versions and changed official artifacts for records touched in the prior 30 days.
- Assign independent reviewers and identify decisions approaching a revision deadline.

## Monthly

- Reproduce a sample of search queries and audit a sample of accepted exact locators.
- Review every unresolved conflict and every evidence promotion or demotion from the month.
- Recalculate staleness and suspend census entries older than 45 days.
- Review source access, immutable artifact versions, licenses, and reviewer conflicts.
- Publish counts for candidates, exclusions by reason, acceptances, revisions, rejections, escalations, and stale records.

## Quarterly

- Repeat the structured topic searches across every taxonomy category.
- Audit duplicate clusters, arXiv to venue merges, aliases, and successor relationships.
- Rescore disclosure and reproducibility for a stratified sample from every record type.
- Reverify all noncensus accepted records before they reach 90 days.
- Review policy exceptions, reviewer independence, cycle counts, and escalation outcomes.
- Record coverage gaps and approve any methodology or rubric changes before applying them.

## Census age rules

Organization and model records are census records. They become stale 45 days after `last_verified`. On day 46 they must not contribute to current census counts until reverified and accepted against the new digest.

All other accepted records become stale 90 days after `last_verified`. On day 91 they are incompatible with current acceptance until reverified. Immediate-staleness events in the evidence policy override both windows.

When a scheduled run is missed, the next run covers the entire missed interval. Maintainers do not reset age by changing a date alone. Reverification requires checking sources, versions, locators, evidence states, scores, and conflicts, followed by a compatible decision.

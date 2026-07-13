## Contribution summary

Describe the evidence-bearing change and list every affected record ID.

## Record disposition

- [ ] New record
- [ ] Revised record
- [ ] Duplicate merge
- [ ] Retirement or correction
- [ ] Governance, schema, test, or documentation change only

## Search and screening

- [ ] I recorded search dates, coverage, sources, exact queries, filters, and result counts.
- [ ] I applied every inclusion criterion and recorded applicable exclusion reasons.
- [ ] I checked titles, aliases, stable identifiers, and artifact URLs for duplicates.
- [ ] I checked the latest arXiv or publication version and documented the version relationship.

Summarize the discovery route and screening result.

## Evidence and scoring

- [ ] Every material field is supported by a claim and typed exact locator.
- [ ] Every `confirmed_primary` claim uses a source that is primary for this record subject.
- [ ] Inferences, conflicts, absence claims, promotions, and demotions are explicitly qualified.
- [ ] Disclosure and reproducibility were scored independently against the published rubrics.
- [ ] Artifact versions, access status, and licenses were checked where applicable.

List evidence-state or score changes and their reasons.

## Independence and disclosure

State producer authorship, employment, funding, financial, collaboration, or personal conflicts connected to the record. Write `No conflict is known` when none applies.

## Validation

- [ ] `node scripts/validate-data.mjs`
- [ ] `node scripts/review/validate-decisions.mjs`
- [ ] `node --test`
- [ ] `git diff --check`
- [ ] Generated files were not edited by hand.

Paste the exact command results.

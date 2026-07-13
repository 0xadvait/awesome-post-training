# Search and screening methodology

## Scope question

Searches answer a bounded question: which public records materially describe LLM post-training methods, systems, model recipes, organizations, benchmarks, frameworks, environments, artifacts, or documented failure modes? A candidate must contribute structured knowledge within the repository taxonomy and must be supportable from public, locatable evidence.

## Search protocol

The producer records the following before screening:

1. Search date and reviewer-visible search owner.
2. Snapshot date and coverage interval.
3. Every searched database, index, repository, official site, citation graph, conference program, and imported bibliography.
4. Exact query strings grouped into concept, named-entity, citation-chaining, and artifact queries.
5. Filters, sort order, result count before deduplication, and result count after deduplication.
6. Candidate identifiers and disposition: include, exclude, duplicate, merge, or awaiting evidence.
7. For excluded candidates, one or more enumerated exclusion reasons.

At minimum, a topic search combines one post-training term with one technique, evidence, system, or entity term. Named candidates also receive exact-title, author, organization, DOI, arXiv, and repository searches when those identifiers exist. Producers perform backward citation chaining from the primary report and forward chaining from a scholarly index when available. Official artifact and model pages are searched separately because paper indexes do not cover all operational releases.

Search logs live inside review decisions. A reproducibility check passes only when another reviewer can repeat the recorded strings and understand how the result set was reduced.

## Inclusion criteria

A candidate is included only when all applicable conditions hold:

- it concerns post-training of an LLM or a directly reusable post-training component;
- it adds a record or materially changes structured fields, evidence, artifacts, failure modes, or relationships;
- at least one claim has a public source with a typed exact locator;
- the record subject is identifiable by a stable title, name, identifier, or official URL;
- the candidate can be classified in the current taxonomy without inventing an unapproved category;
- legal, privacy, and security review does not prohibit publishing the supplied detail.

Organizations qualify through documented post-training research, systems, models, data, evaluations, or infrastructure. General company profiles do not qualify. Models qualify when post-training details or artifacts can be identified. Papers that merely mention post-training without a material method, result, analysis, or artifact do not qualify.

## Exclusion criteria

Use one or more of these decision codes:

- `out_of_scope`: no material connection to LLM post-training;
- `insufficient_evidence`: no public source with an exact locator supports a material claim;
- `duplicate_work`: the same intellectual work is already represented and the candidate adds no material version change;
- `non_llm_only`: the contribution concerns systems with no justified LLM applicability;
- `mention_only`: post-training appears only as background or an unsupported label;
- `unresolvable_identity`: the subject cannot be distinguished from similarly named work;
- `prohibited_detail`: publishing the detail creates a legal, privacy, or security problem;
- `withdrawn_or_retracted`: the work is withdrawn or retracted and is not being retained specifically to document that status.

Exclusion is not a quality judgment. A later decision may include the candidate when new evidence resolves the stated reason.

## Deduplication and versions

Deduplicate first by DOI, arXiv base identifier without the version suffix, and immutable repository identity. Then compare normalized title, authors, organization, release date, aliases, method description, and artifact URLs. Similar titles alone do not prove duplication.

One intellectual work has one paper record. arXiv revisions such as `v1` and `v2` are versions of that record, not separate records. The reviewed version must be recorded, and the latest public version must be checked on the review date. A conference or journal version is merged into the same record when it is substantially the same work. Preserve all stable identifiers and use the version containing the evidence actually cited.

Create related records instead of merging when a successor has a distinct name, materially different method or evaluation, a separate official release identity, or explicit authorship claims that it is a new work. When uncertain, keep candidates separate and escalate rather than erase provenance.

If a newer version changes a claim, locator, result, artifact, disclosure score, or reproducibility score, the record digest changes and the prior acceptance becomes incompatible. The record must be reviewed again.

## Screening order

Screen title and metadata, then abstract or official summary, then full text and artifacts. Two independent reviewers must agree on acceptance. One reviewer may perform initial exclusion for an obvious scope failure, but a contested exclusion receives a second review. Reviewer disagreement is preserved in findings and follows the escalation rules.

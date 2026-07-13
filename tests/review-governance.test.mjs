import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { parse as parseYaml } from "yaml";

import {
  canonicalJson,
  isGovernanceAcceptedRecord,
  recordDigest,
  validateReviewGovernance
} from "../scripts/review/validate-decisions.mjs";

const root = path.resolve(import.meta.dirname, "..");

async function yaml(relativePath) {
  return parseYaml(await readFile(path.join(root, relativePath), "utf8"));
}

function clone(value) {
  return structuredClone(value);
}

const fixtures = Promise.all([
  yaml("tests/fixtures/review/record.yaml"),
  yaml("review/templates/review-decision.yaml")
]);

async function acceptedFixture(overrides = {}) {
  const [fixtureRecord, fixtureTemplate] = await fixtures;
  const record = { ...clone(fixtureRecord), ...clone(overrides.record ?? {}) };
  const decision = clone(fixtureTemplate);
  decision.decision_id = overrides.decision_id ?? "review:governance-fixture-cycle-1";
  decision.record_id = record.id;
  decision.record_digest = recordDigest(record);
  decision.record_last_verified = record.last_verified;
  decision.reviewed_at = overrides.reviewed_at ?? record.last_verified;
  decision.search.searched_at = decision.reviewed_at;
  decision.search.coverage_start = null;
  decision.search.coverage_end = decision.reviewed_at;
  decision.outcome = "accept";
  decision.reviewers.forEach((reviewer) => { reviewer.approved = true; });
  decision.evidence.exact_locator_check = "pass";
  decision.checks.field_support_complete = true;
  decision.findings = [];
  decision.scores.disclosure.recorded = record.disclosure.tier;
  decision.scores.disclosure.assessed = record.disclosure.tier;
  decision.scores.reproducibility.recorded = record.reproducibility.tier;
  decision.scores.reproducibility.assessed = record.reproducibility.tier;
  return { record, decision };
}

function entries(...decisions) {
  return decisions.map((decision, index) => ({ file: `memory/decision-${index + 1}.yaml`, decision }));
}

function keywords(validation) {
  return new Set(validation.errors.map(({ keyword }) => keyword));
}

test("canonical JSON sorts object keys, preserves array order, and produces stable SHA-256 digests", () => {
  assert.equal(canonicalJson({ z: 1, a: { d: 2, b: 1 }, values: [2, 1] }), '{"a":{"b":1,"d":2},"values":[2,1],"z":1}');
  assert.equal(recordDigest({ b: 2, a: 1 }), recordDigest({ a: 1, b: 2 }));
  assert.notEqual(recordDigest({ values: [1, 2] }), recordDigest({ values: [2, 1] }));
  assert.match(recordDigest({ a: 1 }), /^sha256:[a-f0-9]{64}$/);
});

test("the review decision template is schema-valid and semantically valid as a revision", async () => {
  const [, template] = await fixtures;
  const validation = await validateReviewGovernance({ root, records: [], decisions: entries(clone(template)), asOf: "2026-07-13" });
  assert.deepEqual(validation.errors, []);
});

test("a curated record with a publishable claim requires exactly one compatible acceptance", async () => {
  const { record, decision } = await acceptedFixture();
  assert.equal(isGovernanceAcceptedRecord(record), true);
  assert.equal((await validateReviewGovernance({ root, records: [record], decisions: entries(decision), asOf: "2026-07-13" })).valid, true);

  const absent = await validateReviewGovernance({ root, records: [record], decisions: [], asOf: "2026-07-13" });
  assert(keywords(absent).has("reviewDecision"));

  const changed = clone(record);
  changed.claims[0].id = "claim:changed-after-review";
  const mismatch = await validateReviewGovernance({ root, records: [changed], decisions: entries(decision), asOf: "2026-07-13" });
  assert(keywords(mismatch).has("reviewDecision"));
});

test("imported and wholly nonpublishable records do not require acceptance", async () => {
  const { record } = await acceptedFixture();
  const imported = clone(record);
  imported.ingestion.mode = "imported";
  const withheld = clone(record);
  withheld.id = "method:withheld-fixture";
  withheld.claims[0].publishable = false;
  const validation = await validateReviewGovernance({ root, records: [imported, withheld], decisions: [], asOf: "2026-07-13" });
  assert.deepEqual(validation.errors, []);
});

test("acceptance enforces reviewer independence, passing checks, evidence checks, and score compatibility", async () => {
  const { record, decision } = await acceptedFixture();
  decision.reviewers[1].id = decision.reviewers[0].id;
  decision.reviewers[0].conflict_status = "disclosed";
  decision.reviewers[0].approved = false;
  decision.checks.conflicts_handled = false;
  decision.evidence.subject_primary_check = "not_applicable";
  decision.scores.disclosure.assessed = "D3";
  decision.findings.push({
    id: "finding:open-blocker",
    severity: "blocking",
    status: "open",
    code: "primary_source",
    path: "/claims/0",
    message: "A subject-primary source has not been confirmed."
  });
  const validation = await validateReviewGovernance({ root, records: [record], decisions: entries(decision), asOf: "2026-07-13" });
  assert.deepEqual(
    new Set(["independence", "acceptance", "blockingFinding", "scoreAgreement", "reviewDecision"]),
    new Set([...keywords(validation)].filter((keyword) => ["independence", "acceptance", "blockingFinding", "scoreAgreement", "reviewDecision"].includes(keyword)))
  );
});

test("screening counts, inclusion criteria, duplicate policy, and evidence transitions are checked", async () => {
  const [, template] = await fixtures;
  const decision = clone(template);
  decision.search.results_before_deduplication = 1;
  decision.search.results_after_deduplication = 2;
  decision.search.inclusion_criteria_met = ["post_training_scope"];
  decision.search.exclusion_reasons = ["mention_only"];
  decision.search.candidate_disposition = "merge";
  decision.search.duplicate_check.result = "unique";
  decision.search.duplicate_check.related_record_ids = [];
  decision.evidence.events.push({
    claim_id: "claim:governance-fixture",
    from: "reported_secondary",
    to: "reported_secondary",
    reason: "The evidence classification was reviewed without a supporting change.",
    references: ["finding:evidence-state"]
  });
  const validation = await validateReviewGovernance({ root, records: [], decisions: entries(decision), asOf: "2026-07-13" });
  assert(keywords(validation).has("count"));
  assert(keywords(validation).has("duplicatePolicy"));
  assert(keywords(validation).has("evidenceTransition"));
});

test("decision chains are consecutive and cycle 3 cannot request another producer revision", async () => {
  const [, template] = await fixtures;
  const first = clone(template);
  first.decision_id = "review:bounded-cycle-1";
  const second = clone(template);
  second.decision_id = "review:bounded-cycle-2";
  second.cycle = 2;
  second.supersedes_decision_id = first.decision_id;
  const unanswered = await validateReviewGovernance({ root, records: [], decisions: entries(first, second), asOf: "2026-07-13" });
  assert(keywords(unanswered).has("producerResponse"));
  second.producer_response = [{
    finding_id: "finding:sample-exact-locator",
    disposition: "changed",
    response: "The exact locator was revised before the second review cycle."
  }];
  const third = clone(template);
  third.decision_id = "review:bounded-cycle-3";
  third.cycle = 3;
  third.supersedes_decision_id = second.decision_id;
  third.producer_response = [{
    finding_id: "finding:sample-exact-locator",
    disposition: "unresolved",
    response: "The exact locator remains unavailable after the third producer response."
  }];
  const invalid = await validateReviewGovernance({ root, records: [], decisions: entries(first, second, third), asOf: "2026-07-13" });
  assert(keywords(invalid).has("cycleLimit"));

  third.outcome = "escalated";
  third.human_escalation = {
    required: true,
    reason_code: "cycle_limit",
    summary: "Blocking exact-locator findings remain unresolved after the third cycle.",
    owner: "governance-maintainer",
    requested_action: "Issue a final human acceptance or rejection decision."
  };
  const valid = await validateReviewGovernance({ root, records: [], decisions: entries(first, second, third), asOf: "2026-07-13" });
  assert.deepEqual(valid.errors, []);
});

test("reverification restarts at cycle 1 and supersedes a terminal decision", async () => {
  const [, template] = await fixtures;
  const rejected = clone(template);
  rejected.decision_id = "review:terminal-history";
  rejected.outcome = "reject";
  const reconsidered = clone(template);
  reconsidered.decision_id = "review:reconsidered-cycle-1";
  reconsidered.supersedes_decision_id = rejected.decision_id;
  const validation = await validateReviewGovernance({ root, records: [], decisions: entries(rejected, reconsidered), asOf: "2026-07-13" });
  assert.deepEqual(validation.errors, []);
});

test("45-day census and 90-day general record boundaries are exact", async () => {
  const census = await acceptedFixture({
    record: { id: "organization:age-fixture", type: "organization", last_verified: "2026-01-01" },
    decision_id: "review:organization-age-fixture"
  });
  assert.equal((await validateReviewGovernance({ root, records: [census.record], decisions: entries(census.decision), asOf: "2026-02-15" })).valid, true);
  assert(keywords(await validateReviewGovernance({ root, records: [census.record], decisions: entries(census.decision), asOf: "2026-02-16" })).has("staleReview"));

  const general = await acceptedFixture({
    record: { last_verified: "2026-01-01" },
    decision_id: "review:general-age-fixture"
  });
  assert.equal((await validateReviewGovernance({ root, records: [general.record], decisions: entries(general.decision), asOf: "2026-04-01" })).valid, true);
  assert(keywords(await validateReviewGovernance({ root, records: [general.record], decisions: entries(general.decision), asOf: "2026-04-02" })).has("staleReview"));
});

test("accept decisions cannot reference a missing canonical record", async () => {
  const { decision } = await acceptedFixture();
  const validation = await validateReviewGovernance({ root, records: [], decisions: entries(decision), asOf: "2026-07-13" });
  assert(keywords(validation).has("reference"));
});

test("repository review directory and current empty canonical corpus validate through the CLI contract", async () => {
  const project = await yaml("data/project.yaml");
  const validation = await validateReviewGovernance({ root });
  assert.deepEqual(validation.errors, []);
  assert.equal(validation.asOf, project.snapshot_date);
});

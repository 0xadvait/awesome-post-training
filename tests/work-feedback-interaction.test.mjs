import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import path from "node:path";
import test from "node:test";
import { promisify } from "node:util";

import {
  analyzeFeedbackInteractionCorpus,
  laneCategories,
  minimumPerCategory,
  minimumWorkCount
} from "../scripts/check-work-feedback-interaction.mjs";
import { createSchemaValidators, loadDocument, repositoryRoot } from "../scripts/lib/repository.mjs";

const execFileAsync = promisify(execFile);
const analysis = analyzeFeedbackInteractionCorpus();

test("producer ledger is schema-valid and uses governance merge vocabulary", async () => {
  const validators = await createSchemaValidators();
  const submission = await loadDocument(path.join(repositoryRoot, "review/submissions/work-feedback-interaction/submission.yaml"));
  assert.equal(validators.workSubmission(submission), true, JSON.stringify(validators.workSubmission.errors));
  const invalid = structuredClone(submission);
  invalid.works.find(({ disposition }) => disposition === "merge").disposition = "merged_into_existing";
  assert.equal(validators.workSubmission(invalid), false);
});

test("feedback-interaction shards pass the final schema and deterministic count thresholds", async () => {
  const result = await analysis;
  assert.equal(result.valid, true, result.issues.map(({ code, message }) => `[${code}] ${message}`).join("\n"));
  assert(result.records.length >= minimumWorkCount);
  assert.equal(result.records.length, 21);
  assert.equal(result.sources.length, 21);
  assert.equal(result.resolvedWorks.length, 21);
  assert.equal(result.includedCount, 17);
  assert.equal(result.mergedCount, 4);
  assert.deepEqual(result.categoryCounts, Object.fromEntries(laneCategories.map((category) => [category, 7])));
  assert(Object.values(result.categoryCounts).every((count) => count >= minimumPerCategory));
});

test("each coded work has immutable subject-primary evidence, qualifications, and a failure mode", async () => {
  const result = await analysis;
  for (const { work, record, source, claim: reviewClaim } of result.resolvedWorks) {
    assert(record, work.record_id);
    assert(source, work.source_id);
    const candidateId = work.candidate_record_id ?? work.record_id;
    const claimId = `${candidateId.replace(/^paper:/, "claim:")}-technical`;
    assert.equal(reviewClaim?.id, claimId);
    assert.equal(record.ingestion.verification_status, "confirmed_primary");
    assert(record.failure_modes.length > 0, record.id);
    assert(reviewClaim, claimId);
    assert.equal(reviewClaim.evidence_state, "confirmed_primary");
    assert.equal(reviewClaim.publishable, false);
    assert(reviewClaim.qualification.length >= 20, reviewClaim.id);
    assert(source.primary_for.includes(record.id), source.id);
    assert.match(source.identifiers.sha256, /^[a-f0-9]{64}$/);
    assert(reviewClaim.citations.some(({ source_id, position, locator }) => source_id === source.id && position === "supports" && locator.type === "pdf" && locator.page >= 1 && locator.quote.length >= 8), reviewClaim.id);
    if (work.disposition === "merge") {
      assert(work.candidate_record_id.startsWith("paper:feedback-interaction-"));
      assert(work.candidate_source_id.startsWith("source:feedback-interaction-"));
    }
  }
  assert(result.sources.every(({ url }) => /\/pdf\/\d{4}\.\d{4,5}v\d+$/.test(url)));
});

test("category audit covers process and outcome credit, tools, multi-agent learning, and embodied control", async () => {
  const { resolvedWorks } = await analysis;
  const byCategory = (category) => resolvedWorks.flatMap(({ work, record }) => work.primary_category === category && record ? [record] : []);
  const rewards = byCategory("rewards-verifiers-credit-assignment");
  assert(rewards.some(({ reward_granularity }) => reward_granularity.includes("step")));
  assert(rewards.some(({ reward_granularity }) => reward_granularity.includes("outcome")));
  assert(rewards.some(({ verifier_types }) => verifier_types.includes("learned_model")));
  assert(rewards.some(({ verifier_types }) => verifier_types.includes("execution_based")));
  const agents = byCategory("agentic-interactive-learning");
  assert(agents.some(({ id }) => id.endsWith("maporl")));
  assert(agents.filter(({ feedback_sources }) => feedback_sources.includes("tool")).length >= 3);
  const multimodal = byCategory("multimodal-embodied-learning");
  assert(multimodal.every(({ modalities }) => modalities.includes("multimodal")));
  assert(multimodal.filter(({ environment }) => environment.setting === "real_world").length >= 3);
  assert(multimodal.filter(({ modalities }) => modalities.includes("sensor") && modalities.includes("action")).length >= 3);
});

test("focused checker CLI reports the balanced lane corpus", async () => {
  const checker = path.join(repositoryRoot, "scripts/check-work-feedback-interaction.mjs");
  const { stdout, stderr } = await execFileAsync(process.execPath, [checker], { cwd: repositoryRoot });
  assert.equal(stderr, "");
  assert.match(stdout, /PASS feedback-interaction review ledger: 21 works \(17 canonical additions, 4 evidence-preserving merges\)\./);
  for (const category of laneCategories) assert.match(stdout, new RegExp(`PASS ${category}: 7 works\\.`));
});

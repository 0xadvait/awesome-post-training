#!/usr/bin/env node

import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  createSchemaValidators,
  loadCanonicalRepository,
  loadDocument,
  repositoryRoot,
  validateRepositoryDocument
} from "./lib/repository.mjs";

export const laneCategories = Object.freeze([
  "rewards-verifiers-credit-assignment",
  "agentic-interactive-learning",
  "multimodal-embodied-learning"
]);

export const minimumWorkCount = 20;
export const minimumPerCategory = 6;

function duplicateValues(values, normalize = (value) => value) {
  const seen = new Set();
  const duplicates = [];
  for (const value of values) {
    const normalized = normalize(value);
    if (seen.has(normalized)) duplicates.push(value);
    seen.add(normalized);
  }
  return duplicates;
}

function addCheck(issues, condition, code, message) {
  if (!condition) issues.push({ code, message });
}

function hasAny(record, field, values) {
  return values.some((value) => record[field].includes(value));
}

function arxivVersion(source) {
  const rawIdentifier = source?.identifiers?.arxiv;
  if (typeof rawIdentifier !== "string") return null;
  const identifier = rawIdentifier.trim().replace(/^arxiv\s*:\s*/i, "");
  if (/v\d+$/i.test(identifier)) return identifier;
  const version = source.identifiers.version;
  return typeof version === "string" && /^v\d+$/i.test(version) ? `${identifier}${version}` : null;
}

function reviewClaimId(work) {
  return `${(work.candidate_record_id ?? work.record_id).replace(/^paper:/, "claim:")}-technical`;
}

export async function analyzeFeedbackInteractionCorpus(root = repositoryRoot) {
  const project = await loadDocument(path.join(root, "data/project.yaml"));
  const taxonomy = await loadDocument(path.join(root, "data/taxonomy.yaml"));
  const validators = await createSchemaValidators(root);
  const canonical = await loadCanonicalRepository({ root, project, taxonomy });
  const submission = await loadDocument(path.join(root, "review/submissions/work-feedback-interaction/submission.yaml"));
  const submissionValid = validators.workSubmission(submission);
  const schemaErrors = [...canonical.errors];
  if (schemaErrors.length === 0) schemaErrors.push(...validateRepositoryDocument(canonical.document, {
    validator: validators.repository,
    taxonomy,
    project,
    file: "feedback-interaction canonical corpus"
  }));
  const issues = [
    ...schemaErrors.map(({ keyword, message }) => ({ code: keyword, message })),
    ...(submissionValid ? [] : validators.workSubmission.errors.map(({ instancePath, keyword, message }) => ({
      code: `submission-${keyword}`,
      message: `${instancePath || "/"} ${message}`
    })))
  ];
  const recordsById = new Map(canonical.document.records.map((record) => [record.id, record]));
  const sourcesById = new Map(canonical.document.sources.map((source) => [source.id, source]));
  const works = submission.works ?? [];
  const resolvedWorks = works.map((work) => {
    const record = recordsById.get(work.record_id) ?? null;
    const source = sourcesById.get(work.source_id) ?? null;
    const claim = record?.claims.find(({ id }) => id === reviewClaimId(work)) ?? null;
    return { work, record, source, claim };
  });
  const records = resolvedWorks.map(({ record }) => record).filter(Boolean);
  const sources = resolvedWorks.map(({ source }) => source).filter(Boolean);
  const reviewClaims = resolvedWorks.map(({ claim }) => claim).filter(Boolean);
  const categoryCounts = Object.fromEntries(laneCategories.map((category) => [category, 0]));
  for (const work of works) categoryCounts[work.primary_category] = (categoryCounts[work.primary_category] ?? 0) + 1;
  const includedCount = works.filter(({ disposition }) => disposition === "include").length;
  const mergedCount = works.filter(({ disposition }) => disposition === "merge").length;

  addCheck(issues, works.length >= minimumWorkCount, "work-count", `expected at least ${minimumWorkCount} reviewed works, found ${works.length}`);
  addCheck(issues, works.length === 21, "deterministic-count", `expected the reviewed 21-work ledger, found ${works.length}`);
  addCheck(issues, records.length === works.length, "record-resolution", "every reviewed work must resolve to one canonical record");
  addCheck(issues, sources.length === works.length, "source-resolution", "every reviewed work must resolve to one canonical subject-primary source");
  addCheck(issues, includedCount === 17 && mergedCount === 4, "merge-accounting", `expected 17 included additions and 4 merges, found ${includedCount} and ${mergedCount}`);
  addCheck(issues, works.every(({ disposition }) => ["include", "merge"].includes(disposition)), "disposition", "works must use the governance disposition vocabulary include or merge");
  addCheck(issues, works.every(({ disposition, duplicate_result: result }) => (disposition === "include" && result === "unique") || (disposition === "merge" && result === "same_work")), "duplicate-vocabulary", "include decisions must be unique and merge decisions must identify the same work");
  for (const category of laneCategories) {
    addCheck(issues, categoryCounts[category] >= minimumPerCategory, "category-threshold", `${category} has ${categoryCounts[category] ?? 0} works`);
    addCheck(issues, categoryCounts[category] === 7, "category-balance", `${category} must contain the reviewed set of 7 works`);
  }
  addCheck(issues, duplicateValues(records.map(({ id }) => id)).length === 0, "duplicate-record", "record IDs must be unique");
  addCheck(issues, duplicateValues(records.map(({ name }) => name), (name) => name.toLowerCase().replaceAll(/[^a-z0-9]+/g, "")).length === 0, "duplicate-title", "normalized titles must be unique");
  addCheck(issues, duplicateValues(sources.map((source) => arxivVersion(source)?.replace(/v\d+$/i, ""))).length === 0, "duplicate-arxiv", "base arXiv identifiers must be unique");

  for (const { work, record, source, claim } of resolvedWorks) {
    addCheck(issues, Boolean(record), "record-resolution", `missing canonical record ${work.record_id}`);
    addCheck(issues, Boolean(source), "source-resolution", `missing canonical source ${work.source_id}`);
    if (!record || !source) continue;
    const version = arxivVersion(source);
    addCheck(issues, record.categories.includes(work.primary_category), "category-resolution", `${record.id} does not retain reviewed category ${work.primary_category}`);
    addCheck(issues, source.primary_for.includes(record.id), "subject-primary", `${source.id} is not primary for ${record.id}`);
    addCheck(issues, version !== null && source.url === `https://arxiv.org/pdf/${version}`, "immutable-source", `${source.id} must name one immutable arXiv version`);
    addCheck(issues, /^[a-f0-9]{64}$/.test(source.identifiers?.sha256 ?? ""), "digest-pinned-source", `${source.id} must record the SHA-256 digest of its immutable PDF`);
    addCheck(issues, work.version_reviewed === `arXiv:${version}`, "version-resolution", `${work.record_id} ledger version does not match ${source.id}`);
    addCheck(issues, work.evidence_state === "confirmed_primary" && work.publishable === false, "submission-evidence-state", `${work.record_id} ledger entry must remain confirmed_primary and nonpublishable`);
    addCheck(issues, Boolean(claim), "review-claim", `${record.id} lacks preserved review claim ${reviewClaimId(work)}`);
    if (claim) {
      addCheck(issues, claim.evidence_state === "confirmed_primary", "primary-claim", `${claim.id} must remain confirmed_primary`);
      addCheck(issues, claim.publishable === false, "review-gate", `${claim.id} must remain nonpublishable pending independent review`);
      addCheck(issues, claim.citations.some(({ source_id: sourceId, position, locator }) => sourceId === source.id && position === "supports" && locator.type === "pdf" && Number.isInteger(locator.page) && typeof locator.quote === "string"), "exact-locator", `${claim.id} must retain page-and-quote support from ${source.id}`);
    }
    addCheck(issues, record.failure_modes.length >= 1, "failure-mode", `${record.id} lacks a source-grounded failure mode`);
    const codedValues = [
      ...record.trajectory_provenance,
      ...record.feedback_sources,
      ...record.verifier_types,
      ...record.reward_granularity,
      ...record.optimization_units,
      ...record.modalities,
      record.environment.setting,
      record.horizon
    ];
    addCheck(issues, !codedValues.includes("unverified"), "unverified-field", `${record.id} contains an unverified coded field`);
    addCheck(issues, !codedValues.includes("not_disclosed"), "undisclosed-field", `${record.id} contains a not_disclosed coded field`);
    if (work.disposition === "merge") {
      addCheck(issues, typeof work.candidate_record_id === "string" && typeof work.candidate_source_id === "string", "merge-provenance", `${record.id} merge must preserve candidate IDs`);
      addCheck(issues, !recordsById.has(work.candidate_record_id) && !sourcesById.has(work.candidate_source_id), "merge-cleanup", `${record.id} merge candidate still exists in canonical data`);
    }
  }

  const recordsForCategory = (category) => works.filter(({ primary_category: value }) => value === category).map(({ record_id: id }) => recordsById.get(id)).filter(Boolean);
  const rewardRecords = recordsForCategory(laneCategories[0]);
  addCheck(issues, rewardRecords.filter((record) => record.reward_granularity.includes("step")).length >= 3, "process-supervision", "at least three reward works must code step-level process supervision");
  addCheck(issues, rewardRecords.filter((record) => record.reward_granularity.includes("outcome")).length >= 4, "outcome-supervision", "at least four reward works must code outcome supervision");
  addCheck(issues, rewardRecords.some((record) => record.verifier_types.includes("learned_model")) && rewardRecords.some((record) => hasAny(record, "verifier_types", ["rule_based", "execution_based"])), "verifier-diversity", "learned and deterministic verifier types must both be present");
  for (const id of ["paper:deepseekmath", "paper:feedback-interaction-deepseek-r1"]) addCheck(issues, rewardRecords.some((record) => record.id === id), "rlvr-coverage", `missing RLVR work ${id}`);

  const agentRecords = recordsForCategory(laneCategories[1]);
  addCheck(issues, agentRecords.filter(({ environment }) => ["interactive", "simulated"].includes(environment.setting)).length >= 6, "interactive-environments", "agentic works must substantially cover interactive or simulated environments");
  addCheck(issues, agentRecords.filter(({ horizon }) => ["multi_step", "long_horizon"].includes(horizon)).length >= 6, "agent-horizon", "agentic works must substantially cover multi-step horizons");
  addCheck(issues, agentRecords.filter((record) => record.feedback_sources.includes("tool")).length >= 3, "tool-coverage", "at least three agentic works must code tool feedback");
  addCheck(issues, agentRecords.some(({ id }) => id.endsWith("maporl")), "multi-agent", "multi-agent post-co-training must be represented");

  const multimodalRecords = recordsForCategory(laneCategories[2]);
  addCheck(issues, multimodalRecords.every((record) => record.modalities.includes("multimodal")), "multimodal-coverage", "all category 6 works must explicitly code multimodality");
  addCheck(issues, multimodalRecords.filter(({ environment }) => environment.setting === "real_world").length >= 3, "embodied-coverage", "at least three works must use real-world embodied environments");
  addCheck(issues, multimodalRecords.filter((record) => record.modalities.includes("sensor") && record.modalities.includes("action")).length >= 3, "robot-modalities", "robot works must code sensor and action modalities");
  addCheck(issues, multimodalRecords.filter((record) => record.reward_granularity.includes("span")).length >= 2, "multimodal-credit", "fine-grained multimodal preference credit must be represented");

  return { valid: issues.length === 0, issues, records, sources, reviewClaims, resolvedWorks, works, categoryCounts, includedCount, mergedCount };
}

async function main() {
  const result = await analyzeFeedbackInteractionCorpus();
  if (!result.valid) {
    for (const issue of result.issues) console.error(`FAIL [${issue.code}] ${issue.message}`);
    process.exitCode = 1;
    return;
  }
  console.log(`PASS feedback-interaction review ledger: ${result.records.length} works (${result.includedCount} canonical additions, ${result.mergedCount} evidence-preserving merges).`);
  for (const category of laneCategories) console.log(`PASS ${category}: ${result.categoryCounts[category]} works.`);
  console.log("PASS process/outcome, RLVR, tools/environments, multi-agent, multimodal, and embodied thresholds.");
  console.log("PASS all reviewed claims remain nonpublishable pending independent governance review.");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(`Feedback-interaction check could not run: ${error.message}`);
    process.exitCode = 1;
  });
}

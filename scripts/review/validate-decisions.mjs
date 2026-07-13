#!/usr/bin/env node

import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import Ajv2020 from "ajv/dist/2020.js";
import { parse as parseYaml } from "yaml";

import {
  createSchemaValidators,
  loadCanonicalRepository,
  loadDocument,
  repositoryRoot,
  validateRepositoryDocument
} from "../lib/repository.mjs";

const moduleDirectory = path.dirname(fileURLToPath(import.meta.url));
const defaultRoot = path.resolve(moduleDirectory, "../..");
const allInclusionCriteria = new Set([
  "post_training_scope",
  "material_contribution",
  "exact_public_evidence",
  "resolvable_identity",
  "taxonomy_fit",
  "safe_to_publish"
]);
const checkNames = [
  "schema_valid",
  "scope_included",
  "duplicate_resolved",
  "field_support_complete",
  "scores_justified",
  "conflicts_handled",
  "staleness_clear",
  "disclosures_complete"
];

function issue(file, pathValue, keyword, message) {
  return { file, path: pathValue || "/", keyword, message };
}

function canonicalValue(value) {
  if (Array.isArray(value)) return value.map(canonicalValue);
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonicalValue(value[key])]));
  }
  return value;
}

export function canonicalJson(value) {
  return JSON.stringify(canonicalValue(value));
}

export function recordDigest(record) {
  return `sha256:${createHash("sha256").update(canonicalJson(record), "utf8").digest("hex")}`;
}

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day;
}

function dateDays(value) {
  return Date.parse(`${value}T00:00:00Z`) / 86_400_000;
}

function schemaIssues(file, errors = []) {
  return errors.map((error) => issue(file, error.instancePath, error.keyword, error.message ?? "schema validation failed"));
}

async function recursiveDecisionFiles(directory) {
  let entries;
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
  const files = [];
  for (const entry of entries.sort((left, right) => left.name.localeCompare(right.name))) {
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await recursiveDecisionFiles(entryPath));
    else if (entry.isFile() && /\.(?:json|ya?ml)$/i.test(entry.name)) files.push(entryPath);
  }
  return files;
}

async function parseDecisionFile(filePath) {
  const source = await readFile(filePath, "utf8");
  if (/\.json$/i.test(filePath)) return JSON.parse(source);
  return parseYaml(source, { merge: false, prettyErrors: true, uniqueKeys: true });
}

async function createDecisionValidator(root) {
  const schema = JSON.parse(await readFile(path.join(root, "review/schema/review-decision.schema.json"), "utf8"));
  const ajv = new Ajv2020({ allErrors: true, strict: true, allowUnionTypes: true });
  ajv.addFormat("date", { type: "string", validate: validDate });
  return ajv.compile(schema);
}

function semanticDecisionIssues(entry, context) {
  const { decision, file } = entry;
  const { decisionsById, recordsById } = context;
  const errors = [];
  const add = (pathValue, keyword, message) => errors.push(issue(file, pathValue, keyword, message));

  if (dateDays(decision.record_last_verified) > dateDays(decision.reviewed_at)) {
    add("/reviewed_at", "dateOrder", "must be on or after record_last_verified");
  }
  if (dateDays(decision.search.searched_at) > dateDays(decision.reviewed_at)) {
    add("/search/searched_at", "dateOrder", "must be on or before reviewed_at");
  }
  if (dateDays(decision.search.coverage_end) > dateDays(decision.search.searched_at)) {
    add("/search/coverage_end", "dateOrder", "must be on or before searched_at");
  }
  if (decision.search.coverage_start !== null && dateDays(decision.search.coverage_start) > dateDays(decision.search.coverage_end)) {
    add("/search/coverage_start", "dateOrder", "must be on or before coverage_end");
  }
  if (decision.search.results_after_deduplication > decision.search.results_before_deduplication) {
    add("/search/results_after_deduplication", "count", "must not exceed results_before_deduplication");
  }

  const reviewerIds = decision.reviewers.map(({ id }) => id);
  if (new Set(reviewerIds).size !== reviewerIds.length) add("/reviewers", "independence", "reviewer IDs must be distinct");
  if (reviewerIds.includes(decision.producer.id)) add("/reviewers", "independence", "the producer cannot review the same decision");
  if (!decision.reviewers.some(({ role }) => role === "evidence")) add("/reviewers", "reviewRoles", "one reviewer must hold the evidence role");
  if (!decision.reviewers.some(({ role }) => role === "methods" || role === "governance")) add("/reviewers", "reviewRoles", "one reviewer must hold the methods or governance role");

  const prior = decision.supersedes_decision_id === null ? null : decisionsById.get(decision.supersedes_decision_id)?.decision;
  if (decision.supersedes_decision_id !== null && !prior) {
    add("/supersedes_decision_id", "reference", `unknown decision '${decision.supersedes_decision_id}'`);
  }
  if (decision.cycle > 1 && decision.supersedes_decision_id === null) {
    add("/supersedes_decision_id", "decisionChain", "cycles 2 and 3 must supersede the prior cycle");
  }
  if (prior) {
    if (prior.record_id !== decision.record_id) add("/supersedes_decision_id", "decisionChain", "must reference a decision for the same record");
    if (dateDays(prior.reviewed_at) > dateDays(decision.reviewed_at)) add("/reviewed_at", "dateOrder", "must not precede the superseded decision");
    if (decision.cycle === 1 && !["accept", "reject", "escalated"].includes(prior.outcome)) {
      add("/supersedes_decision_id", "decisionChain", "a new cycle 1 may supersede only a terminal decision");
    }
    if (decision.cycle > 1 && (prior.cycle !== decision.cycle - 1 || prior.outcome !== "revise")) {
      add("/supersedes_decision_id", "decisionChain", "must reference the immediately preceding revise decision");
    }
  }
  if (decision.cycle === 3 && decision.outcome === "revise") {
    add("/outcome", "cycleLimit", "cycle 3 must end in accept, reject, or escalated");
  }

  const findingIds = decision.findings.map(({ id }) => id);
  if (new Set(findingIds).size !== findingIds.length) add("/findings", "unique", "finding IDs must be unique within a decision");
  const responseIds = decision.producer_response.map(({ finding_id }) => finding_id);
  if (new Set(responseIds).size !== responseIds.length) add("/producer_response", "unique", "each finding may receive only one response per decision");
  for (const [index, response] of decision.producer_response.entries()) {
    let known = findingIds.includes(response.finding_id);
    let priorId = decision.supersedes_decision_id;
    while (!known && priorId) {
      const prior = decisionsById.get(priorId)?.decision;
      if (!prior) break;
      known = prior.findings.some(({ id }) => id === response.finding_id);
      priorId = prior.supersedes_decision_id;
    }
    if (!known) add(`/producer_response/${index}/finding_id`, "reference", `unknown finding '${response.finding_id}' in this decision chain`);
  }
  if (decision.cycle > 1 && prior) {
    const priorBlockingIds = prior.findings
      .filter(({ severity, status }) => severity === "blocking" && status === "open")
      .map(({ id }) => id);
    for (const findingId of priorBlockingIds) {
      if (!responseIds.includes(findingId)) add("/producer_response", "producerResponse", `must address prior open blocker '${findingId}'`);
    }
  }
  for (const [index, event] of decision.evidence.events.entries()) {
    if (event.from === event.to) add(`/evidence/events/${index}`, "evidenceTransition", "from and to evidence states must differ");
  }
  if (decision.outcome === "revise" && !decision.findings.some(({ severity, status }) => severity === "blocking" && status === "open")) {
    add("/findings", "revisionFinding", "a revise outcome requires at least one open blocking finding");
  }
  if (decision.outcome === "reject" && !decision.findings.some(({ severity }) => severity === "blocking")) {
    add("/findings", "rejectionFinding", "a reject outcome requires at least one blocking finding");
  }

  if (decision.search.candidate_disposition === "include") {
    for (const criterion of allInclusionCriteria) {
      if (!decision.search.inclusion_criteria_met.includes(criterion)) add("/search/inclusion_criteria_met", "screening", `included candidates must satisfy '${criterion}'`);
    }
    if (decision.search.exclusion_reasons.length > 0) add("/search/exclusion_reasons", "screening", "included candidates cannot have exclusion reasons");
    if (decision.search.results_after_deduplication === 0) add("/search/results_after_deduplication", "screening", "included candidates require at least one result after deduplication");
  }
  if (decision.search.candidate_disposition === "exclude" && decision.search.exclusion_reasons.length === 0) {
    add("/search/exclusion_reasons", "screening", "excluded candidates require at least one exclusion reason");
  }
  if (["duplicate", "merge"].includes(decision.search.candidate_disposition)) {
    if (decision.search.duplicate_check.result !== "same_work") add("/search/duplicate_check/result", "duplicatePolicy", "duplicate and merge dispositions require same_work");
    if (decision.search.duplicate_check.related_record_ids.length === 0) add("/search/duplicate_check/related_record_ids", "duplicatePolicy", "duplicate and merge dispositions require a related canonical record");
  }

  if (decision.outcome === "escalated") {
    if (!decision.human_escalation.required) add("/human_escalation/required", "escalation", "escalated outcomes require human escalation");
    for (const field of ["reason_code", "summary", "owner", "requested_action"]) {
      if (decision.human_escalation[field] === null) add(`/human_escalation/${field}`, "escalation", "must be populated for an escalated outcome");
    }
  } else {
    if (decision.human_escalation.required) add("/human_escalation/required", "escalation", "required escalation must use an escalated outcome");
    for (const field of ["reason_code", "summary", "owner", "requested_action"]) {
      if (decision.human_escalation[field] !== null) add(`/human_escalation/${field}`, "escalation", "must be null when escalation is not required");
    }
  }

  if (decision.outcome === "accept") {
    if (decision.search.candidate_disposition !== "include") add("/search/candidate_disposition", "acceptance", "acceptance requires an include disposition");
    if (!decision.version.latest_version_checked) add("/version/latest_version_checked", "versionPolicy", "acceptance requires checking the latest public version");
    decision.reviewers.forEach((reviewer, index) => {
      if (!reviewer.approved) add(`/reviewers/${index}/approved`, "acceptance", "both reviewers must approve acceptance");
      if (reviewer.conflict_status !== "none") add(`/reviewers/${index}/conflict_status`, "independence", "a conflicted reviewer cannot approve acceptance");
    });
    for (const checkName of checkNames) {
      if (!decision.checks[checkName]) add(`/checks/${checkName}`, "acceptance", "all acceptance checks must pass");
    }
    for (const field of ["exact_locator_check", "subject_primary_check", "staleness_check"]) {
      if (decision.evidence[field] !== "pass") add(`/evidence/${field}`, "acceptance", "must pass for acceptance");
    }
    if (decision.evidence.conflicts_check === "fail") add("/evidence/conflicts_check", "acceptance", "conflict handling cannot fail for acceptance");
    if (decision.findings.some(({ severity, status }) => severity === "blocking" && status === "open")) add("/findings", "blockingFinding", "acceptance cannot contain an open blocking finding");
    if (decision.scores.disclosure.recorded !== decision.scores.disclosure.assessed) add("/scores/disclosure", "scoreAgreement", "recorded and assessed disclosure tiers must match");
    if (decision.scores.reproducibility.recorded !== decision.scores.reproducibility.assessed) add("/scores/reproducibility", "scoreAgreement", "recorded and assessed reproducibility tiers must match");
    const record = recordsById.get(decision.record_id);
    if (!record) add("/record_id", "reference", `accepted decision references missing canonical record '${decision.record_id}'`);
    else {
      if (decision.scores.disclosure.recorded !== record.disclosure.tier) add("/scores/disclosure/recorded", "recordCompatibility", `must match record disclosure tier '${record.disclosure.tier}'`);
      if (decision.scores.reproducibility.recorded !== record.reproducibility.tier) add("/scores/reproducibility/recorded", "recordCompatibility", `must match record reproducibility tier '${record.reproducibility.tier}'`);
    }
  }
  return errors;
}

export function isGovernanceAcceptedRecord(record) {
  return record.ingestion?.mode === "curated" && record.claims?.some(({ publishable }) => publishable === true);
}

export async function validateReviewGovernance({ root = defaultRoot, records, decisions, asOf } = {}) {
  const validator = await createDecisionValidator(root);
  let canonicalRecords = records;
  let effectiveAsOf = asOf;
  const loadErrors = [];

  if (!canonicalRecords) {
    const project = await loadDocument(path.join(root, "data/project.yaml"));
    const taxonomy = await loadDocument(path.join(root, "data/taxonomy.yaml"));
    const canonical = await loadCanonicalRepository({ root, project, taxonomy });
    canonicalRecords = canonical.document.records;
    effectiveAsOf ??= project.snapshot_date;
    loadErrors.push(...canonical.errors);
    if (canonical.errors.length === 0) {
      const validators = await createSchemaValidators(root);
      loadErrors.push(...validateRepositoryDocument(canonical.document, {
        validator: validators.repository,
        taxonomy,
        project,
        file: "data (canonical shards)"
      }));
    }
  }
  effectiveAsOf ??= new Date().toISOString().slice(0, 10);

  let entries = decisions;
  if (!entries) {
    const files = await recursiveDecisionFiles(path.join(root, "review/decisions"));
    entries = [];
    for (const absolutePath of files) {
      const file = path.relative(root, absolutePath);
      try {
        entries.push({ file, decision: await parseDecisionFile(absolutePath) });
      } catch (error) {
        loadErrors.push(issue(file, "/", "parse", error.message));
      }
    }
  }

  const errors = [...loadErrors];
  const validEntries = [];
  for (const entry of entries) {
    if (!validator(entry.decision)) errors.push(...schemaIssues(entry.file, validator.errors));
    else validEntries.push(entry);
  }

  const decisionsById = new Map();
  for (const entry of validEntries) {
    const prior = decisionsById.get(entry.decision.decision_id);
    if (prior) errors.push(issue(entry.file, "/decision_id", "unique", `duplicate decision ID also appears in '${prior.file}'`));
    else decisionsById.set(entry.decision.decision_id, entry);
  }
  const successorsById = new Map();
  for (const entry of validEntries) {
    const predecessorId = entry.decision.supersedes_decision_id;
    if (predecessorId === null) continue;
    const priorSuccessor = successorsById.get(predecessorId);
    if (priorSuccessor) errors.push(issue(entry.file, "/supersedes_decision_id", "decisionChain", `decision '${predecessorId}' is already superseded by '${priorSuccessor.decision.decision_id}'`));
    else successorsById.set(predecessorId, entry);
  }
  const entriesByRecord = Map.groupBy(validEntries, ({ decision }) => decision.record_id);
  for (const recordEntries of entriesByRecord.values()) {
    const roots = recordEntries.filter(({ decision }) => decision.supersedes_decision_id === null);
    if (roots.length !== 1) {
      for (const entry of roots.length === 0 ? recordEntries : roots) {
        errors.push(issue(entry.file, "/supersedes_decision_id", "decisionChain", `decision history for '${entry.decision.record_id}' requires exactly one root, found ${roots.length}`));
      }
    }
  }
  const supersededIds = new Set(validEntries.map(({ decision }) => decision.supersedes_decision_id).filter(Boolean));
  const recordsById = new Map(canonicalRecords.map((record) => [record.id, record]));
  const semanticErrors = new Map();
  for (const entry of validEntries) {
    const entryErrors = semanticDecisionIssues(entry, { decisionsById, recordsById });
    semanticErrors.set(entry, entryErrors);
    errors.push(...entryErrors);
  }

  for (const record of canonicalRecords.filter(isGovernanceAcceptedRecord)) {
    const digest = recordDigest(record);
    const compatible = validEntries.filter((entry) => {
      const { decision } = entry;
      return decision.outcome === "accept"
        && !supersededIds.has(decision.decision_id)
        && semanticErrors.get(entry).length === 0
        && decision.record_id === record.id
        && decision.record_digest === digest
        && decision.record_last_verified === record.last_verified;
    });
    if (compatible.length !== 1) {
      errors.push(issue("data (canonical shards)", `/${record.id}`, "reviewDecision", `requires exactly one current compatible acceptance decision, found ${compatible.length}`));
      continue;
    }
    const ageLimit = ["organization", "model"].includes(record.type) ? 45 : 90;
    const age = dateDays(effectiveAsOf) - dateDays(record.last_verified);
    if (age > ageLimit) {
      errors.push(issue(compatible[0].file, "/record_last_verified", "staleReview", `${record.type} record is ${age} days old at ${effectiveAsOf}; limit is ${ageLimit} days`));
    }
  }

  return { valid: errors.length === 0, errors, records: canonicalRecords, decisions: entries, asOf: effectiveAsOf };
}

export function formatReviewIssue({ file, path: pathValue, keyword, message }) {
  return `${file}${pathValue}: [${keyword}] ${message}`;
}

async function main() {
  const printDigests = process.argv.slice(2).includes("--print-digests");
  const validation = await validateReviewGovernance({ root: repositoryRoot });
  if (printDigests) {
    for (const record of [...validation.records].sort((left, right) => left.id.localeCompare(right.id))) {
      console.log(`${record.id} ${recordDigest(record)}`);
    }
  }
  if (validation.valid) {
    console.log(`PASS review governance: ${validation.decisions.length} decision file(s), ${validation.records.filter(isGovernanceAcceptedRecord).length} accepted record(s), snapshot ${validation.asOf}.`);
  } else {
    validation.errors.forEach((error) => console.error(formatReviewIssue(error)));
    console.error(`Review governance validation failed: ${validation.errors.length} error(s).`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(`Review governance validation could not run: ${error.message}`);
    process.exitCode = 1;
  });
}

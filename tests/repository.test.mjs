import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { promisify } from "node:util";

import { stringify as stringifyYaml } from "yaml";

import {
  approvedCategoryIds,
  approvedCategoryNames,
  approvedEvidenceStates,
  createSchemaValidators,
  loadCanonicalRepository,
  loadDocument,
  repositoryRoot,
  validateDataFiles,
  validateProject,
  validateRepositoryDocument,
  validateTaxonomy
} from "../scripts/lib/repository.mjs";

const execFileAsync = promisify(execFile);
const validFixturePath = path.join(repositoryRoot, "tests/fixtures/valid/repository.yaml");
const setup = Promise.all([
  createSchemaValidators(),
  loadDocument(path.join(repositoryRoot, "data/project.yaml")),
  loadDocument(path.join(repositoryRoot, "data/taxonomy.yaml")),
  loadDocument(validFixturePath)
]);

function clone(value) {
  return structuredClone(value);
}

async function fixtureContext() {
  const [validators, project, taxonomy, validDocument] = await setup;
  return { validators, project, taxonomy, document: clone(validDocument) };
}

function validateMemory({ validators, project, taxonomy, document }) {
  return validateRepositoryDocument(document, {
    validator: validators.repository,
    taxonomy,
    project,
    file: "memory"
  });
}

function assertKeyword(errors, keyword, message = "") {
  assert(errors.some((error) => error.keyword === keyword), `${message}\n${JSON.stringify(errors, null, 2)}`);
}

test("canonical project, taxonomy, and empty shard aggregate validate", async () => {
  const result = await validateDataFiles();
  assert.equal(result.valid, true, result.errors.map(({ message }) => message).join("\n"));
  assert.deepEqual(result.results.map(({ file }) => file), [
    "data/project.yaml",
    "data/taxonomy.yaml",
    "data (canonical shards)"
  ]);
});

test("approved taxonomy IDs, names, and order are exact", async () => {
  const { validators, taxonomy } = await fixtureContext();
  assert.deepEqual(taxonomy.categories.map(({ id }) => id), approvedCategoryIds);
  assert.deepEqual(taxonomy.categories.map(({ name }) => name), approvedCategoryNames);
  assert.deepEqual(taxonomy.categories.map(({ order }) => order), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);

  const changed = clone(taxonomy);
  changed.categories[0].name = "Changed category name";
  assertKeyword(validateTaxonomy(changed, validators.taxonomy, "memory"), "taxonomy");
});

test("project evidence vocabulary is exact and ordered", async () => {
  const { validators, project } = await fixtureContext();
  assert.deepEqual(project.evidence_states.map(({ id }) => id), approvedEvidenceStates);
  const changed = clone(project);
  [changed.evidence_states[0], changed.evidence_states[1]] = [changed.evidence_states[1], changed.evidence_states[0]];
  assertKeyword(validateProject(changed, validators.project, "memory"), "vocabulary");
});

test("valid repository fixture covers record types, evidence states, and concrete learning combinations", async () => {
  const result = await validateDataFiles({ repositoryFiles: ["tests/fixtures/valid/repository.yaml"] });
  assert.equal(result.valid, true, result.errors.map(({ message }) => message).join("\n"));
  const { document } = await fixtureContext();
  assert.deepEqual(
    new Set(document.records.map(({ type }) => type)),
    new Set(["paper", "method", "model", "organization", "benchmark", "framework", "environment"])
  );
  assert.deepEqual(new Set(document.records.flatMap(({ claims }) => claims.map(({ evidence_state }) => evidence_state))), new Set(approvedEvidenceStates));
  const combinations = new Set(document.records.map(({ learning }) => `${learning.data_collection}/${learning.policy_relationship}`));
  for (const combination of ["online/on_policy", "online/off_policy", "offline/on_policy", "offline/off_policy"]) assert(combinations.has(combination));
  assert(combinations.has("hybrid/hybrid"));
  assert(document.records.some(({ learning }) => learning.data_collection === "unverified" && learning.policy_relationship === "unverified"));
});

test("every record type requires its matching stable ID prefix", async () => {
  const { validators, document } = await fixtureContext();
  for (const record of document.records) {
    record.id = `method:wrong-prefix-${record.type}`;
    assert.equal(validators.record(record), record.type === "method", `unexpected ID-prefix result for ${record.type}`);
  }
});

test("aliases are required, unique, trimmed, and may be empty", async () => {
  const context = await fixtureContext();
  const record = context.document.records[0];
  assert.deepEqual(record.aliases, []);
  delete record.aliases;
  let errors = validateMemory(context);
  assertKeyword(errors, "required");

  const duplicateContext = await fixtureContext();
  duplicateContext.document.records[0].aliases = ["Alias", "Alias"];
  errors = validateMemory(duplicateContext);
  assertKeyword(errors, "uniqueItems");

  const whitespaceContext = await fixtureContext();
  whitespaceContext.document.records[0].aliases = [" padded alias "];
  errors = validateMemory(whitespaceContext);
  assertKeyword(errors, "stringWhitespace");
});

test("primary category must exist and be included in categories with stable diagnostics", async () => {
  const context = await fixtureContext();
  context.document.records[0].primary_category = "systems-infrastructure";
  const errors = validateMemory(context);
  assert.deepEqual(errors.find(({ keyword }) => keyword === "primaryCategory"), {
    file: "memory",
    path: "/records/0/primary_category",
    keyword: "primaryCategory",
    message: "must also appear in categories"
  });

  const unknownContext = await fixtureContext();
  unknownContext.document.records[0].primary_category = "unknown-category";
  unknownContext.document.records[0].categories = ["unknown-category"];
  assertKeyword(validateMemory(unknownContext), "reference");
});

test("sentinel array values cannot mix with concrete or other sentinel values", async () => {
  const concreteValues = {
    trajectory_provenance: "model_generated",
    feedback_sources: "human",
    verifier_types: "rule_based",
    reward_granularity: "outcome",
    optimization_units: "sequence",
    modalities: "text"
  };
  for (const [field, concrete] of Object.entries(concreteValues)) {
    const context = await fixtureContext();
    context.document.records[0][field] = ["not_applicable", concrete];
    const errors = validateMemory(context);
    assertKeyword(errors, "sentinelMix", `missing sentinelMix for ${field}`);
  }
});

test("confirmed_primary uses subject-relative primacy, not universal source primacy", async () => {
  const context = await fixtureContext();
  const model = context.document.records.find(({ type }) => type === "model");
  model.claims[0].evidence_state = "confirmed_primary";
  model.claims[0].citations = [{
    source_id: "source:primary-paper",
    position: "supports",
    locator: { type: "pdf", page: 4, section: "Model recipe" }
  }];
  assertKeyword(validateMemory(context), "primaryEvidence");
});

test("confirmed_primary invalid fixture fails only primary evidence policy", async () => {
  const result = await validateDataFiles({ repositoryFiles: ["tests/fixtures/invalid/confirmed-with-secondary.yaml"] });
  const fixtureErrors = result.results.at(-1).errors;
  assert.deepEqual(new Set(fixtureErrors.map(({ keyword }) => keyword)), new Set(["primaryEvidence"]));
});

test("reported_secondary requires a supporting secondary citation", async () => {
  const context = await fixtureContext();
  const model = context.document.records.find(({ type }) => type === "model");
  context.document.sources.find(({ id }) => id === "source:secondary-analysis").primary_for.push(model.id);
  assertKeyword(validateMemory(context), "secondaryEvidence");
});

test("inferred claims require a meaningful inference qualification", async () => {
  const context = await fixtureContext();
  const organization = context.document.records.find(({ type }) => type === "organization");
  organization.claims[0].qualification = "The located evidence has received a generic qualification only.";
  assertKeyword(validateMemory(context), "inferenceQualification");
});

test("conflicting claims require distinct sources and distinct positions", async () => {
  const sameSourceContext = await fixtureContext();
  const conflict = sameSourceContext.document.records.find(({ type }) => type === "method").claims[1];
  conflict.citations[0] = {
    source_id: "source:secondary-analysis",
    position: "supports",
    locator: { type: "html", heading: "Primary analysis", quote: "The observed failure is mild in the reported evaluation." }
  };
  assertKeyword(validateMemory(sameSourceContext), "conflictingSources");

  const samePositionContext = await fixtureContext();
  samePositionContext.document.records.find(({ type }) => type === "method").claims[1].citations[1].position = "supports";
  assertKeyword(validateMemory(samePositionContext), "conflictingPositions");
});

test("not_disclosed requires checked subject-primary evidence and an explicit absence qualification", async () => {
  const sourceContext = await fixtureContext();
  const benchmark = sourceContext.document.records.find(({ type }) => type === "benchmark");
  benchmark.claims[0].citations[0] = {
    source_id: "source:secondary-analysis",
    position: "context",
    locator: { type: "html", heading: "Evaluation overview", quote: "The external analysis reports no implementation detail." }
  };
  assertKeyword(validateMemory(sourceContext), "disclosureEvidence");

  const qualificationContext = await fixtureContext();
  qualificationContext.document.records.find(({ type }) => type === "benchmark").claims[0].qualification = "The official source contains a generally qualified description of the benchmark.";
  assertKeyword(validateMemory(qualificationContext), "disclosureQualification");
});

test("unverified claims are nonpublishable and imported records stay unverified", async () => {
  const context = await fixtureContext();
  const imported = context.document.records.find(({ type }) => type === "paper");
  imported.claims[0].publishable = true;
  assertKeyword(validateMemory(context), "publishability");

  const stateContext = await fixtureContext();
  stateContext.document.records.find(({ type }) => type === "paper").claims[0].evidence_state = "reported_secondary";
  assertKeyword(validateMemory(stateContext), "importPolicy");
});

test("claim supports use existing JSON Pointers and cover curated structured fields", async () => {
  const missingPointerContext = await fixtureContext();
  missingPointerContext.document.records[0].claims[0].supports.push("/learning/missing");
  assertKeyword(validateMemory(missingPointerContext), "jsonPointer");

  const coverageContext = await fixtureContext();
  coverageContext.document.records[0].claims[0].supports = coverageContext.document.records[0].claims[0].supports.filter((value) => value !== "/modalities");
  assertKeyword(validateMemory(coverageContext), "evidenceCoverage");
});

test("failure modes require evidence claims that support the matching failure index", async () => {
  const context = await fixtureContext();
  const method = context.document.records.find(({ type }) => type === "method");
  method.failure_modes.push({
    id: "failure:example-second-failure",
    name: "Example second failure",
    description: "A second failure used to ensure evidence cannot silently bind to the wrong array index.",
    evidence_claim_ids: ["claim:method-conflict"]
  });
  assertKeyword(validateMemory(context), "failureModeSupport");
});

test("arXiv identities bind to one paper record while permitting distinct versions for that record", async () => {
  const titleConflict = await fixtureContext();
  const titlePaper = titleConflict.document.records.find(({ type }) => type === "paper");
  const duplicateTitlePaper = clone(titlePaper);
  duplicateTitlePaper.id = "paper:example-import-title-duplicate";
  duplicateTitlePaper.claims[0].id = "claim:paper-imported-title-duplicate";
  duplicateTitlePaper.disclosure.supporting_claim_ids = [duplicateTitlePaper.claims[0].id];
  duplicateTitlePaper.reproducibility.supporting_claim_ids = [duplicateTitlePaper.claims[0].id];
  titleConflict.document.records.push(duplicateTitlePaper);
  assertKeyword(validateMemory(titleConflict), "scholarlyTitle");

  const conflict = await fixtureContext();
  const paper = conflict.document.records.find(({ type }) => type === "paper");
  const duplicatePaper = clone(paper);
  duplicatePaper.id = "paper:example-import-duplicate";
  duplicatePaper.claims[0].id = "claim:paper-imported-duplicate";
  duplicatePaper.claims[0].citations[0].source_id = "source:duplicate-paper";
  duplicatePaper.disclosure.supporting_claim_ids = [duplicatePaper.claims[0].id];
  duplicatePaper.reproducibility.supporting_claim_ids = [duplicatePaper.claims[0].id];
  conflict.document.records.push(duplicatePaper);

  const primary = conflict.document.sources.find(({ id }) => id === "source:primary-paper");
  primary.identifiers = { arxiv: "arXiv:2401.00001v1" };
  primary.url = "https://arxiv.org/pdf/2401.00001v1";
  const duplicateSource = clone(primary);
  duplicateSource.id = "source:duplicate-paper";
  duplicateSource.identifiers = { arxiv: "2401.00001", version: "v1" };
  duplicateSource.primary_for = [duplicatePaper.id];
  conflict.document.sources.push(duplicateSource);
  assertKeyword(validateMemory(conflict), "scholarlyIdentity");

  const baseMismatch = await fixtureContext();
  const mismatchedBaseSource = baseMismatch.document.sources.find(({ id }) => id === "source:primary-paper");
  mismatchedBaseSource.identifiers = { arxiv: "2401.00001", version: "v1" };
  mismatchedBaseSource.url = "https://arxiv.org/pdf/2401.00002v1";
  assertKeyword(validateMemory(baseMismatch), "arxivIdentifierConsistency");

  const versionMismatch = await fixtureContext();
  const mismatchedVersionSource = versionMismatch.document.sources.find(({ id }) => id === "source:primary-paper");
  mismatchedVersionSource.identifiers = { arxiv: "2401.00001v1", version: "v2" };
  mismatchedVersionSource.url = "https://arxiv.org/pdf/2401.00001v3";
  assertKeyword(validateMemory(versionMismatch), "arxivVersionConsistency");

  const unversioned = await fixtureContext();
  const unversionedSource = unversioned.document.sources.find(({ id }) => id === "source:primary-paper");
  unversionedSource.identifiers = { arxiv: "2401.00001" };
  unversionedSource.url = "https://arxiv.org/abs/2401.00001";
  assertKeyword(validateMemory(unversioned), "arxivVersionRequired");

  const unversionedUrl = await fixtureContext();
  const unversionedUrlSource = unversionedUrl.document.sources.find(({ id }) => id === "source:primary-paper");
  unversionedUrlSource.identifiers = { arxiv: "2401.00001", version: "v1" };
  unversionedUrlSource.url = "https://arxiv.org/abs/2401.00001";
  assertKeyword(validateMemory(unversionedUrl), "arxivUrlVersionRequired");

  const versions = await fixtureContext();
  const versionedPrimary = versions.document.sources.find(({ id }) => id === "source:primary-paper");
  versionedPrimary.identifiers = { arxiv: "2401.00001", version: "v1" };
  versionedPrimary.url = "https://arxiv.org/pdf/2401.00001v1";
  const secondVersion = clone(versionedPrimary);
  secondVersion.id = "source:primary-paper-v2";
  secondVersion.identifiers.version = "v2";
  secondVersion.url = "https://arxiv.org/pdf/2401.00001v2";
  versions.document.sources.push(secondVersion);
  let errors = validateMemory(versions);
  assert.equal(errors.some(({ keyword }) => keyword === "scholarlyIdentity"), false);
  assert.equal(errors.some(({ keyword }) => keyword === "sourceVersionIdentity"), false);

  secondVersion.identifiers.version = "v1";
  secondVersion.url = "https://arxiv.org/pdf/2401.00001v1";
  errors = validateMemory(versions);
  assertKeyword(errors, "sourceVersionIdentity");
});

test("imported candidates retain a bibliographic source and exact locator", async () => {
  const { document } = await fixtureContext();
  const imported = document.records.find(({ type }) => type === "paper");
  const citation = imported.claims[0].citations[0];
  assert(document.sources.some(({ id }) => id === citation.source_id));
  assert.equal(citation.locator.type, "pdf");
  assert.equal(citation.locator.page, 1);
  assert.equal(imported.claims[0].publishable, false);
});

test("source kinds require compatible typed exact locators", async () => {
  const compatibilityContext = await fixtureContext();
  compatibilityContext.document.records[0].claims[0].citations[0].locator = {
    type: "html",
    heading: "Environment",
    quote: "The environment is defined by this exact documentation text."
  };
  assertKeyword(validateMemory(compatibilityContext), "locatorCompatibility");

  const genericContext = await fixtureContext();
  genericContext.document.records[0].claims[0].citations[0].locator.section = "README";
  assertKeyword(validateMemory(genericContext), "exactLocator");
});

test("repository locators require immutable revisions and ordered line ranges", async () => {
  const revisionContext = await fixtureContext();
  const locator = revisionContext.document.records.find(({ type }) => type === "framework").claims[0].citations[0].locator;
  locator.revision = "refs/heads/main";
  assertKeyword(validateMemory(revisionContext), "immutableRevision");

  const lineContext = await fixtureContext();
  const lineLocator = lineContext.document.records.find(({ type }) => type === "framework").claims[0].citations[0].locator;
  lineLocator.line_end = 9;
  assertKeyword(validateMemory(lineContext), "lineRange");
});

test("media and dataset locators validate with matching source kinds", async () => {
  const context = await fixtureContext();
  context.document.sources.push(
    {
      id: "source:example-media",
      type: "source",
      name: "Example primary interview",
      source_kind: "media",
      primary_for: [],
      dates: { published: "2026-06-01", updated: null },
      summary: "A timestamp-addressed media source used for typed locator contract validation.",
      url: "https://example.org/interview",
      last_verified: "2026-07-10"
    },
    {
      id: "source:example-dataset",
      type: "source",
      name: "Example versioned dataset",
      source_kind: "dataset",
      primary_for: [],
      dates: { published: "2026-06-01", updated: null },
      summary: "A versioned and key-addressed dataset used for typed locator contract validation.",
      url: "https://example.org/dataset",
      last_verified: "2026-07-10"
    }
  );
  const method = context.document.records.find(({ type }) => type === "method");
  method.claims.push(
    {
      id: "claim:media-locator",
      statement: "A secondary media source provides context for the method summary in this fixture.",
      supports: ["/summary"],
      evidence_state: "reported_secondary",
      publishable: true,
      verification_date: "2026-07-10",
      qualification: "This attributed statement uses an exact timestamp in a secondary media source.",
      citations: [{ source_id: "source:example-media", position: "supports", locator: { type: "media", timestamp_start: "00:42", timestamp_end: "00:55" } }]
    },
    {
      id: "claim:dataset-locator",
      statement: "A secondary dataset row provides context for the method summary in this fixture.",
      supports: ["/summary"],
      evidence_state: "reported_secondary",
      publishable: true,
      verification_date: "2026-07-10",
      qualification: "This attributed statement uses an immutable dataset version and exact record key.",
      citations: [{ source_id: "source:example-dataset", position: "supports", locator: { type: "dataset", version: "2026.06.1", key: "method/example" } }]
    }
  );
  assert.deepEqual(validateMemory(context), []);
});

test("invalid calendar dates and future verification dates are rejected", async () => {
  const calendarContext = await fixtureContext();
  calendarContext.document.records[0].last_verified = "2026-02-30";
  assertKeyword(validateMemory(calendarContext), "format");

  const orderContext = await fixtureContext();
  orderContext.document.records[0].last_verified = "2026-07-09";
  assertKeyword(validateMemory(orderContext), "dateOrder");
});

test("disclosure and reproducibility are independent and supporting claims resolve", async () => {
  const independentContext = await fixtureContext();
  independentContext.document.records[0].disclosure.tier = "D4";
  assert.deepEqual(validateMemory(independentContext), []);
  assert.equal(independentContext.document.records[0].reproducibility.tier, "R3");

  const missingContext = await fixtureContext();
  missingContext.document.records[0].disclosure.supporting_claim_ids = ["claim:missing"];
  assertKeyword(validateMemory(missingContext), "reference");

  const wrongPathContext = await fixtureContext();
  wrongPathContext.document.records[0].disclosure.supporting_claim_ids = ["claim:environment-contract"];
  wrongPathContext.document.records[0].claims[0].supports = wrongPathContext.document.records[0].claims[0].supports.filter((value) => value !== "/disclosure/tier");
  assertKeyword(validateMemory(wrongPathContext), "assessmentSupport");
});

test("artifacts enforce claim support, licenses, immutable versions, and normalized tuple uniqueness", async () => {
  const duplicateContext = await fixtureContext();
  const framework = duplicateContext.document.records.find(({ type }) => type === "framework");
  const duplicate = clone(framework.artifacts[0]);
  duplicate.id = "artifact:duplicate-code";
  duplicate.url += "/";
  framework.artifacts.push(duplicate);
  assertKeyword(validateMemory(duplicateContext), "unique");

  const claimContext = await fixtureContext();
  claimContext.document.records.find(({ type }) => type === "framework").artifacts[0].supporting_claim_ids = ["claim:missing"];
  assertKeyword(validateMemory(claimContext), "reference");

  const versionContext = await fixtureContext();
  versionContext.document.records.find(({ type }) => type === "framework").artifacts[0].immutable_version = null;
  assertKeyword(validateMemory(versionContext), "immutableVersion");

  const licenseContext = await fixtureContext();
  licenseContext.document.records.find(({ type }) => type === "framework").artifacts[0].license = null;
  assertKeyword(validateMemory(licenseContext), "license");
});

test("R4 requires all seven versioned end-to-end artifact kinds", async () => {
  const missingContext = await fixtureContext();
  missingContext.document.records.find(({ type }) => type === "framework").reproducibility.tier = "R4";
  assertKeyword(validateMemory(missingContext), "r4Artifacts");

  const completeContext = await fixtureContext();
  const framework = completeContext.document.records.find(({ type }) => type === "framework");
  framework.reproducibility.tier = "R4";
  framework.artifacts = ["code", "data", "weights", "configuration", "environment", "evaluation", "documentation"].map((kind, index) => ({
    id: `artifact:r4-${kind}`,
    kind,
    availability: "available",
    url: `https://example.org/r4/${kind}`,
    immutable_version: `release-1.0.${index}`,
    license_status: "open",
    license: "Apache-2.0",
    last_verified: "2026-07-10",
    supporting_claim_ids: ["claim:framework-contract"]
  }));
  assert.deepEqual(validateMemory(completeContext), []);
});

test("HTTPS URL rules reject mutable or non-HTTPS publication links", async () => {
  const context = await fixtureContext();
  context.document.sources[0].url = "http://example.org/report.pdf";
  assertKeyword(validateMemory(context), "pattern");
});

test("canonical shards load recursively and resolve cross-shard references", async (t) => {
  const { validators, project, taxonomy, document } = await fixtureContext();
  const root = await mkdtemp(path.join(os.tmpdir(), "core-shards-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, "data/sources/nested"), { recursive: true });
  await mkdir(path.join(root, "data/methods/nested"), { recursive: true });
  await mkdir(path.join(root, "data/environments"), { recursive: true });
  const environment = document.records.find(({ type }) => type === "environment");
  const method = document.records.find(({ type }) => type === "method");
  const primary = clone(document.sources.find(({ id }) => id === "source:primary-paper"));
  primary.primary_for = [environment.id, method.id];
  const secondary = document.sources.find(({ id }) => id === "source:secondary-analysis");
  await writeFile(path.join(root, "data/sources/nested/primary.yaml"), stringifyYaml(primary));
  await writeFile(path.join(root, "data/sources/secondary.yaml"), stringifyYaml(secondary));
  await writeFile(path.join(root, "data/environments/environment.yaml"), stringifyYaml(environment));
  await writeFile(path.join(root, "data/methods/nested/method.yaml"), stringifyYaml(method));
  const canonical = await loadCanonicalRepository({ root, project, taxonomy });
  assert.deepEqual(canonical.errors, []);
  assert.deepEqual(canonical.files, [
    "data/sources/nested/primary.yaml",
    "data/sources/secondary.yaml",
    "data/methods/nested/method.yaml",
    "data/environments/environment.yaml"
  ]);
  assert.deepEqual(validateRepositoryDocument(canonical.document, { validator: validators.repository, taxonomy, project, file: "shards" }), []);
});

test("global duplicate IDs are rejected after shard aggregation", async (t) => {
  const { validators, project, taxonomy, document } = await fixtureContext();
  const root = await mkdtemp(path.join(os.tmpdir(), "core-duplicate-shards-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, "data/sources"), { recursive: true });
  await mkdir(path.join(root, "data/methods/a"), { recursive: true });
  await mkdir(path.join(root, "data/methods/b"), { recursive: true });
  await mkdir(path.join(root, "data/environments"), { recursive: true });
  const environment = document.records.find(({ type }) => type === "environment");
  const method = document.records.find(({ type }) => type === "method");
  const primary = clone(document.sources.find(({ id }) => id === "source:primary-paper"));
  primary.primary_for = [environment.id, method.id];
  await writeFile(path.join(root, "data/sources/primary.yaml"), stringifyYaml(primary));
  await writeFile(path.join(root, "data/sources/secondary.yaml"), stringifyYaml(document.sources.find(({ id }) => id === "source:secondary-analysis")));
  await writeFile(path.join(root, "data/environments/environment.yaml"), stringifyYaml(environment));
  await writeFile(path.join(root, "data/methods/a/method.yaml"), stringifyYaml(method));
  await writeFile(path.join(root, "data/methods/b/method.yaml"), stringifyYaml(method));
  const canonical = await loadCanonicalRepository({ root, project, taxonomy });
  const errors = validateRepositoryDocument(canonical.document, { validator: validators.repository, taxonomy, project, file: "shards" });
  assert(errors.some(({ keyword, message }) => keyword === "unique" && message.includes("record ID")));
  assert(errors.some(({ keyword, message }) => keyword === "unique" && message.includes("claim ID")));
});

test("YAML duplicate keys produce a deterministic parse diagnostic", async () => {
  const result = await validateDataFiles({ repositoryFiles: ["tests/fixtures/invalid/duplicate-key.yaml"] });
  const errors = result.results.at(-1).errors;
  assert.equal(errors.length, 1);
  assert.equal(errors[0].file, "tests/fixtures/invalid/duplicate-key.yaml");
  assert.equal(errors[0].path, "/");
  assert.equal(errors[0].keyword, "parse");
  assert.match(errors[0].message, /Map keys must be unique/);
});

test("schema-invalid fixture reports the intended missing snapshot date", async () => {
  const result = await validateDataFiles({ repositoryFiles: ["tests/fixtures/invalid/missing-required-fields.yaml"] });
  const errors = result.results.at(-1).errors;
  assert.equal(errors.length, 1);
  assert(errors.some(({ keyword, message }) => keyword === "required" && message.includes("snapshot_date")));
});

test("CLI succeeds for valid data and exits nonzero for intended invalid fixtures", async () => {
  const valid = await execFileAsync(process.execPath, ["scripts/validate-data.mjs", "tests/fixtures/valid/repository.yaml"], { cwd: repositoryRoot });
  assert.equal(valid.stderr, "");
  assert.match(valid.stdout, /PASS data \(canonical shards\)/);
  assert.match(valid.stdout, /PASS tests\/fixtures\/valid\/repository\.yaml/);
  assert.match(valid.stdout, /Validation succeeded: 4 file\(s\)\./);

  await assert.rejects(
    execFileAsync(process.execPath, ["scripts/validate-data.mjs", "tests/fixtures/invalid/confirmed-with-secondary.yaml"], { cwd: repositoryRoot }),
    (error) => error.code === 1 && /\[primaryEvidence\]/.test(error.stderr)
  );
});

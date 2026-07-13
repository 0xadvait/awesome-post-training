import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import Ajv2020 from "ajv/dist/2020.js";
import { parse as parseYaml } from "yaml";

const moduleDirectory = path.dirname(fileURLToPath(import.meta.url));

export const repositoryRoot = path.resolve(moduleDirectory, "../..");

export const approvedCategoryIds = Object.freeze([
  "data-trajectory-construction",
  "off-policy-learning",
  "on-policy-learning",
  "rewards-verifiers-credit-assignment",
  "agentic-interactive-learning",
  "multimodal-embodied-learning",
  "test-time-scaling-adaptive-computation",
  "consolidation-capability-preservation",
  "safety-reliability",
  "systems-infrastructure"
]);

export const approvedCategoryNames = Object.freeze([
  "Data and trajectory construction",
  "Off-policy learning",
  "On-policy learning",
  "Rewards, verifiers, and credit assignment",
  "Agentic and interactive learning",
  "Multimodal and embodied learning",
  "Test-time scaling and adaptive computation",
  "Consolidation and capability preservation",
  "Safety and reliability",
  "Systems and infrastructure"
]);

export const approvedEvidenceStates = Object.freeze([
  "confirmed_primary",
  "reported_secondary",
  "inferred",
  "conflicting",
  "not_disclosed",
  "unverified"
]);

export const canonicalRecordDirectories = Object.freeze([
  "papers",
  "methods",
  "models",
  "organizations",
  "benchmarks",
  "frameworks",
  "environments"
]);

const approvedReproducibilityTiers = Object.freeze(["R0", "R1", "R2", "R3", "R4"]);
const approvedDisclosureTiers = Object.freeze(["D0", "D1", "D2", "D3", "D4"]);
const schemaNames = Object.freeze([
  "project.schema.json",
  "taxonomy.schema.json",
  "source.schema.json",
  "record.schema.json",
  "repository.schema.json",
  "work-submission.schema.json"
]);
const sentinelValues = new Set(["not_disclosed", "not_applicable", "unverified"]);
const sentinelArrayFields = Object.freeze([
  "trajectory_provenance",
  "feedback_sources",
  "verifier_types",
  "reward_granularity",
  "optimization_units",
  "modalities"
]);
const evidenceSensitivePaths = Object.freeze([
  "/primary_category",
  "/categories",
  "/trajectory_provenance",
  "/learning/data_collection",
  "/learning/policy_relationship",
  "/feedback_sources",
  "/verifier_types",
  "/reward_granularity",
  "/optimization_units",
  "/environment/setting",
  "/environment/environment_ids",
  "/modalities",
  "/horizon",
  "/artifacts",
  "/disclosure/tier",
  "/reproducibility/tier"
]);
const r4ArtifactKinds = Object.freeze([
  "code",
  "data",
  "weights",
  "configuration",
  "environment",
  "evaluation",
  "documentation"
]);
const genericLocatorValues = new Set(["homepage", "home page", "paper", "readme", "readme.md", "n/a", "na", "none", "unknown"]);
const mutableRevisions = new Set(["main", "master", "head", "latest", "develop", "development", "trunk"]);
const pdfSourceKinds = new Set(["paper", "model_card", "benchmark_report", "regulatory_filing"]);
const htmlSourceKinds = new Set(["official_documentation", "official_announcement", "journalism", "analysis", "other"]);

export function issue(file, pathValue, keyword, message) {
  return { file, path: pathValue || "/", keyword, message };
}

function schemaIssues(file, errors = []) {
  return errors.map((error) =>
    issue(file, error.instancePath, error.keyword, error.message ?? "schema validation failed")
  );
}

function pointerSegment(value) {
  return String(value).replaceAll("~", "~0").replaceAll("/", "~1");
}

function whitespaceIssues(value, file, currentPath = "") {
  const errors = [];
  if (typeof value === "string") {
    if (value.length === 0 || value.trim().length === 0 || value !== value.trim()) {
      errors.push(issue(file, currentPath, "stringWhitespace", "must be nonempty and have no leading or trailing whitespace"));
    }
    return errors;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => errors.push(...whitespaceIssues(item, file, `${currentPath}/${index}`)));
    return errors;
  }
  if (value && typeof value === "object") {
    for (const [key, item] of Object.entries(value)) {
      errors.push(...whitespaceIssues(item, file, `${currentPath}/${pointerSegment(key)}`));
    }
  }
  return errors;
}

function duplicateIssues(values, file, pathPrefix, label, normalizer = (value) => value) {
  const seen = new Map();
  const errors = [];
  values.forEach((value, index) => {
    const normalized = normalizer(value);
    if (seen.has(normalized)) {
      errors.push(issue(file, `${pathPrefix}/${index}`, "unique", `${label} '${value}' duplicates ${pathPrefix}/${seen.get(normalized)}`));
    } else {
      seen.set(normalized, index);
    }
  });
  return errors;
}

function isDate(value) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function dateOrderIssue(errors, file, earlier, earlierPath, later, laterPath) {
  if (isDate(earlier) && isDate(later) && earlier > later) {
    errors.push(issue(file, earlierPath, "dateOrder", `must not be later than ${laterPath} (${later})`));
  }
}

function normalizeUrl(value) {
  if (value === null) return "<null>";
  const url = new URL(value);
  url.hostname = url.hostname.toLowerCase();
  url.hash = "";
  if (url.pathname !== "/") url.pathname = url.pathname.replace(/\/+$/, "");
  return url.toString();
}

function parseArxivToken(value) {
  if (typeof value !== "string") return null;
  const token = value.trim().replace(/^arxiv\s*:\s*/i, "").replace(/\.pdf$/i, "");
  const versionMatch = token.match(/(v[1-9]\d*)$/i);
  const base = token.slice(0, versionMatch ? -versionMatch[1].length : undefined).trim().toLowerCase();
  if (!base) return null;
  return { base, version: versionMatch?.[1].toLowerCase() ?? "" };
}

function arxivUrlIdentity(value) {
  try {
    const url = new URL(value);
    if (!/(?:^|\.)arxiv\.org$/i.test(url.hostname)) return null;
    const match = decodeURIComponent(url.pathname).match(/^\/(?:abs|pdf)\/(.+)$/i);
    return match ? parseArxivToken(match[1]) : null;
  } catch {
    return null;
  }
}

function arxivIdentity(source) {
  const identifier = parseArxivToken(source.identifiers?.arxiv);
  if (!identifier) return null;
  const urlIdentity = arxivUrlIdentity(source.url);
  const explicitVersion = typeof source.identifiers?.version === "string"
    ? source.identifiers.version.trim().toLowerCase()
    : "";
  const versions = [...new Set([identifier.version, explicitVersion, urlIdentity?.version].filter(Boolean))];
  return {
    base: identifier.base,
    version: explicitVersion || identifier.version || urlIdentity?.version || "",
    urlBase: urlIdentity?.base ?? null,
    urlVersion: urlIdentity?.version ?? "",
    versions,
    explicitVersion
  };
}

function normalizedScholarlyTitle(value) {
  return value.normalize("NFKC").replace(/\s+/g, " ").trim().toLocaleLowerCase("en");
}

function pointerExists(value, pointer) {
  if (pointer === "") return true;
  let current = value;
  for (const encoded of pointer.slice(1).split("/")) {
    const segment = encoded.replaceAll("~1", "/").replaceAll("~0", "~");
    if (Array.isArray(current)) {
      if (!/^(0|[1-9][0-9]*)$/.test(segment) || Number(segment) >= current.length) return false;
      current = current[Number(segment)];
    } else if (current && typeof current === "object" && Object.hasOwn(current, segment)) {
      current = current[segment];
    } else {
      return false;
    }
  }
  return true;
}

function locatorStringValues(locator) {
  return Object.entries(locator)
    .filter(([key, value]) => key !== "type" && typeof value === "string")
    .map(([, value]) => value.trim().toLowerCase());
}

function locatorCompatibility(sourceKind) {
  if (pdfSourceKinds.has(sourceKind)) return "pdf";
  if (htmlSourceKinds.has(sourceKind)) return "html";
  if (sourceKind === "official_repository") return "repository";
  if (sourceKind === "media") return "media";
  if (sourceKind === "dataset") return "dataset";
  return null;
}

function timestampSeconds(value) {
  const parts = value.split(":").map(Number);
  return parts.reduce((total, part) => total * 60 + part, 0);
}

async function recursiveYamlFiles(directory) {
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
    if (entry.isDirectory()) files.push(...await recursiveYamlFiles(entryPath));
    else if (entry.isFile() && /\.ya?ml$/i.test(entry.name)) files.push(entryPath);
  }
  return files;
}

export async function loadDocument(filePath) {
  const absolutePath = path.resolve(filePath);
  const source = await readFile(absolutePath, "utf8");
  const extension = path.extname(absolutePath).toLowerCase();
  if (extension === ".yaml" || extension === ".yml") {
    return parseYaml(source, { merge: true, prettyErrors: true, uniqueKeys: true });
  }
  if (extension === ".json") return JSON.parse(source);
  throw new Error(`Unsupported data file extension '${extension}' for ${filePath}`);
}

export async function createSchemaValidators(root = repositoryRoot) {
  const ajv = new Ajv2020({ allErrors: true, strict: true, strictRequired: false, allowUnionTypes: true });
  ajv.addFormat("date", {
    type: "string",
    validate(value) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
      const [year, month, day] = value.split("-").map(Number);
      const parsed = new Date(Date.UTC(year, month - 1, day));
      return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day;
    }
  });
  ajv.addFormat("uri", {
    type: "string",
    validate(value) {
      try {
        return new URL(value).protocol.length > 1;
      } catch {
        return false;
      }
    }
  });
  for (const schemaName of schemaNames) {
    const schemaPath = path.join(root, "schemas", schemaName);
    const schema = JSON.parse(await readFile(schemaPath, "utf8"));
    ajv.addSchema(schema);
  }
  return {
    project: ajv.getSchema("https://awesome-post-training.org/schemas/project.schema.json"),
    taxonomy: ajv.getSchema("https://awesome-post-training.org/schemas/taxonomy.schema.json"),
    source: ajv.getSchema("https://awesome-post-training.org/schemas/source.schema.json"),
    record: ajv.getSchema("https://awesome-post-training.org/schemas/record.schema.json"),
    repository: ajv.getSchema("https://awesome-post-training.org/schemas/repository.schema.json"),
    workSubmission: ajv.getSchema("https://awesome-post-training.org/schemas/work-submission.schema.json")
  };
}

export function validateProject(project, validator, file = "data/project.yaml") {
  const errors = [];
  if (!validator(project)) return schemaIssues(file, validator.errors);
  errors.push(...whitespaceIssues(project, file));
  const vocabularyChecks = [
    [project.evidence_states.map(({ id }) => id), approvedEvidenceStates, "/evidence_states", "evidence state"],
    [project.reproducibility_tiers.map(({ id }) => id), approvedReproducibilityTiers, "/reproducibility_tiers", "reproducibility tier"],
    [project.disclosure_tiers.map(({ id }) => id), approvedDisclosureTiers, "/disclosure_tiers", "disclosure tier"]
  ];
  for (const [actual, expected, pathPrefix, label] of vocabularyChecks) {
    errors.push(...duplicateIssues(actual, file, pathPrefix, label));
    expected.forEach((id, index) => {
      if (actual[index] !== id) errors.push(issue(file, `${pathPrefix}/${index}/id`, "vocabulary", `must be '${id}'`));
    });
  }
  return errors;
}

export function validateTaxonomy(taxonomy, validator, file = "data/taxonomy.yaml") {
  const errors = [];
  if (!validator(taxonomy)) return schemaIssues(file, validator.errors);
  errors.push(...whitespaceIssues(taxonomy, file));
  const ids = taxonomy.categories.map(({ id }) => id);
  const orders = taxonomy.categories.map(({ order }) => order);
  errors.push(...duplicateIssues(ids, file, "/categories", "category ID"));
  errors.push(...duplicateIssues(orders, file, "/categories", "category order"));
  approvedCategoryIds.forEach((id, index) => {
    const category = taxonomy.categories[index];
    if (category.id !== id) errors.push(issue(file, `/categories/${index}/id`, "taxonomy", `must be '${id}'`));
    if (category.name !== approvedCategoryNames[index]) errors.push(issue(file, `/categories/${index}/name`, "taxonomy", `must be '${approvedCategoryNames[index]}'`));
    if (category.order !== index + 1) errors.push(issue(file, `/categories/${index}/order`, "taxonomy", `must be ${index + 1}`));
  });
  return errors;
}

function validateCitation(errors, { citation, citationPath, claim, record, source, file }) {
  if (!source) return;
  const expectedLocator = locatorCompatibility(source.source_kind);
  if (citation.locator.type !== expectedLocator) {
    errors.push(issue(file, `${citationPath}/locator/type`, "locatorCompatibility", `source kind '${source.source_kind}' requires locator type '${expectedLocator}'`));
  }
  for (const value of locatorStringValues(citation.locator)) {
    if (genericLocatorValues.has(value)) {
      errors.push(issue(file, `${citationPath}/locator`, "exactLocator", `generic locator value '${value}' is not allowed`));
    }
  }
  if (citation.locator.type === "repository") {
    const revision = citation.locator.revision.toLowerCase();
    if (mutableRevisions.has(revision) || /^(refs\/heads\/|origin\/)/.test(revision)) {
      errors.push(issue(file, `${citationPath}/locator/revision`, "immutableRevision", "repository revision must be immutable, not a mutable branch or latest alias"));
    }
    if (citation.locator.line_end < citation.locator.line_start) {
      errors.push(issue(file, `${citationPath}/locator/line_end`, "lineRange", "must be greater than or equal to line_start"));
    }
  }
  if (citation.locator.type === "media" && citation.locator.timestamp_end && timestampSeconds(citation.locator.timestamp_end) < timestampSeconds(citation.locator.timestamp_start)) {
    errors.push(issue(file, `${citationPath}/locator/timestamp_end`, "timestampRange", "must not precede timestamp_start"));
  }
  if (citation.locator.type === "dataset" && mutableRevisions.has(citation.locator.version.toLowerCase())) {
    errors.push(issue(file, `${citationPath}/locator/version`, "immutableVersion", "dataset version must be immutable"));
  }
  if (claim.evidence_state === "confirmed_primary" && citation.position === "supports" && source.primary_for.includes(record.id)) return;
}

export function validateRepositoryDocument(document, { validator, taxonomy, project, file = "repository document" }) {
  const errors = [];
  if (!validator(document)) return schemaIssues(file, validator.errors);
  errors.push(...whitespaceIssues(document, file));

  const categoryIds = new Set(taxonomy.categories.map(({ id }) => id));
  const sourcesById = new Map(document.sources.map((source) => [source.id, source]));
  const recordsById = new Map(document.records.map((record) => [record.id, record]));
  errors.push(
    ...duplicateIssues(document.sources.map(({ id }) => id), file, "/sources", "source ID"),
    ...duplicateIssues(document.records.map(({ id }) => id), file, "/records", "record ID")
  );
  const paperTitles = new Map();
  document.records.forEach((record, recordIndex) => {
    if (record.type !== "paper") return;
    const normalizedTitle = normalizedScholarlyTitle(record.name);
    const firstPaper = paperTitles.get(normalizedTitle);
    if (firstPaper) {
      errors.push(issue(file, `/records/${recordIndex}/name`, "scholarlyTitle", `paper title '${record.name}' duplicates paper '${firstPaper.recordId}' at ${firstPaper.recordPath}/name`));
    } else {
      paperTitles.set(normalizedTitle, { recordId: record.id, recordPath: `/records/${recordIndex}` });
    }
  });
  if (document.taxonomy_version !== taxonomy.schema_version) {
    errors.push(issue(file, "/taxonomy_version", "taxonomyVersion", `must match taxonomy schema version '${taxonomy.schema_version}'`));
  }
  dateOrderIssue(errors, file, document.snapshot_date, "/snapshot_date", project.snapshot_date, "project snapshot date");

  const arxivPaperSubjects = new Map();
  const arxivVersionSubjects = new Map();
  document.sources.forEach((source, sourceIndex) => {
    const sourcePath = `/sources/${sourceIndex}`;
    dateOrderIssue(errors, file, source.dates.published, `${sourcePath}/dates/published`, source.last_verified, `${sourcePath}/last_verified`);
    dateOrderIssue(errors, file, source.dates.updated, `${sourcePath}/dates/updated`, source.last_verified, `${sourcePath}/last_verified`);
    dateOrderIssue(errors, file, source.last_verified, `${sourcePath}/last_verified`, document.snapshot_date, "/snapshot_date");
    source.primary_for.forEach((recordId, primaryIndex) => {
      if (!recordsById.has(recordId)) errors.push(issue(file, `${sourcePath}/primary_for/${primaryIndex}`, "reference", `unknown primary subject '${recordId}'`));
    });

    const identity = arxivIdentity(source);
    if (!identity) return;
    if (identity.urlBase && identity.urlBase !== identity.base) {
      errors.push(issue(file, `${sourcePath}/url`, "arxivIdentifierConsistency", `arXiv URL identifies '${identity.urlBase}' but identifiers.arxiv identifies '${identity.base}'`));
    }
    if ((identity.explicitVersion && !/^v[1-9]\d*$/.test(identity.explicitVersion)) || identity.versions.length > 1) {
      errors.push(issue(file, `${sourcePath}/identifiers`, "arxivVersionConsistency", `arXiv versions disagree across identifiers and URL: ${identity.versions.join(", ") || identity.explicitVersion}`));
    }
    if (!identity.version) {
      errors.push(issue(file, `${sourcePath}/identifiers`, "arxivVersionRequired", `arXiv source '${source.id}' must identify one immutable vN version`));
    }
    if (identity.urlBase && !identity.urlVersion) {
      errors.push(issue(file, `${sourcePath}/url`, "arxivUrlVersionRequired", `arXiv source '${source.id}' URL must include an immutable vN suffix`));
    }
    for (const [primaryIndex, recordId] of source.primary_for.entries()) {
      if (recordsById.get(recordId)?.type !== "paper") continue;
      const firstSubject = arxivPaperSubjects.get(identity.base);
      if (firstSubject && firstSubject.recordId !== recordId) {
        errors.push(issue(file, `${sourcePath}/primary_for/${primaryIndex}`, "scholarlyIdentity", `arXiv work '${identity.base}' is already primary for paper '${firstSubject.recordId}' via ${firstSubject.sourcePath}`));
      } else if (!firstSubject) {
        arxivPaperSubjects.set(identity.base, { recordId, sourcePath });
      }
      if (!identity.version) continue;
      const versionKey = `${identity.base}${identity.version}|${recordId}`;
      const firstVersion = arxivVersionSubjects.get(versionKey);
      if (firstVersion) {
        errors.push(issue(file, `${sourcePath}/identifiers`, "sourceVersionIdentity", `arXiv version '${identity.base}${identity.version}' is already registered for paper '${recordId}' at ${firstVersion}`));
      } else {
        arxivVersionSubjects.set(versionKey, sourcePath);
      }
    }
  });

  const allClaimIds = [];
  const allArtifactIds = [];
  const allFailureIds = [];

  document.records.forEach((record, recordIndex) => {
    const recordPath = `/records/${recordIndex}`;
    const localClaims = new Map(record.claims.map((claim) => [claim.id, claim]));
    const localClaimIds = new Set(localClaims.keys());
    const coveredPaths = new Set(record.claims.flatMap((claim) => claim.supports));
    allClaimIds.push(...localClaimIds);
    allArtifactIds.push(...record.artifacts.map(({ id }) => id));
    allFailureIds.push(...record.failure_modes.map(({ id }) => id));

    if (!record.categories.includes(record.primary_category)) {
      errors.push(issue(file, `${recordPath}/primary_category`, "primaryCategory", "must also appear in categories"));
    }
    for (const [categoryIndex, categoryId] of record.categories.entries()) {
      if (!categoryIds.has(categoryId)) errors.push(issue(file, `${recordPath}/categories/${categoryIndex}`, "reference", `unknown taxonomy category '${categoryId}'`));
    }
    if (!categoryIds.has(record.primary_category)) errors.push(issue(file, `${recordPath}/primary_category`, "reference", `unknown taxonomy category '${record.primary_category}'`));

    for (const field of sentinelArrayFields) {
      const values = record[field];
      const sentinels = values.filter((value) => sentinelValues.has(value));
      if (sentinels.length > 0 && values.length > 1) {
        errors.push(issue(file, `${recordPath}/${field}`, "sentinelMix", `sentinel value '${sentinels[0]}' cannot be mixed with other values`));
      }
    }

    for (const [relatedIndex, relatedId] of (record.related_records ?? []).entries()) {
      if (!recordsById.has(relatedId)) errors.push(issue(file, `${recordPath}/related_records/${relatedIndex}`, "reference", `unknown record '${relatedId}'`));
      else if (relatedId === record.id) errors.push(issue(file, `${recordPath}/related_records/${relatedIndex}`, "reference", "a record cannot relate to itself"));
    }
    for (const [environmentIndex, environmentId] of record.environment.environment_ids.entries()) {
      const target = recordsById.get(environmentId);
      if (!target) errors.push(issue(file, `${recordPath}/environment/environment_ids/${environmentIndex}`, "reference", `unknown environment '${environmentId}'`));
      else if (target.type !== "environment") errors.push(issue(file, `${recordPath}/environment/environment_ids/${environmentIndex}`, "reference", `'${environmentId}' is not an environment record`));
    }
    if (["none", "not_applicable", "not_disclosed", "unverified"].includes(record.environment.setting) && record.environment.environment_ids.length > 0) {
      errors.push(issue(file, `${recordPath}/environment/environment_ids`, "consistency", `must be empty when environment setting is '${record.environment.setting}'`));
    }

    dateOrderIssue(errors, file, record.dates.first_known, `${recordPath}/dates/first_known`, record.last_verified, `${recordPath}/last_verified`);
    dateOrderIssue(errors, file, record.dates.updated, `${recordPath}/dates/updated`, record.last_verified, `${recordPath}/last_verified`);
    dateOrderIssue(errors, file, record.last_verified, `${recordPath}/last_verified`, document.snapshot_date, "/snapshot_date");
    dateOrderIssue(errors, file, record.disclosure.assessment_date, `${recordPath}/disclosure/assessment_date`, record.last_verified, `${recordPath}/last_verified`);
    dateOrderIssue(errors, file, record.reproducibility.assessment_date, `${recordPath}/reproducibility/assessment_date`, record.last_verified, `${recordPath}/last_verified`);

    record.claims.forEach((claim, claimIndex) => {
      const claimPath = `${recordPath}/claims/${claimIndex}`;
      const citedSources = [];
      const citedIds = [];
      for (const [supportIndex, supportPath] of claim.supports.entries()) {
        if (!pointerExists(record, supportPath)) errors.push(issue(file, `${claimPath}/supports/${supportIndex}`, "jsonPointer", `JSON Pointer '${supportPath}' does not exist in record '${record.id}'`));
      }
      claim.citations.forEach((citation, citationIndex) => {
        const citationPath = `${claimPath}/citations/${citationIndex}`;
        const source = sourcesById.get(citation.source_id);
        citedIds.push(citation.source_id);
        if (!source) errors.push(issue(file, `${citationPath}/source_id`, "reference", `unknown source '${citation.source_id}'`));
        else citedSources.push({ source, citation });
        validateCitation(errors, { citation, citationPath, claim, record, source, file });
      });
      errors.push(...duplicateIssues(
        claim.citations.map((citation) => JSON.stringify(citation)),
        file,
        `${claimPath}/citations`,
        "citation"
      ));
      if (claim.evidence_state === "confirmed_primary" && !citedSources.some(({ source, citation }) => source.primary_for.includes(record.id) && citation.position === "supports")) {
        errors.push(issue(file, `${claimPath}/evidence_state`, "primaryEvidence", "confirmed_primary requires a supporting citation from a source primary for this record"));
      }
      if (claim.evidence_state === "reported_secondary" && !citedSources.some(({ source, citation }) => !source.primary_for.includes(record.id) && citation.position === "supports")) {
        errors.push(issue(file, `${claimPath}/evidence_state`, "secondaryEvidence", "reported_secondary requires a supporting citation from a source that is secondary for this record"));
      }
      if (claim.evidence_state === "inferred" && (!/(infer|suggest|indicat|interpret|deduc|likely|because)/i.test(claim.qualification) || claim.qualification.trim().length < 30)) {
        errors.push(issue(file, `${claimPath}/qualification`, "inferenceQualification", "inferred evidence requires a meaningful explanation of the inference"));
      }
      if (claim.evidence_state === "conflicting") {
        if (new Set(citedIds).size < 2) errors.push(issue(file, `${claimPath}/citations`, "conflictingSources", "conflicting evidence requires at least two distinct sources"));
        const positions = new Set(claim.citations.map(({ position }) => position));
        if (!positions.has("supports") || !positions.has("contradicts")) errors.push(issue(file, `${claimPath}/citations`, "conflictingPositions", "conflicting evidence requires explicitly supporting and contradicting positions"));
      }
      if (claim.evidence_state === "not_disclosed") {
        if (!citedSources.some(({ source }) => source.primary_for.includes(record.id))) errors.push(issue(file, `${claimPath}/evidence_state`, "disclosureEvidence", "not_disclosed requires a checked source primary for this record"));
        if (!/(check|review|search|inspect).*(absent|omit|withhold|not (?:state|disclose|provide|report))/i.test(claim.qualification)) errors.push(issue(file, `${claimPath}/qualification`, "disclosureQualification", "not_disclosed qualification must state what was checked and what was absent"));
      }
      if (claim.evidence_state === "unverified" && claim.publishable) errors.push(issue(file, `${claimPath}/publishable`, "publishability", "unverified claims must be nonpublishable"));
      if (record.ingestion.mode === "imported" && claim.evidence_state !== "unverified") errors.push(issue(file, `${claimPath}/evidence_state`, "importPolicy", "imported records must begin with unverified claims"));
      if (record.ingestion.mode === "curated" && claim.evidence_state === "unverified") errors.push(issue(file, `${claimPath}/evidence_state`, "curationPolicy", "curated records cannot contain unverified claims"));
      dateOrderIssue(errors, file, claim.verification_date, `${claimPath}/verification_date`, record.last_verified, `${recordPath}/last_verified`);
      dateOrderIssue(errors, file, claim.verification_date, `${claimPath}/verification_date`, document.snapshot_date, "/snapshot_date");
    });

    if (record.ingestion.mode === "curated") {
      for (const requiredPath of evidenceSensitivePaths) {
        if (!coveredPaths.has(requiredPath)) errors.push(issue(file, recordPath, "evidenceCoverage", `curated record lacks a claim supporting '${requiredPath}'`));
      }
    } else if (!record.claims.some((claim) => claim.citations.some((citation) => sourcesById.has(citation.source_id)))) {
      errors.push(issue(file, `${recordPath}/claims`, "importBibliography", "imported candidate must cite its bibliographic source with a locator"));
    }

    for (const [assessmentName, requiredSupportPath] of [["disclosure", "/disclosure/tier"], ["reproducibility", "/reproducibility/tier"]]) {
      const assessment = record[assessmentName];
      assessment.supporting_claim_ids.forEach((claimId, claimIdIndex) => {
        const claim = localClaims.get(claimId);
        const claimIdPath = `${recordPath}/${assessmentName}/supporting_claim_ids/${claimIdIndex}`;
        if (!claim) errors.push(issue(file, claimIdPath, "reference", `unknown claim '${claimId}' in record '${record.id}'`));
        else if (!claim.supports.includes(requiredSupportPath)) errors.push(issue(file, claimIdPath, "assessmentSupport", `claim '${claimId}' must support '${requiredSupportPath}'`));
      });
    }

    record.artifacts.forEach((artifact, artifactIndex) => {
      const artifactPath = `${recordPath}/artifacts/${artifactIndex}`;
      dateOrderIssue(errors, file, artifact.last_verified, `${artifactPath}/last_verified`, record.last_verified, `${recordPath}/last_verified`);
      if (["available", "restricted", "commercial"].includes(artifact.availability) && artifact.kind !== "documentation" && artifact.immutable_version === null) {
        errors.push(issue(file, `${artifactPath}/immutable_version`, "immutableVersion", `available ${artifact.kind} artifacts require an immutable version`));
      }
      if (["open", "restricted", "proprietary"].includes(artifact.license_status) && artifact.license === null) {
        errors.push(issue(file, `${artifactPath}/license`, "license", `license_status '${artifact.license_status}' requires a license value`));
      }
      artifact.supporting_claim_ids.forEach((claimId, claimIdIndex) => {
        const claim = localClaims.get(claimId);
        const supportPath = `${artifactPath}/supporting_claim_ids/${claimIdIndex}`;
        if (!claim) errors.push(issue(file, supportPath, "reference", `unknown claim '${claimId}' in record '${record.id}'`));
        else if (!claim.supports.some((value) => value === "/artifacts" || value === `/artifacts/${artifactIndex}`)) errors.push(issue(file, supportPath, "artifactSupport", `claim '${claimId}' must support '/artifacts' or '/artifacts/${artifactIndex}'`));
      });
    });
    errors.push(...duplicateIssues(
      record.artifacts.map((artifact) => `${artifact.kind}|${normalizeUrl(artifact.url)}|${artifact.immutable_version?.trim().toLowerCase() ?? "<null>"}`),
      file,
      `${recordPath}/artifacts`,
      "normalized artifact tuple"
    ));

    if (record.reproducibility.tier === "R4") {
      for (const kind of r4ArtifactKinds) {
        const artifact = record.artifacts.find((candidate) => candidate.kind === kind && ["available", "restricted", "commercial"].includes(candidate.availability) && candidate.url !== null && candidate.immutable_version !== null);
        if (!artifact) errors.push(issue(file, `${recordPath}/reproducibility/tier`, "r4Artifacts", `R4 requires a versioned end-to-end '${kind}' artifact`));
      }
    }

    record.failure_modes.forEach((failureMode, failureIndex) => {
      failureMode.evidence_claim_ids.forEach((claimId, claimIdIndex) => {
        const claim = localClaims.get(claimId);
        const claimIdPath = `${recordPath}/failure_modes/${failureIndex}/evidence_claim_ids/${claimIdIndex}`;
        if (!claim) errors.push(issue(file, claimIdPath, "reference", `unknown claim '${claimId}' in record '${record.id}'`));
        else if (!claim.supports.some((value) => value === "/failure_modes" || value === `/failure_modes/${failureIndex}`)) errors.push(issue(file, claimIdPath, "failureModeSupport", `claim '${claimId}' must support '/failure_modes' or '/failure_modes/${failureIndex}'`));
      });
    });
  });

  errors.push(
    ...duplicateIssues(allClaimIds, file, "/records/*/claims", "claim ID"),
    ...duplicateIssues(allArtifactIds, file, "/records/*/artifacts", "artifact ID"),
    ...duplicateIssues(allFailureIds, file, "/records/*/failure_modes", "failure mode ID")
  );
  return errors;
}

function shardItems(document, kind, file) {
  const plural = kind === "source" ? "sources" : "records";
  const items = Array.isArray(document) ? document : document?.[plural] ?? [document];
  if (!Array.isArray(items) || items.some((item) => !item || typeof item !== "object" || Array.isArray(item))) {
    throw new Error(`${file} must contain one ${kind}, an array, or an object with '${plural}'`);
  }
  return items;
}

export async function loadCanonicalRepository({ root = repositoryRoot, project, taxonomy } = {}) {
  const sourceFiles = await recursiveYamlFiles(path.join(root, "data", "sources"));
  const recordFiles = [];
  for (const directory of canonicalRecordDirectories) recordFiles.push(...await recursiveYamlFiles(path.join(root, "data", directory)));
  const sources = [];
  const records = [];
  const errors = [];
  for (const [kind, files, target] of [["source", sourceFiles, sources], ["record", recordFiles, records]]) {
    for (const absolutePath of files) {
      const file = path.relative(root, absolutePath);
      try {
        target.push(...shardItems(await loadDocument(absolutePath), kind, file));
      } catch (error) {
        errors.push(issue(file, "/", "parse", error.message));
      }
    }
  }
  return {
    document: {
      schema_version: project.schema_version,
      snapshot_date: project.snapshot_date,
      taxonomy_version: taxonomy.schema_version,
      sources,
      records
    },
    files: [...sourceFiles, ...recordFiles].map((file) => path.relative(root, file)),
    errors
  };
}

export async function validateDataFiles({ root = repositoryRoot, repositoryFiles = [] } = {}) {
  const validators = await createSchemaValidators(root);
  const projectPath = path.join(root, "data", "project.yaml");
  const taxonomyPath = path.join(root, "data", "taxonomy.yaml");
  const project = await loadDocument(projectPath);
  const taxonomy = await loadDocument(taxonomyPath);
  const results = [];
  const projectErrors = validateProject(project, validators.project, path.relative(root, projectPath));
  results.push({ file: path.relative(root, projectPath), errors: projectErrors });
  const taxonomyErrors = validateTaxonomy(taxonomy, validators.taxonomy, path.relative(root, taxonomyPath));
  if (taxonomy.snapshot_date !== project.snapshot_date) taxonomyErrors.push(issue(path.relative(root, taxonomyPath), "/snapshot_date", "snapshot", `must match project snapshot date '${project.snapshot_date}'`));
  results.push({ file: path.relative(root, taxonomyPath), errors: taxonomyErrors });

  const canonical = await loadCanonicalRepository({ root, project, taxonomy });
  const canonicalErrors = [...canonical.errors];
  if (canonical.errors.length === 0) canonicalErrors.push(...validateRepositoryDocument(canonical.document, { validator: validators.repository, taxonomy, project, file: "data (canonical shards)" }));
  results.push({ file: "data (canonical shards)", errors: canonicalErrors });

  for (const repositoryFile of repositoryFiles) {
    const absolutePath = path.resolve(root, repositoryFile);
    const file = path.relative(root, absolutePath);
    try {
      const document = await loadDocument(absolutePath);
      const errors = validateRepositoryDocument(document, { validator: validators.repository, taxonomy, project, file });
      results.push({ file, errors });
    } catch (error) {
      results.push({ file, errors: [issue(file, "/", "parse", error.message)] });
    }
  }
  return {
    valid: results.every(({ errors }) => errors.length === 0),
    results,
    errors: results.flatMap(({ errors }) => errors)
  };
}

export function formatIssue({ file, path: pathValue, keyword, message }) {
  return `${file}${pathValue}: [${keyword}] ${message}`;
}

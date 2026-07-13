import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import { stringify as stringifyYaml } from "yaml";

import {
  formatIssue,
  loadCanonicalRepository,
  loadDocument,
  repositoryRoot,
  validateDataFiles
} from "./repository.mjs";

export const generatedOutputPaths = Object.freeze([
  "generated/data/repository.json",
  "generated/data/repository.yaml",
  "docs/generated/method-landscape.md",
  "docs/generated/chronological-paper-index.md",
  "docs/generated/organization-model-census.md",
  "docs/generated/framework-environment-tables.md",
  "docs/generated/reward-verifier-failure-map.md",
  "docs/generated/reproducibility-dashboard.md",
  "docs/generated/freshness-dashboard.md"
]);

export const checksumPath = "generated/data/checksums.sha256";

const evidenceStateOrder = new Map([
  "confirmed_primary",
  "reported_secondary",
  "inferred",
  "conflicting",
  "not_disclosed",
  "unverified"
].map((value, index) => [value, index]));

const sortArrayKeys = new Set([
  "aliases",
  "categories",
  "citations",
  "environment_ids",
  "evidence_claim_ids",
  "feedback_sources",
  "modalities",
  "optimization_units",
  "primary_for",
  "related_records",
  "reward_granularity",
  "supporting_claim_ids",
  "supports",
  "trajectory_provenance",
  "verifier_types"
]);

function compareText(left, right) {
  return String(left).localeCompare(String(right), "en", { sensitivity: "variant" });
}

function canonicalValue(value, key = "") {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (Array.isArray(value)) {
    const normalized = value.map((item) => canonicalValue(item));
    if (key === "records" || key === "sources" || key === "claims") {
      return normalized.sort((left, right) => compareText(left.id, right.id));
    }
    if (sortArrayKeys.has(key)) {
      return normalized.sort((left, right) => compareText(stableString(left), stableString(right)));
    }
    return normalized;
  }
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([childKey, childValue]) => [childKey, canonicalValue(childValue, childKey)]));
  }
  return value;
}

function stableString(value) {
  if (!value || typeof value !== "object") return String(value);
  if (Array.isArray(value)) return `[${value.map(stableString).join(",")}]`;
  return `{${Object.keys(value).sort(compareText).map((key) => `${JSON.stringify(key)}:${stableString(value[key])}`).join(",")}}`;
}

function sha256(content) {
  return createHash("sha256").update(content).digest("hex");
}

function markdown(value) {
  if (value === null || value === undefined) return "Not published";
  const text = Array.isArray(value) ? value.join(", ") : String(value);
  return text.replaceAll("|", "\\|").replaceAll("\n", " ");
}

function displayValue(value) {
  if (Array.isArray(value)) return value.map((item) => String(item).replaceAll("_", " ")).join(", ");
  return String(value).replaceAll("_", " ");
}

function publishedClaims(record) {
  return record.claims.filter((claim) => claim.publishable && claim.evidence_state !== "unverified");
}

function isPublished(record) {
  return publishedClaims(record).length > 0;
}

function supportsPath(claim, fieldPath) {
  return claim.supports.some((supportedPath) => supportedPath === fieldPath || fieldPath.startsWith(`${supportedPath}/`));
}

function fieldValue(record, fieldPath, value) {
  return publishedClaims(record).some((claim) => supportsPath(claim, fieldPath)) ? displayValue(value) : "Withheld by evidence policy";
}

function evidenceSummary(record) {
  return [...new Set(publishedClaims(record).map(({ evidence_state: state }) => state))]
    .sort((left, right) => evidenceStateOrder.get(left) - evidenceStateOrder.get(right))
    .map((state) => state.replaceAll("_", " "))
    .join(", ");
}

function header(title, context) {
  return `# ${title}\n\nGenerated from accepted canonical shards at snapshot ${context.snapshotDate}. Build time: ${context.generatedAt}.\n\n`;
}

function normalizedMarkdown(content) {
  return `${content.trimEnd()}\n`;
}

function zeroState(subject) {
  return `No publishable ${subject} are present in the accepted canonical shards for this snapshot.\n`;
}

function table(headers, rows) {
  if (rows.length === 0) return "";
  const heading = `| ${headers.join(" | ")} |`;
  const divider = `| ${headers.map(() => "---").join(" | ")} |`;
  return `${heading}\n${divider}\n${rows.map((row) => `| ${row.map(markdown).join(" | ")} |`).join("\n")}\n`;
}

function taxonomyNames(taxonomy) {
  return new Map(taxonomy.categories.map((category) => [category.id, category.name]));
}

function renderMethodLandscape(records, context) {
  const names = taxonomyNames(context.taxonomy);
  const methods = records.filter((record) => record.type === "method" && isPublished(record));
  let body = header("Method landscape", context);
  if (methods.length === 0) return body + zeroState("methods");
  body += table(
    ["Method", "Primary category", "Data collection", "Policy relationship", "Evidence"],
    methods.map((record) => [
      `${record.name} (${record.id})`,
      fieldValue(record, "/primary_category", names.get(record.primary_category) ?? record.primary_category),
      fieldValue(record, "/learning/data_collection", record.learning.data_collection),
      fieldValue(record, "/learning/policy_relationship", record.learning.policy_relationship),
      evidenceSummary(record)
    ])
  );
  return body;
}

function renderPaperIndex(records, context) {
  const papers = records.filter((record) => record.type === "paper" && isPublished(record)).sort((left, right) => {
    if (left.dates.first_known === null) return right.dates.first_known === null ? compareText(left.id, right.id) : 1;
    if (right.dates.first_known === null) return -1;
    return compareText(left.dates.first_known, right.dates.first_known) || compareText(left.id, right.id);
  });
  let body = header("Chronological paper index", context);
  if (papers.length === 0) return body + zeroState("papers");
  body += table(
    ["First known", "Paper", "Summary", "Evidence"],
    papers.map((record) => [record.dates.first_known ?? "Date not disclosed", `${record.name} (${record.id})`, record.summary, evidenceSummary(record)])
  );
  return body;
}

function renderCensus(records, context) {
  const names = taxonomyNames(context.taxonomy);
  let body = header("Organization and model census", context);
  for (const [type, title] of [["organization", "Organizations"], ["model", "Models"]]) {
    const selected = records.filter((record) => record.type === type && isPublished(record));
    body += `## ${title}\n\n`;
    body += selected.length === 0
      ? zeroState(type === "organization" ? "organizations" : "models") + "\n"
      : table(
        ["Name", "First known", "Primary category", "Evidence"],
        selected.map((record) => [
          `${record.name} (${record.id})`,
          record.dates.first_known ?? "Date not disclosed",
          fieldValue(record, "/primary_category", names.get(record.primary_category) ?? record.primary_category),
          evidenceSummary(record)
        ])
      ) + "\n";
  }
  return body;
}

function renderFrameworkEnvironment(records, context) {
  let body = header("Framework and environment tables", context);
  const definitions = [
    ["framework", "Frameworks", ["Framework", "Modalities", "Artifacts", "Evidence"]],
    ["environment", "Environments", ["Environment", "Setting", "Modalities", "Evidence"]]
  ];
  for (const [type, title, columns] of definitions) {
    const selected = records.filter((record) => record.type === type && isPublished(record));
    body += `## ${title}\n\n`;
    if (selected.length === 0) {
      body += zeroState(type === "framework" ? "frameworks" : "environments") + "\n";
      continue;
    }
    const rows = selected.map((record) => type === "framework"
      ? [
        `${record.name} (${record.id})`,
        fieldValue(record, "/modalities", record.modalities),
        publishedArtifacts(record),
        evidenceSummary(record)
      ]
      : [
        `${record.name} (${record.id})`,
        fieldValue(record, "/environment/setting", record.environment.setting),
        fieldValue(record, "/modalities", record.modalities),
        evidenceSummary(record)
      ]);
    body += table(columns, rows) + "\n";
  }
  return body;
}

function publishedFailures(record) {
  const claims = new Map(publishedClaims(record).map((claim) => [claim.id, claim]));
  return record.failure_modes.filter((failure, index) => failure.evidence_claim_ids.some((claimId) => {
    const claim = claims.get(claimId);
    return claim && supportsPath(claim, `/failure_modes/${index}`);
  })).map(({ name }) => name).join(", ") || "No publishable failure modes";
}

function renderRewardMap(records, context) {
  const selected = records.filter(isPublished);
  let body = header("Reward, verifier, and failure map", context);
  if (selected.length === 0) return body + zeroState("records");
  body += table(
    ["Record", "Feedback sources", "Verifier types", "Reward granularity", "Failure modes"],
    selected.map((record) => [
      `${record.name} (${record.id})`,
      fieldValue(record, "/feedback_sources", record.feedback_sources),
      fieldValue(record, "/verifier_types", record.verifier_types),
      fieldValue(record, "/reward_granularity", record.reward_granularity),
      publishedFailures(record)
    ])
  );
  return body;
}

function publishedArtifacts(record) {
  const claims = publishedClaims(record);
  const kinds = record.artifacts.filter((artifact, index) => claims.some((claim) =>
    artifact.supporting_claim_ids.includes(claim.id) && supportsPath(claim, `/artifacts/${index}`)
  )).map(({ kind }) => kind.replaceAll("_", " "));
  return kinds.length > 0 ? kinds.join(", ") : "No publishable artifacts";
}

function renderReproducibility(records, context) {
  const selected = records.filter(isPublished);
  let body = header("Reproducibility dashboard", context);
  if (selected.length === 0) return body + zeroState("records");
  body += table(
    ["Record", "Disclosure tier", "Reproducibility tier", "Artifacts", "Assessment date"],
    selected.map((record) => [
      `${record.name} (${record.id})`,
      fieldValue(record, "/disclosure/tier", record.disclosure.tier),
      fieldValue(record, "/reproducibility/tier", record.reproducibility.tier),
      publishedArtifacts(record),
      record.reproducibility.assessment_date
    ])
  );
  return body;
}

function ageInDays(snapshotDate, verifiedDate) {
  return Math.floor((Date.parse(`${snapshotDate}T00:00:00Z`) - Date.parse(`${verifiedDate}T00:00:00Z`)) / 86_400_000);
}

function freshnessBand(age) {
  if (age <= 30) return "Current (0 to 30 days)";
  if (age <= 90) return "Aging (31 to 90 days)";
  return "Stale (more than 90 days)";
}

function renderFreshness(document, records, context) {
  const eligibleClaimIds = new Set(records.flatMap((record) => publishedClaims(record).map((claim) => claim.id)));
  const sourceIds = new Set(records.flatMap((record) => record.claims
    .filter((claim) => eligibleClaimIds.has(claim.id))
    .flatMap((claim) => claim.citations.map((citation) => citation.source_id))));
  const sources = document.sources.filter((source) => sourceIds.has(source.id));
  let body = header("Freshness dashboard", context);
  if (records.length === 0) return body + zeroState("records or cited sources");
  const recordRows = records.map((record) => {
    const age = ageInDays(context.snapshotDate, record.last_verified);
    return [`${record.name} (${record.id})`, record.last_verified, String(age), freshnessBand(age)];
  });
  body += `## Records\n\n${table(["Record", "Last verified", "Age in days", "Freshness"], recordRows)}\n`;
  body += "## Sources cited by publishable claims\n\n";
  body += sources.length === 0
    ? zeroState("cited sources")
    : table(["Source", "Last verified", "Age in days", "Freshness"], sources.map((source) => {
      const age = ageInDays(context.snapshotDate, source.last_verified);
      return [`${source.name} (${source.id})`, source.last_verified, String(age), freshnessBand(age)];
    }));
  return body;
}

function sourceEpoch(snapshotDate, explicitValue) {
  if (explicitValue === undefined || explicitValue === null || explicitValue === "") {
    return Math.floor(Date.parse(`${snapshotDate}T00:00:00Z`) / 1000);
  }
  if (!/^[0-9]+$/.test(String(explicitValue))) throw new Error("SOURCE_DATE_EPOCH must be a nonnegative integer number of seconds");
  const seconds = Number(explicitValue);
  if (!Number.isSafeInteger(seconds)) throw new Error("SOURCE_DATE_EPOCH is outside the supported integer range");
  return seconds;
}

export function renderArtifacts({ document, project, taxonomy, sourceDateEpoch }) {
  const canonical = canonicalValue(document);
  const epoch = sourceEpoch(project.snapshot_date, sourceDateEpoch);
  const generatedAt = new Date(epoch * 1000).toISOString().replace(".000Z", "Z");
  const context = { generatedAt, snapshotDate: project.snapshot_date, taxonomy };
  const records = canonical.records.filter(isPublished);
  const artifacts = new Map([
    ["generated/data/repository.json", `${JSON.stringify(canonical, null, 2)}\n`],
    ["generated/data/repository.yaml", stringifyYaml(canonical, { lineWidth: 0, sortMapEntries: false })],
    ["docs/generated/method-landscape.md", normalizedMarkdown(renderMethodLandscape(canonical.records, context))],
    ["docs/generated/chronological-paper-index.md", normalizedMarkdown(renderPaperIndex(canonical.records, context))],
    ["docs/generated/organization-model-census.md", normalizedMarkdown(renderCensus(canonical.records, context))],
    ["docs/generated/framework-environment-tables.md", normalizedMarkdown(renderFrameworkEnvironment(canonical.records, context))],
    ["docs/generated/reward-verifier-failure-map.md", normalizedMarkdown(renderRewardMap(canonical.records, context))],
    ["docs/generated/reproducibility-dashboard.md", normalizedMarkdown(renderReproducibility(canonical.records, context))],
    ["docs/generated/freshness-dashboard.md", normalizedMarkdown(renderFreshness(canonical, records, context))]
  ]);
  const manifest = generatedOutputPaths.map((file) => `${sha256(artifacts.get(file))}  ${file}`).join("\n") + "\n";
  artifacts.set(checksumPath, manifest);
  return artifacts;
}

export async function loadAndRender({ root = repositoryRoot, sourceDateEpoch = process.env.SOURCE_DATE_EPOCH } = {}) {
  const validation = await validateDataFiles({ root });
  if (!validation.valid) throw new Error(`Canonical data validation failed:\n${validation.errors.map(formatIssue).join("\n")}`);
  const project = await loadDocument(path.join(root, "data/project.yaml"));
  const taxonomy = await loadDocument(path.join(root, "data/taxonomy.yaml"));
  const { document, errors } = await loadCanonicalRepository({ root, project, taxonomy });
  if (errors.length > 0) throw new Error(errors.map(formatIssue).join("\n"));
  return renderArtifacts({ document, project, taxonomy, sourceDateEpoch });
}

export async function writeArtifacts(artifacts, { root = repositoryRoot } = {}) {
  for (const [relativePath, content] of artifacts) {
    const absolutePath = path.join(root, relativePath);
    await mkdir(path.dirname(absolutePath), { recursive: true });
    await writeFile(absolutePath, content, "utf8");
  }
}

export async function checkArtifacts(artifacts, { root = repositoryRoot } = {}) {
  const stale = [];
  for (const [relativePath, expected] of artifacts) {
    try {
      const actual = await readFile(path.join(root, relativePath), "utf8");
      if (actual !== expected) stale.push(relativePath);
    } catch (error) {
      if (error.code === "ENOENT") stale.push(relativePath);
      else throw error;
    }
  }
  return stale;
}

export async function generate({ root = repositoryRoot, check = false, sourceDateEpoch = process.env.SOURCE_DATE_EPOCH } = {}) {
  const artifacts = await loadAndRender({ root, sourceDateEpoch });
  if (check) {
    const stale = await checkArtifacts(artifacts, { root });
    if (stale.length > 0) throw new Error(`Generated outputs are stale or missing:\n${stale.join("\n")}`);
    return { artifacts, checked: true };
  }
  await writeArtifacts(artifacts, { root });
  return { artifacts, checked: false };
}

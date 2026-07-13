import { createHash } from "node:crypto";
import { lstat, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";

export const RELEASE_VERSION = "2026.07.0";
export const PUBLIC_REPOSITORY = "0xadvait/awesome-post-training";
export const AUDIT_MAX_AGE_DAYS = 7;
export const REQUIRED_CATEGORY_IDS = Object.freeze([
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
export const STRICT_CORPUS_POLICY = Object.freeze({
  minimumWorks: 60,
  minimumOrganizations: 50,
  minimumModels: 30,
  requiredCategories: REQUIRED_CATEGORY_IDS
});

const figureExtensions = Object.freeze(["source.json", "svg", "pdf", "png", "alt.txt", "long.md"]);
const generatedDocuments = Object.freeze([
  "chronological-paper-index.md",
  "framework-environment-tables.md",
  "freshness-dashboard.md",
  "method-landscape.md",
  "organization-model-census.md",
  "reproducibility-dashboard.md",
  "reward-verifier-failure-map.md"
]);

export function sha256(content) {
  return createHash("sha256").update(content).digest("hex");
}

export function stableJson(value) {
  const normalize = (item) => {
    if (Array.isArray(item)) return item.map(normalize);
    if (item && typeof item === "object") {
      return Object.fromEntries(Object.keys(item).sort().map((key) => [key, normalize(item[key])]));
    }
    return item;
  };
  return `${JSON.stringify(normalize(value), null, 2)}\n`;
}

export function parseDate(value, label) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value ?? "")) throw new Error(`${label} must be an ISO date`);
  const timestamp = Date.parse(`${value}T00:00:00Z`);
  if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString().slice(0, 10) !== value) throw new Error(`${label} must be a valid ISO date`);
  return timestamp;
}

export function validateReaderUrl(value) {
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error("Production reader URL must be a valid URL");
  }
  const hostname = parsed.hostname.toLowerCase();
  if (parsed.protocol !== "https:") throw new Error("Production reader URL must use HTTPS");
  if (!hostname || hostname === "localhost" || hostname.endsWith(".local") || hostname.endsWith(".test") || hostname.endsWith(".invalid") || hostname === "example.com" || hostname.endsWith(".example.com") || hostname === "example.org" || hostname.endsWith(".example.org")) {
    throw new Error("Production reader URL must not be a placeholder or local URL");
  }
  return parsed.toString();
}

function publishable(record) {
  return Array.isArray(record.claims) && record.claims.some((claim) => claim.publishable === true && claim.evidence_state !== "unverified");
}

export function validateCorpus(document, policy = STRICT_CORPUS_POLICY) {
  const records = Array.isArray(document?.records) ? document.records.filter(publishable) : [];
  const works = records.filter((record) => record.type === "paper" || record.type === "method").length;
  const organizations = records.filter((record) => record.type === "organization").length;
  const models = records.filter((record) => record.type === "model").length;
  const categories = new Set(records.flatMap((record) => Array.isArray(record.categories) ? record.categories : []));
  const missingCategories = policy.requiredCategories.filter((category) => !categories.has(category));
  const failures = [];
  if (works < policy.minimumWorks) failures.push(`publishable works ${works}/${policy.minimumWorks}`);
  if (organizations < policy.minimumOrganizations) failures.push(`publishable organizations ${organizations}/${policy.minimumOrganizations}`);
  if (models < policy.minimumModels) failures.push(`publishable models ${models}/${policy.minimumModels}`);
  if (missingCategories.length > 0) failures.push(`missing category coverage: ${missingCategories.join(", ")}`);
  if (failures.length > 0) throw new Error(`Release corpus gate failed: ${failures.join("; ")}`);
  return { works, organizations, models, categories: [...categories].sort() };
}

export function validateAuditReport(report, { asOf, readerUrl, maximumAgeDays = AUDIT_MAX_AGE_DAYS } = {}) {
  if (report?.schema_version !== "1.0.0") throw new Error("Network audit has an unsupported schema version");
  if (report.repository !== PUBLIC_REPOSITORY) throw new Error(`Network audit repository must be ${PUBLIC_REPOSITORY}`);
  if (report.status !== "pass") throw new Error(`Network audit is not clean: ${report.status ?? "missing status"}`);
  const normalizedReader = validateReaderUrl(readerUrl);
  if (report.reader_url !== normalizedReader) throw new Error("Network audit reader URL does not match the release reader URL");
  const current = parseDate(asOf, "Release date");
  const checked = parseDate(report.checked_at, "Network audit date");
  const age = Math.floor((current - checked) / 86_400_000);
  if (age < 0 || age > maximumAgeDays) throw new Error(`Network audit must be no more than ${maximumAgeDays} days old`);
  if (!Array.isArray(report.checks) || !report.checks.some((check) => check.type === "reader" && check.url === normalizedReader && check.status === "ok")) {
    throw new Error("Network audit is missing a successful production reader check");
  }
  return { age, checkedAt: report.checked_at };
}

async function exists(file) {
  try {
    return (await lstat(file)).isFile();
  } catch (error) {
    if (error.code === "ENOENT") return false;
    throw error;
  }
}

async function listFiles(directory) {
  let entries;
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
  const files = [];
  for (const entry of entries.sort((left, right) => left.name.localeCompare(right.name))) {
    const item = path.join(directory, entry.name);
    if (entry.isSymbolicLink()) throw new Error(`Release inputs must not contain symbolic links: ${item}`);
    if (entry.isDirectory()) files.push(...await listFiles(item));
    else if (entry.isFile()) files.push(item);
  }
  return files;
}

async function assertFigureExports(root) {
  const distribution = path.join(root, "figures/dist");
  const files = await listFiles(distribution);
  const sourceFiles = files.filter((file) => file.endsWith(".source.json"));
  if (sourceFiles.length === 0) throw new Error("Required figure source exports are missing");
  for (const sourceFile of sourceFiles) {
    const base = path.basename(sourceFile, ".source.json");
    for (const extension of figureExtensions) {
      const required = path.join(distribution, `${base}.${extension}`);
      if (!await exists(required)) throw new Error(`Required figure artifact is missing: figures/dist/${base}.${extension}`);
    }
  }
  return files;
}

async function surveyPdfs(root) {
  return (await listFiles(path.join(root, "survey"))).filter((file) => file.toLowerCase().endsWith(".pdf"));
}

async function copy(root, output, relativeSource, relativeDestination = relativeSource) {
  const content = await readFile(path.join(root, relativeSource));
  const destination = path.join(output, relativeDestination);
  await mkdir(path.dirname(destination), { recursive: true });
  await writeFile(destination, content);
}

function relativeUnix(root, file) {
  return path.relative(root, file).split(path.sep).join("/");
}

async function prepareOutput(output, root) {
  const resolved = path.resolve(output);
  const source = path.resolve(root);
  if (resolved === source || resolved === path.parse(resolved).root || source.startsWith(`${resolved}${path.sep}`) || resolved.startsWith(`${source}${path.sep}`)) throw new Error("Release output must be an isolated directory outside the source tree root");
  try {
    await lstat(resolved);
    throw new Error(`Release output already exists: ${resolved}`);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  await mkdir(resolved, { recursive: true });
  return resolved;
}

async function assertBundleArtifacts(bundle) {
  const required = [
    "CHANGELOG.md",
    "CITATION.cff",
    "LICENSE",
    "LICENSE-CODE",
    "NOTICE.md",
    "RELEASE.md",
    "data/repository.json",
    "data/repository.yaml",
    "data/generated-checksums.sha256",
    "metadata/network-audit.json",
    "metadata/release.json",
    ...generatedDocuments.map((document) => `docs/generated/${document}`)
  ];
  for (const file of required) if (!await exists(path.join(bundle, file))) throw new Error(`Required release artifact is missing: ${file}`);
  await assertFigureExports(bundle);
  if ((await surveyPdfs(bundle)).length === 0) throw new Error("Required survey PDF is missing from the release bundle");
}

export async function assembleRelease({ root, output, auditFile, readerUrl, asOf, version = RELEASE_VERSION, policy = STRICT_CORPUS_POLICY } = {}) {
  if (!root || !output || !auditFile || !readerUrl || !asOf) throw new Error("root, output, auditFile, readerUrl, and asOf are required");
  if (version !== RELEASE_VERSION) throw new Error(`Release version must be ${RELEASE_VERSION}`);
  const normalizedReader = validateReaderUrl(readerUrl);
  const repository = JSON.parse(await readFile(path.join(root, "generated/data/repository.json"), "utf8"));
  const counts = validateCorpus(repository, policy);
  const audit = JSON.parse(await readFile(auditFile, "utf8"));
  const auditSummary = validateAuditReport(audit, { asOf, readerUrl: normalizedReader });
  const figureFiles = await assertFigureExports(root);
  const surveys = await surveyPdfs(root);
  if (surveys.length === 0) throw new Error("Required survey PDF is missing from survey/");
  for (const document of generatedDocuments) {
    if (!await exists(path.join(root, "docs/generated", document))) throw new Error(`Required generated artifact is missing: docs/generated/${document}`);
  }
  const destination = await prepareOutput(output, root);
  const directFiles = ["CHANGELOG.md", "CITATION.cff", "LICENSE", "LICENSE-CODE", "NOTICE.md"];
  for (const file of directFiles) {
    if (!await exists(path.join(root, file))) throw new Error(`Required release artifact is missing: ${file}`);
    await copy(root, destination, file);
  }
  await copy(root, destination, "release/README.md", "RELEASE.md");
  await copy(root, destination, "generated/data/repository.json", "data/repository.json");
  await copy(root, destination, "generated/data/repository.yaml", "data/repository.yaml");
  await copy(root, destination, "generated/data/checksums.sha256", "data/generated-checksums.sha256");
  for (const document of generatedDocuments) await copy(root, destination, `docs/generated/${document}`);
  for (const file of figureFiles) await copy(root, destination, relativeUnix(root, file));
  for (const file of surveys) await copy(root, destination, relativeUnix(root, file));
  await mkdir(path.join(destination, "metadata"), { recursive: true });
  await writeFile(path.join(destination, "metadata/network-audit.json"), stableJson(audit));
  const metadata = {
    schema_version: "1.0.0",
    version,
    repository: PUBLIC_REPOSITORY,
    reader_url: normalizedReader,
    snapshot_date: repository.snapshot_date,
    assembled_on: asOf,
    network_audit_date: auditSummary.checkedAt,
    corpus: counts
  };
  await writeFile(path.join(destination, "metadata/release.json"), stableJson(metadata));
  const files = (await listFiles(destination)).map((file) => relativeUnix(destination, file)).sort();
  const checksumLines = [];
  for (const file of files) checksumLines.push(`${sha256(await readFile(path.join(destination, file)))}  ${file}`);
  await writeFile(path.join(destination, "SHA256SUMS"), `${checksumLines.join("\n")}\n`);
  return { output: destination, metadata, files: [...files, "SHA256SUMS"] };
}

export async function verifyRelease({ bundle, asOf, version = RELEASE_VERSION, policy = STRICT_CORPUS_POLICY } = {}) {
  if (!bundle || !asOf) throw new Error("bundle and asOf are required");
  await assertBundleArtifacts(bundle);
  const metadata = JSON.parse(await readFile(path.join(bundle, "metadata/release.json"), "utf8"));
  if (metadata.schema_version !== "1.0.0") throw new Error("Release metadata has an unsupported schema version");
  if (metadata.version !== version || version !== RELEASE_VERSION) throw new Error(`Release metadata version must be ${RELEASE_VERSION}`);
  if (metadata.repository !== PUBLIC_REPOSITORY) throw new Error(`Release metadata repository must be ${PUBLIC_REPOSITORY}`);
  if (metadata.assembled_on !== asOf) throw new Error("Release metadata assembly date does not match the verification date");
  const readerUrl = validateReaderUrl(metadata.reader_url);
  const audit = JSON.parse(await readFile(path.join(bundle, "metadata/network-audit.json"), "utf8"));
  const auditSummary = validateAuditReport(audit, { asOf, readerUrl });
  if (metadata.network_audit_date !== auditSummary.checkedAt) throw new Error("Release metadata network audit date does not match the audit");
  const repository = JSON.parse(await readFile(path.join(bundle, "data/repository.json"), "utf8"));
  if (metadata.snapshot_date !== repository.snapshot_date) throw new Error("Release metadata snapshot date does not match canonical JSON");
  const counts = validateCorpus(repository, policy);
  if (stableJson(metadata.corpus) !== stableJson(counts)) throw new Error("Release metadata corpus counts do not match canonical JSON");
  const manifest = await readFile(path.join(bundle, "SHA256SUMS"), "utf8");
  const entries = manifest.trimEnd().split("\n").map((line) => {
    const match = line.match(/^([a-f0-9]{64})  ([^\n]+)$/);
    if (!match) throw new Error(`Invalid SHA256SUMS entry: ${line}`);
    return { digest: match[1], file: match[2] };
  });
  const listed = entries.map(({ file }) => file);
  if (new Set(listed).size !== listed.length || listed.join("\n") !== [...listed].sort().join("\n")) throw new Error("SHA256SUMS paths must be unique and sorted");
  const actual = (await listFiles(bundle)).map((file) => relativeUnix(bundle, file)).filter((file) => file !== "SHA256SUMS").sort();
  if (listed.join("\n") !== actual.join("\n")) throw new Error("SHA256SUMS does not exactly cover the release bundle");
  for (const entry of entries) {
    const digest = sha256(await readFile(path.join(bundle, entry.file)));
    if (digest !== entry.digest) throw new Error(`Checksum mismatch: ${entry.file}`);
  }
  return { metadata, files: actual.length + 1 };
}

export function optionValue(argumentsList, name, fallback) {
  const index = argumentsList.indexOf(name);
  if (index < 0) return fallback;
  if (!argumentsList[index + 1] || argumentsList[index + 1].startsWith("--")) throw new Error(`${name} requires a value`);
  return argumentsList[index + 1];
}

export function assertKnownOptions(argumentsList, names) {
  for (let index = 0; index < argumentsList.length; index += 2) {
    if (!names.has(argumentsList[index])) throw new Error(`Unknown option: ${argumentsList[index]}`);
    if (argumentsList[index + 1] === undefined) throw new Error(`${argumentsList[index]} requires a value`);
  }
}

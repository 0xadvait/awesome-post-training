import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { parse as parseYaml } from "yaml";

import { buildAuditTargets, freshnessWarnings, probeTarget, renderAuditIssue, runNetworkAudit } from "../scripts/release/audit.mjs";
import { checkContent } from "../scripts/release/check-content.mjs";
import {
  RELEASE_VERSION,
  assembleRelease,
  validateAuditReport,
  validateCorpus,
  validateReaderUrl,
  verifyRelease
} from "../scripts/release/lib.mjs";

const repositoryRoot = path.resolve(import.meta.dirname, "..");
const readerUrl = "https://reader.posttraining.dev/";
const fixturePolicy = {
  minimumWorks: 1,
  minimumOrganizations: 1,
  minimumModels: 1,
  requiredCategories: ["data-trajectory-construction"]
};
const generatedDocuments = [
  "chronological-paper-index.md",
  "framework-environment-tables.md",
  "freshness-dashboard.md",
  "method-landscape.md",
  "organization-model-census.md",
  "reproducibility-dashboard.md",
  "reward-verifier-failure-map.md"
];

function record(id, type) {
  return {
    id,
    type,
    categories: ["data-trajectory-construction"],
    claims: [{ publishable: true, evidence_state: "confirmed_primary" }],
    last_verified: "2026-07-12"
  };
}

async function releaseFixture() {
  const temporary = await mkdtemp(path.join(os.tmpdir(), "release-test-"));
  const root = path.join(temporary, "root");
  await mkdir(root, { recursive: true });
  for (const file of ["CHANGELOG.md", "CITATION.cff", "LICENSE", "LICENSE-CODE", "NOTICE.md"]) await cp(path.join(repositoryRoot, file), path.join(root, file));
  await mkdir(path.join(root, "release"), { recursive: true });
  await cp(path.join(repositoryRoot, "release/README.md"), path.join(root, "release/README.md"));
  const repository = {
    snapshot_date: "2026-07-12",
    sources: [],
    records: [record("paper:one", "paper"), record("organization:one", "organization"), record("model:one", "model")]
  };
  await mkdir(path.join(root, "generated/data"), { recursive: true });
  await writeFile(path.join(root, "generated/data/repository.json"), `${JSON.stringify(repository, null, 2)}\n`);
  await writeFile(path.join(root, "generated/data/repository.yaml"), "snapshot_date: 2026-07-12\n");
  await writeFile(path.join(root, "generated/data/checksums.sha256"), `${"0".repeat(64)}  generated/data/repository.json\n`);
  await mkdir(path.join(root, "docs/generated"), { recursive: true });
  for (const file of generatedDocuments) await writeFile(path.join(root, "docs/generated", file), `# ${file}\n`);
  await mkdir(path.join(root, "figures/dist"), { recursive: true });
  for (const extension of ["source.json", "svg", "pdf", "png", "alt.txt", "long.md"]) await writeFile(path.join(root, `figures/dist/demo.${extension}`), `demo ${extension}\n`);
  await mkdir(path.join(root, "survey"), { recursive: true });
  await writeFile(path.join(root, "survey/survey.pdf"), "fixture pdf\n");
  const auditFile = path.join(temporary, "audit.json");
  await cp(path.join(repositoryRoot, "tests/fixtures/release/network-audit-pass.json"), auditFile);
  return { temporary, root, auditFile };
}

test("workflow YAML parses and all actions use full commit pins", async () => {
  for (const name of ["validate.yml", "weekly-audit.yml", "release.yml"]) {
    const source = await readFile(path.join(repositoryRoot, ".github/workflows", name), "utf8");
    const workflow = parseYaml(source);
    assert.equal(typeof workflow.jobs, "object");
    const uses = [...source.matchAll(/^\s*uses:\s*(\S+)/gm)].map((match) => match[1]);
    assert.ok(uses.length >= 2);
    for (const reference of uses) assert.match(reference, /^[^@\s]+@[a-f0-9]{40}$/);
  }
});

test("workflows cover every requested gate", async () => {
  const validate = await readFile(path.join(repositoryRoot, ".github/workflows/validate.yml"), "utf8");
  for (const command of ["npm ci", "npm test", "npm run validate", "check-generated.mjs", "render-figures.mjs --check", "visual-audit-figures.mjs", "check-content.mjs", "latexmk"]) assert.match(validate, new RegExp(command.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  const figureToolsStep = validate.indexOf("- name: Install figure audit tools");
  const unitTestsStep = validate.indexOf("- name: Unit and integration tests");
  assert.ok(figureToolsStep >= 0 && figureToolsStep < unitTestsStep, "figure converters must be installed before tests use them");
  const weekly = await readFile(path.join(repositoryRoot, ".github/workflows/weekly-audit.yml"), "utf8");
  for (const value of ["arXiv", "DOI", "official URLs", "weekly-network-audit", "gh issue"]) assert.ok(weekly.includes(value));
  const release = await readFile(path.join(repositoryRoot, ".github/workflows/release.yml"), "utf8");
  for (const value of ["PRODUCTION_READER_URL", "weekly-network-audit", "assemble.mjs", "verify.mjs", "sha256sum", "--verify-tag"]) assert.ok(release.includes(value));
});

test("reader URL gate rejects local, insecure, and placeholder values", () => {
  assert.equal(validateReaderUrl(readerUrl), readerUrl);
  for (const value of ["http://reader.posttraining.dev", "https://localhost/", "https://example.org/", "not a URL"]) assert.throws(() => validateReaderUrl(value));
});

test("corpus policy distinguishes pre-corpus validation from final release", () => {
  assert.throws(() => validateCorpus({ records: [] }), /publishable works 0\/60/);
  const document = { records: [record("paper:one", "paper"), record("organization:one", "organization"), record("model:one", "model")] };
  assert.deepEqual(validateCorpus(document, fixturePolicy), {
    works: 1,
    organizations: 1,
    models: 1,
    categories: ["data-trajectory-construction"]
  });
});

test("audit targets classify arXiv, DOI, official URLs, and reader", () => {
  const targets = buildAuditTargets({ sources: [
    { id: "a", url: "https://arxiv.org/abs/2401.00001" },
    { id: "b", url: "https://doi.org/10.1000/test" },
    { id: "c", url: "https://research.vendor.dev/report" }
  ] }, readerUrl);
  assert.deepEqual([...new Set(targets.map(({ type }) => type))].sort(), ["arxiv", "doi", "official", "reader"]);
});

test("network probe falls back from HEAD to ranged GET", async () => {
  const calls = [];
  const fetchImpl = async (_url, options) => {
    calls.push(options);
    return options.method === "HEAD" ? { ok: false, status: 405 } : { ok: true, status: 206 };
  };
  const result = await probeTarget({ id: "source", type: "official", url: "https://research.vendor.dev/report" }, { fetchImpl });
  assert.equal(result.status, "ok");
  assert.equal(result.method, "GET");
  assert.equal(calls[1].headers.Range, "bytes=0-0");
});

test("audit consolidates failed URL and freshness warnings in one issue body", async () => {
  const temporary = await mkdtemp(path.join(os.tmpdir(), "audit-test-"));
  const repositoryFile = path.join(temporary, "repository.json");
  await writeFile(repositoryFile, JSON.stringify({
    sources: [{ id: "source:old", url: "https://arxiv.org/abs/2401.00001", last_verified: "2026-03-01" }],
    records: []
  }));
  const report = await runNetworkAudit({
    repositoryFile,
    readerUrl,
    asOf: "2026-07-12",
    fetchImpl: async () => ({ ok: false, status: 503 })
  });
  assert.equal(report.status, "fail");
  assert.equal(report.freshness_warnings[0].severity, "stale");
  const body = renderAuditIssue(report);
  for (const heading of ["## arXiv", "## DOI", "## Official URLs", "## Production reader", "## Freshness"]) assert.ok(body.includes(heading));
  await rm(temporary, { recursive: true, force: true });
});

test("freshness uses aging and stale warning bands", () => {
  const warnings = freshnessWarnings({ sources: [
    { id: "aging", last_verified: "2026-05-20" },
    { id: "stale", last_verified: "2026-03-01" }
  ], records: [] }, "2026-07-12");
  assert.deepEqual(warnings.map(({ severity }) => severity), ["aging", "stale"]);
});

test("audit verification requires a clean recent matching reader check", async () => {
  const report = JSON.parse(await readFile(path.join(repositoryRoot, "tests/fixtures/release/network-audit-pass.json"), "utf8"));
  assert.equal(validateAuditReport(report, { asOf: "2026-07-13", readerUrl }).age, 1);
  assert.throws(() => validateAuditReport(report, { asOf: "2026-07-21", readerUrl }), /no more than 7 days/);
  assert.throws(() => validateAuditReport({ ...report, status: "warning" }, { asOf: "2026-07-13", readerUrl }), /not clean/);
});

test("assembly is deterministic and standalone verification detects tampering", async () => {
  const fixture = await releaseFixture();
  const first = path.join(fixture.temporary, "first");
  const second = path.join(fixture.temporary, "second");
  await assembleRelease({ root: fixture.root, output: first, auditFile: fixture.auditFile, readerUrl, asOf: "2026-07-13", policy: fixturePolicy });
  await assembleRelease({ root: fixture.root, output: second, auditFile: fixture.auditFile, readerUrl, asOf: "2026-07-13", policy: fixturePolicy });
  assert.equal(await readFile(path.join(first, "SHA256SUMS"), "utf8"), await readFile(path.join(second, "SHA256SUMS"), "utf8"));
  assert.equal((await verifyRelease({ bundle: first, asOf: "2026-07-13", policy: fixturePolicy })).metadata.version, RELEASE_VERSION);
  await writeFile(path.join(first, "data/repository.json"), `${await readFile(path.join(first, "data/repository.json"), "utf8")}\n`);
  await assert.rejects(verifyRelease({ bundle: first, asOf: "2026-07-13", policy: fixturePolicy }), /Checksum mismatch/);
  await rm(fixture.temporary, { recursive: true, force: true });
});

test("assembly rejects a missing required survey PDF", async () => {
  const fixture = await releaseFixture();
  await rm(path.join(fixture.root, "survey"), { recursive: true, force: true });
  await assert.rejects(assembleRelease({
    root: fixture.root,
    output: path.join(fixture.temporary, "bundle"),
    auditFile: fixture.auditFile,
    readerUrl,
    asOf: "2026-07-13",
    policy: fixturePolicy
  }), /survey PDF is missing/);
  await rm(fixture.temporary, { recursive: true, force: true });
});

test("strict CLI fails safely on the current pre-corpus checkout", () => {
  const result = spawnSync(process.execPath, [
    "scripts/release/assemble.mjs",
    "--output", path.join(os.tmpdir(), "strict-release-negative"),
    "--audit", "tests/fixtures/release/network-audit-pass.json",
    "--reader-url", readerUrl,
    "--as-of", "2026-07-13"
  ], { cwd: repositoryRoot, encoding: "utf8" });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Release corpus gate failed/);
});

test("content gate finds em dashes, markers, and broken local links", async () => {
  const temporary = await mkdtemp(path.join(os.tmpdir(), "content-test-"));
  await writeFile(path.join(temporary, "bad.md"), "Bad \u2014 TODO [link](missing.md)\n");
  const result = await checkContent({ root: temporary, entries: ["bad.md"] });
  assert.equal(result.issues.length, 3);
  await rm(temporary, { recursive: true, force: true });
});

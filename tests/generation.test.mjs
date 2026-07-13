import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { parse as parseYaml } from "yaml";

import {
  checkArtifacts,
  checksumPath,
  generatedOutputPaths,
  renderArtifacts,
  writeArtifacts
} from "../scripts/lib/generation.mjs";
import { loadDocument, repositoryRoot } from "../scripts/lib/repository.mjs";

async function fixtureInputs() {
  return {
    document: await loadDocument(path.join(repositoryRoot, "tests/fixtures/valid/repository.yaml")),
    project: await loadDocument(path.join(repositoryRoot, "data/project.yaml")),
    taxonomy: await loadDocument(path.join(repositoryRoot, "data/taxonomy.yaml"))
  };
}

function combinedDocumentation(artifacts) {
  return generatedOutputPaths
    .filter((file) => file.startsWith("docs/"))
    .map((file) => artifacts.get(file))
    .join("\n");
}

test("generation is deterministic, sorted, and lossless in canonical snapshots", async () => {
  const inputs = await fixtureInputs();
  const first = renderArtifacts({ ...inputs, sourceDateEpoch: "1783814400" });
  const second = renderArtifacts({ ...inputs, sourceDateEpoch: "1783814400" });

  assert.deepEqual([...first], [...second]);
  assert.equal(first.size, 10);

  const json = JSON.parse(first.get("generated/data/repository.json"));
  assert.deepEqual(json.records.map(({ id }) => id), [...json.records.map(({ id }) => id)].sort());
  assert.deepEqual(json.sources.map(({ id }) => id), [...json.sources.map(({ id }) => id)].sort());
  assert.ok(json.records.some(({ id }) => id === "paper:example-import"), "snapshot must retain unverified canonical records");
  assert.deepEqual(parseYaml(first.get("generated/data/repository.yaml")), json);
});

test("publication surfaces exclude unverified and nonpublishable claims", async () => {
  const artifacts = renderArtifacts({ ...await fixtureInputs(), sourceDateEpoch: "1783814400" });
  const documentation = combinedDocumentation(artifacts);

  assert.match(documentation, /Example optimization method/);
  assert.doesNotMatch(documentation, /Example imported paper/);
  assert.doesNotMatch(documentation, /paper:example-import/);
  assert.doesNotMatch(documentation, /candidate may describe a technique/i);
  assert.doesNotMatch(documentation, /\u2014/);
});

test("SOURCE_DATE_EPOCH controls the reproducible build timestamp", async () => {
  const inputs = await fixtureInputs();
  const explicit = renderArtifacts({ ...inputs, sourceDateEpoch: "0" });
  const fallback = renderArtifacts({ ...inputs });

  assert.match(explicit.get("docs/generated/method-landscape.md"), /Build time: 1970-01-01T00:00:00Z\./);
  assert.match(fallback.get("docs/generated/method-landscape.md"), new RegExp(`Build time: ${inputs.project.snapshot_date}T00:00:00Z\\.`));
  assert.throws(() => renderArtifacts({ ...inputs, sourceDateEpoch: "today" }), /nonnegative integer/);
});

test("checksum manifest covers every generated file except itself", async () => {
  const artifacts = renderArtifacts({ ...await fixtureInputs(), sourceDateEpoch: "1783814400" });
  const lines = artifacts.get(checksumPath).trim().split("\n");

  assert.equal(lines.length, generatedOutputPaths.length);
  for (const [line, file] of lines.map((value) => value.split("  "))) {
    const expected = createHash("sha256").update(artifacts.get(file)).digest("hex");
    assert.equal(line, expected);
  }
});

test("check mode identifies missing and stale outputs", async (context) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "awesome-post-training-generation-"));
  context.after(() => rm(root, { recursive: true, force: true }));
  const artifacts = renderArtifacts({ ...await fixtureInputs(), sourceDateEpoch: "1783814400" });

  assert.deepEqual(await checkArtifacts(artifacts, { root }), [...artifacts.keys()]);
  await writeArtifacts(artifacts, { root });
  assert.deepEqual(await checkArtifacts(artifacts, { root }), []);

  const staleFile = "docs/generated/method-landscape.md";
  await writeFile(path.join(root, staleFile), "stale\n", "utf8");
  assert.deepEqual(await checkArtifacts(artifacts, { root }), [staleFile]);
  assert.equal(await readFile(path.join(root, checksumPath), "utf8"), artifacts.get(checksumPath));
});

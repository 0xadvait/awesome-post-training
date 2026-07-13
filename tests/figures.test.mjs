import assert from "node:assert/strict";
import { chmod, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
  assertConversionBinaries,
  auditSvgFile,
  auditSvgSource,
  conversionBinaries,
  loadAcceptedCanonical,
  renderFigures,
  renderSvg,
  resolveFigureContract,
  validateFigureContract
} from "../scripts/lib/figures.mjs";

const root = path.resolve(import.meta.dirname, "..");
const fixtures = path.join(root, "tests/fixtures/figures");

test("production contracts validate and resolve against canonical data", async () => {
  const canonical = await loadAcceptedCanonical(root);
  for (const name of ["flagship-lifecycle", "company-landscape-2026-07"]) {
    const spec = JSON.parse(await readFile(path.join(root, `figures/specs/${name}.json`), "utf8"));
    validateFigureContract(spec, { file: name, canonical: canonical.canonical });
    const resolved = resolveFigureContract(spec, canonical);
    assert.equal(resolved.snapshot_date, canonical.canonical.snapshot_date);
    assert.match(renderSvg(resolved), /role="img" aria-labelledby=/);
  }
});

test("positive fixture passes the rendered visual audit", async () => {
  const spec = JSON.parse(await readFile(path.join(fixtures, "positive.json"), "utf8"));
  validateFigureContract(spec);
  const result = auditSvgSource(renderSvg(spec), { file: "positive.svg" });
  assert.deepEqual(result.issues, []);
  assert.equal(result.valid, true);
});

test("rendered text overlap fixture fails", async () => {
  const result = await auditSvgFile(path.join(fixtures, "negative-text-overlap.svg"));
  assert.equal(result.valid, false);
  assert(result.issues.some((issue) => issue.includes("rendered text overlap")));
});

test("rendered connector-to-glyph collision fixture fails", async () => {
  const result = await auditSvgFile(path.join(fixtures, "negative-connector-glyph.svg"));
  assert.equal(result.valid, false);
  assert(result.issues.some((issue) => issue.includes("connector-to-glyph")));
});

test("out-of-viewBox geometry fixture fails before raster audit", async () => {
  const result = await auditSvgFile(path.join(fixtures, "negative-clipped.svg"));
  assert.equal(result.valid, false);
  assert(result.issues.some((issue) => issue.includes("outside the viewBox")));
});

test("missing accessibility and README overflow fail", () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="500" height="200" viewBox="0 0 500 200" data-max-readme-width="400"><g class="audit-text" data-audit-id="x"><text x="20" y="20">x</text></g></svg>';
  const result = auditSvgSource(svg);
  assert.equal(result.valid, false);
  assert(result.issues.some((issue) => issue.includes("README width")));
  assert(result.issues.some((issue) => issue.includes("aria-labelledby")));
});

test("repository README limit and dangling ARIA references fail", () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="200" viewBox="0 0 1000 200" role="img" aria-labelledby="missing-title missing-desc" data-max-readme-width="1000"><title id="title">Title</title><desc id="desc">Description</desc><g class="audit-text" data-audit-id="x"><text x="20" y="20">x</text></g></svg>';
  const result = auditSvgSource(svg);
  assert.equal(result.valid, false);
  assert(result.issues.some((issue) => issue.includes("repository README width")));
  assert(result.issues.some((issue) => issue.includes("title is not referenced")));
  assert(result.issues.some((issue) => issue.includes("description is not referenced")));
});

test("missing system converters fail clearly without fake artifacts", () => {
  assert.throws(() => assertConversionBinaries({ PATH: "" }), /artifacts were not faked/);
});

test("ImageMagick 6 convert is accepted when the ImageMagick 7 magick command is absent", async (t) => {
  const temporary = await mkdtemp(path.join(os.tmpdir(), "figure-binaries-"));
  t.after(() => rm(temporary, { recursive: true, force: true }));
  for (const name of ["rsvg-convert", "convert", "qpdf"]) {
    const executable = path.join(temporary, name);
    await writeFile(executable, "#!/bin/sh\nexit 0\n");
    await chmod(executable, 0o755);
  }
  const binaries = conversionBinaries({ PATH: temporary });
  assert.equal(binaries.magick, path.join(temporary, "convert"));
  assert.deepEqual(Object.values(binaries).map(Boolean), [true, true, true]);
});

test("rendering is deterministic and --check detects staleness", async (t) => {
  const temporary = await mkdtemp(path.join(os.tmpdir(), "figures-test-"));
  t.after(() => rm(temporary, { recursive: true, force: true }));
  await Promise.all([
    import("node:fs/promises").then(({ cp }) => cp(path.join(root, "data"), path.join(temporary, "data"), { recursive: true })),
    import("node:fs/promises").then(({ cp }) => cp(path.join(root, "schemas"), path.join(temporary, "schemas"), { recursive: true })),
    import("node:fs/promises").then(({ cp }) => cp(path.join(root, "figures/specs"), path.join(temporary, "figures/specs"), { recursive: true }))
  ]);
  const first = await renderFigures({ root: temporary });
  assert.equal(first.outputs.length, 12);
  await renderFigures({ root: temporary, check: true });
  await writeFile(path.join(temporary, "figures/dist/flagship-lifecycle.alt.txt"), "stale\n");
  await assert.rejects(renderFigures({ root: temporary, check: true }), /missing or stale/);
});

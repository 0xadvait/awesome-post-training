import assert from "node:assert/strict";
import { access, cp, mkdir, mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { buildVercelSite } from "../scripts/build-vercel-site.mjs";

const repositoryRoot = path.resolve(import.meta.dirname, "..");

async function listFiles(directory, prefix = "") {
  const files = [];
  for (const entry of await readdir(path.join(directory, prefix), { withFileTypes: true })) {
    const relativePath = path.join(prefix, entry.name);
    if (entry.isDirectory()) files.push(...await listFiles(directory, relativePath));
    else files.push(relativePath.split(path.sep).join("/"));
  }
  return files.sort();
}

test("Vercel build emits a minimal self-contained static site", async (t) => {
  const temporary = await mkdtemp(path.join(os.tmpdir(), "awesome-vercel-site-"));
  t.after(() => rm(temporary, { recursive: true, force: true }));
  const fixtureRoot = path.join(temporary, "repository");
  await mkdir(path.join(fixtureRoot, "ecosystem/data"), { recursive: true });
  await mkdir(path.join(fixtureRoot, "figures/atlas"), { recursive: true });
  await Promise.all([
    cp(path.join(repositoryRoot, "ecosystem/index.html"), path.join(fixtureRoot, "ecosystem/index.html")),
    cp(path.join(repositoryRoot, "ecosystem/styles.css"), path.join(fixtureRoot, "ecosystem/styles.css")),
    cp(path.join(repositoryRoot, "ecosystem/app.js"), path.join(fixtureRoot, "ecosystem/app.js")),
    cp(path.join(repositoryRoot, "ecosystem/data/labs.json"), path.join(fixtureRoot, "ecosystem/data/labs.json")),
    cp(path.join(repositoryRoot, "figures/atlas/company-market-map-2026-07.svg"), path.join(fixtureRoot, "figures/atlas/company-market-map-2026-07.svg")),
    cp(path.join(repositoryRoot, "figures/atlas/company-market-map-2026-07.long.md"), path.join(fixtureRoot, "figures/atlas/company-market-map-2026-07.long.md")),
    cp(path.join(repositoryRoot, "figures/atlas/company-market-map-2026-07.alt.txt"), path.join(fixtureRoot, "figures/atlas/unintended-draft.txt"))
  ]);
  const output = path.join(fixtureRoot, ".vercel-build");

  const result = await buildVercelSite({ root: fixtureRoot, output });
  const expected = [
    "app.js",
    "data/labs.json",
    "figures/atlas/company-market-map-2026-07.long.md",
    "figures/atlas/company-market-map-2026-07.svg",
    "index.html",
    "styles.css"
  ];
  assert.deepEqual([...result.files].sort(), expected);
  assert.deepEqual(await listFiles(output), expected);
  for (const relativePath of expected) await access(path.join(output, relativePath));

  const html = await readFile(path.join(output, "index.html"), "utf8");
  assert.match(html, /https:\/\/github\.com\/0xadvait\/awesome-post-training/);
  assert.doesNotMatch(html, /(?:href|src)="\.\.\//);

  for (const match of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    const target = match[1];
    if (target.startsWith("http") || target.startsWith("#")) continue;
    await access(path.join(output, target.split("#")[0]));
  }
});

test("Vercel build refuses destructive or source-overwriting output paths", async () => {
  for (const output of [repositoryRoot, path.dirname(repositoryRoot), path.join(repositoryRoot, "ecosystem")]) {
    await assert.rejects(
      buildVercelSite({ root: repositoryRoot, output }),
      /must stay inside.*\.vercel-build/
    );
  }
});

test("vercel.json points at the deterministic static output", async () => {
  const config = JSON.parse(await readFile(path.join(repositoryRoot, "vercel.json"), "utf8"));
  assert.equal(config.buildCommand, "npm run build:site");
  assert.equal(config.outputDirectory, ".vercel-build");
  assert.equal(config.cleanUrls, true);
});

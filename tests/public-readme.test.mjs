import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import YAML from "yaml";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const readmePath = path.join(repoRoot, "README.md");
const readme = readFileSync(readmePath, "utf8");
const paperSection = readme.split("## Papers\n")[1]?.split("\n## Frameworks and systems")[0] || "";

const collectYaml = (directory) => {
  const files = [];
  const visit = (current) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const absolute = path.join(current, entry.name);
      if (entry.isDirectory()) visit(absolute);
      if (entry.isFile() && entry.name.endsWith(".yaml")) files.push(absolute);
    }
  };
  visit(directory);
  return files;
};
const paperFiles = collectYaml(path.join(repoRoot, "data", "papers"));
const sourceFiles = collectYaml(path.join(repoRoot, "data", "sources"));
const rawRecords = paperFiles.flatMap((file) => YAML.parse(readFileSync(file, "utf8")).records || []);
const rawSources = sourceFiles.flatMap((file) => YAML.parse(readFileSync(file, "utf8")).sources || []);
const uniqueTitles = new Set(rawRecords.map((record) => record.name.trim().toLocaleLowerCase()));
const codeUrls = new Set(rawRecords.flatMap((record) => (record.artifacts || []).filter((artifact) => artifact.kind === "code" && artifact.url).map((artifact) => artifact.url)));
const versionNumber = (source) => Number(String(source.identifiers?.version ?? source.identifiers?.arxiv ?? source.url).match(/v(\d+)(?:\.pdf)?$/i)?.[1] ?? 0);

test("README is current with its structured source data", () => {
  execFileSync(process.execPath, ["scripts/render-awesome-readme.mjs", "--check"], {
    cwd: repoRoot,
    stdio: "pipe"
  });
});

test("public front door leads with the ecosystem map and useful navigation", () => {
  assert.match(readme, /^<div align="center">[\s\S]*# Awesome LLM Post-Training/);
  assert.match(readme, /figures\/atlas\/company-market-map-2026-07-readme\.svg/);
  assert.match(readme, /https:\/\/awesome-post-training-reader\.vercel\.app/);
  assert.ok(readme.indexOf("## July 2026 ecosystem map") < readme.indexOf("## Contents"));
  assert.ok(readme.indexOf("## Contents") < readme.indexOf("## Papers"));
  assert.match(readme, new RegExp(`working%20papers-${rawRecords.length}-`));
  assert.match(readme, /frontier%20labs-11-/);
});

test("paper list exposes every unique work exactly once", () => {
  const titles = [...paperSection.matchAll(/^- \*\*\[([^\]]+)/gm)].map((match) => match[1].replaceAll("\\[", "[").replaceAll("\\]", "]"));
  assert.equal(uniqueTitles.size, rawRecords.length);
  assert.equal(titles.length, uniqueTitles.size);
  assert.equal(new Set(titles.map((title) => title.toLocaleLowerCase())).size, titles.length);
  for (const title of uniqueTitles) {
    assert.ok(titles.some((candidate) => candidate.toLocaleLowerCase() === title), `missing ${title}`);
  }
});

test("paper titles link to subject-primary papers rather than code or local shards", () => {
  const titleUrls = new Map([...paperSection.matchAll(/^- \*\*\[([^\]]+)\]\(([^)]+)\)\*\*/gm)].map((match) => [
    match[1].replaceAll("\\[", "[").replaceAll("\\]", "]").toLocaleLowerCase(),
    match[2]
  ]));
  for (const record of rawRecords) {
    const primarySources = rawSources
      .filter((source) => source.source_kind === "paper" && source.primary_for?.includes(record.id))
      .sort((left, right) => versionNumber(right) - versionNumber(left) || right.url.localeCompare(left.url));
    assert(primarySources.length > 0, `missing primary paper source for ${record.id}`);
    assert.match(primarySources[0].identifiers?.sha256 ?? "", /^[a-f0-9]{64}$/, `missing SHA-256 digest for ${record.id}`);
    assert.equal(titleUrls.get(record.name.trim().toLocaleLowerCase()), primarySources[0].url, `wrong paper URL for ${record.id}`);
  }
});

test("all ten taxonomy lanes are visible and honest about open lanes", () => {
  assert.equal((paperSection.match(/^### \d{2}\./gm) || []).length, 10);
  assert.equal((paperSection.match(/<sub>open lane<\/sub>/g) || []).length, 3);
  assert.match(paperSection, /Test-time scaling and adaptive computation/);
  assert.match(paperSection, /Consolidation and capability preservation/);
  assert.match(paperSection, /Safety and reliability/);
});

test("all code artifacts are exposed through the public README", () => {
  for (const url of codeUrls) assert.ok(readme.includes(`](${url})`), `missing ${url}`);
});

test("all local README targets exist", () => {
  const missing = [];
  for (const match of readme.matchAll(/\[[^\]]*\]\(([^)]+)\)|(?:src|href)="([^"]+)"/g)) {
    const value = match[1] || match[2];
    if (!value || value.startsWith("http") || value.startsWith("#") || value.startsWith("mailto:")) continue;
    const clean = value.split("#")[0];
    if (clean && !existsSync(path.resolve(repoRoot, clean))) missing.push(clean);
  }
  assert.deepEqual([...new Set(missing)], []);
});

test("README contains no private execution log or misleading release claim", () => {
  for (const forbidden of [
    /\/Users\//,
    /\blocalhost\b/i,
    /\b(?:private|internal) (?:execution|worker) logs?\b/i,
    /\bprovider status\b/i,
    /\b(?:still )?need(?:s)? to be merged\b/i,
    /\b(?:initial|completed) public release\b/i
  ]) {
    assert.doesNotMatch(readme, forbidden);
  }
  assert.match(readme, /Working edition/);
  assert.match(readme, /0 release-accepted claims/);
  assert.match(readme, /A new literature review[\s\S]*is in preparation/);
});

test("original project lineage and independent continuation are explicit", () => {
  assert.match(readme, /mbzuai-oryx\/Awesome-LLM-Post-training/);
  assert.match(readme, /independent continuation/);
  assert.match(readme, /arxiv\.org\/abs\/2502\.21321/);
});

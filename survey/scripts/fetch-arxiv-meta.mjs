#!/usr/bin/env node
// Fetch arXiv Atom metadata (title, authors, published year) for every arXiv id
// referenced in data/sources/**/*.yaml, and freeze it into survey/scripts/arxiv-meta.json.
//
// This is the only network-touching step of the survey pipeline. It is run manually
// when the source registries change; build-tables.mjs is fully offline and reads the
// frozen JSON. Papers missing from the JSON degrade gracefully (bib entry without
// an author list, flagged in the build log).
//
// Usage: node survey/scripts/fetch-arxiv-meta.mjs

import { readFileSync, writeFileSync, readdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(__dirname, "..", "..");
const YAML = require(join(repoRoot, "node_modules", "yaml"));

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* walk(p);
    else if (p.endsWith(".yaml") || p.endsWith(".yml")) yield p;
  }
}

const ids = new Set();
for (const file of walk(join(repoRoot, "data", "sources"))) {
  let doc;
  try {
    doc = YAML.parse(readFileSync(file, "utf8"));
  } catch (err) {
    console.warn(`[fetch-arxiv-meta] WARN: skipping unparseable ${file}: ${err.message}`);
    continue;
  }
  for (const s of doc?.sources ?? []) {
    const raw = s?.identifiers?.arxiv;
    if (typeof raw === "string" && raw.length > 0) {
      ids.add(raw.replace(/v\d+$/, ""));
    }
  }
}

const idList = [...ids].sort();
if (idList.length === 0) {
  console.error("[fetch-arxiv-meta] no arXiv ids found under data/sources");
  process.exit(1);
}
console.log(`[fetch-arxiv-meta] fetching metadata for ${idList.length} ids`);

const url = `https://export.arxiv.org/api/query?id_list=${idList.join(",")}&max_results=${idList.length + 5}`;
const res = await fetch(url);
if (!res.ok) {
  console.error(`[fetch-arxiv-meta] HTTP ${res.status} from export.arxiv.org`);
  process.exit(1);
}
const xml = await res.text();

// Minimal Atom parsing (controlled format; avoids new dependencies).
const unescape = (s) =>
  s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&");
const entries = xml.split("<entry>").slice(1);
const meta = {};
for (const entry of entries) {
  const idMatch = entry.match(/<id>https?:\/\/arxiv\.org\/abs\/([^<v]+)(v\d+)?<\/id>/);
  const titleMatch = entry.match(/<title>([\s\S]*?)<\/title>/);
  const publishedMatch = entry.match(/<published>(\d{4})-/);
  const authors = [...entry.matchAll(/<author>\s*<name>([\s\S]*?)<\/name>/g)].map((m) =>
    unescape(m[1].trim()),
  );
  if (!idMatch || !titleMatch) continue;
  const baseId = idMatch[1].trim();
  meta[baseId] = {
    title: unescape(titleMatch[1].replace(/\s+/g, " ").trim()),
    authors,
    published_year: publishedMatch ? Number(publishedMatch[1]) : null,
  };
}

const missing = idList.filter((id) => !meta[id]);
if (missing.length > 0) {
  console.warn(`[fetch-arxiv-meta] WARN: no metadata returned for: ${missing.join(", ")}`);
}

const out = join(__dirname, "arxiv-meta.json");
writeFileSync(
  out,
  JSON.stringify(
    { fetched_at: new Date().toISOString().slice(0, 10), source: "export.arxiv.org Atom API", entries: meta },
    null,
    2,
  ) + "\n",
);
console.log(`[fetch-arxiv-meta] wrote ${Object.keys(meta).length} entries to ${out}`);

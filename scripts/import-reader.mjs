#!/usr/bin/env node

import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  buildReaderInbox,
  DEFAULT_INBOX_PATH,
  DEFAULT_READER_ROOT,
  semanticInboxIssues,
  stableJson
} from "./lib/reader-import.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const check = args.includes("--check");
const valueFor = (flag, fallback) => {
  const index = args.indexOf(flag);
  if (index === -1) return fallback;
  if (!args[index + 1] || args[index + 1].startsWith("--")) throw new Error(`${flag} requires a value`);
  return args[index + 1];
};

try {
  const readerRoot = valueFor("--reader-root", process.env.READER_ROOT ?? DEFAULT_READER_ROOT);
  const output = path.resolve(root, valueFor("--output", DEFAULT_INBOX_PATH));
  const inbox = await buildReaderInbox({ readerRoot });
  const issues = semanticInboxIssues(inbox);
  if (issues.length > 0) throw new Error(`generated inbox failed semantic validation: ${issues.map(({ path: pathValue, message }) => `${pathValue}: ${message}`).join("; ")}`);
  const generated = stableJson(inbox);
  const mode = process.env.NO_NETWORK ? `NO_NETWORK=${process.env.NO_NETWORK}` : "offline-by-design";
  if (check) {
    const existing = await readFile(output, "utf8");
    if (existing !== generated) throw new Error(`${path.relative(root, output)} is stale; run scripts/import-reader.mjs`);
    console.log(`PASS ${path.relative(root, output)} is deterministic and current (${mode}).`);
  } else {
    await mkdir(path.dirname(output), { recursive: true });
    await writeFile(output, generated, "utf8");
    console.log(`Wrote ${path.relative(root, output)} (${mode}).`);
  }
  console.log(`Counts: ${inbox.counts.external_citation_occurrences} citation occurrences, ${inbox.counts.external_citation_candidates} candidates, ${inbox.counts.live_arxiv_ids}/${inbox.counts.manifest_papers} live/manifest arXiv IDs, ${inbox.counts.validated_pdfs} validated PDFs, ${inbox.counts.research_leads} research leads.`);
} catch (error) {
  console.error(`Reader import failed: ${error.message}`);
  process.exitCode = 1;
}

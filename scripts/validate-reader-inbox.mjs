#!/usr/bin/env node

import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import Ajv2020 from "ajv/dist/2020.js";

import { buildReaderInbox, DEFAULT_INBOX_PATH, semanticInboxIssues, stableJson } from "./lib/reader-import.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const inboxPath = path.resolve(root, process.argv[2] ?? DEFAULT_INBOX_PATH);

try {
  const [schemaSource, inboxSource] = await Promise.all([
    readFile(path.join(root, "schemas", "reader-import.schema.json"), "utf8"),
    readFile(inboxPath, "utf8")
  ]);
  const schema = JSON.parse(schemaSource);
  const inbox = JSON.parse(inboxSource);
  const ajv = new Ajv2020({ allErrors: true, strict: true });
  const validate = ajv.compile(schema);
  const schemaValid = validate(inbox);
  const semanticIssues = schemaValid ? semanticInboxIssues(inbox) : [];
  if (schemaValid && semanticIssues.length === 0) {
    const readerRoot = process.env.READER_ROOT ?? path.resolve(root, "..", inbox.provenance.source.repository_path);
    const rebuilt = await buildReaderInbox({ readerRoot });
    if (stableJson(rebuilt) !== stableJson(inbox)) semanticIssues.push({ path: "/provenance", message: "recorded input hashes or source provenance no longer reproduce this inbox" });
  }
  if (!schemaValid || semanticIssues.length > 0) {
    for (const error of validate.errors ?? []) console.error(`FAIL ${error.instancePath || "/"}: [${error.keyword}] ${error.message}`);
    for (const issue of semanticIssues) console.error(`FAIL ${issue.path}: [readerImport] ${issue.message}`);
    throw new Error(`${(validate.errors?.length ?? 0) + semanticIssues.length} validation error(s)`);
  }
  console.log(`PASS ${path.relative(root, inboxPath)}: schema, counts, source provenance, input hashes, review policy, and PDF checksums are valid.`);
  console.log(`Counts: ${inbox.counts.external_citation_occurrences} citation occurrences, ${inbox.counts.external_citation_candidates} candidates, ${inbox.counts.live_arxiv_ids}/${inbox.counts.manifest_papers} live/manifest arXiv IDs, ${inbox.counts.validated_pdfs} validated PDFs, ${inbox.counts.research_leads} research leads.`);
} catch (error) {
  console.error(`Reader inbox validation failed: ${error.message}`);
  process.exitCode = 1;
}

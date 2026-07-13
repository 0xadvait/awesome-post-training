import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import test from "node:test";

import Ajv2020 from "ajv/dist/2020.js";

import {
  buildReaderInbox,
  extractHtmlCitationOccurrences,
  normalizeExternalUrl,
  normalizedIdentifiers,
  semanticInboxIssues,
  stableJson
} from "../scripts/lib/reader-import.mjs";

const execFileAsync = promisify(execFile);
const root = path.resolve(import.meta.dirname, "..");
const fixtureRoot = path.join(root, "tests", "fixtures", "reader-import", "reader");
const fixtureProvenance = {
  repository_path: "reader",
  head_commit: "0123456789abcdef0123456789abcdef01234567",
  worktree_dirty: true,
  worktree_status: [" M index.html"],
  input_selection: "current filesystem contents",
  reader_access: "read_only"
};

test("URL normalization retains versions and extracts stable identifiers", () => {
  assert.deepEqual(normalizedIdentifiers("https://arxiv.org/html/2401.00001v2#section"), {
    arxiv: "2401.00001",
    arxiv_version: "v2"
  });
  assert.equal(normalizeExternalUrl("https://arxiv.org/pdf/2401.00001v2.pdf"), "https://arxiv.org/abs/2401.00001v2");
  assert.deepEqual(normalizedIdentifiers("https://github.com/ExampleOrg/ExampleRepo/issues/1"), { github: "exampleorg/examplerepo" });
});

test("HTML extraction preserves original URL version and exact reader locator", () => {
  const source = '<p>See <a href="https://example.com/x?version=7&amp;a=b">source</a>.</p>\n';
  const [occurrence] = extractHtmlCitationOccurrences(source, "chapter.html");
  assert.equal(occurrence.original_url, "https://example.com/x?version=7&a=b");
  assert.equal(occurrence.original_version, "7");
  assert.deepEqual({ line: occurrence.locator.line, column: occurrence.locator.column }, { line: 1, column: 17 });
  assert.match(occurrence.locator.context, /href=/);
});

test("fixture import is deterministic, schema-valid, and nonpublishable", async () => {
  const first = await buildReaderInbox({ readerRoot: fixtureRoot, provenance: fixtureProvenance });
  const second = await buildReaderInbox({ readerRoot: fixtureRoot, provenance: fixtureProvenance });
  assert.equal(stableJson(first), stableJson(second));
  assert.deepEqual(first.counts, {
    html_files: 2,
    external_citation_occurrences: 5,
    external_citation_candidates: 4,
    live_arxiv_ids: 2,
    manifest_papers: 2,
    validated_pdfs: 2,
    research_leads: 2,
    input_files: 6
  });
  assert.deepEqual(semanticInboxIssues(first), []);
  assert.ok(first.arxiv_papers.every((paper) => paper.review.evidence_state === "unverified" && paper.review.publishable === false));
  assert.ok(first.arxiv_papers.every((paper) => paper.pdf_verification.handling === "checksum_only_not_copied"));
  assert.deepEqual(first.research_leads[0].qualifications, ["reported", "rumor", "caveat"]);
  assert.equal(first.research_leads[0].locator.line_start, 3);

  const schema = JSON.parse(await readFile(path.join(root, "schemas", "reader-import.schema.json"), "utf8"));
  const validate = new Ajv2020({ allErrors: true, strict: true }).compile(schema);
  assert.equal(validate(first), true, JSON.stringify(validate.errors));
});

test("import rejects a PDF whose bytes do not match the manifest", async () => {
  const temporary = await mkdtemp(path.join(os.tmpdir(), "reader-import-corrupt-"));
  try {
    await cp(fixtureRoot, temporary, { recursive: true });
    const pdf = path.join(temporary, "papers", "arxiv", "2401.00002.pdf");
    await writeFile(pdf, "corrupt fixture", "utf8");
    await assert.rejects(
      buildReaderInbox({ readerRoot: temporary, provenance: fixtureProvenance }),
      /PDF checksum validation failed for 2401\.00002/
    );
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
});

test("CLI generates offline and --check detects no changes", async () => {
  const temporary = await mkdtemp(path.join(os.tmpdir(), "reader-import-cli-"));
  const output = path.join(temporary, "inbox.json");
  try {
    const environment = { ...process.env, NO_NETWORK: "1", READER_ROOT: fixtureRoot };
    const generated = await execFileAsync(process.execPath, ["scripts/import-reader.mjs", "--reader-root", fixtureRoot, "--output", output], { cwd: root, env: environment });
    assert.match(generated.stdout, /Wrote .* \(NO_NETWORK=1\)/);
    const before = await readFile(output, "utf8");
    const checked = await execFileAsync(process.execPath, ["scripts/import-reader.mjs", "--check", "--reader-root", fixtureRoot, "--output", output], { cwd: root, env: environment });
    const after = await readFile(output, "utf8");
    assert.match(checked.stdout, /PASS .* deterministic and current \(NO_NETWORK=1\)/);
    assert.equal(before, after);
    const validated = await execFileAsync(process.execPath, ["scripts/validate-reader-inbox.mjs", output], { cwd: root, env: environment });
    assert.match(validated.stdout, /source provenance, input hashes, review policy, and PDF checksums are valid/);
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
});

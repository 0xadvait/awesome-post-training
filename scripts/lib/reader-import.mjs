import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { readFile, readdir, stat } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export const READER_IMPORT_SCHEMA_VERSION = "1.0.0";
export const DEFAULT_READER_ROOT = "../post-training";
export const DEFAULT_INBOX_PATH = "imports/reader/inbox.json";
export const REVIEW_POLICY = Object.freeze({
  evidence_state: "unverified",
  publishable: false
});

const ARXIV_URL_PATTERN = /^https?:\/\/(?:www\.)?arxiv\.org\/(?:abs|pdf|html)\/([a-z-]+(?:\.[A-Z]{2})?\/\d{7}|\d{4}\.\d{4,5})(v\d+)?(?:\.pdf)?(?:[?#].*)?$/i;
const URL_PATTERN = /https?:\/\/[^\s·<>\])]+/gu;
const QUALIFICATION_PATTERN = /\b(CONFIRMED|REPORTED|RUMOU?R|DISPUTED|UNVERIFIED|CAVEAT|FLAG)\b|SPA-blocked|thin recipe/giu;

function compareText(left, right) {
  return left.localeCompare(right, "en");
}

export function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

async function fileDigest(filePath) {
  const bytes = await readFile(filePath);
  return { bytes: bytes.length, sha256: sha256(bytes) };
}

function decodeHtmlAttribute(value) {
  return value
    .replaceAll("&amp;", "&")
    .replaceAll("&quot;", "\"")
    .replaceAll("&#39;", "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, digits) => String.fromCodePoint(Number.parseInt(digits, 16)))
    .replace(/&#([0-9]+);/g, (_, digits) => String.fromCodePoint(Number.parseInt(digits, 10)));
}

export function normalizedIdentifiers(originalUrl) {
  const identifiers = {};
  const arxiv = originalUrl.match(ARXIV_URL_PATTERN);
  if (arxiv) {
    identifiers.arxiv = arxiv[1].toLowerCase();
    if (arxiv[2]) identifiers.arxiv_version = arxiv[2].toLowerCase();
  }
  let parsed;
  try {
    parsed = new URL(originalUrl);
  } catch {
    return identifiers;
  }
  const doiMatch = `${parsed.hostname}${parsed.pathname}`.match(/(?:doi\.org\/|doi\/)(10\.\d{4,9}\/[\w.()/:;-]+)/i);
  if (doiMatch) identifiers.doi = doiMatch[1].toLowerCase();
  if (parsed.hostname.toLowerCase() === "github.com") {
    const parts = parsed.pathname.split("/").filter(Boolean);
    if (parts.length >= 2) identifiers.github = `${parts[0]}/${parts[1]}`.toLowerCase();
  }
  return identifiers;
}

export function normalizeExternalUrl(originalUrl) {
  const bareOrigin = /^https?:\/\/[^/?#]+(?:[?#]|$)/iu.test(originalUrl);
  const parsed = new URL(originalUrl);
  parsed.protocol = parsed.protocol.toLowerCase();
  parsed.hostname = parsed.hostname.toLowerCase();
  parsed.hash = "";
  const identifiers = normalizedIdentifiers(originalUrl);
  if (identifiers.arxiv) return `https://arxiv.org/abs/${identifiers.arxiv}${identifiers.arxiv_version ?? ""}`;
  if (bareOrigin && parsed.pathname === "/") return `${parsed.protocol}//${parsed.host}${parsed.search}`;
  return parsed.toString();
}

function urlVersion(originalUrl) {
  const identifiers = normalizedIdentifiers(originalUrl);
  if (identifiers.arxiv_version) return identifiers.arxiv_version;
  const parsed = new URL(originalUrl);
  for (const key of ["version", "revision", "rev", "ref", "tag"]) {
    if (parsed.searchParams.has(key)) return parsed.searchParams.get(key);
  }
  return null;
}

function lineAndColumn(source, offset) {
  const before = source.slice(0, offset);
  const line = before.split("\n").length;
  const lastNewline = before.lastIndexOf("\n");
  return { line, column: offset - lastNewline };
}

function occurrenceContext(source, start, end) {
  const lineStart = source.lastIndexOf("\n", start - 1) + 1;
  const nextNewline = source.indexOf("\n", end);
  const lineEnd = nextNewline === -1 ? source.length : nextNewline;
  const contextStart = Math.max(lineStart, start - 160);
  const contextEnd = Math.min(lineEnd, end + 160);
  return source.slice(contextStart, contextEnd);
}

export function extractHtmlCitationOccurrences(source, file) {
  const occurrences = [];
  const hrefPattern = /\bhref\s*=\s*(["'])(https?:\/\/.*?)\1/giu;
  for (const match of source.matchAll(hrefPattern)) {
    const rawUrl = match[2];
    const originalUrl = decodeHtmlAttribute(rawUrl);
    const urlOffset = match.index + match[0].indexOf(rawUrl);
    const { line, column } = lineAndColumn(source, urlOffset);
    occurrences.push({
      original_url: originalUrl,
      original_version: urlVersion(originalUrl),
      locator: {
        file,
        line,
        column,
        context: occurrenceContext(source, urlOffset, urlOffset + rawUrl.length)
      }
    });
  }
  return occurrences;
}

function groupCitationCandidates(occurrences) {
  const groups = new Map();
  for (const occurrence of occurrences) {
    const normalizedUrl = normalizeExternalUrl(occurrence.original_url);
    if (!groups.has(normalizedUrl)) groups.set(normalizedUrl, []);
    groups.get(normalizedUrl).push(occurrence);
  }
  return [...groups.entries()]
    .sort(([left], [right]) => compareText(left, right))
    .map(([normalizedUrl, groupedOccurrences]) => ({
      id: `reader-citation:${sha256(normalizedUrl).slice(0, 24)}`,
      normalized_url: normalizedUrl,
      original_urls: [...new Set(groupedOccurrences.map(({ original_url: value }) => value))].sort(compareText),
      normalized_identifiers: normalizedIdentifiers(normalizedUrl),
      review: { ...REVIEW_POLICY },
      occurrences: groupedOccurrences.sort((left, right) =>
        compareText(left.locator.file, right.locator.file) || left.locator.line - right.locator.line || left.locator.column - right.locator.column
      )
    }));
}

function trimUrl(value) {
  return value.replace(/[.,;:]+$/u, "");
}

function researchQualifications(text) {
  const values = [];
  for (const match of text.matchAll(QUALIFICATION_PATTERN)) {
    const raw = match[0].toLowerCase().replace("rumour", "rumor");
    const value = raw === "spa-blocked" ? "spa_blocked" : raw === "thin recipe" ? "thin_recipe" : raw;
    if (!values.includes(value)) values.push(value);
  }
  return values.length > 0 ? values : ["unqualified_lead"];
}

function nearestLeadStart(lines, sourceIndex, previousSourceIndex) {
  for (let index = sourceIndex - 1; index > previousSourceIndex; index -= 1) {
    if (/^###\s+/u.test(lines[index]) || /^\s*\d+\.\s+/u.test(lines[index])) return index;
  }
  let index = previousSourceIndex + 1;
  while (index < sourceIndex && (/^\s*$/u.test(lines[index]) || /^#{1,2}\s+/u.test(lines[index]) || /^---\s*$/u.test(lines[index]))) index += 1;
  return index;
}

export function extractResearchLeads(source, file) {
  const lines = source.split("\n");
  const leads = [];
  let previousSourceIndex = -1;
  for (let sourceIndex = 0; sourceIndex < lines.length; sourceIndex += 1) {
    if (!/^\s*(?:-\s*)?SOURCES:\s*/u.test(lines[sourceIndex])) continue;
    const startIndex = nearestLeadStart(lines, sourceIndex, previousSourceIndex);
    const text = lines.slice(startIndex, sourceIndex).join("\n").trim();
    const sourceUrls = [...lines[sourceIndex].matchAll(URL_PATTERN)].map((match) => trimUrl(match[0]));
    if (text.length > 0 && sourceUrls.length > 0) {
      leads.push({
        id: `reader-lead:${sha256(`${file}:${startIndex + 1}:${text}`).slice(0, 24)}`,
        text,
        qualifications: researchQualifications(text),
        review: { ...REVIEW_POLICY },
        locator: {
          file,
          line_start: startIndex + 1,
          line_end: sourceIndex,
          context: lines[startIndex]
        },
        bibliographic_sources: sourceUrls.map((originalUrl) => ({
          original_url: originalUrl,
          normalized_url: normalizeExternalUrl(originalUrl),
          normalized_identifiers: normalizedIdentifiers(originalUrl),
          locator: {
            file,
            line: sourceIndex + 1,
            context: lines[sourceIndex]
          }
        }))
      });
    }
    previousSourceIndex = sourceIndex;
  }
  return leads;
}

async function listFiles(directory, predicate) {
  return (await readdir(directory, { withFileTypes: true }))
    .filter((entry) => entry.isFile() && predicate(entry.name))
    .map((entry) => entry.name)
    .sort(compareText);
}

async function gitProvenance(readerRoot) {
  const [{ stdout: head }, { stdout: statusOutput }] = await Promise.all([
    execFileAsync("git", ["rev-parse", "HEAD"], { cwd: readerRoot, encoding: "utf8" }),
    execFileAsync("git", ["status", "--porcelain=v1", "--untracked-files=all"], { cwd: readerRoot, encoding: "utf8", maxBuffer: 10 * 1024 * 1024 })
  ]);
  const status = statusOutput.split("\n").filter(Boolean);
  return {
    repository_path: path.basename(path.resolve(readerRoot)),
    head_commit: head.trim(),
    worktree_dirty: status.length > 0,
    worktree_status: status.length > 0 ? ["redacted"] : [],
    input_selection: "current filesystem contents",
    reader_access: "read_only"
  };
}

function manifestPaperCandidate(paper, observedDigest, occurrences) {
  return {
    id: `reader-arxiv:${paper.id.toLowerCase()}`,
    arxiv_id: paper.id.toLowerCase(),
    original_arxiv_url: paper.arxivUrl,
    original_pdf_url: paper.pdfUrl,
    normalized_identifiers: { arxiv: paper.id.toLowerCase() },
    title: paper.title,
    authors: paper.authors,
    published: paper.published,
    updated: paper.updated,
    manifest: {
      status: paper.status,
      valid_pdf: paper.validPdf,
      bytes: paper.bytes,
      sha256: paper.sha256,
      local_path: paper.localPath,
      cited_in: paper.citedIn
    },
    pdf_verification: {
      handling: "checksum_only_not_copied",
      reader_path: paper.localPath,
      observed_bytes: observedDigest.bytes,
      observed_sha256: observedDigest.sha256,
      checksum_verified: paper.validPdf === true && paper.bytes === observedDigest.bytes && paper.sha256 === observedDigest.sha256
    },
    review: { ...REVIEW_POLICY },
    reader_occurrences: occurrences
  };
}

function relativeReaderPath(readerRoot, absolutePath) {
  return path.relative(readerRoot, absolutePath).split(path.sep).join("/");
}

export async function buildReaderInbox({ readerRoot = DEFAULT_READER_ROOT, provenance } = {}) {
  const root = path.resolve(readerRoot);
  const htmlNames = await listFiles(root, (name) => name.endsWith(".html"));
  const researchDirectory = path.join(root, "research");
  const researchNames = await listFiles(researchDirectory, (name) => name.endsWith(".md"));
  const manifestPath = path.join(root, "papers", "manifest.json");
  const manifestSource = await readFile(manifestPath, "utf8");
  const manifest = JSON.parse(manifestSource);
  const inputFiles = [];
  const allOccurrences = [];
  const researchLeads = [];

  for (const name of htmlNames) {
    const absolutePath = path.join(root, name);
    const source = await readFile(absolutePath, "utf8");
    const digest = await fileDigest(absolutePath);
    inputFiles.push({ path: name, role: "reader_html", ...digest });
    allOccurrences.push(...extractHtmlCitationOccurrences(source, name));
  }
  for (const name of researchNames) {
    const absolutePath = path.join(researchDirectory, name);
    const source = await readFile(absolutePath, "utf8");
    const file = `research/${name}`;
    const digest = await fileDigest(absolutePath);
    inputFiles.push({ path: file, role: "research_note", ...digest });
    researchLeads.push(...extractResearchLeads(source, file));
  }
  inputFiles.push({ path: "papers/manifest.json", role: "paper_manifest", ...(await fileDigest(manifestPath)) });

  const citationCandidates = groupCitationCandidates(allOccurrences);
  const arxivOccurrences = new Map();
  for (const occurrence of allOccurrences) {
    const identifiers = normalizedIdentifiers(occurrence.original_url);
    if (!identifiers.arxiv) continue;
    if (!arxivOccurrences.has(identifiers.arxiv)) arxivOccurrences.set(identifiers.arxiv, []);
    arxivOccurrences.get(identifiers.arxiv).push(occurrence);
  }
  const manifestIds = manifest.papers.map(({ id }) => id.toLowerCase()).sort(compareText);
  const liveArxivIds = [...arxivOccurrences.keys()].sort(compareText);
  if (JSON.stringify(manifestIds) !== JSON.stringify(liveArxivIds)) {
    const missingManifest = liveArxivIds.filter((id) => !manifestIds.includes(id));
    const missingHtml = manifestIds.filter((id) => !liveArxivIds.includes(id));
    throw new Error(`arXiv coverage mismatch: missing from manifest [${missingManifest.join(", ")}], missing from HTML [${missingHtml.join(", ")}]`);
  }

  const arxivPapers = [];
  for (const paper of [...manifest.papers].sort((left, right) => compareText(left.id, right.id))) {
    const pdfPath = path.resolve(root, paper.localPath);
    if (!pdfPath.startsWith(`${root}${path.sep}`)) throw new Error(`manifest PDF path escapes reader root: ${paper.localPath}`);
    const pdfStat = await stat(pdfPath);
    if (!pdfStat.isFile()) throw new Error(`manifest PDF is not a regular file: ${paper.localPath}`);
    const digest = await fileDigest(pdfPath);
    inputFiles.push({ path: relativeReaderPath(root, pdfPath), role: "validated_pdf", ...digest });
    const candidate = manifestPaperCandidate(paper, digest, arxivOccurrences.get(paper.id.toLowerCase()));
    if (!candidate.pdf_verification.checksum_verified) throw new Error(`PDF checksum validation failed for ${paper.id}`);
    arxivPapers.push(candidate);
  }

  inputFiles.sort((left, right) => compareText(left.path, right.path));
  researchLeads.sort((left, right) => compareText(left.locator.file, right.locator.file) || left.locator.line_start - right.locator.line_start);
  const readerProvenance = provenance ?? await gitProvenance(root);
  const counts = {
    html_files: htmlNames.length,
    external_citation_occurrences: allOccurrences.length,
    external_citation_candidates: citationCandidates.length,
    live_arxiv_ids: liveArxivIds.length,
    manifest_papers: manifest.papers.length,
    validated_pdfs: arxivPapers.filter(({ pdf_verification }) => pdf_verification.checksum_verified).length,
    research_leads: researchLeads.length,
    input_files: inputFiles.length
  };

  return {
    schema_version: READER_IMPORT_SCHEMA_VERSION,
    inbox_kind: "reader_import_review_inbox",
    generated_from_manifest_at: manifest.generatedAt,
    import_policy: {
      destination: "separate_review_inbox",
      canonical_acceptance: "prohibited",
      evidence_state: "unverified",
      publishable: false,
      network_access: "disabled",
      pdf_handling: "checksum_only_not_copied",
      research_note_handling: "leads_only"
    },
    provenance: {
      importer: "scripts/import-reader.mjs",
      importer_version: READER_IMPORT_SCHEMA_VERSION,
      source: readerProvenance,
      manifest: {
        path: "papers/manifest.json",
        generated_at: manifest.generatedAt,
        source_files: manifest.sourceFiles,
        paper_count: manifest.paperCount,
        downloaded_count: manifest.downloadedCount,
        failures: manifest.failures
      },
      input_files: inputFiles
    },
    counts,
    citation_candidates: citationCandidates,
    arxiv_papers: arxivPapers,
    research_leads: researchLeads
  };
}

function countOccurrences(inbox) {
  return inbox.citation_candidates.reduce((total, candidate) => total + candidate.occurrences.length, 0);
}

export function semanticInboxIssues(inbox) {
  const issues = [];
  const add = (pathValue, message) => issues.push({ path: pathValue, message });
  const expectedCounts = {
    external_citation_occurrences: countOccurrences(inbox),
    external_citation_candidates: inbox.citation_candidates.length,
    live_arxiv_ids: new Set(inbox.arxiv_papers.map(({ arxiv_id }) => arxiv_id)).size,
    manifest_papers: inbox.arxiv_papers.length,
    validated_pdfs: inbox.arxiv_papers.filter(({ pdf_verification }) => pdf_verification.checksum_verified).length,
    research_leads: inbox.research_leads.length,
    input_files: inbox.provenance.input_files.length
  };
  for (const [key, expected] of Object.entries(expectedCounts)) {
    if (inbox.counts[key] !== expected) add(`/counts/${key}`, `expected ${expected}, found ${inbox.counts[key]}`);
  }
  if (inbox.counts.html_files !== inbox.provenance.input_files.filter(({ role }) => role === "reader_html").length) add("/counts/html_files", "does not match reader_html inputs");
  if (inbox.counts.validated_pdfs !== inbox.provenance.input_files.filter(({ role }) => role === "validated_pdf").length) add("/counts/validated_pdfs", "does not match validated_pdf inputs");
  if (inbox.provenance.manifest.paper_count !== inbox.counts.manifest_papers) add("/provenance/manifest/paper_count", "does not match imported manifest paper count");
  if (inbox.provenance.manifest.downloaded_count !== inbox.counts.validated_pdfs) add("/provenance/manifest/downloaded_count", "does not match validated PDF count");
  if (inbox.provenance.manifest.failures.length !== 0) add("/provenance/manifest/failures", "validated import requires an empty manifest failure list");
  if (inbox.import_policy.evidence_state !== "unverified" || inbox.import_policy.publishable !== false) add("/import_policy", "must remain unverified and nonpublishable");
  if (inbox.import_policy.network_access !== "disabled") add("/import_policy/network_access", "network access must be disabled");
  const allReviewItems = [...inbox.citation_candidates, ...inbox.arxiv_papers, ...inbox.research_leads];
  allReviewItems.forEach((item, index) => {
    if (item.review?.evidence_state !== "unverified" || item.review?.publishable !== false) add(`/review_items/${index}/review`, "item must remain unverified and nonpublishable");
  });
  const ids = allReviewItems.map(({ id }) => id);
  if (new Set(ids).size !== ids.length) add("/", "review item IDs must be globally unique");
  inbox.arxiv_papers.forEach((paper, index) => {
    if (!paper.pdf_verification.checksum_verified) add(`/arxiv_papers/${index}/pdf_verification/checksum_verified`, "must be true");
    if (paper.manifest.sha256 !== paper.pdf_verification.observed_sha256) add(`/arxiv_papers/${index}/pdf_verification/observed_sha256`, "must match manifest checksum");
    if (paper.manifest.bytes !== paper.pdf_verification.observed_bytes) add(`/arxiv_papers/${index}/pdf_verification/observed_bytes`, "must match manifest bytes");
    if (paper.pdf_verification.handling !== "checksum_only_not_copied") add(`/arxiv_papers/${index}/pdf_verification/handling`, "PDF handling must prohibit copying");
    if (paper.reader_occurrences.length === 0) add(`/arxiv_papers/${index}/reader_occurrences`, "live arXiv paper needs at least one HTML occurrence");
  });
  inbox.research_leads.forEach((lead, index) => {
    if (lead.bibliographic_sources.length === 0) add(`/research_leads/${index}/bibliographic_sources`, "lead needs an exact bibliographic source locator");
  });
  return issues;
}

export function stableJson(value) {
  return `${JSON.stringify(value, null, 2)}\n`;
}

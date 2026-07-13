import { readFile } from "node:fs/promises";

import { PUBLIC_REPOSITORY, parseDate, stableJson } from "./lib.mjs";

const freshnessNoticeDays = 45;
const freshnessStaleDays = 90;

function normalizedUrl(value) {
  const url = new URL(value);
  url.hash = "";
  return url.toString();
}

export function classifyUrl(value) {
  const url = new URL(value);
  const hostname = url.hostname.toLowerCase();
  if (hostname === "arxiv.org" || hostname.endsWith(".arxiv.org")) return "arxiv";
  if (hostname === "doi.org" || hostname === "dx.doi.org") return "doi";
  return "official";
}

export function buildAuditTargets(document, readerUrl) {
  const targets = [];
  for (const source of document.sources ?? []) {
    if (source.url) targets.push({ id: source.id, type: classifyUrl(source.url), url: normalizedUrl(source.url) });
    if (source.doi) targets.push({ id: `${source.id}:doi`, type: "doi", url: normalizedUrl(`https://doi.org/${source.doi}`) });
  }
  if (readerUrl) targets.push({ id: "production-reader", type: "reader", url: normalizedUrl(readerUrl) });
  const unique = new Map();
  for (const target of targets) unique.set(`${target.type}\u0000${target.url}`, target);
  return [...unique.values()].sort((left, right) => left.type.localeCompare(right.type) || left.url.localeCompare(right.url) || left.id.localeCompare(right.id));
}

export function freshnessWarnings(document, asOf) {
  const current = parseDate(asOf, "Audit date");
  const candidates = [
    ...(document.sources ?? []).map((item) => ({ kind: "source", id: item.id, last_verified: item.last_verified })),
    ...(document.records ?? []).map((item) => ({ kind: "record", id: item.id, last_verified: item.last_verified }))
  ];
  return candidates.flatMap((item) => {
    if (!item.last_verified) return [{ ...item, severity: "stale", age_days: null, message: "last_verified is missing" }];
    const age = Math.floor((current - parseDate(item.last_verified, `${item.kind} ${item.id} last_verified`)) / 86_400_000);
    if (age < 0) return [{ ...item, severity: "stale", age_days: age, message: "last_verified is later than the audit date" }];
    if (age > freshnessStaleDays) return [{ ...item, severity: "stale", age_days: age, message: `last verified ${age} days ago` }];
    if (age > freshnessNoticeDays) return [{ ...item, severity: "aging", age_days: age, message: `last verified ${age} days ago` }];
    return [];
  }).sort((left, right) => left.kind.localeCompare(right.kind) || left.id.localeCompare(right.id));
}

async function request(fetchImpl, url, method, timeoutMs) {
  const headers = method === "GET" ? { Range: "bytes=0-0", "User-Agent": "awesome-post-training-audit/2026.07.0" } : { "User-Agent": "awesome-post-training-audit/2026.07.0" };
  return fetchImpl(url, { method, headers, redirect: "follow", signal: AbortSignal.timeout(timeoutMs) });
}

export async function probeTarget(target, { fetchImpl = fetch, timeoutMs = 20_000 } = {}) {
  let head;
  try {
    head = await request(fetchImpl, target.url, "HEAD", timeoutMs);
    if (head.ok) return { ...target, status: "ok", http_status: head.status, method: "HEAD", message: "reachable" };
  } catch {
    head = null;
  }
  try {
    const get = await request(fetchImpl, target.url, "GET", timeoutMs);
    if (get.ok) return { ...target, status: "ok", http_status: get.status, method: "GET", message: "reachable after GET fallback" };
    return { ...target, status: "error", http_status: get.status, method: "GET", message: `HTTP ${get.status}` };
  } catch (error) {
    return { ...target, status: "error", http_status: head?.status ?? null, method: "GET", message: error.message };
  }
}

async function mapLimit(items, limit, operation) {
  const results = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await operation(items[index]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, Math.max(items.length, 1)) }, worker));
  return results;
}

export async function runNetworkAudit({ repositoryFile, readerUrl = "", asOf, fetchImpl = fetch, concurrency = 6 } = {}) {
  const document = JSON.parse(await readFile(repositoryFile, "utf8"));
  const targets = buildAuditTargets(document, readerUrl);
  const checks = await mapLimit(targets, concurrency, (target) => probeTarget(target, { fetchImpl }));
  const freshness = freshnessWarnings(document, asOf);
  const prerequisites = readerUrl ? [] : [{ type: "reader", message: "Production reader URL is not configured" }];
  const errors = checks.filter((check) => check.status === "error").length;
  const warnings = freshness.length + prerequisites.length;
  const status = errors > 0 ? "fail" : warnings > 0 ? "warning" : "pass";
  return {
    schema_version: "1.0.0",
    repository: PUBLIC_REPOSITORY,
    checked_at: asOf,
    reader_url: readerUrl ? normalizedUrl(readerUrl) : null,
    status,
    summary: { targets: checks.length, ok: checks.length - errors, errors, warnings },
    checks,
    freshness_warnings: freshness,
    prerequisite_warnings: prerequisites
  };
}

function table(rows) {
  if (rows.length === 0) return "No warnings.\n";
  return `| Target | Result | Detail |\n| --- | --- | --- |\n${rows.map((row) => `| ${row.target} | ${row.result} | ${row.detail} |`).join("\n")}\n`;
}

export function renderAuditIssue(report) {
  const sections = [];
  for (const [type, title] of [["arxiv", "arXiv"], ["doi", "DOI"], ["official", "Official URLs"], ["reader", "Production reader"]]) {
    const failed = report.checks.filter((check) => check.type === type && check.status !== "ok");
    sections.push(`## ${title}\n\n${table(failed.map((check) => ({ target: check.id, result: check.status, detail: check.message })))}`);
  }
  sections.push(`## Freshness\n\n${table(report.freshness_warnings.map((warning) => ({ target: `${warning.kind}:${warning.id}`, result: warning.severity, detail: warning.message })))}`);
  sections.push(`## Release prerequisites\n\n${table(report.prerequisite_warnings.map((warning) => ({ target: warning.type, result: "warning", detail: warning.message })))}`);
  return `# Weekly release audit\n\nAudit date: ${report.checked_at}\n\nStatus: **${report.status}**\n\nChecked ${report.summary.targets} network targets. Found ${report.summary.errors} errors and ${report.summary.warnings} warnings.\n\n${sections.join("\n")}\n`;
}

export { stableJson };

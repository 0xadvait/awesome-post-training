#!/usr/bin/env node
import { lstat, readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const defaultRoot = path.resolve(scriptDirectory, "../..");
const textExtensions = new Set([".cff", ".css", ".html", ".json", ".md", ".mjs", ".svg", ".tex", ".txt", ".yaml", ".yml"]);
const excludedDirectories = new Set([".git", "node_modules", "coverage"]);
const defaultEntries = ["README.md", "CONTRIBUTING.md", "CHANGELOG.md", "CITATION.cff", "data", "docs", "figures", "release", "schemas", "survey"];
const placeholderPatterns = [
  /\b(?:TODO|TBD|FIXME|XXX|PLACEHOLDER)\b/g,
  /\b(?:COMING[ -]SOON|LOREM IPSUM)\b/gi
];

async function filesUnder(entry) {
  let stat;
  try {
    stat = await lstat(entry);
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
  if (stat.isSymbolicLink()) return [];
  if (stat.isFile()) return textExtensions.has(path.extname(entry).toLowerCase()) ? [entry] : [];
  if (!stat.isDirectory() || excludedDirectories.has(path.basename(entry))) return [];
  const entries = await readdir(entry, { withFileTypes: true });
  const nested = [];
  for (const child of entries.sort((left, right) => left.name.localeCompare(right.name))) nested.push(...await filesUnder(path.join(entry, child.name)));
  return nested;
}

function lineNumber(source, index) {
  return source.slice(0, index).split("\n").length;
}

async function localLinkIssues(file, source, root) {
  if (path.extname(file).toLowerCase() !== ".md") return [];
  const issues = [];
  const pattern = /!?\[[^\]]*\]\(([^)]+)\)/g;
  for (const match of source.matchAll(pattern)) {
    let target = match[1].trim();
    if (target.startsWith("<") && target.includes(">")) target = target.slice(1, target.indexOf(">"));
    else target = target.split(/\s+["']/)[0];
    if (!target || target.startsWith("#") || /^(?:https?:|mailto:|data:)/i.test(target)) continue;
    const decoded = decodeURIComponent(target.split("#")[0].split("?")[0]);
    if (!decoded) continue;
    const resolved = decoded.startsWith("/") ? path.join(root, decoded) : path.resolve(path.dirname(file), decoded);
    if (!resolved.startsWith(`${root}${path.sep}`) && resolved !== root) {
      issues.push(`${path.relative(root, file)}:${lineNumber(source, match.index)} local link escapes the repository: ${target}`);
      continue;
    }
    try {
      await lstat(resolved);
    } catch (error) {
      if (error.code === "ENOENT") issues.push(`${path.relative(root, file)}:${lineNumber(source, match.index)} missing local link target: ${target}`);
      else throw error;
    }
  }
  return issues;
}

export async function checkContent({ root = defaultRoot, entries = defaultEntries } = {}) {
  const resolvedRoot = path.resolve(root);
  const files = [];
  for (const entry of entries) files.push(...await filesUnder(path.resolve(resolvedRoot, entry)));
  const uniqueFiles = [...new Set(files)].sort();
  const issues = [];
  for (const file of uniqueFiles) {
    const source = await readFile(file, "utf8");
    const prohibited = [[/\u2014/g, "em dash is prohibited"], ...placeholderPatterns.map((pattern) => [pattern, "placeholder marker is prohibited"])];
    for (const [pattern, message] of prohibited) {
      for (const match of source.matchAll(pattern)) issues.push(`${path.relative(resolvedRoot, file)}:${lineNumber(source, match.index)} ${message}`);
    }
    issues.push(...await localLinkIssues(file, source, resolvedRoot));
  }
  return { files: uniqueFiles.length, issues };
}

if (path.resolve(process.argv[1] ?? "") === fileURLToPath(import.meta.url)) {
  const rootIndex = process.argv.indexOf("--root");
  const unknown = process.argv.slice(2).filter((value, index, values) => value !== "--root" && values[index - 1] !== "--root");
  if (unknown.length > 0 || (rootIndex >= 0 && !process.argv[rootIndex + 1])) {
    console.error("Usage: node scripts/release/check-content.mjs [--root <path>]");
    process.exitCode = 2;
  } else {
    const result = await checkContent({ root: rootIndex >= 0 ? path.resolve(process.argv[rootIndex + 1]) : defaultRoot });
    if (result.issues.length > 0) {
      result.issues.forEach((issue) => console.error(`FAIL ${issue}`));
      process.exitCode = 1;
    } else {
      console.log(`Content checks passed for ${result.files} files`);
    }
  }
}

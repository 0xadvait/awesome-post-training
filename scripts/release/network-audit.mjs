#!/usr/bin/env node
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { renderAuditIssue, runNetworkAudit, stableJson } from "./audit.mjs";
import { assertKnownOptions, optionValue } from "./lib.mjs";

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const defaultRoot = path.resolve(scriptDirectory, "../..");
const argumentsList = process.argv.slice(2);

try {
  assertKnownOptions(argumentsList, new Set(["--root", "--output", "--issue-body", "--reader-url", "--as-of"]));
  const root = path.resolve(optionValue(argumentsList, "--root", defaultRoot));
  const outputValue = optionValue(argumentsList, "--output");
  const issueValue = optionValue(argumentsList, "--issue-body");
  if (!outputValue || !issueValue) throw new Error("--output and --issue-body are required");
  const report = await runNetworkAudit({
    repositoryFile: path.join(root, "generated/data/repository.json"),
    readerUrl: optionValue(argumentsList, "--reader-url", process.env.PRODUCTION_READER_URL ?? ""),
    asOf: optionValue(argumentsList, "--as-of", new Date().toISOString().slice(0, 10))
  });
  const output = path.resolve(outputValue);
  const issueBody = path.resolve(issueValue);
  await mkdir(path.dirname(output), { recursive: true });
  await mkdir(path.dirname(issueBody), { recursive: true });
  await writeFile(output, stableJson(report));
  await writeFile(issueBody, renderAuditIssue(report));
  console.log(`Network audit ${report.status}: ${report.summary.ok}/${report.summary.targets} targets reachable, ${report.summary.warnings} warnings`);
} catch (error) {
  console.error(`Network audit failed to run: ${error.message}`);
  process.exitCode = 1;
}

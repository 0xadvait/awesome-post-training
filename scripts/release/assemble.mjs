#!/usr/bin/env node
import path from "node:path";
import { fileURLToPath } from "node:url";

import { RELEASE_VERSION, assembleRelease, assertKnownOptions, optionValue } from "./lib.mjs";

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const defaultRoot = path.resolve(scriptDirectory, "../..");
const argumentsList = process.argv.slice(2);

try {
  assertKnownOptions(argumentsList, new Set(["--root", "--output", "--audit", "--reader-url", "--as-of", "--version"]));
  const root = path.resolve(optionValue(argumentsList, "--root", defaultRoot));
  const outputValue = optionValue(argumentsList, "--output");
  const auditValue = optionValue(argumentsList, "--audit");
  if (!outputValue || !auditValue) throw new Error("--output and --audit are required");
  const result = await assembleRelease({
    root,
    output: path.resolve(outputValue),
    auditFile: path.resolve(auditValue),
    readerUrl: optionValue(argumentsList, "--reader-url", process.env.PRODUCTION_READER_URL),
    asOf: optionValue(argumentsList, "--as-of", new Date().toISOString().slice(0, 10)),
    version: optionValue(argumentsList, "--version", RELEASE_VERSION)
  });
  console.log(`Assembled ${result.metadata.version} with ${result.files.length} files at ${result.output}`);
} catch (error) {
  console.error(`Release assembly failed: ${error.message}`);
  process.exitCode = 1;
}

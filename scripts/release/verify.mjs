#!/usr/bin/env node
import path from "node:path";

import { RELEASE_VERSION, assertKnownOptions, optionValue, verifyRelease } from "./lib.mjs";

const argumentsList = process.argv.slice(2);

try {
  assertKnownOptions(argumentsList, new Set(["--bundle", "--as-of", "--version"]));
  const bundle = optionValue(argumentsList, "--bundle");
  if (!bundle) throw new Error("--bundle is required");
  const result = await verifyRelease({
    bundle: path.resolve(bundle),
    asOf: optionValue(argumentsList, "--as-of", new Date().toISOString().slice(0, 10)),
    version: optionValue(argumentsList, "--version", RELEASE_VERSION)
  });
  console.log(`Verified ${result.metadata.version} release bundle with ${result.files} files`);
} catch (error) {
  console.error(`Release verification failed: ${error.message}`);
  process.exitCode = 1;
}

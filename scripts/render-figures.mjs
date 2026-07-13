#!/usr/bin/env node
import path from "node:path";
import { fileURLToPath } from "node:url";

import { renderFigures } from "./lib/figures.mjs";

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(scriptDirectory, "..");
const argumentsSet = new Set(process.argv.slice(2));
const unknown = [...argumentsSet].filter((argument) => argument !== "--check");
if (unknown.length > 0) {
  console.error(`Unknown option: ${unknown.join(", ")}`);
  process.exitCode = 2;
} else {
  try {
    const result = await renderFigures({ root, check: argumentsSet.has("--check") });
    console.log(`${result.checked ? "PASS" : "WROTE"} ${result.outputs.length} figure exports`);
  } catch (error) {
    console.error(`FAIL ${error.message}`);
    process.exitCode = 1;
  }
}

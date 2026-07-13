#!/usr/bin/env node

import { generate } from "./lib/generation.mjs";

const argumentsList = process.argv.slice(2);
const unknown = argumentsList.filter((argument) => argument !== "--check");
if (unknown.length > 0) {
  console.error(`Unknown argument: ${unknown.join(" ")}`);
  process.exitCode = 2;
} else {
  try {
    const check = argumentsList.includes("--check");
    const { artifacts } = await generate({ check });
    console.log(check
      ? `Generated outputs are current (${artifacts.size} files).`
      : `Generated ${artifacts.size} files.`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

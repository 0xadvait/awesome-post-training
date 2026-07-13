#!/usr/bin/env node

import { generate } from "./lib/generation.mjs";

try {
  const { artifacts } = await generate({ check: true });
  console.log(`Generated outputs are current (${artifacts.size} files).`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}

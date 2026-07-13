#!/usr/bin/env node
import path from "node:path";

import { auditSvgFile } from "./lib/figures.mjs";

const files = process.argv.slice(2);
if (files.length === 0) {
  console.error("Usage: node scripts/visual-audit-figures.mjs <figure.svg> [...]");
  process.exitCode = 2;
} else {
  let failed = false;
  for (const file of files) {
    try {
      const result = await auditSvgFile(path.resolve(file));
      if (result.valid) console.log(`PASS ${file}`);
      else {
        failed = true;
        for (const issue of result.issues) console.error(`FAIL ${file}: ${issue}`);
      }
    } catch (error) {
      failed = true;
      console.error(`FAIL ${file}: ${error.message}`);
    }
  }
  if (failed) process.exitCode = 1;
}

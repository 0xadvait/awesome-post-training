#!/usr/bin/env node

import { formatIssue, validateDataFiles } from "./lib/repository.mjs";

const repositoryFiles = process.argv.slice(2);

try {
  const validation = await validateDataFiles({ repositoryFiles });

  for (const result of validation.results) {
    if (result.errors.length === 0) {
      console.log(`PASS ${result.file}`);
      continue;
    }

    console.error(`FAIL ${result.file}`);
    result.errors.forEach((error) => console.error(`  ${formatIssue(error)}`));
  }

  if (validation.valid) {
    console.log(`Validation succeeded: ${validation.results.length} file(s).`);
  } else {
    console.error(`Validation failed: ${validation.errors.length} error(s).`);
    process.exitCode = 1;
  }
} catch (error) {
  console.error(`Validation could not run: ${error.message}`);
  process.exitCode = 1;
}


# Release assembly and verification

The public release is fixed at `2026.07.0` for `0xadvait/awesome-post-training`. Normal validation supports an empty pre-corpus checkout. Release assembly does not.

## Final release gates

Assembly requires all of the following:

- a non-placeholder production reader URL using HTTPS;
- a clean network audit from the previous seven days that includes a successful reader check;
- at least 60 publishable paper or method records, 50 publishable organizations, and 30 publishable models;
- publishable coverage of all ten approved taxonomy categories;
- current canonical JSON and YAML exports and all generated reference documents;
- complete source JSON, SVG, PDF, PNG, alternative text, and long-description exports for every figure;
- at least one survey PDF under `survey/`;
- changelog, citation, notice, and license files.

The release workflow rebuilds generated data and figures before assembly. It obtains the latest successful weekly audit artifact, verifies its age and contents, assembles an isolated directory, verifies every internal checksum, creates a reproducible tar archive, and publishes only from the release tag.

## Local strict smoke test

Use a real clean audit and deployed reader URL:

```sh
node scripts/release/assemble.mjs \
  --output /tmp/awesome-post-training-2026.07.0 \
  --audit /tmp/network-audit.json \
  --reader-url "$PRODUCTION_READER_URL" \
  --as-of 2026-07-13

node scripts/release/verify.mjs \
  --bundle /tmp/awesome-post-training-2026.07.0 \
  --as-of 2026-07-13
```

`SHA256SUMS` exactly covers every file in the assembled directory except itself. Verification rejects missing, extra, changed, duplicated, or unsorted entries.

## Release contents

The bundle contains canonical JSON and YAML, generated reference documents, complete figure exports, survey PDFs, project licenses and notices, citation and changelog metadata, the exact network audit used for the gate, release metadata, and SHA-256 checksums.

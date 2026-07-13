# Local reader import

`inbox.json` is local-only review staging and is intentionally ignored by Git. It may contain extracted reader citations, research leads, source-file hashes, and local provenance that must not be published as canonical evidence.

Generate it from a sibling reader checkout:

```sh
node scripts/import-reader.mjs
node scripts/validate-reader-inbox.mjs
```

Use `READER_ROOT=/path/to/reader` or `--reader-root` when the reader is not available at `../post-training`.

Every imported item remains `unverified` and `publishable: false`. Promotion into canonical shards requires independent source inspection and the repository review process.

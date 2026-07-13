# Ecosystem map

This directory contains the framework-free public ecosystem map for Awesome LLM Post-Training. It is a dated July 13, 2026 snapshot of 11 labs, their downloadable-weight and closed/API model lines, and the public post-training machinery tied to each line.

The map is not a leaderboard. It contains no model-quality rank or benchmark score. Model access and recipe scope are separate fields, so an older lineage recipe cannot be mistaken for a disclosure about a current model.

## Files

- [`index.html`](index.html) contains every lab row, source link, evidence label, and method lane as static HTML.
- [`styles.css`](styles.css) provides the responsive industrial editorial layout and accessible themes.
- [`app.js`](app.js) adds theme persistence, search, filters, and keyboard shortcuts.
- [`data/labs.json`](data/labs.json) is the canonical machine-readable snapshot.
- [`render.mjs`](render.mjs) deterministically renders every public representation from the JSON.
- [detailed SVG](../figures/atlas/company-market-map-2026-07.svg) is the source-rich board.
- [GitHub-width SVG](../figures/atlas/company-market-map-2026-07-readme.svg) is the simplified README hero.
- [short alt text](../figures/atlas/company-market-map-2026-07.alt.txt) and [long description](../figures/atlas/company-market-map-2026-07.long.md) provide text alternatives.

## Evidence and recipe labels

- **Primary:** a lab technical report, model card, repository, announcement, or product document supports the claim.
- **Reported:** a secondary source supports the claim. The current 11-row core does not require this state.
- **Direct:** the recipe evidence applies to the named model.
- **Lineage:** the recipe evidence applies to an earlier or related model.
- **Not disclosed:** the current recipe or algorithm was not located in reviewed first-party sources.

The diamond `◆` marks a model line with a reasoning or thinking mode.

## Regenerate and verify

```sh
node ecosystem/render.mjs
node ecosystem/render.mjs --check
node --test tests/ecosystem-map.test.mjs
git diff --check
```

JavaScript is optional in the public page. All lab rows and source links remain available in the static HTML.

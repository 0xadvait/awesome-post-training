import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { access, readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const ownedPaths = [
  "ecosystem/index.html",
  "ecosystem/styles.css",
  "ecosystem/app.js",
  "ecosystem/render.mjs",
  "ecosystem/data/labs.json",
  "ecosystem/README.md",
  "figures/atlas/company-market-map-2026-07.svg",
  "figures/atlas/company-market-map-2026-07-readme.svg",
  "figures/atlas/company-market-map-2026-07.alt.txt",
  "figures/atlas/company-market-map-2026-07.long.md",
  "tests/ecosystem-map.test.mjs"
];

const expectedLabs = [
  "DeepSeek",
  "Alibaba/Qwen",
  "Moonshot/Kimi",
  "Zhipu/GLM",
  "MiniMax",
  "Mistral",
  "Meta",
  "OpenAI",
  "Anthropic",
  "Google DeepMind",
  "SpaceXAI / xAI"
];

const expectedLanes = [
  "Data / trajectories",
  "Rewards / verifiers",
  "Policy optimization",
  "Consolidation",
  "Agents / environments",
  "Systems / infrastructure"
];

const read = (relativePath) => readFile(path.join(repoRoot, relativePath), "utf8");
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const titleCaseForTest = (value) => value.split("_").map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(" ");

const [html, css, app, renderSource, jsonText, svg, readmeSvg, alt, longDescription, localReadme, testSource] = await Promise.all([
  read("ecosystem/index.html"),
  read("ecosystem/styles.css"),
  read("ecosystem/app.js"),
  read("ecosystem/render.mjs"),
  read("ecosystem/data/labs.json"),
  read("figures/atlas/company-market-map-2026-07.svg"),
  read("figures/atlas/company-market-map-2026-07-readme.svg"),
  read("figures/atlas/company-market-map-2026-07.alt.txt"),
  read("figures/atlas/company-market-map-2026-07.long.md"),
  read("ecosystem/README.md"),
  read("tests/ecosystem-map.test.mjs")
]);

const data = JSON.parse(jsonText);
const allOwnedText = [html, css, app, renderSource, jsonText, svg, readmeSvg, alt, longDescription, localReadme, testSource].join("\n");

test("all required local assets exist and contain content", async () => {
  for (const relativePath of ownedPaths) {
    await access(path.join(repoRoot, relativePath));
    const value = await read(relativePath);
    assert.ok(value.trim().length > 0, `${relativePath} must contain content`);
  }

  assert.match(html, /href="styles\.css"/);
  assert.match(html, /src="app\.js"/);
  assert.match(html, /href="data\/labs\.json"/);
  assert.match(html, /src="\.\.\/figures\/atlas\/company-market-map-2026-07\.svg"/);
  assert.match(localReadme, /company-market-map-2026-07-readme\.svg/);
  assert.match(localReadme, /company-market-map-2026-07\.alt\.txt/);
  assert.match(localReadme, /company-market-map-2026-07\.long\.md/);
});

test("JSON, HTML, and SVG contain exactly the 11 specified labs", () => {
  assert.deepEqual(data.labs.map((lab) => lab.lab), expectedLabs);
  assert.equal(data.labs.length, 11);
  assert.equal((html.match(/class="lab-row"/g) || []).length, 11);

  for (const lab of expectedLabs) {
    const pattern = new RegExp(escapeRegex(lab), "i");
    assert.match(html, pattern, `${lab} must appear in HTML`);
    assert.match(svg, pattern, `${lab} must appear in SVG`);
  }
});

test("model lines and dates in JSON are carried into HTML and SVG", () => {
  for (const lab of data.labs) {
    const models = [...lab.open_weight, ...lab.closed_api];
    assert.ok(models.length > 0, `${lab.lab} must expose at least one current line`);

    for (const model of models) {
      const namePattern = new RegExp(escapeRegex(model.name), "i");
      assert.match(html, namePattern, `${model.name} must appear in HTML`);
      assert.match(svg, namePattern, `${model.name} must appear in SVG`);

      if (model.date !== "Not disclosed") {
        assert.ok(html.includes(model.date), `${model.date} must appear in HTML`);
        assert.ok(svg.includes(model.date), `${model.date} must appear in SVG`);
      }
    }
  }

  assert.match(html, /◆/);
  assert.match(svg, /◆/);
});

test("snapshot dates and non-ranking scope are explicit", () => {
  assert.equal(data.snapshot.source_as_of, "2026-07-13");
  assert.equal(data.snapshot.published, "2026-07-13");

  for (const artifact of [html, svg, readmeSvg, longDescription]) {
    assert.match(artifact, /July 13|JUL 13|2026-07-13/);
    assert.match(artifact, /not a leaderboard|NOT A RANKING/i);
  }
});

test("every lab has evidence states and absolute source metadata", () => {
  const allowedStates = new Set(["primary", "reported", "not_disclosed"]);
  const seenStates = new Set();

  for (const lab of data.labs) {
    assert.ok(Array.isArray(lab.evidence) && lab.evidence.length > 0, `${lab.lab} needs evidence states`);
    assert.ok(Array.isArray(lab.sources) && lab.sources.length > 0, `${lab.lab} needs sources`);

    for (const state of lab.evidence) {
      assert.ok(allowedStates.has(state), `${state} is not an allowed evidence state`);
      seenStates.add(state);
    }

    for (const source of lab.sources) {
      assert.match(source.url, /^https:\/\//, `${lab.lab} source must be absolute`);
      assert.ok(source.label.length > 0, `${lab.lab} source needs a label`);
      assert.ok(source.status === "primary" || source.status === "reported");
    }
  }

  assert.deepEqual([...seenStates].sort(), ["not_disclosed", "primary"]);

  const rowBlocks = html.match(/<tr class="lab-row"[\s\S]*?<\/tr>/g) || [];
  assert.equal(rowBlocks.length, 11);
  for (const row of rowBlocks) {
    assert.match(row, /href="https:\/\//, "every HTML lab row needs an absolute source link");
  }
});

test("every recipe is explicitly scoped to a named model or lineage", () => {
  const allowedScopes = new Set(["direct", "lineage"]);
  for (const lab of data.labs) {
    assert.ok(allowedScopes.has(lab.recipe_scope), `${lab.lab} needs a valid recipe scope`);
    assert.ok(typeof lab.recipe_model === "string" && lab.recipe_model.length > 0, `${lab.lab} needs a recipe model`);
    const recipeLabel = `${titleCaseForTest(lab.recipe_scope)} · ${escapeRegex(lab.recipe_model)}`;
    assert.match(html, new RegExp(recipeLabel, "i"));
  }
});

test("the July 13 source corrections cannot regress", () => {
  const publicArtifacts = `${jsonText}\n${html}\n${svg}\n${readmeSvg}\n${longDescription}`;
  for (const stale of [
    "Qwen3.6-Max-Preview",
    "Frontier line is open",
    "No Llama 5",
    "Behemoth never shipped",
    "Release reported"
  ]) {
    assert.ok(!publicArtifacts.toLocaleLowerCase().includes(stale.toLocaleLowerCase()), `stale claim reappeared: ${stale}`);
  }

  const mistral = data.labs.find((lab) => lab.id === "mistral");
  assert.equal(mistral.access, "open");
  assert.ok(mistral.open_weight.some((model) => model.name === "Mistral Medium 3.5"));
  assert.equal(mistral.closed_api.length, 0);
  assert.ok(mistral.sources.some((source) => source.url.includes("mistral-medium-3-5-26-04")));

  const qwen = data.labs.find((lab) => lab.id === "qwen");
  assert.deepEqual(qwen.closed_api.map((model) => model.name), ["Qwen3.7-Max", "Qwen3.7-Plus"]);
  assert.equal(qwen.recipe_scope, "lineage");

  const meta = data.labs.find((lab) => lab.id === "meta");
  assert.ok(meta.closed_api.some((model) => model.name === "Muse Spark 1.1" && model.date === "2026-07-09"));
  assert.ok(meta.sources.some((source) => source.url === "https://ai.meta.com/blog/introducing-muse-spark-meta-model-api/"));

  const xai = data.labs.find((lab) => lab.id === "xai");
  assert.deepEqual(xai.evidence, ["primary", "not_disclosed"]);
  assert.ok(xai.sources.some((source) => source.url === "https://x.ai/news/grok-4-5"));
});

test("all six post-training machinery lanes are present and supported", () => {
  assert.deepEqual(data.method_lanes.map((lane) => lane.name), expectedLanes);
  assert.equal(data.method_lanes.length, 6);

  for (const lane of expectedLanes) {
    assert.match(html, new RegExp(escapeRegex(lane), "i"));
  }

  const supportedTechniques = [
    "GRPO",
    "GSPO",
    "CISPO",
    "IcePop",
    "Online DPO",
    "rubric rewards",
    "generative rewards",
    "on-policy distillation",
    "quantization"
  ];

  for (const technique of supportedTechniques) {
    assert.match(`${jsonText}\n${html}`, new RegExp(escapeRegex(technique), "i"));
  }
});

test("both SVG editions have accessible metadata and safe footer geometry", () => {
  assert.match(svg, /<svg[^>]*width="1440"[^>]*role="img"[^>]*aria-labelledby="market-map-title market-map-desc"/);
  assert.match(readmeSvg, /<svg[^>]*width="1200"[^>]*role="img"[^>]*aria-labelledby="readme-map-title readme-map-desc"/);

  for (const artifact of [svg, readmeSvg]) {
    assert.match(artifact, /<title id="[^"]+">[^<]+<\/title>/);
    assert.match(artifact, /<desc id="[^"]+">[\s\S]+?<\/desc>/);
    assert.match(artifact, /#0D0D0B/i);
    assert.match(artifact, /#F3EFE3/i);
    assert.match(artifact, /#EC4A1F/i);

    const ruleY = Number(artifact.match(/data-role="footer-rule"[^>]*y1="([0-9]+)"/)?.[1]);
    const footerY = Number(artifact.match(/data-role="footer"[^>]*y="([0-9]+)"/)?.[1]);
    assert.ok(Number.isFinite(ruleY) && Number.isFinite(footerY));
    assert.ok(footerY - ruleY >= 20, "footer text must clear its separator rule");
  }

  assert.ok(alt.trim().length >= 80 && alt.trim().length <= 260);
  assert.ok(longDescription.length > 2500);
});

test("generated artifacts are current with labs.json", () => {
  assert.doesNotThrow(() => execFileSync(process.execPath, ["ecosystem/render.mjs", "--check"], {
    cwd: repoRoot,
    encoding: "utf8",
    stdio: "pipe"
  }));
});

test("page includes progressive enhancement and accessibility foundations", () => {
  assert.match(html, /class="skip-link"/);
  assert.match(html, /<main id="main-content">/);
  assert.match(html, /<h1 id="page-title">/);
  assert.match(html, /<table class="market-table">/);
  assert.match(html, /<caption>/);
  assert.match(html, /<label for="lab-search">/);
  assert.match(html, /aria-live="polite"/);
  assert.match(css, /:focus-visible/);
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.match(css, /@media \(max-width: 430px\)/);
  assert.match(css, /overflow-x: hidden/);
  assert.match(app, /localStorage/);
  assert.match(app, /event\.key !== "Escape"/);
  assert.match(app, /event\.key !== "\/"/);
});

test("owned artifacts contain no local machine paths or unfinished copy", () => {
  assert.doesNotMatch(allOwnedText, /(?:file:\/\/|\/Users\/|\/home\/|[A-Za-z]:\\\\)/);
  assert.doesNotMatch(allOwnedText, /\u2014/);

  const bannedTokens = [
    ["to", "do"].join(""),
    ["t", "b", "d"].join(""),
    ["place", "holder"].join(""),
    ["empty", "state"].join("-"),
    ["empty", "state"].join(" ")
  ];

  const lower = allOwnedText.toLocaleLowerCase();
  for (const token of bannedTokens) {
    assert.ok(!lower.includes(token), `owned artifacts must not contain ${token}`);
  }
});

test("visual treatment avoids disallowed effects", () => {
  const styleText = `${css}\n${svg}\n${readmeSvg}`.toLocaleLowerCase();
  const bannedEffects = [
    ["linear", "gradient"].join("-"),
    ["radial", "gradient"].join("-"),
    ["backdrop", "filter"].join("-"),
    ["box", "shadow"].join("-")
  ];

  for (const effect of bannedEffects) {
    assert.ok(!styleText.includes(effect), `visual treatment must not contain ${effect}`);
  }
});

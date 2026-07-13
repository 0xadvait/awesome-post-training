import { readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import YAML from "yaml";

const scriptsDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptsDir, "..");
const paperRoot = path.join(repoRoot, "data", "papers");
const sourceRoot = path.join(repoRoot, "data", "sources");
const target = path.join(repoRoot, "README.md");
const check = process.argv.includes("--check");

const categoryOrder = [
  "data-trajectory-construction",
  "off-policy-learning",
  "on-policy-learning",
  "rewards-verifiers-credit-assignment",
  "agentic-interactive-learning",
  "multimodal-embodied-learning",
  "test-time-scaling-adaptive-computation",
  "consolidation-capability-preservation",
  "safety-reliability",
  "systems-infrastructure"
];

const categories = {
  "data-trajectory-construction": {
    number: "01",
    title: "Data and trajectory construction",
    intro: "Demonstrations, synthetic data, preference collection, rollout filtering, and trajectory generation."
  },
  "off-policy-learning": {
    number: "02",
    title: "Off-policy learning",
    intro: "Supervised fine-tuning, direct preference objectives, distillation, and other updates over fixed data."
  },
  "on-policy-learning": {
    number: "03",
    title: "On-policy learning",
    intro: "PPO, GRPO-family methods, online preference optimization, and learning from current-policy rollouts."
  },
  "rewards-verifiers-credit-assignment": {
    number: "04",
    title: "Rewards, verifiers, and credit assignment",
    intro: "Learned reward models, executable checks, process supervision, rubric judges, and outcome rewards."
  },
  "agentic-interactive-learning": {
    number: "05",
    title: "Agentic and interactive learning",
    intro: "Tools, multi-turn environments, software engineering agents, collaboration, and long-horizon action."
  },
  "multimodal-embodied-learning": {
    number: "06",
    title: "Multimodal and embodied learning",
    intro: "Vision-language alignment, robotics, action policies, sensors, and multimodal feedback."
  },
  "test-time-scaling-adaptive-computation": {
    number: "07",
    title: "Test-time scaling and adaptive computation",
    intro: "Search, sampling, reflection, verification, and adaptive inference compute."
  },
  "consolidation-capability-preservation": {
    number: "08",
    title: "Consolidation and capability preservation",
    intro: "Distillation, model merging, replay, regularization, and forgetting mitigation."
  },
  "safety-reliability": {
    number: "09",
    title: "Safety and reliability",
    intro: "Alignment, specification gaming, monitoring, robustness, and control."
  },
  "systems-infrastructure": {
    number: "10",
    title: "Systems and infrastructure",
    intro: "Rollout engines, distributed RL training, orchestration, serving, quantization, and efficiency."
  }
};

const collectYaml = async (directory) => {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await collectYaml(absolute));
    if (entry.isFile() && entry.name.endsWith(".yaml")) files.push(absolute);
  }
  return files;
};

const files = await collectYaml(paperRoot);
const rawRecords = [];
for (const file of files) {
  const document = YAML.parse(await readFile(file, "utf8"));
  for (const record of document.records || []) rawRecords.push({ ...record, source_file: path.relative(repoRoot, file) });
}
const sourceFiles = await collectYaml(sourceRoot);
const rawSources = [];
for (const file of sourceFiles) {
  const document = YAML.parse(await readFile(file, "utf8"));
  for (const source of document.sources || []) rawSources.push(source);
}

const normalizePaperTitle = (value) => value.normalize("NFKC").replace(/\s+/g, " ").trim().toLocaleLowerCase("en");
const recordsByTitle = new Map();
for (const record of rawRecords) {
  const key = normalizePaperTitle(record.name);
  const existing = recordsByTitle.get(key);
  if (existing) throw new Error(`Duplicate paper title '${record.name}' in ${existing.source_file} (${existing.id}) and ${record.source_file} (${record.id})`);
  recordsByTitle.set(key, record);
}
const records = rawRecords;

const sourceVersionNumber = (source) => Number(String(source.identifiers?.version ?? source.identifiers?.arxiv ?? source.url).match(/v(\d+)(?:\.pdf)?$/i)?.[1] ?? 0);
const primaryPaperSources = new Map();
for (const source of rawSources) {
  if (source.source_kind !== "paper") continue;
  for (const recordId of source.primary_for || []) {
    if (!primaryPaperSources.has(recordId)) primaryPaperSources.set(recordId, []);
    primaryPaperSources.get(recordId).push(source);
  }
}
for (const sources of primaryPaperSources.values()) {
  sources.sort((left, right) => sourceVersionNumber(right) - sourceVersionNumber(left) || right.url.localeCompare(left.url));
}

const normalizeDate = (value) => value == null ? "Undated" : String(value);
const yearOf = (record) => normalizeDate(record.dates?.first_known).slice(0, 4);
const paperArtifact = (record) => record.artifacts?.find((artifact) => artifact.kind === "documentation" && artifact.url)
  || record.artifacts?.find((artifact) => artifact.url);
const codeArtifacts = (record) => (record.artifacts || []).filter((artifact) => artifact.kind === "code" && artifact.url);
const safeText = (value) => String(value || "").replace(/\s+/g, " ").trim();
const safeTitle = (value) => safeText(value).replaceAll("[", "\\[").replaceAll("]", "\\]");
const paperUrl = (record) => primaryPaperSources.get(record.id)?.[0]?.url || paperArtifact(record)?.url || `./${record.source_file}`;
const sortNewest = (a, b) => normalizeDate(b.dates?.first_known).localeCompare(normalizeDate(a.dates?.first_known)) || a.name.localeCompare(b.name);
const slug = (value) => value.toLocaleLowerCase().replace(/[^a-z0-9\s-]/g, "").trim().replace(/\s+/g, "-");

const grouped = new Map(categoryOrder.map((category) => [category, []]));
for (const record of records) {
  if (!grouped.has(record.primary_category)) grouped.set(record.primary_category, []);
  grouped.get(record.primary_category).push(record);
}
for (const group of grouped.values()) group.sort(sortNewest);

const publishableClaims = rawRecords.flatMap((record) => record.claims || []).filter((claim) => claim.publishable === true).length;
const codeRecords = records.flatMap((record) => codeArtifacts(record).map((artifact) => ({ record, artifact })));
const systemsCode = codeRecords.filter(({ record }) => record.primary_category === "systems-infrastructure");
const taskCode = codeRecords.filter(({ record }) => record.primary_category !== "systems-infrastructure");

const paperEntry = (record) => {
  const code = codeArtifacts(record).map((artifact) => ` [code](${artifact.url})`).join("");
  return `- **[${safeTitle(record.name)}](${paperUrl(record)})** (${yearOf(record)}): ${safeText(record.summary)}${code}`;
};

const implementationEntry = ({ record, artifact }) => {
  const repository = artifact.url.replace(/\/$/, "").split("/").pop();
  return `- **[${safeTitle(repository)}](${artifact.url})**: implementation associated with [${safeTitle(record.name)}](${paperUrl(record)}).`;
};

const categorySection = (category) => {
  const meta = categories[category];
  const group = grouped.get(category) || [];
  const count = group.length;
  const body = count > 0
    ? group.map(paperEntry).join("\n")
    : `> **Corpus lane open.** The taxonomy includes this area, but no record in the working set has completed source integration yet. [Contributions are welcome](CONTRIBUTING.md).`;
  return `### ${meta.number}. ${meta.title} ${count > 0 ? `<sub>${count} papers</sub>` : "<sub>open lane</sub>"}

${meta.intro}

${body}`;
};

const surveyEntries = [
  ["A Survey on Post-training of Large Language Models", "2025-03-08", "https://arxiv.org/abs/2503.06072"],
  ["LLM Post-Training: A Deep Dive into Reasoning Large Language Models", "2025-02-28", "https://arxiv.org/abs/2502.21321"],
  ["From System 1 to System 2: A Survey of Reasoning Large Language Models", "2025-02-25", "https://arxiv.org/abs/2502.17419"],
  ["Towards Large Reasoning Models: A Survey of Reinforced Reasoning with Large Language Models", "2025-01-16", "https://arxiv.org/abs/2501.09686"],
  ["Reinforcement Learning with Human Feedback: A Survey", "2023-04-12", "https://arxiv.org/abs/2304.04989"]
];

const agentArtifactNames = new Set([
  "ToolLLM: Facilitating Large Language Models to Master 16000+ Real-world APIs",
  "RAGEN: Understanding Self-Evolution in LLM Agents via Multi-Turn Reinforcement Learning",
  "SWE-RL: Advancing LLM Reasoning via Reinforcement Learning on Open Software Evolution",
  "RLHF-V: Towards Trustworthy MLLMs via Behavior Alignment from Fine-grained Correctional Human Feedback",
  "RLAIF-V: Aligning MLLMs through Open-Source AI Feedback for Super GPT-4V Trustworthiness"
]);
const agentArtifacts = records.filter((record) => agentArtifactNames.has(record.name)).sort(sortNewest);

const contents = [
  ["July 2026 ecosystem map", "july-2026-ecosystem-map"],
  ["Start here", "start-here"],
  ["Surveys and visual guides", "surveys-and-visual-guides"],
  ["Papers", "papers"],
  ["Frameworks and systems", "frameworks-and-systems"],
  ["Agent environments and evaluation artifacts", "agent-environments-and-evaluation-artifacts"],
  ["Model recipes and organizations", "model-recipes-and-organizations"],
  ["Data, evidence, and maintenance", "data-evidence-and-maintenance"],
  ["Contributing", "contributing"],
  ["Citation and licenses", "citation-and-licenses"]
].map(([label, anchor]) => `- [${label}](#${anchor})`).join("\n");

const readme = `<div align="center">

# Awesome LLM Post-Training

<p><strong>Papers, methods, model recipes, systems, and the evidence behind modern language-model post-training.</strong></p>

[![Edition](https://img.shields.io/badge/edition-July%202026-EC4A1F)](status.md)
[![Working papers](https://img.shields.io/badge/working%20papers-${records.length}-222222)](#papers)
[![Frontier labs](https://img.shields.io/badge/frontier%20labs-11-222222)](#july-2026-ecosystem-map)
[![Visual reader](https://img.shields.io/badge/visual%20reader-live-2E7D32)](https://awesome-post-training-reader.vercel.app)
[![Contributions](https://img.shields.io/badge/contributions-welcome-5C6AC4)](CONTRIBUTING.md)

</div>

A July 2026 successor to [mbzuai-oryx/Awesome-LLM-Post-training](https://github.com/mbzuai-oryx/Awesome-LLM-Post-training), rebuilt around the question that now matters: **how do labs turn a pretrained model into a reasoner, tool user, and agent?**

This edition keeps the original project's browseable Awesome-list utility, then adds a dated lab/model map, a 13-chapter visual field guide, typed source records, and explicit separation between direct recipe disclosures and historical lineage.

> **Working edition:** entries below are curated and source-linked, but the first release is not frozen. The structured review ledger currently has ${publishableClaims} release-accepted claims. Treat the list as a transparent build, not a finished census. See [project status](status.md).

## July 2026 ecosystem map

<a href="figures/atlas/company-market-map-2026-07.svg">
  <img src="figures/atlas/company-market-map-2026-07-readme.svg" width="100%" alt="July 13, 2026 market map comparing downloadable-weight and closed or API model lines across 11 frontier labs. It is an access snapshot, not a model-quality ranking.">
</a>

The downloadable-weight side includes current lines from DeepSeek, Qwen, Kimi, GLM, MiniMax, and Mistral. OpenAI maintains its separate \`gpt-oss\` line, while Meta's last documented downloadable family is shown separately from Muse Spark 1.1.

- [Detailed market board](figures/atlas/company-market-map-2026-07.svg)
- [Semantic map and methodology](ecosystem/README.md)
- [Machine-readable 11-lab snapshot](ecosystem/data/labs.json)
- [Long description and source links](figures/atlas/company-market-map-2026-07.long.md)

## Contents

${contents}

## Start here

| Resource | Best for | Open |
| --- | --- | --- |
| **Visual field guide** | Learning the mathematics, algorithms, systems, and frontier in a deliberate chapter sequence | [Read the 13-chapter guide](https://awesome-post-training-reader.vercel.app) |
| **Awesome paper list** | Finding source-linked research by post-training mechanism | [Browse the papers](#papers) |
| **Ecosystem atlas** | Comparing current weight access and public recipe disclosure across 11 labs | [Open the map](figures/atlas/company-market-map-2026-07.svg) |
| **Structured evidence** | Auditing claims, exact locators, artifacts, dates, and review state | [Inspect the data](data/) |

<a href="https://awesome-post-training-reader.vercel.app">
  <img src="figures/reader/decade-of-post-training-2017-2026.png" width="100%" alt="Timeline of major post-training releases from 2017 through 2026.">
</a>

## Surveys and visual guides

### Visual field guide

**[Post-Training: a visual field guide to RL for language models](https://awesome-post-training-reader.vercel.app)** is the companion explanation layer: 13 chapters, terminology, equations, diagrams, references, and a locally verified 112-paper/PDF baseline.

### Surveys

${surveyEntries.map(([title, date, url]) => `- **[${title}](${url})** (${date})`).join("\n")}

A new literature review, **LLM Post-Training in 2026: Methods, Systems, and an Evidence Map of Model Recipes**, is in preparation. No manuscript or PDF is claimed yet.

## Papers

The working corpus contains **${records.length} source-linked papers** across ${[...grouped.values()].filter((group) => group.length > 0).length} populated taxonomy lanes. Canonical shards contain one paper record per scholarly work; cross-cutting mechanisms remain attached through structured categories and claims rather than duplicate list entries. Entries are sorted newest first within each mechanism.

${categoryOrder.map(categorySection).join("\n\n")}

## Frameworks and systems

These repositories are attached to the working systems records, not scraped from a popularity leaderboard.

${systemsCode.sort((a, b) => a.artifact.url.localeCompare(b.artifact.url)).map(implementationEntry).join("\n")}

### Open implementations tied to task and model records

${taskCode.sort((a, b) => a.artifact.url.localeCompare(b.artifact.url)).map(implementationEntry).join("\n")}

## Agent environments and evaluation artifacts

The canonical standalone environment and benchmark census is still being built. These current records expose concrete interactive tasks, datasets, or evaluation artifacts without pretending the inventory is complete:

${agentArtifacts.map(paperEntry).join("\n")}

## Model recipes and organizations

The [July 2026 ecosystem atlas](ecosystem/README.md) separates three questions that are often collapsed:

1. Are weights downloadable?
2. Is a model available through an API?
3. Does the cited post-training recipe apply directly to the current model, or only to an earlier lineage?

The canonical 11-lab snapshot lives in [\`ecosystem/data/labs.json\`](ecosystem/data/labs.json). It contains first-party source URLs for current access claims, \`direct\` or \`lineage\` recipe scopes, and explicit \`not_disclosed\` evidence where a current recipe was not located. Rankings and benchmark scores are deliberately excluded from model identity.

## Data, evidence, and maintenance

The Markdown list is the browseable layer. Structured records remain the audit layer.

- [Post-training taxonomy](data/taxonomy.yaml)
- [Paper records](data/papers/)
- [Source records](data/sources/)
- [Evidence policy](docs/methodology/evidence-policy.md)
- [Search and screening](docs/methodology/search-and-screening.md)
- [Scoring rubrics](docs/methodology/scoring-rubrics.md)
- [Review process](docs/governance/review-process.md)
- [Maintenance cadence](docs/governance/maintenance-cadence.md)
- [Current status and known limitations](status.md)

Regenerate and verify the public surfaces:

\`\`\`sh
npm ci
node ecosystem/render.mjs --check
node scripts/render-awesome-readme.mjs --check
node --test tests/ecosystem-map.test.mjs
npm test
npm run validate
git diff --check
\`\`\`

## Contributing

Contributions are welcome for papers, models, organizations, frameworks, datasets, environments, benchmarks, corrections, and missing evidence. Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request.

A useful contribution includes a stable source URL, the resource's role in post-training, and enough detail to place it in the taxonomy. Stronger evidence and corrections are more valuable than raw link volume.

## Citation and licenses

Use [\`CITATION.cff\`](CITATION.cff) for repository citation metadata.

This project is an independent continuation inspired by the public utility of [mbzuai-oryx/Awesome-LLM-Post-training](https://github.com/mbzuai-oryx/Awesome-LLM-Post-training). The original survey, **[LLM Post-Training: A Deep Dive into Reasoning Large Language Models](https://arxiv.org/abs/2502.21321)**, remains a historical foundation for the field.

Content, curated data, documentation, and diagrams use [CC BY 4.0](LICENSE). Code, tests, schemas, and automation use [Apache 2.0](LICENSE-CODE). Linked papers, company names, product names, logos, and third-party artifacts remain the property of their respective owners.
`;

let current = null;
try {
  current = await readFile(target, "utf8");
} catch {
  current = null;
}

if (check) {
  if (current !== readme) {
    console.error("STALE README.md");
    process.exitCode = 1;
  } else {
    console.log(`OK README.md (${records.length} unique papers from ${rawRecords.length} records, ${codeRecords.length} code artifacts)`);
  }
} else if (current !== readme) {
  await writeFile(target, readme);
  console.log(`WROTE README.md (${records.length} unique papers from ${rawRecords.length} records, ${codeRecords.length} code artifacts)`);
}

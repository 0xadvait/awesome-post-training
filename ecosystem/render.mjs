import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ecosystemDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(ecosystemDir, "..");
const dataPath = path.join(ecosystemDir, "data", "labs.json");
const atlasDir = path.join(repoRoot, "figures", "atlas");
const check = process.argv.includes("--check");

const data = JSON.parse(await readFile(dataPath, "utf8"));

const escapeText = (value) => String(value)
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;");

const titleCase = (value) => value
  .split("_")
  .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
  .join(" ");

const modelNames = (models) => models.map((model) => `${model.name}${model.reasoning ? " ◆" : ""}`);
const documentedOpenCount = data.labs.filter((lab) => lab.open_weight.length > 0).length;
const directRecipeCount = data.labs.filter((lab) => lab.recipe_scope === "direct").length;
const lineageRecipeCount = data.labs.filter((lab) => lab.recipe_scope === "lineage").length;
const hasReportedEvidence = data.labs.some((lab) => lab.evidence.includes("reported"));

const modelHtml = (models, emptyNote, label) => {
  if (models.length === 0) {
    return `<span class="availability-note${label === "Open-weight" ? " alert" : ""}">${escapeText(emptyNote)}</span>`;
  }

  return models.map((model, index) => {
    const reasoning = model.reasoning
      ? ' <span class="diamond" aria-hidden="true">◆</span><span class="sr-only"> reasoning or thinking mode</span>'
      : "";
    const secondary = index > 0 ? " secondary" : "";
    return `<span class="model-name${secondary}">${escapeText(model.name)}${reasoning}</span><span class="model-meta"><time datetime="${escapeText(model.date)}">${escapeText(model.date)}</time> · ${escapeText(model.note)}</span>`;
  }).join("");
};

const evidenceHtml = (lab) => {
  const badges = lab.evidence.map((state) => {
    const css = state === "not_disclosed" ? "undisclosed" : state;
    return `<span class="status ${css}">${escapeText(titleCase(state))}</span>`;
  }).join("");

  const links = lab.sources.map((source, index) => (
    `<a href="${escapeText(source.url)}" target="_blank" rel="noopener">${String(index + 1).padStart(2, "0")} · ${escapeText(source.label)}</a>`
  )).join("");

  return `${badges}${links}`;
};

const labRowHtml = (lab, index) => {
  const searchText = [
    lab.lab,
    ...modelNames(lab.open_weight),
    ...modelNames(lab.closed_api),
    lab.machinery,
    lab.recipe_scope,
    lab.recipe_model,
    lab.access
  ].join(" ").toLocaleLowerCase();

  return `        <tr class="lab-row" data-region="${escapeText(lab.region_key)}" data-access="${escapeText(lab.access)}" data-search="${escapeText(searchText)}">
          <th scope="row" data-label="Lab"><span class="lab-index">${String(index + 1).padStart(2, "0")}</span><strong>${escapeText(lab.lab)}</strong></th>
          <td data-label="Open-weight">${modelHtml(lab.open_weight, lab.open_note || "No open-weight line located in reviewed first-party sources", "Open-weight")}</td>
          <td data-label="Closed / API">${modelHtml(lab.closed_api, lab.closed_note || "No separate closed-only line documented in reviewed first-party sources", "Closed / API")}</td>
          <td data-label="Post-training signal"><span class="recipe-scope ${escapeText(lab.recipe_scope)}">${escapeText(titleCase(lab.recipe_scope))} · ${escapeText(lab.recipe_model)}</span><span class="recipe-text">${escapeText(lab.machinery)}</span></td>
          <td data-label="Evidence">${evidenceHtml(lab)}</td>
        </tr>`;
};

const groupHtml = (regionKey, label, band) => {
  const rows = data.labs
    .map((lab, index) => ({ lab, index }))
    .filter(({ lab }) => lab.region_key === regionKey)
    .map(({ lab, index }) => labRowHtml(lab, index))
    .join("\n");

  return `      <tbody data-region-group="${regionKey}">
        <tr class="group-row">
          <th colspan="5" scope="colgroup"><span>${band}</span> ${label}</th>
        </tr>
${rows}
      </tbody>`;
};

const laneHtml = (lane) => `      <li id="${escapeText(lane.id)}">
        <div class="lane-heading"><span>${escapeText(lane.number)}</span><h3>${escapeText(lane.name)}</h3></div>
        <p>${escapeText(lane.summary)}</p>
        <ul aria-label="${escapeText(lane.name)} techniques">${lane.techniques.map((technique) => `<li>${escapeText(technique)}</li>`).join("")}</ul>
      </li>`;

const reportedMethodCard = hasReportedEvidence ? `
      <article>
        <span class="status reported">Reported</span>
        <h3>A secondary source said it</h3>
        <p>Reported facts stay visibly separate from lab-authored documentation and carry a retrieval date.</p>
      </article>` : "";

const html = `<!doctype html>
<html lang="en" data-theme="paper">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light dark">
  <meta name="description" content="A dated, evidence-labeled map of 11 frontier labs and the post-training machinery behind their model lines.">
  <title>Post-Training Ecosystem Map | July 2026</title>
  <link rel="stylesheet" href="styles.css">
  <script src="app.js" defer></script>
</head>
<body>
  <a class="skip-link" href="#main-content">Skip to the market map</a>

  <header class="masthead">
    <a class="brand" href="https://github.com/0xadvait/awesome-post-training" aria-label="Awesome LLM Post-Training repository">
      <span class="brand-mark" aria-hidden="true">A*</span>
      <span>Awesome LLM Post-Training</span>
    </a>
    <div class="mast-meta" aria-label="Edition metadata">
      <span>ATLAS 01</span><span>${data.labs.length} LABS</span><span>${data.method_lanes.length} LANES</span>
    </div>
    <nav class="mast-nav" aria-label="Page sections">
      <a href="#market-map">Market map</a><a href="#machinery">Machinery</a><a href="#methodology">Method</a><a href="data/labs.json">JSON</a>
    </nav>
    <button class="theme-toggle" id="theme-toggle" type="button" aria-label="Switch color theme" aria-pressed="false"><span aria-hidden="true">◐</span><span class="theme-label">Ink</span></button>
  </header>

  <main id="main-content">
    <section class="hero" aria-labelledby="page-title">
      <div class="hero-copy">
        <p class="eyebrow"><span>Public field map</span> ${data.snapshot.source_as_of} snapshot</p>
        <h1 id="page-title">Who ships the frontier, and what trains it.</h1>
        <p class="hero-deck">An evidence-labeled comparison of downloadable-weight and closed/API model lines, plus the post-training machinery visible through public recipes.</p>
      </div>
      <aside class="snapshot-note" aria-label="Scope note">
        <p class="note-index">FIELD NOTE / 00</p>
        <p>This is a dated July 13, 2026 snapshot, not a leaderboard. It compares availability and public recipe disclosure. It does not rank model quality, benchmark scores, or labs.</p>
      </aside>
    </section>

    <section class="signal-strip" aria-label="Map summary">
      <div><strong>05</strong><span>Chinese open-weight leaders</span></div>
      <div><strong>06</strong><span>US/European labs</span></div>
      <div><strong>${String(documentedOpenCount).padStart(2, "0")}</strong><span>Labs with a documented downloadable line</span></div>
      <div><strong>◆</strong><span>Reasoning or thinking mode</span></div>
    </section>

    <figure class="hero-board">
      <a href="../figures/atlas/company-market-map-2026-07.svg" aria-label="Open the detailed ecosystem market map SVG">
        <img src="../figures/atlas/company-market-map-2026-07.svg" alt="July 2026 market board comparing downloadable-weight and closed or API model lines across 11 frontier labs.">
      </a>
      <figcaption><span>FIG. A01</span><p>Five Chinese labs fill the open-weight band. Mistral remains an open Western frontier line, OpenAI maintains gpt-oss, and Meta's last documented downloadable line is shown separately from its current closed flagship.</p></figcaption>
    </figure>

    <section class="market-section" id="market-map" aria-labelledby="market-title">
      <div class="section-intro">
        <div><p class="section-number">01 / MARKET MAP</p><h2 id="market-title">Model lines by weight access</h2></div>
        <p>Every current access claim is tied to a first-party source. Recipe scope distinguishes a direct disclosure from an earlier model lineage, so an old recipe cannot silently become a claim about a current model.</p>
      </div>

      <form class="map-controls" id="map-controls" role="search" aria-label="Filter ecosystem labs">
        <div class="control search-control"><label for="lab-search">Search labs, models, or methods</label><input id="lab-search" name="query" type="search" autocomplete="off"></div>
        <div class="control"><label for="region-filter">Region</label><select id="region-filter" name="region"><option value="all">All regions</option><option value="china">Chinese leaders</option><option value="us-europe">US / Europe</option></select></div>
        <div class="control"><label for="access-filter">Access</label><select id="access-filter" name="access"><option value="all">All access models</option><option value="has-open">Has downloadable-weight line</option><option value="closed">Closed / API only</option><option value="mixed">Downloadable and closed lines</option></select></div>
        <output id="visible-count" for="lab-search region-filter access-filter" aria-live="polite">${data.labs.length} labs visible</output>
      </form>

      <div class="market-frame" tabindex="0" aria-label="Scrollable market map table">
        <table class="market-table">
          <caption>Downloadable-weight and closed/API model lines as of July 13, 2026</caption>
          <thead><tr><th scope="col">Lab</th><th scope="col">Downloadable-weight line</th><th scope="col">Closed / API line</th><th scope="col">Public post-training signal</th><th scope="col">Evidence and sources</th></tr></thead>
${groupHtml("china", "Chinese open-weight leaders", "A")}
${groupHtml("us-europe", "US and European labs", "B")}
        </table>
      </div>
      <p class="map-legend"><span><b class="diamond" aria-hidden="true">◆</b> Reasoning or thinking mode</span><span><b class="status primary">Primary</b> Lab source</span><span><b class="recipe-scope direct">Direct</b> Recipe applies to named model</span><span><b class="recipe-scope lineage">Lineage</b> Earlier or related model</span><span><b class="status undisclosed">Not disclosed</b> Current recipe absent</span></p>
    </section>

    <section class="machinery-section" id="machinery" aria-labelledby="machinery-title">
      <div class="section-intro inverse"><div><p class="section-number">02 / EDITORIAL TAXONOMY</p><h2 id="machinery-title">The post-training machinery</h2></div><p>Six connected lanes describe public recipes without pretending every lab exposes the same level of detail.</p></div>
      <ol class="lane-list">
${data.method_lanes.map(laneHtml).join("\n")}
      </ol>
    </section>

    <section class="methodology" id="methodology" aria-labelledby="methodology-title">
      <div class="section-intro"><div><p class="section-number">03 / HOW TO READ</p><h2 id="methodology-title">Evidence before inference</h2></div><p>The map records availability and disclosure, not capability rank.</p></div>
      <div class="method-grid">
        <article><span class="status primary">Primary</span><h3>The lab said it</h3><p>A technical report, model card, repository, or lab announcement supports the claim. Primary does not mean independently replicated.</p></article>${reportedMethodCard}
        <article><span class="recipe-scope lineage">Lineage</span><h3>The recipe belongs to an earlier model</h3><p>Lineage evidence is useful context, but it is not presented as a direct disclosure for the current flagship.</p></article>
        <article><span class="status undisclosed">Not disclosed</span><h3>The method cell stays honest</h3><p>A lab may name SFT, RL, rewards, or objectives while withholding the current algorithm. The map does not fill that gap by inference.</p></article>
      </div>
      <aside class="scope-rule"><p class="note-index">BOUNDARY / 03</p><p>The July 13 evidence snapshot extends Chapter 13 with newer first-party pages. Benchmarks, rankings, rumors, and unsourced method attributions remain outside this map.</p></aside>
    </section>
  </main>

  <footer>
    <p><strong>Awesome LLM Post-Training</strong> · Ecosystem Atlas 01</p>
    <p>Source and publication snapshot: July 13, 2026</p>
    <nav aria-label="Footer links"><a href="https://github.com/0xadvait/awesome-post-training">Repository</a><a href="data/labs.json">Data</a><a href="../figures/atlas/company-market-map-2026-07.long.md">Long description</a></nav>
  </footer>
</body>
</html>
`;

const wrap = (value, maxChars, maxLines = 2) => {
  const words = String(value).split(/\s+/);
  const lines = [];
  let line = "";
  for (let index = 0; index < words.length; index += 1) {
    const word = words[index];
    const candidate = line ? `${line} ${word}` : word;
    if (candidate.length <= maxChars || !line) {
      line = candidate;
    } else if (lines.length < maxLines - 1) {
      lines.push(line);
      line = word;
    } else {
      const remainder = [line, ...words.slice(index)].join(" ");
      lines.push(remainder.length <= maxChars ? remainder : `${remainder.slice(0, maxChars - 1).trimEnd()}…`);
      return lines;
    }
  }
  if (line && lines.length < maxLines) lines.push(line);
  return lines;
};

const svgTextLines = ({ lines, x, y, lineHeight, className, fontSize, fill, maxLines = 2 }) => lines.slice(0, maxLines).map((line, index) => (
  `<text x="${x}" y="${y + index * lineHeight}" class="${className}"${fontSize ? ` font-size="${fontSize}"` : ""}${fill ? ` fill="${fill}"` : ""}>${escapeText(line)}</text>`
)).join("\n");

const accessLines = (lab, key, maxChars) => {
  const models = key === "open" ? lab.open_weight : lab.closed_api;
  if (models.length === 0) {
    const visualNotes = {
      anthropic: "No open-weight Claude located",
      "google-deepmind": "No open-weight Gemini located",
      xai: "No Grok 4.5 weights offered"
    };
    const note = key === "open"
      ? (visualNotes[lab.id] || lab.open_note)
      : "No separate closed-only line documented";
    return wrap(note || "No separately documented line", maxChars, 2);
  }
  return wrap(modelNames(models).join(" · "), maxChars, 2);
};

const evidenceLabel = (lab) => {
  const labels = ["PRIMARY"];
  if (lab.recipe_scope === "lineage") labels.push("LINEAGE");
  if (lab.evidence.includes("not_disclosed")) labels.push("ND");
  if (lab.evidence.includes("reported")) labels.push("REPORTED");
  return labels.join(" · ");
};

const describeModelsForSvg = (models, emptyNote) => models.length > 0
  ? models.map((model) => `${model.name}, ${model.date}${model.reasoning ? ", reasoning mode" : ""}`).join("; ")
  : emptyNote;

const detailedRow = (lab, index, top, rowHeight) => {
  const fill = index % 2 === 0 ? "#151511" : "#0D0D0B";
  const openLines = accessLines(lab, "open", 52);
  const closedLines = accessLines(lab, "closed", 52);
  return `  <g data-lab="${escapeText(lab.id)}">
    <title>${escapeText(lab.lab)}</title>
    <desc>Downloadable-weight line: ${escapeText(describeModelsForSvg(lab.open_weight, lab.open_note || "none located"))}. Closed or API line: ${escapeText(describeModelsForSvg(lab.closed_api, lab.closed_note || "none separately documented"))}. Recipe scope: ${escapeText(lab.recipe_scope)} for ${escapeText(lab.recipe_model)}.</desc>
    <rect x="39" y="${top}" width="1362" height="${rowHeight}" fill="${fill}"/>
    <line x1="39" y1="${top + rowHeight}" x2="1401" y2="${top + rowHeight}" class="rule"/>
    <text x="58" y="${top + 29}" class="display paper" font-size="21">${escapeText(lab.lab.toUpperCase())}</text>
    <text x="58" y="${top + 52}" class="mono muted" font-size="11">${String(index + 1).padStart(2, "0")} · ${evidenceLabel(lab)}</text>
${svgTextLines({ lines: openLines, x: 280, y: top + 29, lineHeight: 23, className: "display paper", fontSize: 17 })}
${svgTextLines({ lines: closedLines, x: 835, y: top + 29, lineHeight: 23, className: "display paper", fontSize: 17 })}
  </g>`;
};

const detailedGroups = [];
let detailedY = 320;
let globalIndex = 0;
for (const [regionKey, band, label] of [["china", "A", "CHINESE OPEN-WEIGHT LEADERS"], ["us-europe", "B", "US AND EUROPEAN LABS"]]) {
  detailedGroups.push(`  <rect x="39" y="${detailedY}" width="1362" height="40" fill="${regionKey === "china" ? "#EC4A1F" : "#F3EFE3"}"/>
  <text x="58" y="${detailedY + 26}" class="mono" fill="#0D0D0B" font-size="14" font-weight="800" letter-spacing="1.5">${band} / ${label}</text>`);
  detailedY += 40;
  for (const lab of data.labs.filter((entry) => entry.region_key === regionKey)) {
    detailedGroups.push(detailedRow(lab, globalIndex, detailedY, 76));
    detailedY += 76;
    globalIndex += 1;
  }
}

const detailedFooterRuleY = detailedY + 24;
const detailedFooterTextY = detailedFooterRuleY + 31;
const detailedHeight = detailedFooterTextY + 42;
const detailedSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="1440" height="${detailedHeight}" viewBox="0 0 1440 ${detailedHeight}" role="img" aria-labelledby="market-map-title market-map-desc">
  <title id="market-map-title">The post-training frontier, July 13, 2026</title>
  <desc id="market-map-desc">A detailed market board comparing downloadable-weight and closed or API model lines for 11 labs. Recipe disclosures are marked direct, lineage, or not disclosed. This is not a ranking.</desc>
  <metadata>Awesome LLM Post-Training ecosystem snapshot. Source and publication date 2026-07-13. Not a leaderboard.</metadata>
  <style>.display{font-family:"Arial Narrow","Helvetica Neue",Arial,sans-serif;font-weight:800}.sans{font-family:"Helvetica Neue",Arial,sans-serif}.mono{font-family:"SFMono-Regular",Consolas,"Liberation Mono",Menlo,monospace}.paper{fill:#F3EFE3}.muted{fill:#BDB6A5}.orange{fill:#EC4A1F}.rule{stroke:#444137;stroke-width:1;shape-rendering:crispEdges}.strong-rule{stroke:#F3EFE3;stroke-width:1;shape-rendering:crispEdges}text{text-rendering:geometricPrecision}</style>
  <rect width="1440" height="${detailedHeight}" fill="#0D0D0B"/>
  <rect data-role="outer-border" x="38" y="38" width="1364" height="${detailedHeight - 76}" fill="none" class="strong-rule"/>
  <text x="58" y="75" class="mono orange" font-size="16" font-weight="700" letter-spacing="2.5">AWESOME LLM POST-TRAINING / ECOSYSTEM ATLAS 01</text>
  <text x="58" y="144" class="display paper" font-size="66" letter-spacing="-2.6">THE POST-TRAINING FRONTIER</text>
  <text x="58" y="180" class="mono muted" font-size="17" letter-spacing="1.2">WEIGHT ACCESS + RECIPE SCOPE · SOURCE AND PUBLICATION SNAPSHOT JUL 13, 2026</text>
  <rect x="1186" y="58" width="196" height="86" fill="#EC4A1F"/>
  <text x="1284" y="91" class="mono" fill="#0D0D0B" font-size="13" font-weight="800" text-anchor="middle" letter-spacing="1.8">DATED SNAPSHOT</text>
  <text x="1284" y="123" class="display" fill="#0D0D0B" font-size="27" text-anchor="middle">NOT A RANKING</text>
  <line x1="58" y1="205" x2="1382" y2="205" class="rule"/>
  <text x="58" y="238" class="display paper" font-size="25">${data.labs.length} LABS</text>
  <text x="226" y="238" class="display orange" font-size="25">${documentedOpenCount} DOWNLOADABLE LINES</text>
  <text x="610" y="238" class="display paper" font-size="25">${directRecipeCount} DIRECT RECIPES</text>
  <text x="910" y="238" class="display orange" font-size="25">${lineageRecipeCount} LINEAGE RECIPES</text>
  <rect x="39" y="270" width="1362" height="50" fill="#F3EFE3"/>
  <text x="58" y="301" class="mono" fill="#0D0D0B" font-size="15" font-weight="800">LAB / EVIDENCE</text>
  <text x="280" y="301" class="mono" fill="#0D0D0B" font-size="15" font-weight="800">DOWNLOADABLE-WEIGHT LINE</text>
  <text x="835" y="301" class="mono" fill="#0D0D0B" font-size="15" font-weight="800">CLOSED / API LINE</text>
  <line x1="260" y1="270" x2="260" y2="${detailedY}" class="rule"/>
  <line x1="815" y1="270" x2="815" y2="${detailedY}" class="rule"/>
${detailedGroups.join("\n")}
  <line data-role="footer-rule" x1="58" y1="${detailedFooterRuleY}" x2="1382" y2="${detailedFooterRuleY}" class="rule"/>
  <text data-role="footer" x="58" y="${detailedFooterTextY}" class="mono paper" font-size="13"><tspan class="orange">◆</tspan> REASONING · DIRECT = NAMED MODEL · LINEAGE = EARLIER/RELATED MODEL · ND = CURRENT RECIPE NOT DISCLOSED</text>
</svg>
`;

const readmeRow = (lab, index, top) => {
  const fill = index % 2 === 0 ? "#151511" : "#0D0D0B";
  const open = accessLines(lab, "open", 43);
  const closed = accessLines(lab, "closed", 43);
  return `  <g data-lab="${escapeText(lab.id)}"><rect x="24" y="${top}" width="1152" height="52" fill="${fill}"/><line x1="24" y1="${top + 52}" x2="1176" y2="${top + 52}" class="rule"/><text x="42" y="${top + 31}" class="display paper" font-size="17">${escapeText(lab.lab.toUpperCase())}</text>${svgTextLines({ lines: open, x: 245, y: top + 22, lineHeight: 20, className: "display paper", fontSize: 15 })}${svgTextLines({ lines: closed, x: 716, y: top + 22, lineHeight: 20, className: "display paper", fontSize: 15 })}</g>`;
};

const readmeRows = [];
let readmeY = 214;
let readmeIndex = 0;
for (const [regionKey, band, label] of [["china", "A", "CHINESE OPEN-WEIGHT LEADERS"], ["us-europe", "B", "US AND EUROPEAN LABS"]]) {
  readmeRows.push(`  <rect x="24" y="${readmeY}" width="1152" height="30" fill="${regionKey === "china" ? "#EC4A1F" : "#F3EFE3"}"/><text x="42" y="${readmeY + 20}" class="mono" fill="#0D0D0B" font-size="12" font-weight="800">${band} / ${label}</text>`);
  readmeY += 30;
  for (const lab of data.labs.filter((entry) => entry.region_key === regionKey)) {
    readmeRows.push(readmeRow(lab, readmeIndex, readmeY));
    readmeY += 52;
    readmeIndex += 1;
  }
}
const readmeFooterRuleY = readmeY + 18;
const readmeFooterTextY = readmeFooterRuleY + 27;
const readmeHeight = readmeFooterTextY + 30;
const readmeSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="${readmeHeight}" viewBox="0 0 1200 ${readmeHeight}" role="img" aria-labelledby="readme-map-title readme-map-desc">
  <title id="readme-map-title">The post-training frontier, July 13, 2026</title>
  <desc id="readme-map-desc">A GitHub-width overview of downloadable-weight and closed or API model lines across 11 labs. The map is a dated access snapshot, not a ranking.</desc>
  <style>.display{font-family:"Arial Narrow","Helvetica Neue",Arial,sans-serif;font-weight:800}.mono{font-family:"SFMono-Regular",Consolas,"Liberation Mono",Menlo,monospace}.paper{fill:#F3EFE3}.muted{fill:#BDB6A5}.orange{fill:#EC4A1F}.rule{stroke:#444137;stroke-width:1;shape-rendering:crispEdges}</style>
  <rect width="1200" height="${readmeHeight}" fill="#0D0D0B"/><rect data-role="outer-border" x="24" y="24" width="1152" height="${readmeHeight - 48}" fill="none" stroke="#F3EFE3" stroke-width="1"/>
  <text x="42" y="59" class="mono orange" font-size="13" font-weight="800">AWESOME LLM POST-TRAINING / JUL 13, 2026</text>
  <text x="42" y="113" class="display paper" font-size="52">THE POST-TRAINING FRONTIER</text>
  <text x="42" y="145" class="mono muted" font-size="14">DOWNLOADABLE WEIGHTS VS CLOSED/API · 11 LABS · NOT A RANKING</text>
  <rect x="24" y="170" width="1152" height="44" fill="#F3EFE3"/><text x="42" y="198" class="mono" fill="#0D0D0B" font-size="13" font-weight="800">LAB</text><text x="245" y="198" class="mono" fill="#0D0D0B" font-size="13" font-weight="800">DOWNLOADABLE-WEIGHT LINE</text><text x="716" y="198" class="mono" fill="#0D0D0B" font-size="13" font-weight="800">CLOSED / API LINE</text>
${readmeRows.join("\n")}
  <line data-role="footer-rule" x1="42" y1="${readmeFooterRuleY}" x2="1158" y2="${readmeFooterRuleY}" class="rule"/><text data-role="footer" x="42" y="${readmeFooterTextY}" class="mono paper" font-size="12"><tspan class="orange">◆</tspan> REASONING / THINKING · WEIGHT ACCESS, NOT API AVAILABILITY · FULL SOURCES IN ECOSYSTEM/DATA/LABS.JSON</text>
</svg>
`;

const alt = "July 13, 2026 market map comparing downloadable-weight and closed or API model lines across 11 frontier labs. It is a dated access snapshot, not a model-quality ranking.";

const longDescription = `# Long description: The post-training frontier, July 2026

This neo-industrial market board is a dated access and disclosure snapshot as of July 13, 2026, not a leaderboard. It compares downloadable-weight and closed or API model lines across ${data.labs.length} labs. It does not compare benchmark scores or rank model quality.

The board uses an ink field, warm paper text, and hazard orange for title markers and section bands. Text wordmarks identify the labs; no copied company logos are used. A diamond, \`◆\`, marks a model line with a reasoning or thinking mode.

The data model separates model access from recipe evidence. **Direct** means a source describes the named model's post-training. **Lineage** means the source describes an earlier or related model and must not be silently transferred to the current line. **Not disclosed** means the current recipe or algorithm was not located in the reviewed first-party sources.

${data.labs.map((lab, index) => `## ${index + 1}. ${lab.lab}

- **Downloadable-weight line:** ${lab.open_weight.length ? modelNames(lab.open_weight).join("; ") : lab.open_note}.
- **Closed or API line:** ${lab.closed_api.length ? modelNames(lab.closed_api).join("; ") : lab.closed_note}.
- **Recipe scope:** ${titleCase(lab.recipe_scope)} for ${lab.recipe_model}.
- **Public post-training signal:** ${lab.machinery}
- **Evidence:** ${lab.evidence.map(titleCase).join(", ")}.
- **Sources:** ${lab.sources.map((source) => `[${source.label}](${source.url})`).join("; ")}.
`).join("\n")}

The detailed SVG includes evidence and recipe-scope labels. The simplified README SVG preserves the 11-lab access overview at GitHub width. The semantic HTML table and machine-readable JSON carry the full source list and recipe notes.
`;

const readme = `# Ecosystem map

This directory contains the framework-free public ecosystem map for Awesome LLM Post-Training. It is a dated July 13, 2026 snapshot of 11 labs, their downloadable-weight and closed/API model lines, and the public post-training machinery tied to each line.

The map is not a leaderboard. It contains no model-quality rank or benchmark score. Model access and recipe scope are separate fields, so an older lineage recipe cannot be mistaken for a disclosure about a current model.

## Files

- [\`index.html\`](index.html) contains every lab row, source link, evidence label, and method lane as static HTML.
- [\`styles.css\`](styles.css) provides the responsive industrial editorial layout and accessible themes.
- [\`app.js\`](app.js) adds theme persistence, search, filters, and keyboard shortcuts.
- [\`data/labs.json\`](data/labs.json) is the canonical machine-readable snapshot.
- [\`render.mjs\`](render.mjs) deterministically renders every public representation from the JSON.
- [detailed SVG](../figures/atlas/company-market-map-2026-07.svg) is the source-rich board.
- [GitHub-width SVG](../figures/atlas/company-market-map-2026-07-readme.svg) is the simplified README hero.
- [short alt text](../figures/atlas/company-market-map-2026-07.alt.txt) and [long description](../figures/atlas/company-market-map-2026-07.long.md) provide text alternatives.

## Evidence and recipe labels

- **Primary:** a lab technical report, model card, repository, announcement, or product document supports the claim.
- **Reported:** a secondary source supports the claim. The current 11-row core does not require this state.
- **Direct:** the recipe evidence applies to the named model.
- **Lineage:** the recipe evidence applies to an earlier or related model.
- **Not disclosed:** the current recipe or algorithm was not located in reviewed first-party sources.

The diamond \`◆\` marks a model line with a reasoning or thinking mode.

## Regenerate and verify

\`\`\`sh
node ecosystem/render.mjs
node ecosystem/render.mjs --check
node --test tests/ecosystem-map.test.mjs
git diff --check
\`\`\`

JavaScript is optional in the public page. All lab rows and source links remain available in the static HTML.
`;

const outputs = new Map([
  [path.join(ecosystemDir, "index.html"), html],
  [path.join(ecosystemDir, "README.md"), readme],
  [path.join(atlasDir, "company-market-map-2026-07.svg"), detailedSvg],
  [path.join(atlasDir, "company-market-map-2026-07-readme.svg"), readmeSvg],
  [path.join(atlasDir, "company-market-map-2026-07.alt.txt"), `${alt}\n`],
  [path.join(atlasDir, "company-market-map-2026-07.long.md"), longDescription]
]);

let stale = false;
for (const [target, content] of outputs) {
  let current = null;
  try {
    current = await readFile(target, "utf8");
  } catch {
    current = null;
  }

  if (check) {
    if (current !== content) {
      stale = true;
      console.error(`STALE ${path.relative(repoRoot, target)}`);
    }
  } else if (current !== content) {
    await writeFile(target, content);
    console.log(`WROTE ${path.relative(repoRoot, target)}`);
  }
}

if (check && stale) process.exitCode = 1;
if (check && !stale) console.log(`OK ${outputs.size} generated ecosystem artifacts`);

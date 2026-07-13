import { mkdtemp, readFile, rm, writeFile, mkdir } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

import {
  createSchemaValidators,
  loadCanonicalRepository,
  loadDocument,
  repositoryRoot,
  validateRepositoryDocument
} from "./repository.mjs";

export const figureSpecDirectory = "figures/specs";
export const figureSourceDirectory = "figures/src";
export const figureDistributionDirectory = "figures/dist";
export const requiredExportExtensions = Object.freeze(["source.json", "svg", "pdf", "png", "alt.txt", "long.md"]);
export const readmeMaximumWidth = 960;

const identifierPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const allowedEvidenceStates = new Set(["confirmed_primary", "reported_secondary", "inferred", "conflicting", "not_disclosed"]);
const boxKeys = new Set(["id", "label", "x", "y", "width", "height", "status", "source_claim_ids", "record_id", "disclosure_tier"]);
const edgeKeys = new Set(["id", "from", "to", "label", "label_x", "label_y", "source_claim_ids"]);
const specKeys = new Set(["schema_version", "id", "title", "figure_status", "snapshot_date", "width", "height", "max_readme_width", "accessibility", "boxes", "edges", "data_binding"]);

function fail(message) {
  throw new Error(message);
}

function assertExactKeys(value, allowed, label) {
  for (const key of Object.keys(value)) if (!allowed.has(key)) fail(`${label} has unknown property '${key}'`);
}

function assertText(value, label) {
  if (typeof value !== "string" || value.trim() !== value || value.length === 0) fail(`${label} must be a nonempty trimmed string`);
  if (value.includes("\u2014")) fail(`${label} must not contain an em dash`);
}

function assertClaimIds(value, label) {
  if (!Array.isArray(value) || new Set(value).size !== value.length) fail(`${label} must be a unique array`);
  value.forEach((claimId, index) => {
    if (typeof claimId !== "string" || !/^claim:[a-z0-9]+(?:[._-][a-z0-9]+)*$/.test(claimId)) fail(`${label}/${index} is not a claim ID`);
  });
}

export function validateFigureContract(spec, { file = "figure contract", canonical = null } = {}) {
  if (!spec || typeof spec !== "object" || Array.isArray(spec)) fail(`${file} must contain an object`);
  assertExactKeys(spec, specKeys, file);
  if (spec.schema_version !== "1.0.0") fail(`${file}/schema_version must be '1.0.0'`);
  if (!identifierPattern.test(spec.id ?? "")) fail(`${file}/id must be a kebab-case identifier`);
  assertText(spec.title, `${file}/title`);
  if (!new Set(["schematic", "data"]).has(spec.figure_status)) fail(`${file}/figure_status must be 'schematic' or 'data'`);
  if (spec.snapshot_date !== "canonical" && !datePattern.test(spec.snapshot_date ?? "")) fail(`${file}/snapshot_date must be 'canonical' or an ISO date`);
  for (const key of ["width", "height", "max_readme_width"]) {
    if (!Number.isInteger(spec[key]) || spec[key] <= 0) fail(`${file}/${key} must be a positive integer`);
  }
  if (spec.max_readme_width > readmeMaximumWidth) fail(`${file}/max_readme_width exceeds the repository README limit of ${readmeMaximumWidth}`);
  if (spec.width > spec.max_readme_width) fail(`${file}/width exceeds max_readme_width`);
  if (!spec.accessibility || typeof spec.accessibility !== "object" || Array.isArray(spec.accessibility)) fail(`${file}/accessibility must be an object`);
  assertExactKeys(spec.accessibility, new Set(["alt_text", "long_description"]), `${file}/accessibility`);
  assertText(spec.accessibility.alt_text, `${file}/accessibility/alt_text`);
  assertText(spec.accessibility.long_description, `${file}/accessibility/long_description`);
  if (spec.accessibility.alt_text.length > 500) fail(`${file}/accessibility/alt_text exceeds 500 characters`);
  if (spec.accessibility.long_description.length < 120) fail(`${file}/accessibility/long_description is too short`);
  if (!Array.isArray(spec.boxes) || spec.boxes.length === 0) fail(`${file}/boxes must be a nonempty array`);
  if (!Array.isArray(spec.edges)) fail(`${file}/edges must be an array`);

  const boxIds = new Set();
  for (const [index, box] of spec.boxes.entries()) {
    const label = `${file}/boxes/${index}`;
    if (!box || typeof box !== "object" || Array.isArray(box)) fail(`${label} must be an object`);
    assertExactKeys(box, boxKeys, label);
    if (!identifierPattern.test(box.id ?? "") || boxIds.has(box.id)) fail(`${label}/id must be a unique kebab-case identifier`);
    boxIds.add(box.id);
    assertText(box.label, `${label}/label`);
    for (const key of ["x", "y", "width", "height"]) if (!Number.isFinite(box[key]) || box[key] < 0 || ((key === "width" || key === "height") && box[key] === 0)) fail(`${label}/${key} must be a valid nonnegative dimension`);
    if (box.x + box.width > spec.width || box.y + box.height > spec.height) fail(`${label} is outside the viewBox`);
    if (box.status !== spec.figure_status && !(spec.figure_status === "data" && box.status === "data")) fail(`${label}/status must match the figure status`);
    assertClaimIds(box.source_claim_ids, `${label}/source_claim_ids`);
  }

  const edgeIds = new Set();
  for (const [index, edge] of spec.edges.entries()) {
    const label = `${file}/edges/${index}`;
    if (!edge || typeof edge !== "object" || Array.isArray(edge)) fail(`${label} must be an object`);
    assertExactKeys(edge, edgeKeys, label);
    if (!identifierPattern.test(edge.id ?? "") || edgeIds.has(edge.id)) fail(`${label}/id must be a unique kebab-case identifier`);
    edgeIds.add(edge.id);
    if (!boxIds.has(edge.from) || !boxIds.has(edge.to) || edge.from === edge.to) fail(`${label} must connect two distinct known boxes`);
    if (edge.label !== undefined) {
      assertText(edge.label, `${label}/label`);
      if ((edge.label_x === undefined) !== (edge.label_y === undefined)) fail(`${label} must provide both label_x and label_y`);
      if (edge.label_x !== undefined) {
        if (!Number.isFinite(edge.label_x) || !Number.isFinite(edge.label_y) || edge.label_x < 80 || edge.label_x > spec.width - 80 || edge.label_y < 17 || edge.label_y > spec.height - 7) fail(`${label} label bounds are outside the viewBox`);
        const labelBounds = { x: edge.label_x - 80, y: edge.label_y - 17, width: 160, height: 24 };
        for (const box of spec.boxes) {
          const overlaps = labelBounds.x < box.x + box.width && labelBounds.x + labelBounds.width > box.x && labelBounds.y < box.y + box.height && labelBounds.y + labelBounds.height > box.y;
          if (overlaps) fail(`${label} label overlaps box '${box.id}'`);
        }
      }
    } else if (edge.label_x !== undefined || edge.label_y !== undefined) fail(`${label} cannot position a missing label`);
    assertClaimIds(edge.source_claim_ids, `${label}/source_claim_ids`);
  }

  if (spec.figure_status === "schematic" && spec.boxes.some((box) => box.source_claim_ids.length > 0) || spec.figure_status === "schematic" && spec.edges.some((edge) => edge.source_claim_ids.length > 0)) {
    fail(`${file} schematic elements must not imply source-backed data claims`);
  }
  if (spec.figure_status === "data" && !spec.data_binding) fail(`${file}/data_binding is required for a data figure`);
  if (spec.data_binding) {
    assertExactKeys(spec.data_binding, new Set(["record_type", "accepted_evidence_states", "empty_box_id", "resolved_record_count"]), `${file}/data_binding`);
    if (spec.data_binding.record_type !== "organization") fail(`${file}/data_binding/record_type must be 'organization'`);
    if (!Array.isArray(spec.data_binding.accepted_evidence_states) || spec.data_binding.accepted_evidence_states.length === 0) fail(`${file}/data_binding/accepted_evidence_states must be nonempty`);
    for (const state of spec.data_binding.accepted_evidence_states) if (!allowedEvidenceStates.has(state)) fail(`${file}/data_binding has non-publishable evidence state '${state}'`);
    if (spec.data_binding.resolved_record_count !== undefined && (!Number.isInteger(spec.data_binding.resolved_record_count) || spec.data_binding.resolved_record_count < 0)) fail(`${file}/data_binding/resolved_record_count must be a nonnegative integer`);
    if (spec.data_binding.empty_box_id !== undefined && !boxIds.has(spec.data_binding.empty_box_id)) fail(`${file}/data_binding/empty_box_id must identify a box`);
    if (spec.data_binding.empty_box_id === undefined && !(spec.data_binding.resolved_record_count > 0)) fail(`${file}/data_binding requires an empty_box_id until records are resolved`);
  }

  if (canonical) {
    const claims = new Map(canonical.records.flatMap((record) => record.claims.map((claim) => [claim.id, { claim, record }])));
    for (const element of [...spec.boxes, ...spec.edges]) {
      for (const claimId of element.source_claim_ids) {
        const found = claims.get(claimId);
        if (!found) fail(`${file} references unknown canonical claim '${claimId}'`);
        if (!allowedEvidenceStates.has(found.claim.evidence_state) || found.record.ingestion.verification_status === "unverified") fail(`${file} references non-publishable claim '${claimId}'`);
      }
    }
  }
  return spec;
}

export async function loadAcceptedCanonical(root = repositoryRoot) {
  const project = await loadDocument(path.join(root, "data/project.yaml"));
  const taxonomy = await loadDocument(path.join(root, "data/taxonomy.yaml"));
  const canonical = await loadCanonicalRepository({ root, project, taxonomy });
  if (canonical.errors.length > 0) fail(`Canonical data could not be loaded: ${canonical.errors.map((error) => error.message).join("; ")}`);
  const validators = await createSchemaValidators(root);
  const errors = validateRepositoryDocument(canonical.document, { validator: validators.repository, taxonomy, project, file: "data (canonical shards)" });
  if (errors.length > 0) fail(`Canonical data is invalid: ${errors.map((error) => `${error.path} ${error.message}`).join("; ")}`);
  return { project, taxonomy, canonical: canonical.document };
}

function claimIdsForRecord(record, acceptedStates) {
  if (record.ingestion.verification_status === "unverified") return [];
  return record.claims.filter((claim) => acceptedStates.has(claim.evidence_state)).map((claim) => claim.id).sort();
}

export function resolveFigureContract(spec, { project, taxonomy, canonical }) {
  const resolved = structuredClone(spec);
  resolved.snapshot_date = spec.snapshot_date === "canonical" ? canonical.snapshot_date : spec.snapshot_date;
  if (resolved.snapshot_date > canonical.snapshot_date) fail(`${spec.id} snapshot_date is later than canonical data`);
  validateFigureContract(resolved, { file: `figures/specs/${spec.id}.json`, canonical });
  if (!spec.data_binding) return resolved;

  const acceptedStates = new Set(spec.data_binding.accepted_evidence_states);
  const records = canonical.records
    .filter((record) => record.type === spec.data_binding.record_type)
    .map((record) => ({ record, claimIds: claimIdsForRecord(record, acceptedStates) }))
    .filter(({ claimIds }) => claimIds.length > 0)
    .sort((left, right) => left.record.name.localeCompare(right.record.name));
  if (records.length === 0) return resolved;

  const categoryNames = new Map(taxonomy.categories.map((category) => [category.id, category.name]));
  const columns = 3;
  const cardWidth = 270;
  const cardHeight = 110;
  const gapX = 35;
  const gapY = 28;
  resolved.boxes = records.map(({ record, claimIds }, index) => ({
    id: `organization-${record.id.slice("organization:".length).replaceAll(/[._]/g, "-")}`,
    label: `${record.name}\n${categoryNames.get(record.primary_category)}\nDisclosure ${record.disclosure.tier}`,
    x: 40 + (index % columns) * (cardWidth + gapX),
    y: 150 + Math.floor(index / columns) * (cardHeight + gapY),
    width: cardWidth,
    height: cardHeight,
    status: "data",
    source_claim_ids: claimIds,
    record_id: record.id,
    disclosure_tier: record.disclosure.tier
  }));
  const neededHeight = 190 + Math.ceil(records.length / columns) * (cardHeight + gapY);
  resolved.height = Math.max(spec.height, neededHeight);
  resolved.edges = [];
  resolved.data_binding.resolved_record_count = records.length;
  delete resolved.data_binding.empty_box_id;
  validateFigureContract(resolved, { file: `resolved ${spec.id}`, canonical });
  return resolved;
}

function escapeXml(value) {
  return String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&apos;");
}

function center(box) {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

function boundaryPoint(box, toward) {
  const origin = center(box);
  const dx = toward.x - origin.x;
  const dy = toward.y - origin.y;
  const scale = 1 / Math.max(Math.abs(dx) / (box.width / 2), Math.abs(dy) / (box.height / 2));
  return { x: origin.x + dx * scale, y: origin.y + dy * scale };
}

function edgeGeometry(edge, boxesById) {
  const fromBox = boxesById.get(edge.from);
  const toBox = boxesById.get(edge.to);
  const fromCenter = center(fromBox);
  const toCenter = center(toBox);
  const start = boundaryPoint(fromBox, toCenter);
  const end = boundaryPoint(toBox, fromCenter);
  return { start, end, mid: { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 } };
}

function renderText(label, box) {
  const lines = label.split("\n");
  const lineHeight = 22;
  const firstY = box.y + box.height / 2 - ((lines.length - 1) * lineHeight) / 2 + 6;
  return lines.map((line, index) => `<text x="${box.x + box.width / 2}" y="${firstY + index * lineHeight}" text-anchor="middle">${escapeXml(line)}</text>`).join("");
}

export function renderSvg(contract) {
  const titleId = `${contract.id}-title`;
  const descId = `${contract.id}-description`;
  const boxesById = new Map(contract.boxes.map((box) => [box.id, box]));
  const subtitle = contract.figure_status === "schematic" ? `Conceptual schematic | snapshot ${contract.snapshot_date}` : `Canonical evidence map | snapshot ${contract.snapshot_date}`;
  const edges = contract.edges.map((edge) => {
    const { start, end, mid } = edgeGeometry(edge, boxesById);
    const labelPoint = { x: edge.label_x ?? mid.x, y: edge.label_y ?? mid.y };
    const label = edge.label ? `<g class="audit-text edge-label" data-audit-id="edge-label-${escapeXml(edge.id)}"><rect x="${labelPoint.x - 80}" y="${labelPoint.y - 17}" width="160" height="24" rx="12"/><text x="${labelPoint.x}" y="${labelPoint.y}" text-anchor="middle">${escapeXml(edge.label)}</text></g>` : "";
    let connector;
    if (edge.label && edge.label_x === undefined) {
      const dx = end.x - start.x;
      const dy = end.y - start.y;
      const length = Math.hypot(dx, dy);
      const gap = Math.min(88, length * 0.38);
      const unitX = dx / length;
      const unitY = dy / length;
      connector = `<g class="audit-connector" data-audit-id="connector-${escapeXml(edge.id)}"><line x1="${start.x}" y1="${start.y}" x2="${mid.x - unitX * gap}" y2="${mid.y - unitY * gap}"/><line x1="${mid.x + unitX * gap}" y1="${mid.y + unitY * gap}" x2="${end.x}" y2="${end.y}" marker-end="url(#arrow)"/></g>`;
    } else {
      connector = `<line class="audit-connector" data-audit-id="connector-${escapeXml(edge.id)}" x1="${start.x}" y1="${start.y}" x2="${end.x}" y2="${end.y}" marker-end="url(#arrow)"/>`;
    }
    return `<g class="semantic-edge" data-semantic-id="${escapeXml(edge.id)}" role="group" aria-label="${escapeXml(`${edge.from} to ${edge.to}${edge.label ? `: ${edge.label}` : ""}`)}">${connector}${label}</g>`;
  }).join("");
  const boxes = contract.boxes.map((box) => `<g class="semantic-box" data-semantic-id="${escapeXml(box.id)}" data-status="${box.status}" data-source-claims="${escapeXml(box.source_claim_ids.join(" "))}" role="group" aria-label="${escapeXml(box.label.replaceAll("\n", ". "))}"><rect x="${box.x}" y="${box.y}" width="${box.width}" height="${box.height}" rx="18"/><g class="audit-text box-label" data-audit-id="box-label-${escapeXml(box.id)}">${renderText(box.label, box)}</g></g>`).join("");
  const zeroState = contract.figure_status === "data" && contract.boxes.length === 1 && contract.boxes[0].source_claim_ids.length === 0 ? `<text class="status-note" x="480" y="405" text-anchor="middle">No inferred or placeholder organization claims are shown.</text>` : "";
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${contract.width}" height="${contract.height}" viewBox="0 0 ${contract.width} ${contract.height}" role="img" aria-labelledby="${titleId} ${descId}" data-figure-id="${contract.id}" data-snapshot-date="${contract.snapshot_date}" data-figure-status="${contract.figure_status}" data-max-readme-width="${contract.max_readme_width}">
  <title id="${titleId}">${escapeXml(contract.title)}</title>
  <desc id="${descId}">${escapeXml(contract.accessibility.alt_text)}</desc>
  <defs><marker id="arrow" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto" markerUnits="strokeWidth"><path d="M0,0 L0,6 L9,3 z"/></marker></defs>
  <style>
    .canvas{fill:#f7f5ef}.title{font:700 30px system-ui,sans-serif;fill:#17202a}.subtitle{font:500 15px system-ui,sans-serif;fill:#56616d}.semantic-box rect{fill:#fff;stroke:#304a60;stroke-width:2}.box-label text{font:650 17px system-ui,sans-serif;fill:#17202a}.audit-connector{stroke:#65798b;stroke-width:3;fill:none}marker path{fill:#65798b}.edge-label rect{fill:#f7f5ef}.edge-label text{font:600 12px system-ui,sans-serif;fill:#435363}.status-note{font:500 14px system-ui,sans-serif;fill:#65717d}
  </style>
  <rect class="canvas audit-background" width="${contract.width}" height="${contract.height}"/>
  <g class="audit-text figure-heading" data-audit-id="figure-heading"><text class="title" x="40" y="54">${escapeXml(contract.title)}</text><text class="subtitle" x="40" y="82">${escapeXml(subtitle)}</text></g>
  ${edges}
  ${boxes}
  ${zeroState}
</svg>
`.replace(/[ \t]+$/gm, "").replace(/\n+$/, "\n");
}

function findExecutable(command, env = process.env) {
  const pathValue = env.PATH ?? "";
  for (const directory of pathValue.split(path.delimiter).filter(Boolean)) {
    const candidate = path.join(directory, command);
    const result = spawnSync(candidate, ["--version"], { env, stdio: "ignore", timeout: 5000 });
    if (!result.error && result.status === 0) return candidate;
  }
  return null;
}

export function conversionBinaries(env = process.env) {
  return {
    rsvg: findExecutable("rsvg-convert", env),
    magick: findExecutable("magick", env) ?? findExecutable("convert", env),
    qpdf: findExecutable("qpdf", env)
  };
}

export function assertConversionBinaries(env = process.env) {
  const binaries = conversionBinaries(env);
  const missing = Object.entries(binaries).filter(([, value]) => !value).map(([name]) => name === "rsvg" ? "rsvg-convert" : name);
  if (missing.length > 0) fail(`Required figure conversion binaries are unavailable: ${missing.join(", ")}. Install librsvg, ImageMagick, and qpdf; artifacts were not faked.`);
  return binaries;
}

function run(binary, args, options = {}) {
  const encoding = Object.hasOwn(options, "encoding") ? options.encoding : "utf8";
  const result = spawnSync(binary, args, { encoding, input: options.input, env: options.env ?? process.env, maxBuffer: 128 * 1024 * 1024 });
  if (result.error) fail(`Failed to run ${path.basename(binary)}: ${result.error.message}`);
  if (result.status !== 0) fail(`${path.basename(binary)} failed (${result.status}): ${String(result.stderr).trim()}`);
  return result.stdout;
}

function injectAuditStyle(svg, selector) {
  const visible = selector.includes(".audit-connector") ? `${selector},marker,marker *` : selector;
  const style = `<style data-figure-audit="true">*{visibility:hidden!important}${visible},${visible} *{visibility:visible!important}</style>`;
  return svg.replace("</svg>", `${style}</svg>`);
}

function alphaMask(svg, selector, width, height, binaries) {
  const png = run(binaries.rsvg, ["--format", "png", "--width", String(width), "--height", String(height)], { input: injectAuditStyle(svg, selector), encoding: null });
  return run(binaries.magick, ["png:-", "-alpha", "extract", "-depth", "8", "gray:-"], { input: png, encoding: null });
}

function auditIds(svg, className) {
  const ids = [];
  const pattern = new RegExp(`<[^>]+class="[^"]*\\b${className}\\b[^"]*"[^>]+data-audit-id="([^"]+)"`, "g");
  for (const match of svg.matchAll(pattern)) ids.push(match[1]);
  return ids;
}

function masksIntersect(left, right, threshold = 24) {
  for (let index = 0; index < left.length; index += 1) if (left[index] > threshold && right[index] > threshold) return true;
  return false;
}

function parseSvgSize(svg) {
  const root = svg.match(/<svg\b([^>]*)>/)?.[1] ?? fail("SVG root element is missing");
  const width = Number(root.match(/\bwidth="([0-9.]+)"/)?.[1]);
  const height = Number(root.match(/\bheight="([0-9.]+)"/)?.[1]);
  const viewBox = root.match(/\bviewBox="([^"]+)"/)?.[1]?.trim().split(/\s+/).map(Number);
  const maxReadmeWidth = Number(root.match(/\bdata-max-readme-width="([0-9.]+)"/)?.[1]);
  if (!Number.isFinite(width) || !Number.isFinite(height) || !viewBox || viewBox.length !== 4 || viewBox.some((value) => !Number.isFinite(value))) fail("SVG width, height, or viewBox is invalid");
  return { width, height, viewBox, maxReadmeWidth };
}

function geometryIssues(svg, viewBox) {
  const [minX, minY, width, height] = viewBox;
  const maxX = minX + width;
  const maxY = minY + height;
  const issues = [];
  const rectPattern = /<rect\b([^>]*)\/?\s*>/g;
  for (const [index, match] of [...svg.matchAll(rectPattern)].entries()) {
    const attrs = match[1];
    const value = (name, fallback = 0) => Number(attrs.match(new RegExp(`\\b${name}="([0-9.-]+)"`))?.[1] ?? fallback);
    const x = value("x"); const y = value("y"); const rectWidth = value("width"); const rectHeight = value("height");
    if (x < minX || y < minY || x + rectWidth > maxX || y + rectHeight > maxY) issues.push(`rect ${index} extends outside the viewBox`);
  }
  const linePattern = /<line\b([^>]*)\/?\s*>/g;
  for (const [index, match] of [...svg.matchAll(linePattern)].entries()) {
    const attrs = match[1];
    const value = (name) => Number(attrs.match(new RegExp(`\\b${name}="([0-9.-]+)"`))?.[1]);
    const points = [[value("x1"), value("y1")], [value("x2"), value("y2")]];
    if (points.some(([x, y]) => x < minX || x > maxX || y < minY || y > maxY)) issues.push(`line ${index} extends outside the viewBox`);
  }
  if (/\bclip-path=|<clipPath\b/.test(svg)) issues.push("clipping constructs are not permitted in audited figures");
  return issues;
}

export function auditSvgSource(svg, { file = "figure.svg", env = process.env } = {}) {
  const issues = [];
  const { width, height, viewBox, maxReadmeWidth } = parseSvgSize(svg);
  if (viewBox[0] !== 0 || viewBox[1] !== 0 || viewBox[2] !== width || viewBox[3] !== height) issues.push("viewBox must exactly match the declared width and height");
  if (!Number.isFinite(maxReadmeWidth) || maxReadmeWidth > readmeMaximumWidth || width > maxReadmeWidth) issues.push("figure exceeds its declared or repository README width");
  const rootAccessibility = svg.match(/<svg\b[^>]*\brole="img"[^>]*\baria-labelledby="([^"]+)"/)?.[1]?.split(/\s+/) ?? [];
  const titleId = svg.match(/<title\b[^>]*\bid="([^"]+)"[^>]*>[^<]+<\/title>/)?.[1];
  const descriptionId = svg.match(/<desc\b[^>]*\bid="([^"]+)"[^>]*>[^<]+<\/desc>/)?.[1];
  if (rootAccessibility.length === 0) issues.push("SVG is missing role=img or aria-labelledby");
  if (!titleId) issues.push("SVG is missing a nonempty labelled title");
  else if (!rootAccessibility.includes(titleId)) issues.push("SVG title is not referenced by aria-labelledby");
  if (!descriptionId) issues.push("SVG is missing a nonempty labelled description");
  else if (!rootAccessibility.includes(descriptionId)) issues.push("SVG description is not referenced by aria-labelledby");
  for (const match of svg.matchAll(/<g\b([^>]*)\bdata-semantic-id="([^"]+)"([^>]*)>/g)) {
    const attributes = `${match[1]} ${match[3]}`;
    if (!/\brole="group"/.test(attributes) || !/\baria-label="[^"]+"/.test(attributes)) issues.push(`semantic element '${match[2]}' is missing role or aria-label`);
  }
  issues.push(...geometryIssues(svg, viewBox));
  if (issues.length > 0) return { file, valid: false, issues };

  const binaries = assertConversionBinaries(env);
  const textIds = auditIds(svg, "audit-text");
  if (textIds.length === 0) issues.push("figure has no auditable text labels");
  if (new Set(textIds).size !== textIds.length) issues.push("auditable text IDs are not unique");
  const connectorIds = auditIds(svg, "audit-connector");
  if (new Set(connectorIds).size !== connectorIds.length) issues.push("auditable connector IDs are not unique");
  if (issues.length > 0) return { file, valid: false, issues };
  const textMasks = new Map(textIds.map((id) => [id, alphaMask(svg, `.audit-text[data-audit-id="${id}"]`, width, height, binaries)]));
  for (let leftIndex = 0; leftIndex < textIds.length; leftIndex += 1) {
    for (let rightIndex = leftIndex + 1; rightIndex < textIds.length; rightIndex += 1) {
      const leftId = textIds[leftIndex]; const rightId = textIds[rightIndex];
      if (masksIntersect(textMasks.get(leftId), textMasks.get(rightId))) issues.push(`rendered text overlap: '${leftId}' intersects '${rightId}'`);
    }
  }
  if (connectorIds.length > 0) {
    const connectorMask = alphaMask(svg, ".audit-connector", width, height, binaries);
    for (const [textId, textMask] of textMasks) if (masksIntersect(connectorMask, textMask)) issues.push(`rendered connector-to-glyph intersection: connector intersects '${textId}'`);
  }
  const contentMask = alphaMask(svg, ".audit-text,.audit-connector,.semantic-box rect,.status-note", width, height, binaries);
  for (let x = 0; x < width; x += 1) if (contentMask[x] > 24 || contentMask[(height - 1) * width + x] > 24) { issues.push("rendered content is clipped at the top or bottom viewBox boundary"); break; }
  for (let y = 0; y < height; y += 1) if (contentMask[y * width] > 24 || contentMask[y * width + width - 1] > 24) { issues.push("rendered content is clipped at the left or right viewBox boundary"); break; }
  return { file, valid: issues.length === 0, issues };
}

export async function auditSvgFile(file, options = {}) {
  return auditSvgSource(await readFile(file, "utf8"), { ...options, file });
}

async function writeExports(contract, outputDirectory, binaries) {
  await mkdir(outputDirectory, { recursive: true });
  const base = path.join(outputDirectory, contract.id);
  const svg = renderSvg(contract);
  const audit = auditSvgSource(svg, { file: `${contract.id}.svg` });
  if (!audit.valid) fail(`Visual audit failed for ${contract.id}: ${audit.issues.join("; ")}`);
  await writeFile(`${base}.source.json`, `${JSON.stringify(contract, null, 2)}\n`);
  await writeFile(`${base}.svg`, svg);
  const rawPdf = `${base}.raw.pdf`;
  run(binaries.rsvg, ["--format", "pdf", "--output", rawPdf, `${base}.svg`]);
  run(binaries.qpdf, ["--deterministic-id", "--remove-info", "--remove-metadata", rawPdf, `${base}.pdf`]);
  await rm(rawPdf, { force: true });
  run(binaries.rsvg, ["--format", "png", "--output", `${base}.png`, `${base}.svg`]);
  await writeFile(`${base}.alt.txt`, `${contract.accessibility.alt_text}\n`);
  await writeFile(`${base}.long.md`, `# ${contract.title}\n\nSnapshot: ${contract.snapshot_date}\n\nStatus: ${contract.figure_status}\n\n${contract.accessibility.long_description}\n`);
  return requiredExportExtensions.map((extension) => `${base}.${extension}`);
}

async function sameFile(left, right) {
  try {
    const [leftBytes, rightBytes] = await Promise.all([readFile(left), readFile(right)]);
    return leftBytes.equals(rightBytes);
  } catch (error) {
    if (error.code === "ENOENT") return false;
    throw error;
  }
}

export async function renderFigures({ root = repositoryRoot, check = false, specFiles = null, env = process.env } = {}) {
  const binaries = assertConversionBinaries(env);
  const { project, taxonomy, canonical } = await loadAcceptedCanonical(root);
  const files = specFiles ?? ["flagship-lifecycle.json", "company-landscape-2026-07.json"].map((name) => path.join(root, figureSpecDirectory, name));
  const contracts = [];
  for (const file of files) {
    const spec = JSON.parse(await readFile(file, "utf8"));
    validateFigureContract(spec, { file: path.relative(root, file), canonical });
    contracts.push(resolveFigureContract(spec, { project, taxonomy, canonical }));
  }
  const target = path.join(root, figureDistributionDirectory);
  if (!check) {
    const outputs = [];
    for (const contract of contracts) outputs.push(...await writeExports(contract, target, binaries));
    return { checked: false, outputs };
  }
  const temporary = await mkdtemp(path.join(os.tmpdir(), "figure-check-"));
  try {
    const generated = [];
    for (const contract of contracts) generated.push(...await writeExports(contract, temporary, binaries));
    const stale = [];
    for (const generatedFile of generated) {
      const relative = path.relative(temporary, generatedFile);
      const destination = path.join(target, relative);
      if (!await sameFile(generatedFile, destination)) stale.push(path.relative(root, destination));
    }
    if (stale.length > 0) fail(`Figure exports are missing or stale: ${stale.join(", ")}`);
    return { checked: true, outputs: generated.map((file) => path.join(target, path.relative(temporary, file))) };
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
}

import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptFile = fileURLToPath(import.meta.url);
const defaultRoot = path.resolve(path.dirname(scriptFile), "..");

const copyPlan = Object.freeze([
  ["ecosystem/styles.css", "styles.css"],
  ["ecosystem/app.js", "app.js"],
  ["ecosystem/data/labs.json", "data/labs.json"],
  ["figures/atlas/company-market-map-2026-07.svg", "figures/atlas/company-market-map-2026-07.svg"],
  ["figures/atlas/company-market-map-2026-07.long.md", "figures/atlas/company-market-map-2026-07.long.md"]
]);

const publicFiles = Object.freeze(["index.html", ...copyPlan.map(([, target]) => target)]);

export async function buildVercelSite({ root = defaultRoot, output = path.join(root, ".vercel-build") } = {}) {
  const resolvedRoot = path.resolve(root);
  const resolvedOutput = path.resolve(output);
  const relativeOutput = path.relative(resolvedRoot, resolvedOutput);
  if (relativeOutput !== ".vercel-build" && !relativeOutput.startsWith(`.vercel-build${path.sep}`)) {
    throw new Error("Vercel site output must stay inside the repository's .vercel-build directory");
  }

  await rm(resolvedOutput, { recursive: true, force: true });
  await mkdir(resolvedOutput, { recursive: true });

  const ecosystem = path.join(resolvedRoot, "ecosystem");
  let html = await readFile(path.join(ecosystem, "index.html"), "utf8");
  html = html.replaceAll("../figures/", "figures/");
  await writeFile(path.join(resolvedOutput, "index.html"), html);

  await Promise.all(copyPlan.map(async ([source, target]) => {
    const destination = path.join(resolvedOutput, target);
    await mkdir(path.dirname(destination), { recursive: true });
    await cp(path.join(resolvedRoot, source), destination);
  }));

  return { output: resolvedOutput, files: [...publicFiles] };
}

if (process.argv[1] && path.resolve(process.argv[1]) === scriptFile) {
  const result = await buildVercelSite();
  console.log(`Built Vercel static site at ${path.relative(defaultRoot, result.output)} (${result.files.length} required assets)`);
}

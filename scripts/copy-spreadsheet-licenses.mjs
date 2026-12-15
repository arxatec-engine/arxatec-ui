import { readFile, mkdir, writeFile } from "node:fs/promises";
import { createRequire, isBuiltin } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const packages = new Map();

async function collect(name, resolver = require, recurse = true) {
  let entry;
  try {
    entry = resolver.resolve(`${name}/package.json`);
  } catch {
    entry = resolver.resolve(name);
  }
  if (isBuiltin(entry)) return;
  let directory = path.dirname(entry);
  let metadata;
  while (directory !== path.dirname(directory)) {
    try {
      metadata = JSON.parse(
        await readFile(path.join(directory, "package.json"), "utf8"),
      );
      if (metadata.name === name) break;
    } catch {
      metadata = undefined;
    }
    directory = path.dirname(directory);
  }
  if (!metadata || metadata.name !== name)
    throw new Error(`Missing package metadata: ${name}`);
  const key = `${name} ${metadata.version}`;
  if (packages.has(key)) return;
  const texts = [];
  for (const file of [
    "LICENSE",
    "LICENSE.txt",
    "LICENSE.md",
    "LICENSE-MIT",
    "license",
    "license.md",
    "NOTICE",
    "NOTICE.txt",
  ])
    try {
      texts.push(await readFile(path.join(directory, file), "utf8"));
    } catch {
      continue;
    }
  const license =
    metadata.license ??
    metadata.licenses
      ?.map((value) =>
        typeof value === "string" ? value : `${value.type} ${value.url ?? ""}`,
      )
      .join("; ");
  if (!texts.length && !license) throw new Error(`Missing license: ${key}`);
  packages.set(key, `${key}\n${license ?? ""}\n${texts.join("\n")}`);
  const nested = createRequire(path.join(directory, "package.json"));
  if (recurse)
    for (const dependency of Object.keys(metadata.dependencies ?? {}))
      await collect(dependency, nested);
}

for (const name of [
  "exceljs",
  "ssf",
  "xlsx",
  "jszip",
  "@xmldom/xmldom",
  "zod",
  "rxjs",
  "@univerjs/core",
  "@univerjs/engine-render",
  "@univerjs/engine-formula",
  "@univerjs/docs",
  "@univerjs/sheets",
  "@univerjs/sheets-formula",
  "@univerjs/sheets-numfmt",
])
  await collect(name, require, !["exceljs", "ssf", "xlsx"].includes(name));
await mkdir("dist/assets", { recursive: true });
await writeFile(
  "dist/assets/spreadsheet-licenses.txt",
  [...packages.values()].sort().join("\n\n--------------------\n\n"),
);

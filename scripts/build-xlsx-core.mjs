import { execFileSync } from "node:child_process";
import {
  copyFile,
  mkdir,
  readdir,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname } from "node:path";
import ts from "typescript";

const root = fileURLToPath(new URL("../", import.meta.url));
const engine = new URL(
  "../src/components/file_view/components/xlsx_preview_viewer/engine/",
  import.meta.url,
);
async function files(directory, predicate) {
  const result = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (["dist", "test", "node_modules"].includes(entry.name)) continue;
    const path = new URL(
      entry.name + (entry.isDirectory() ? "/" : ""),
      directory,
    );
    if (entry.isDirectory()) result.push(...(await files(path, predicate)));
    else if (predicate(entry.name)) result.push(fileURLToPath(path));
  }
  return result;
}
await rm(new URL("dist/", engine), { recursive: true, force: true });
execFileSync(
  "pnpm",
  ["exec", "tsc", "-p", fileURLToPath(new URL("tsconfig.json", engine))],
  { cwd: root, stdio: "inherit" },
);
for (const source of await files(engine, (name) => name.endsWith(".ts"))) {
  const target = source
    .replace(fileURLToPath(engine), fileURLToPath(new URL("dist/cjs/", engine)))
    .replace(/\.ts$/, ".js");
  const result = ts.transpileModule(await readFile(source, "utf8"), {
    fileName: source,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2023,
      esModuleInterop: true,
    },
  });
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, result.outputText);
}
const declarations = await files(new URL("dist/esm/", engine), (name) =>
  name.endsWith(".d.ts"),
);
for (const declaration of declarations) {
  const target = declaration.replace("/dist/esm/", "/dist/cjs/");
  await mkdir(dirname(target), { recursive: true });
  await copyFile(declaration, target);
}
await writeFile(
  new URL("dist/cjs/package.json", engine),
  JSON.stringify({ type: "commonjs" }) + "\n",
);
await copyFile(
  new URL("../LICENSE", import.meta.url),
  new URL("LICENSE", engine),
);

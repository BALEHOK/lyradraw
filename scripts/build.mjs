import { build as bundle } from "esbuild";
import { build } from "vite";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

process.chdir(resolve(import.meta.dirname, ".."));
const { name, productName, version: current } = JSON.parse(await readFile("package.json", "utf8"));
const version = process.env.LYRADRAW_RELEASE_VERSION || current;
await build({
  root: "src/desktop/renderer",
  base: "./",
  build: { outDir: resolve("dist/renderer"), emptyOutDir: true, target: "es2022" },
});
await bundle({
  entryPoints: { main: "src/desktop/main/index.ts", preload: "src/desktop/preload/index.ts" },
  bundle: true,
  platform: "node",
  define: { "process.env.LYRADRAW_RELEASE_VERSION": JSON.stringify(version) },
  format: "cjs",
  target: "node22",
  external: ["electron"],
  outdir: "dist",
  outExtension: { ".js": ".cjs" },
});
await writeFile("dist/package.json", JSON.stringify({ name, version, productName, main: "main.cjs" }));

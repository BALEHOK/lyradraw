import { build as bundle } from "esbuild";
import { build } from "vite";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const { name, productName, version } = JSON.parse(await readFile("package.json", "utf8"));
await build({
  root: "src/desktop/renderer",
  base: "./",
  build: { outDir: resolve("dist/renderer"), emptyOutDir: true, target: "es2022" },
});
await bundle({
  entryPoints: { main: "src/desktop/main/index.ts", preload: "src/desktop/preload/index.ts" },
  bundle: true,
  platform: "node",
  format: "cjs",
  target: "node22",
  external: ["electron"],
  outdir: "dist",
  outExtension: { ".js": ".cjs" },
});
await writeFile("dist/package.json", JSON.stringify({ name, version, productName, main: "main.cjs" }));

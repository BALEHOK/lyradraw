import { build as bundle } from "esbuild";
import { build } from "vite";
import { readFile, readdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

process.chdir(resolve(import.meta.dirname, ".."));
const { name, productName, version: current } = JSON.parse(await readFile("package.json", "utf8"));
const version = process.env.LYRADRAW_RELEASE_VERSION || current;
await build({
  root: "src/desktop/renderer",
  base: "./",
  build: {
    outDir: resolve("dist/renderer"), emptyOutDir: true, target: "es2022",
    license: { fileName: "renderer-licenses.md" },
  },
});
const { metafile } = await bundle({
  metafile: true,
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
// Collect notices for dependencies bundled into the main process and preload.
const packages = new Set();
for (const file of Object.keys(metafile.inputs)) {
  const match = file.match(/^.*node_modules\/(?:@[^/]+\/)?[^/]+/);
  if (match) packages.add(match[0]);
}
const notices = [];
for (const dir of [...packages].sort()) {
  const pkg = JSON.parse(await readFile(resolve(dir, "package.json"), "utf8"));
  const license = (await readdir(dir)).find(file => /^licen[cs]e(\.(txt|md))?$/i.test(file));
  notices.push(`${pkg.name} ${pkg.version}\n` + (license ? await readFile(resolve(dir, license), "utf8") : pkg.license));
}
await writeFile("dist/main-licenses.txt", notices.join("\n\n"));
await writeFile("dist/package.json", JSON.stringify({ name, version, productName, main: "main.cjs" }));

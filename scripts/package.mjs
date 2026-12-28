import { packager } from "@electron/packager";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const target = process.argv[2];
if (!["mac", "win", "archives"].includes(target)) throw new Error("Expected mac, win or archives.");
if (target !== "win" && process.platform !== "darwin") throw new Error("macOS packaging requires codesign on a Mac.");

async function buildApp(mac) {
  const [directory] = await packager({
    dir: "dist", name: "LyraDraw", out: "dist-packages", overwrite: true,
    platform: mac ? "darwin" : "win32", arch: mac ? "arm64" : "x64",
    appBundleId: "com.lyradraw.desktop", icon: mac ? "src/desktop/LyraDraw.icns" : "src/desktop/LyraDraw.ico",
    extraResource: "LICENSE",
    electronVersion: require("electron/package.json").version,
    download: { checksums: require("electron/checksums.json"), cacheRoot: process.env.electron_config_cache },
    asar: true, prune: false,
    // Only ship build outputs. Other local files in dist may contain private data.
    ignore: /^\/(?!renderer(?:\/|$)|(?:main\.cjs|preload\.cjs|package\.json|main-licenses\.txt)$)/,
  });
  if (!directory) throw new Error("Electron packaging failed.");
  if (mac) {
    const app = join(directory, "LyraDraw.app");
    execFileSync("/usr/bin/codesign", ["--force", "--deep", "--sign", "-", app], { stdio: "inherit" });
    execFileSync("/usr/bin/codesign", ["--verify", "--deep", "--strict", app]);
  }
  console.log(directory);
}

if (target !== "win") await buildApp(true);
if (target !== "mac") await buildApp(false);
if (target === "archives") execFileSync("/bin/bash", ["scripts/archives.sh"], { stdio: "inherit" });

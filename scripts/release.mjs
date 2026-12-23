import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";

const root = resolve(import.meta.dirname, "..");
const manifest = join(root, "package.json");
const applications = resolve(process.env.LYRADRAW_APPLICATIONS_DIR || "/Applications");
const destination = join(applications, "LyraDraw.app");
const built = join(root, "release/LyraDraw-darwin-arm64/LyraDraw.app");

function bundleVersion(app) {
  const plist = join(app, "Contents/Info.plist");
  const read = key => execFileSync("/usr/bin/plutil", ["-extract", key, "raw", plist], { encoding: "utf8" }).trim();
  if (read("CFBundleIdentifier") !== "com.lyradraw.desktop") throw new Error(`Unexpected app at ${app}`);
  return read("CFBundleShortVersionString");
}

function nextVersion(current, installed, keep) {
  for (const version of [current, installed]) {
    if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`Expected a major.minor.patch version, got ${version}`);
  }
  const base = current.localeCompare(installed, "en", { numeric: true }) >= 0 ? current : installed;
  return keep ? base : base.replace(/\d+$/, patch => String(Number(patch) + 1));
}

function release() {
  const { values } = parseArgs({ options: { "dry-run": {type:"boolean"}, "keep-version": {type:"boolean"} } });
  if (process.platform !== "darwin") throw new Error("Run this release on macOS.");
  const original = readFileSync(manifest, "utf8");
  const pkg = JSON.parse(original);
  const existing = lstatSync(destination, { throwIfNoEntry: false });
  if (existing && !existing.isDirectory()) throw new Error(`Expected an app directory at ${destination}`);
  const installed = existing && bundleVersion(destination);
  const version = nextVersion(pkg.version, installed ?? pkg.version, values["keep-version"]);
  console.log(`[release] Project ${pkg.version}, installed ${installed ?? "none"}. Build LyraDraw ${version} and install to ${destination}`);
  if (values["dry-run"]) return;

  // Stage on the destination volume so replacing the bundle only needs renames.
  const stage = mkdtempSync(join(applications, ".lyradraw-"));
  const staged = join(stage, "LyraDraw.app");
  const backup = join(stage, "previous.app");
  const pending = join(root, `.package-${crypto.randomUUID()}.json`);
  try {
    execFileSync("pnpm", ["run", "package:mac"], {
      cwd: root, stdio: "inherit", env: { ...process.env, LYRADRAW_RELEASE_VERSION: version },
    });
    execFileSync("/usr/bin/codesign", ["--force", "--deep", "--sign", "-", built], { stdio: "inherit" });
    execFileSync("/usr/bin/ditto", [built, staged]);
    execFileSync("/usr/bin/codesign", ["--verify", "--deep", "--strict", staged]);
    if (bundleVersion(staged) !== version) throw new Error("Packaged version does not match the release.");
    if (readFileSync(manifest, "utf8") !== original) throw new Error("package.json changed during the build. Retry the release.");
    if (lstatSync(destination, { throwIfNoEntry: false })?.ino !== existing?.ino)
      throw new Error("The installed app changed during the build. Retry the release.");
    writeFileSync(pending, JSON.stringify({ ...pkg, version }, null, 2) + "\n", { flag: "wx" });

    if (existing) renameSync(destination, backup);
    try {
      renameSync(staged, destination);
      renameSync(pending, manifest);
    } catch (error) {
      if (!existsSync(staged)) renameSync(destination, staged);
      if (existing) renameSync(backup, destination);
      throw error;
    }
    console.log(`[release] Installed LyraDraw ${version}. Open ${destination} to use it.`);
    if (existing) rmSync(backup, { recursive: true });
  } finally {
    rmSync(pending, { force: true });
    // Keep the previous bundle recoverable if macOS also refused the rollback.
    if (existsSync(backup)) console.error(`[release] Previous app retained at ${backup}`);
    else rmSync(stage, { recursive: true, force: true });
  }
}

try {
  release();
} catch (error) {
  console.error(`[release] ${error.message}`);
  process.exitCode = 1;
}

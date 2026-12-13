#!/usr/bin/env node
/**
 * Release build: kernel (Rust) -> embedded into the single mint-refined.exe.
 * The version comes from package.json and is baked into the exe (used by the
 * self-updater) and into wails.json (Windows file properties).
 *
 *   pnpm release:build            # build/bin/mint-refined.exe
 */
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { cwd: root, stdio: "inherit", shell: process.platform === "win32", ...opts });

const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const version = (process.env.RELEASE_VERSION || pkg.version).replace(/^v/, "");
if (!/^\d+\.\d+\.\d+(-[\w.]+)?$/.test(version)) throw new Error(`bad version: ${version}`);

const wailsJson = path.join(root, "wails.json");
const w = JSON.parse(fs.readFileSync(wailsJson, "utf8"));
if (w.info.productVersion !== version) {
  w.info.productVersion = version;
  fs.writeFileSync(wailsJson, JSON.stringify(w, null, 2) + "\n");
}

run("node", ["scripts/build-core.mjs"]);
run("wails", ["build", "-clean", "-trimpath", "-ldflags", `"-s -w -X main.version=${version}"`]);

const exe = path.join(root, "build", "bin", "mint-refined.exe");
const buf = fs.readFileSync(exe);
console.log(`\nmint-refined v${version}`);
console.log(`  ${path.relative(root, exe)}  ${(buf.length / 1048576).toFixed(1)} MiB`);
console.log(`  sha256 ${crypto.createHash("sha256").update(buf).digest("hex")}`);

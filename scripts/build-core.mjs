#!/usr/bin/env node
/**
 * Builds the Rust kernel (core/) and copies mint-core into internal/kernel/bin
 * so `wails build` embeds it.  Respects CARGO_TARGET_DIR / core/.cargo/config.toml.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const core = path.join(root, "core");
const exe = process.platform === "win32" ? "mint-core.exe" : "mint-core";

execFileSync("cargo", ["build", "--release", "--bin", "mint-core"], { cwd: core, stdio: "inherit" });

// Ask cargo where the target dir is (it may be shared via config).
const meta = JSON.parse(
  execFileSync("cargo", ["metadata", "--format-version", "1", "--no-deps"], { cwd: core, encoding: "utf8" })
);
const built = path.join(meta.target_directory, "release", exe);
const dest = path.join(root, "internal", "kernel", "bin", exe);
fs.mkdirSync(path.dirname(dest), { recursive: true });
fs.copyFileSync(built, dest);
console.log(`copied ${built} -> ${path.relative(root, dest)} (${(fs.statSync(dest).size / 1048576).toFixed(1)} MiB)`);

#!/usr/bin/env node
/**
 * Standalone Reward Design System check for reward-admin.
 * Runs cleanly on a standalone checkout with zero external or sibling-repo dependencies.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const manifestPath = path.join(repoRoot, "src/style/generated/reward-tokens.manifest.json");

const RETIRED_HEXES = ["#409eff", "#66b1ff", "#2f6fed", "#1f4fb0"];
const ALLOW_LEGACY_HEX_FILES = new Set(["src/utils/themeMigration.ts"]);
const EXTS = new Set([".css", ".scss", ".vue", ".js", ".ts", ".tsx", ".json"]);

const errors = [];

if (!fs.existsSync(manifestPath)) {
  errors.push(`Missing manifest: ${path.relative(repoRoot, manifestPath)}`);
} else {
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  for (const [relFile, meta] of Object.entries(manifest.artifacts || {})) {
    const abs = path.join(repoRoot, relFile);
    if (!fs.existsSync(abs)) {
      errors.push(`Missing generated artifact: ${relFile}`);
      continue;
    }
    const buf = fs.readFileSync(abs);
    const sha = crypto.createHash("sha256").update(buf).digest("hex");
    if (sha !== meta.sha256 || buf.length !== meta.bytes) {
      errors.push(
        `Checksum mismatch on ${relFile} (do not hand-edit generated files; regenerate via reward-brand)`
      );
    }
  }
}

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (["node_modules", "dist", ".git", "generated"].includes(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full);
    } else if (EXTS.has(path.extname(entry.name))) {
      const rel = path.relative(repoRoot, full).replace(/\\/g, "/");
      if (ALLOW_LEGACY_HEX_FILES.has(rel)) continue;
      const content = fs.readFileSync(full, "utf8");
      const lower = content.toLowerCase();
      for (const hx of RETIRED_HEXES) {
        if (lower.includes(hx)) {
          errors.push(`${rel} contains retired hex ${hx}`);
        }
      }
    }
  }
}

walk(path.join(repoRoot, "src"));

const platformConfigPath = path.join(repoRoot, "public/platform-config.json");
if (fs.existsSync(platformConfigPath)) {
  const cfg = JSON.parse(fs.readFileSync(platformConfigPath, "utf8"));
  if (String(cfg.EpThemeColor || "").toUpperCase() !== "#4F46E5") {
    errors.push(`public/platform-config.json EpThemeColor must be #4F46E5 (got ${cfg.EpThemeColor})`);
  }
}

if (errors.length > 0) {
  console.error("[FAIL] reward-admin theme governance check failed:");
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}

console.log("[PASS] reward-admin standalone theme check passed (manifest SHA-256 + platform-config + 0 retired hexes).");

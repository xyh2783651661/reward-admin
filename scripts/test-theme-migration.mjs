#!/usr/bin/env node
/**
 * Unit test for reward-admin legacy theme cache migration (src/utils/themeMigration.ts).
 * Uses esbuild (already in devDependencies via Vite) to execute the real TypeScript module
 * with zero extra test framework dependencies.
 */
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import fs from "node:fs";
import os from "node:os";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "reward-admin-migration-test-"));
const outFile = path.join(tmpDir, "themeMigration.mjs");

try {
  await build({
    entryPoints: [path.join(repoRoot, "src/utils/themeMigration.ts")],
    bundle: true,
    format: "esm",
    platform: "node",
    outfile: outFile,
    alias: {
      "@": path.join(repoRoot, "src")
    }
  });

  const mod = await import(pathToFileURL(outFile).href);
  const { migrateLegacyLayoutConfig, REWARD_THEME_SCHEMA_VERSION } = mod;

  // 1. Fresh user (no cached layout)
  {
    const res = migrateLegacyLayoutConfig(null);
    assert.equal(res.layout, null);
    assert.equal(res.migrated, false);
  }

  // 2. Legacy light user with Element Plus #409EFF -> migrated to #4F46E5, preserves other fields
  {
    const legacy = {
      layout: "horizontal",
      theme: "light",
      darkMode: false,
      sidebarStatus: false,
      epThemeColor: "#409EFF",
      themeColor: "light",
      overallStyle: "light"
    };
    const res = migrateLegacyLayoutConfig(legacy);
    assert.equal(res.migrated, true);
    assert.equal(res.layout.epThemeColor, "#4F46E5");
    assert.equal(res.layout.layout, "horizontal");
    assert.equal(res.layout.sidebarStatus, false);
    assert.equal(res.layout.darkMode, false);
    assert.equal(res.layout.overallStyle, "light");
    assert.equal(res.layout.themeSchemaVersion, REWARD_THEME_SCHEMA_VERSION);
  }

  // 3. Legacy dark user with lowercase #409eff -> migrated to #4F46E5, preserves darkMode & overallStyle
  {
    const legacyDark = {
      layout: "vertical",
      theme: "default",
      darkMode: true,
      sidebarStatus: true,
      epThemeColor: "#409eff",
      themeColor: "default",
      overallStyle: "dark"
    };
    const res = migrateLegacyLayoutConfig(legacyDark);
    assert.equal(res.migrated, true);
    assert.equal(res.layout.epThemeColor, "#4F46E5");
    assert.equal(res.layout.darkMode, true);
    assert.equal(res.layout.overallStyle, "dark");
    assert.equal(res.layout.theme, "default");
  }

  // 4. Legacy user with explicit custom preset (e.g. saucePurple) -> PRESERVED untouched
  {
    const customPreset = {
      layout: "vertical",
      theme: "saucePurple",
      darkMode: false,
      sidebarStatus: true,
      epThemeColor: "#722ed1",
      themeColor: "saucePurple",
      overallStyle: "light"
    };
    const res = migrateLegacyLayoutConfig(customPreset);
    assert.equal(res.migrated, true);
    assert.equal(res.layout.epThemeColor, "#722ed1");
    assert.equal(res.layout.theme, "saucePurple");
    assert.equal(res.layout.themeColor, "saucePurple");
    assert.equal(res.layout.themeSchemaVersion, REWARD_THEME_SCHEMA_VERSION);
  }

  // 5. Already migrated user -> idempotent no-op
  {
    const alreadyMigrated = {
      layout: "vertical",
      theme: "light",
      darkMode: false,
      sidebarStatus: true,
      epThemeColor: "#4F46E5",
      themeColor: "light",
      overallStyle: "light",
      themeSchemaVersion: REWARD_THEME_SCHEMA_VERSION
    };
    const res = migrateLegacyLayoutConfig(alreadyMigrated);
    assert.equal(res.migrated, false);
    assert.deepEqual(res.layout, alreadyMigrated);
  }

  // 6. Legacy user with empty epThemeColor on light default -> migrated to #4F46E5
  {
    const emptyColor = {
      layout: "mix",
      theme: "light",
      darkMode: false,
      epThemeColor: ""
    };
    const res = migrateLegacyLayoutConfig(emptyColor);
    assert.equal(res.migrated, true);
    assert.equal(res.layout.epThemeColor, "#4F46E5");
  }

  // 7. Simulated localStorage isolation: unrelated auth & preference keys untouched
  {
    const store = new Map([
      ["user-info", JSON.stringify({ username: "admin", roles: ["ADMIN"] })],
      ["responsive-locale", JSON.stringify({ locale: "en" })],
      ["responsive-configure", JSON.stringify({ hideTabs: true, stretch: 1440 })],
      [
        "responsive-layout",
        JSON.stringify({
          layout: "vertical",
          theme: "light",
          darkMode: false,
          sidebarStatus: false,
          epThemeColor: "#409EFF",
          themeColor: "light",
          overallStyle: "system"
        })
      ]
    ]);
    const raw = JSON.parse(store.get("responsive-layout"));
    const { layout, migrated } = migrateLegacyLayoutConfig(raw);
    if (migrated && layout) {
      store.set("responsive-layout", JSON.stringify(layout));
    }
    assert.equal(JSON.parse(store.get("user-info")).username, "admin");
    assert.equal(JSON.parse(store.get("responsive-locale")).locale, "en");
    assert.equal(JSON.parse(store.get("responsive-configure")).hideTabs, true);
    assert.equal(JSON.parse(store.get("responsive-layout")).epThemeColor, "#4F46E5");
    assert.equal(JSON.parse(store.get("responsive-layout")).overallStyle, "system");
  }

  console.log("[PASS] reward-admin legacy theme cache migration tests: 7/7 passed.");
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { test } from "node:test";
import ts from "typescript";
import dayjs from "dayjs";

function load(module) {
  const file = new URL(
    "../src/views/content/" + module + ".ts",
    import.meta.url
  );
  const { outputText } = ts.transpileModule(readFileSync(file, "utf8"), {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS
    }
  });
  const exports = {};
  new Function("exports", "require", outputText)(exports, name => {
    assert.equal(name, "dayjs");
    return { default: dayjs };
  });
  return exports;
}

const { recordScope, drillFailures } = load("publish-record/summary");
const { gotoPublishPackage, gotoPublishRecords } = load("publish-nav");

test("概览默认 30 个自然日，闰日跨月下钻不会扩展到所有历史", () => {
  const scope = recordScope({ dateRange: null }, dayjs("2024-03-01"));
  const filters = drillFailures(scope, { platformCode: "demo" });
  assert.deepEqual(filters.dateRange, ["2024-02-01", "2024-03-01"]);
  assert.equal(filters.status, "failed");
  assert.equal(filters.platformCode, "demo");
  assert.equal(filters.current, 1);
});

test("按未归类失败下钻时保留原时间、平台和包，并清除之前的状态与分页", () => {
  const range = ["2026-02-09", "2026-02-09"];
  const scope = recordScope({
    dateRange: range,
    platformCode: "demo",
    packageId: 69,
    status: "success",
    current: 4
  });
  assert.deepEqual(drillFailures(scope, { errorType: "unknown" }), {
    dateRange: range,
    packageId: 69,
    platformCode: "demo",
    status: "failed",
    errorType: "unknown",
    current: 1
  });
  assert.equal(drillFailures(scope).errorType, "");
});

test("发布记录进入指定平台的内容包时使用动态路由，保留返回来源", () => {
  const router = {
    getRoutes: () => [
      { path: "/publish/new", children: [] },
      { name: "PublishPackage", path: "/publish/actual", children: [] }
    ],
    currentRoute: { value: { path: "/publish/record" } },
    push: target => target
  };
  assert.deepEqual(gotoPublishPackage(router, 69, "demo"), {
    path: "/publish/actual",
    query: { packageId: "69", platformCode: "demo" },
    state: { fromPublishRecords: true }
  });
  router.currentRoute.value.path = "/publish/platform";
  assert.equal(gotoPublishPackage(router, 69).state.fromPublishRecords, false);
  assert.deepEqual(
    gotoPublishRecords(router, {
      packageId: 69,
      platformCode: "demo",
      status: "failed"
    }).query,
    { packageId: "69", platformCode: "demo", status: "failed" }
  );
});

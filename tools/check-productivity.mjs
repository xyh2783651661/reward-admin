import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import ts from "typescript";

function load(path) {
  const { outputText } = ts.transpileModule(
    readFileSync(new URL("../src/" + path, import.meta.url), "utf8"),
    {
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.CommonJS
      }
    }
  );
  const exports = {};
  new Function("exports", outputText)(exports);
  return exports;
}

const { draftFrom, copyText, sameDraft, review, readDraft, draftKey } = load(
  "views/content/publish/drafts.ts"
);

test("复制编辑中的内容保留署名，标签只加一次井号", () => {
  const base = draftFrom({ title: "之前", content: "正文", tags: ["#旅行"] });
  const draft = { ...base, title: "已修改", tags: "##旅行，山 #海" };
  assert.equal(
    copyText(draft, "摄影署名"),
    "已修改\n\n正文\n\n#旅行 #山 #海\n\n摄影署名"
  );
  assert.equal(sameDraft(base, draft), false);
  assert.equal(copyText(draftFrom(), "署名"), "");
});

test("不同账号、内容包与平台隔离，草稿和基准版本可恢复", () => {
  const base = draftFrom({ title: "原始标题" });
  const draft = { ...base, title: "修改后" };
  assert.deepEqual(readDraft(JSON.stringify({ base, draft })), { base, draft });
  assert.equal(readDraft("{bad"), undefined);
  assert.equal(readDraft('{"draft":{}}'), undefined);
  assert.equal(
    new Set([
      draftKey("u", 1, "a"),
      draftKey("v", 1, "a"),
      draftKey("u", 2, "a"),
      draftKey("u", 1, "b")
    ]).size,
    4
  );
});

test("发布检查覆盖未生成、未提交、正文字数和重复标签", () => {
  const p = {
    titleMax: 10,
    contentMin: 2,
    contentMax: 20,
    tagMin: 1,
    tagMax: 2
  };
  const d = { title: "标题", content: "文字", tags: "春天" };
  assert.deepEqual(review(p, d, true, false), []);
  assert.deepEqual(
    review(p, { ...d, tags: "春天 #春天", content: " " }, false, true),
    ["未生成", "有未保存的修改", "正文字数不符合要求", "标签重复"]
  );
});

test("异步任务在实际结束前仍禁用再次触发，区分未获锁与部分成功", () => {
  const { runLabel, isRunning } = load(
    "views/monitor/task-compensation/runs.ts"
  );
  const job = { code: "example", status: "SUCCESS" };
  assert.equal(runLabel(job), "执行中");
  assert.equal(isRunning([job], "example"), true);
  assert.equal(isRunning([{ ...job, ended: 100 }], "example"), false);
  assert.equal(
    runLabel({ ...job, status: "LOCKED", ended: 100 }),
    "未获锁，未执行"
  );
  assert.equal(
    runLabel({ ...job, status: "PARTIAL_SUCCESS", ended: 100 }),
    "部分成功"
  );
});

test("反选只影响当前页，保留其它页选择", () => {
  const { invertPage } = load("views/daily-image/manage/selection.ts");
  const selected = [1, 2, 3, 9];
  assert.deepEqual(invertPage(selected, [2, 3, 4, 5]), [1, 9, 4, 5]);
  assert.deepEqual(selected, [1, 2, 3, 9]);
});

test("筛选收藏仅存储声明的简单字段，不记录账号凭证、分页和隐藏筛选", () => {
  const { valuesFor, preferenceId, validWidth, pageSizeFrom } = load(
    "utils/listPreferences.ts"
  );
  const model = {
    name: "北京",
    range: ["2026-01-01", "2026-02-01"],
    current: 5,
    hidden: "hidden",
    token: "",
    account: {},
    status: false
  };
  const saved = valuesFor(
    ["name", "range", "token", "account", "status"],
    model
  );
  model.range[0] = "modified";
  assert.deepEqual(saved, {
    name: "北京",
    range: ["2026-01-01", "2026-02-01"],
    status: false
  });
  assert.notEqual(
    preferenceId("table", "a", "/list", []),
    preferenceId("table", "b", "/list", [])
  );
  assert.equal(validWidth(11), undefined);
  assert.equal(validWidth(131.5), 132);
  assert.equal(pageSizeFrom("50", 10), 50);
  assert.equal(pageSizeFrom("5000", 10), 10);
});

test("旧列设置中的同名列、空标题和已移除的列不会覆盖其它列", () => {
  const { orderColumns } = load("utils/listPreferences.ts");
  const cols = [
    { prop: "traceId" },
    { prop: "uri" },
    { label: "状态" },
    { label: "新增" }
  ];
  assert.deepEqual(
    orderColumns(cols, ["状态", "undefined", "undefined", "状态", "旧列"]),
    [cols[2], cols[0], cols[1], cols[3]]
  );
});

const trendTools = load("views/monitor/provider-health-shared/trends.ts");
const trendRow = {
  provider: "same",
  poolName: "ip-location-pool",
  successCounts: [2, 0],
  failCounts: [1, 0],
  noResultCounts: [0, 3],
  costCounts: [1, 0],
  costTotalsMs: [100, 0]
};
const trendData = {
  dates: ["2026-12-26", "2026-12-27"],
  items: [
    trendRow,
    {
      ...trendRow,
      poolName: "place-search-pool",
      successCounts: [9, 0],
      failCounts: [3, 0],
      noResultCounts: [1, 0],
      costCounts: [9, 0],
      costTotalsMs: [90, 0]
    }
  ]
};
test("按有效样本合并耗时，空结果单列，不用每日平均值再次取平均", () => {
  const { summary, daily, rows } = trendTools.summarize(
    trendTools.asTrend(trendData, 2),
    "",
    ""
  );
  assert.deepEqual(summary, {
    total: 19,
    success: 11,
    failed: 4,
    empty: 4,
    average: 19,
    rate: 26.67
  });
  assert.equal(rows[0].poolName, "place-search-pool");
  assert.equal(daily[1].average, null);
  assert.equal(daily[1].rate, null);
});
test("同名来源分池筛选，按天与整段查询的起止时间正确", () => {
  const { rows, range } = trendTools.summarize(
    trendData,
    trendTools.sourceId(trendRow),
    "2026-12-27"
  );
  assert.equal(rows.length, 1);
  assert.equal(rows[0].empty, 3);
  assert.deepEqual(range, ["2026-12-27 00:00:00", "2026-12-27 23:59:59"]);
  assert.deepEqual(trendTools.summarize(trendData, "", "").range, [
    "2026-12-26 00:00:00",
    "2026-12-27 23:59:59"
  ]);
});
test("拒绝残缺数据，空记录不伪造成功率", () => {
  assert.throws(() => trendTools.asTrend(trendData, 7));
  assert.throws(() =>
    trendTools.asTrend(
      { ...trendData, items: [{ ...trendRow, failCounts: [-1, 0] }] },
      2
    )
  );
  assert.equal(
    trendTools.summarize({ ...trendData, items: [] }, "", "").summary.rate,
    null
  );
});

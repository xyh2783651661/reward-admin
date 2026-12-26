/** 离线检查数据分析口径。运行 node --test tools/check-analytics.mjs */
import assert from "node:assert/strict";
import { test } from "node:test";
import path from "node:path";
import { build } from "esbuild";

const { outputFiles } = await build({
  stdin: {
    resolveDir: path.resolve(
      import.meta.dirname,
      "../src/views/analytics/utils"
    ),
    contents: [
      'export { buildOverviewRows, rankFailures } from "./overview";',
      'export { mailFindings, publishFindings } from "./findings";',
      'export { compareHalves } from "./series";',
      'export { csvText } from "./csv";'
    ].join("\n")
  },
  bundle: true,
  platform: "node",
  format: "esm",
  write: false
});
const {
  buildOverviewRows,
  rankFailures,
  mailFindings,
  publishFindings,
  compareHalves,
  csvText
} = await import(
  "data:text/javascript;base64," +
    Buffer.from(outputFiles[0].contents).toString("base64")
);

function row(key, stats) {
  return buildOverviewRows({ [key]: stats }).find(r => r.key === key);
}

test("任务的部分成功和其他状态不计入失败", () => {
  const task = row("task", {
    totalTasks: 100,
    successCount: 50,
    partialCount: 35,
    failCount: 10,
    monthlyTrend: [],
    taskStats: [{ taskName: "同步", fail: 8, total: 20 }]
  });
  assert.equal(task.failRate, 10);
  const [group] = rankFailures(task, "rate");
  assert.equal(group.rate, 40);
  assert.equal(group.share, 80);
});

test("区分未加载、零样本和零失败", () => {
  const unavailable = row("ai", null);
  const empty = row("ai", { totalCalls: 0, failCount: 0, monthlyTrend: [] });
  const ok = row("ai", { totalCalls: 1, failCount: 0, monthlyTrend: [] });
  assert.equal(unavailable.loaded, false);
  assert.equal(unavailable.failCount, null);
  assert.equal(empty.loaded, true);
  assert.equal(empty.failRate, null);
  assert.equal(ok.failRate, 0);
});

test("内容包与平台上传分别计算失败率，平台占比基于全部上传失败", () => {
  const publish = {
    totalPackages: 100,
    publishedCount: 45,
    publishSuccessRate: 45,
    failedCount: 5,
    uploadStats: [
      { platformCode: "A", total: 100, successRate: 60, failed: 12 },
      { platformCode: "B", total: 50, successRate: 68, failed: 4 }
    ]
  };
  const item = row("publish", publish);
  assert.equal(item.failRate, 5);
  assert.equal(item.groupFailures, 16);
  const [first] = rankFailures(item, "count");
  assert.equal(first.rate, 12);
  assert.equal(first.share, 75);
  assert.deepEqual(publishFindings(publish, "近 7 天"), []);
  assert.equal(
    publishFindings({ ...publish, failedCount: 16 }, "近 7 天").length,
    1
  );
});

test("邮件其他状态不触发失败预警，原因占比使用全部失败邮件数", () => {
  const mail = {
    totalSent: 100,
    successCount: 50,
    successRate: 50,
    failCount: 10,
    monthlyTrend: [],
    failReasons: [
      { reason: "timeout", count: 4 },
      { reason: null, count: 2 }
    ]
  };
  assert.deepEqual(mailFindings(mail, "近 7 天"), []);
  const groups = rankFailures(row("mail", mail), "count");
  assert.equal(groups[0].share, 40);
  assert.equal(groups[0].rate, null);
  assert.equal(groups[1].name, "未记录");
  assert.equal(mailFindings({ ...mail, failCount: 16 }, "近 7 天").length, 1);
});

test("访问行为排除轮询，按失败次数与按失败率顺序不同，截断列表不重新归一化", () => {
  const item = row("access", {
    effectiveRequests: 1000,
    pollingRequests: 9000,
    failCount: 100,
    dailyTrend: [],
    failApis: [
      { uri: "/a", total: 10, failCount: 9 },
      { uri: "/b", total: 500, failCount: 50 },
      { uri: "/c", total: 200, failCount: 0 }
    ]
  });
  assert.equal(item.failRate, 10);
  assert.deepEqual(
    rankFailures(item, "count").map(g => g.name),
    ["/b", "/a"]
  );
  assert.deepEqual(
    rankFailures(item, "rate").map(g => g.name),
    ["/a", "/b"]
  );
  assert.equal(rankFailures(item, "count")[0].share, 50);
});

test("比率按样本量加权，奇数序列跳过中点，保留计数均值逻辑", () => {
  const cmp = compareHalves([100, 0, 99, 0, 100], [1, 99, 2000, 90, 10]);
  assert.equal(cmp.first, 1);
  assert.equal(cmp.second, 10);
  assert.equal(cmp.diff, 9);
  assert.equal(compareHalves([1, 3, 7, 9]).first, 2);
  assert.equal(compareHalves([1, 2, 3]), null);
  assert.equal(compareHalves([100, null, 20, 40], [0, 1, 1, 2]), null);
  assert.equal(compareHalves([1, 2, 3, 4], [1, 2]), null);
});

test("CSV 包含 BOM，转义逗号、引号和换行，防止用户文本被执行为公式", () => {
  const text = csvText([
    ['a,"b"\nc', null],
    ["\t=1+1", " +42", "-3", "@name", -3]
  ]);
  assert.equal(
    text,
    '\uFEFF"a,""b""\nc",""\r\n"\'\t=1+1","\' +42","\'-3","\'@name","-3"'
  );
});

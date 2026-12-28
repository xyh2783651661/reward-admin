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

const { editor, payload, targets, fieldsChanged, noticeIssue, stageLabel } =
  load("views/notice/sysNotice/utils/model.ts");
const scheduled = {
  ...editor(),
  id: "99",
  version: 8,
  title: " 维护 ",
  content: " 报名截止安排 ",
  noticeType: 3,
  platformMask: 15,
  status: 1,
  publishTime: "2030-06-01 00:00:00",
  offlineTime: "2030-06-02 00:00:00"
};
test("公告渠道和版本在回填、编辑和保存中保持一致", () => {
  for (let mask = 1; mask <= 15; mask++) {
    const row = editor({ ...scheduled, platformMask: mask });
    assert.equal(payload(row).platformMask, mask);
    assert.equal(row.version, 8);
    assert.equal(row.noticeType, 3);
    assert.equal(row.id, "99");
  }
  assert.deepEqual(
    targets(8).map(p => p.label),
    ["小程序"]
  );
  assert.deepEqual(editor().platformMask, [1]);
});
test("复制公告不会沿用原 ID、版本、已发布状态或原投放时间", () => {
  const clone = editor(scheduled, true);
  assert.equal(clone.id, undefined);
  assert.equal(clone.version, undefined);
  assert.equal(clone.status, 0);
  assert.equal(clone.publishTime, "");
  assert.equal(clone.offlineTime, "");
  assert.equal(payload(clone).title, "维护");
  assert.equal(payload(clone).content, "报名截止安排");
  assert.equal(payload(clone).platformMask, 15);
  assert.equal(scheduled.version, 8);
});
test("公告清空排期发出明确标记，拒绝空正文、空渠道和冲突的展示时间", () => {
  const edit = editor(scheduled);
  assert.equal(noticeIssue(edit), "");
  assert.equal(payload(edit).clearOfflineTime, false);
  edit.offlineTime = edit.publishTime;
  assert.match(noticeIssue(edit), /下线/);
  edit.offlineTime = null;
  edit.publishTime = "";
  const saved = payload(edit);
  assert.equal(saved.clearOfflineTime, true);
  assert.equal(saved.clearPublishTime, true);
  assert.equal(saved.offlineTime, null);
  assert.equal(noticeIssue(edit), "");
  assert.match(noticeIssue({ ...edit, content: "   " }), /正文/);
  assert.match(noticeIssue({ ...edit, platformMask: [] }), /平台/);
});
test("历史对比只标识实际变更项，旧快照缺失不报错", () => {
  assert.deepEqual(fieldsChanged(null, scheduled), []);
  assert.deepEqual(
    fieldsChanged(scheduled, {
      ...scheduled,
      content: "新内容",
      version: 9,
      status: 2
    }),
    ["正文", "发布状态"]
  );
  assert.equal(stageLabel("scheduled"), "待生效");
  assert.equal(stageLabel("expired"), "已下线");
});
const { recordFilter, recordQuery, recordLabel } = load(
  "views/notice/sysNotice/utils/records.ts"
);
test("公告记录分类型提交条件，保留大 ID，日期清空后恢复全部", () => {
  const f = recordFilter(" 9007199254740993 ");
  Object.assign(f, {
    operator: " 李 ",
    userId: "37",
    action: "UPDATE",
    dates: ["2026-12-01", "2026-12-31"]
  });
  assert.deepEqual(recordQuery("operations", 2, f), {
    noticeId: "9007199254740993",
    operator: "李",
    current: 2,
    from: "2026-12-01",
    to: "2026-12-31",
    action: "UPDATE"
  });
  assert.deepEqual(recordQuery("readers", 1, f), {
    current: 1,
    noticeId: "9007199254740993",
    scope: "all",
    userId: "37"
  });
  f.dates = null;
  f.action = "PUSH_PARTIAL";
  assert.equal(recordQuery("signals", 1, f).from, undefined);
  assert.equal(recordQuery("signals", 1, f).operator, undefined);
});
test("已读明细必须明确指定公告，拒绝越界账号与非法 ID", () => {
  assert.throws(() => recordQuery("readers", 1, recordFilter()), /公告 ID/);
  assert.throws(
    () => recordQuery("operations", 1, recordFilter("12.3")),
    /有效/
  );
  assert.throws(
    () =>
      recordQuery("readers", 1, {
        ...recordFilter("1"),
        userId: "9223372036854775808"
      }),
    /账号 ID/
  );
});
test("自动发布、旧版直接发布、无人在线和失败记录独立展示", () => {
  assert.equal(recordLabel({ action: "AUTO_PUBLISH" }), "自动发布");
  assert.match(
    recordLabel({ action: "CREATE", after: { status: 1 } }),
    /历史记录/
  );
  assert.equal(recordLabel({ action: "CREATE", after: { status: 0 } }), "新增");
  assert.equal(recordLabel({ action: "PUSH_EMPTY" }), "无人在线");
  assert.equal(recordLabel({ action: "PUSH_FAILED" }), "推送失败");
});

const { businessTarget, sourceName } = load(
  "views/notice/sysNotice/utils/business.ts"
);
test("按来源筛选操作与推送，已读查询不附带来源", () => {
  const f = recordFilter("93");
  f.source = "TASK";
  for (const kind of ["operations", "signals"])
    assert.equal(recordQuery(kind, 1, f).source, "TASK");
  assert.equal(recordQuery("readers", 1, f).source, undefined);
  assert.equal(recordLabel({ action: "AUTO_REPEAT" }), "重复合并");
  assert.equal(sourceName("GENERATION"), "素材生成");
});
test("业务入口只接受支持的来源及合法编号", () => {
  assert.equal(
    businessTarget({ source: "TASK", reference: "20261228121212-1abc" }).query
      .executionId,
    "20261228121212-1abc"
  );
  assert.equal(
    businessTarget({ source: "MAIL", reference: "9007199254740993" }).query
      .taskId,
    "9007199254740993"
  );
  assert.equal(
    businessTarget({ source: "PACKAGE", reference: "20" }).query.packageId,
    "20"
  );
  for (const source of ["TASK", "PACKAGE", "GENERATION", "MAIL", "OTHER"]) {
    for (const reference of [
      undefined,
      "javascript:alert(1)",
      "//example.com",
      "0",
      "-1",
      "1.2"
    ])
      assert.equal(businessTarget({ source, reference }), null);
  }
});

const {
  alertMeta,
  handlingActions,
  operations: alertOperations
} = load("views/notice/sysNotice/utils/records.ts");
test("告警进度与可用操作一致，自动恢复不能手工触发", () => {
  assert.deepEqual(handlingActions("PENDING"), [
    "ALERT_START",
    "ALERT_RESOLVE",
    "ALERT_IGNORE"
  ]);
  assert.deepEqual(handlingActions("PROCESSING"), [
    "ALERT_RESOLVE",
    "ALERT_IGNORE"
  ]);
  for (const state of ["IGNORED", "RECOVERED", "RESOLVED"]) {
    assert.deepEqual(handlingActions(state), ["ALERT_REOPEN"]);
    assert.ok(alertMeta(state));
  }
  assert.equal(alertOperations.ALERT_RECOVER, "自动恢复");
  assert.deepEqual(handlingActions("invalid"), []);
});

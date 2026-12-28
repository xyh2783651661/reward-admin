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

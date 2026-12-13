/**
 * 管理端草稿比较逻辑的离线回归（node tools/check-rule-draft-diff.mjs）。
 *
 * 覆盖验收 P1「草稿丢改动」：以生效版为基线收集变更集后，
 * 二次编辑必须同时带上先前已保存的改动，服务端叠加任意基线都能重建同一候选。
 *
 * 用本机已安装的 esbuild 把 TS 模块打包到临时目录再 import，不引入新依赖。
 */
import { build } from "esbuild";
import { pathToFileURL } from "node:url";
import path from "node:path";
import os from "node:os";
import fs from "node:fs";
import assert from "node:assert/strict";

const root = path.resolve(import.meta.dirname, "..");
const outfile = path.join(
  os.tmpdir(),
  `ruleDraftDiff-${process.pid}-${Date.now()}.mjs`
);

await build({
  entryPoints: [
    path.join(root, "src/views/config/reward/utils/ruleDraftDiff.ts")
  ],
  outfile,
  bundle: true,
  format: "esm",
  platform: "node",
  target: "node20"
});

const {
  toEditable,
  buildCondition,
  diffAgainstEffective,
  effectiveSignatureMap,
  hasUnsavedEdits,
  pendingKeys
} = await import(pathToFileURL(outfile).href);

const failures = [];
let passed = 0;

function check(name, fn) {
  try {
    fn();
    passed++;
  } catch (error) {
    failures.push(`${name}: ${error.message}`);
  }
}

/** 服务端语义：变更集按规则键绝对赋值，叠加到基线之上。 */
function applyChanges(baseline, changes) {
  const map = new Map(baseline.map(rule => [rule.rewardKey, { ...rule }]));
  changes.forEach(change => {
    if (change.removed) {
      map.delete(change.rewardKey);
      return;
    }
    const existing = map.get(change.rewardKey);
    map.set(change.rewardKey, {
      rewardKey: change.rewardKey,
      rewardType: change.rewardType ?? existing?.rewardType ?? "EXTRA",
      rewardValue: change.rewardValue ?? existing?.rewardValue ?? 0,
      status: change.status ?? existing?.status ?? 1,
      description: change.description ?? existing?.description ?? "",
      condition: change.condition ?? existing?.condition ?? ""
    });
  });
  return [...map.values()].sort((a, b) =>
    a.rewardKey.localeCompare(b.rewardKey)
  );
}

function rule(key, value, extra = {}) {
  return {
    rewardKey: key,
    rewardType: "EXTRA",
    rewardValue: value,
    description: key,
    condition: null,
    status: 1,
    params: [],
    ...extra
  };
}

// ---- 1. 验收主场景：生效 [50,50]，草稿已存 [60,50]，再把第二项改成 70 ----
{
  const effective = [
    rule("BASE_REWARD_RANK", 50),
    rule("EXTRA_REWARD_CONTINUOUS", 50)
  ];
  const draft = [
    rule("BASE_REWARD_RANK", 60),
    rule("EXTRA_REWARD_CONTINUOUS", 50)
  ];
  const signatures = effectiveSignatureMap(effective);
  const editable = draft.map(toEditable);
  editable[1].rewardValue = 70;

  const changes = diffAgainstEffective(editable, signatures);
  check("二次编辑同时保留先前改动", () => {
    const byKey = Object.fromEntries(
      changes.map(item => [item.rewardKey, item.rewardValue])
    );
    assert.equal(byKey["BASE_REWARD_RANK"], 60, "前一次保存的 60 丢失");
    assert.equal(byKey["EXTRA_REWARD_CONTINUOUS"], 70);
    assert.equal(changes.length, 2);
  });
  check("服务端叠加后得到 [60,70]", () => {
    const merged = applyChanges(effective, changes);
    assert.deepEqual(
      merged.map(item => [item.rewardKey, item.rewardValue]),
      [
        ["BASE_REWARD_RANK", 60],
        ["EXTRA_REWARD_CONTINUOUS", 70]
      ]
    );
  });
  check("重开页面（草稿=60,50）只提交 60", () => {
    const reopened = draft.map(toEditable);
    const changes2 = diffAgainstEffective(reopened, signatures);
    assert.deepEqual(
      changes2.map(item => [item.rewardKey, item.rewardValue]),
      [["BASE_REWARD_RANK", 60]]
    );
  });
}

// ---- 2. 完全没有改动 => 空变更集 ----
{
  const effective = [rule("A", 10)];
  const signatures = effectiveSignatureMap(effective);
  check("无改动不产生变更集", () => {
    assert.equal(
      diffAgainstEffective([rule("A", 10)].map(toEditable), signatures).length,
      0
    );
    assert.equal(
      pendingKeys([rule("A", 10)].map(toEditable), signatures).size,
      0
    );
  });
}

// ---- 3. JSON 字段顺序不同不算改动 ----
{
  const effective = [
    rule("BASE_REWARD_RANK", 50, {
      condition: '{"fallbackTopN":10,"rankDiff":3}'
    })
  ];
  const signatures = effectiveSignatureMap(effective);
  const draft = [
    rule("BASE_REWARD_RANK", 50, {
      condition: '{"rankDiff":3,"fallbackTopN":10}'
    })
  ];
  check("条件字段顺序不影响是否有改动", () => {
    assert.equal(
      diffAgainstEffective(draft.map(toEditable), signatures).length,
      0
    );
  });
}

// ---- 4. 未填参数不写进条件（不把默认值固化成硬编码） ----
{
  const paramRule = rule("EXTRA_REWARD_PROGRESS_SMALL", 10, {
    condition: '{"rankDiff":3,"fallbackTopN":10}',
    params: [
      {
        name: "rankDiff",
        label: "排名进步幅度",
        type: "int",
        min: 0,
        max: 200,
        hint: "",
        value: null
      },
      {
        name: "fallbackTopN",
        label: "前 N 名",
        type: "int",
        min: 1,
        max: 100,
        hint: "",
        value: null
      }
    ]
  });
  const editable = toEditable(paramRule);
  check("清空参数后条件里不出现该字段", () => {
    editable.params[0].value = null;
    editable.params[1].value = 10;
    const condition = buildCondition(editable);
    assert.equal(condition.includes("rankDiff"), false, "未填参数不应写入");
    assert.equal(condition, '{"fallbackTopN":10}');
  });
}

// ---- 5. 生效版没有的规则（新增行）应进入变更集 ----
{
  const effective = [rule("A", 10)];
  const signatures = effectiveSignatureMap(effective);
  const editable = [rule("A", 10), rule("NEW_RULE_KEY", 5)].map(toEditable);
  check("新增行被识别为改动", () => {
    const changes = diffAgainstEffective(editable, signatures);
    assert.deepEqual(
      changes.map(item => item.rewardKey),
      ["NEW_RULE_KEY"]
    );
  });
}

// ---- 6. 启停改动也要提交（旧页只改状态就丢值的那类问题） ----
{
  const effective = [rule("A", 50)];
  const signatures = effectiveSignatureMap(effective);
  const editable = [rule("A", 50)].map(toEditable);
  editable[0].status = 0;
  check("仅启停变化也进入变更集", () => {
    const changes = diffAgainstEffective(editable, signatures);
    assert.equal(changes.length, 1);
    assert.equal(changes[0].status, 0);
    assert.equal(changes[0].rewardValue, 50, "只改状态时不应丢金额");
  });
}

// ---- 7. 「待发布」与「未保存」必须分开判断（否则发布会永久不可用） ----
{
  const effective = [rule("A", 50)];
  const effectiveSignatures = effectiveSignatureMap(effective);
  const savedDraft = [rule("A", 60)].map(toEditable);
  const savedSignatures = Object.fromEntries(
    savedDraft.map(item => [
      item.rewardKey,
      JSON.stringify({
        value: item.rewardValue,
        status: item.status,
        description: item.description,
        condition: ""
      })
    ])
  );
  check("已保存的草稿：有差异但无未保存编辑", () => {
    assert.equal(
      diffAgainstEffective(savedDraft, effectiveSignatures).length,
      1
    );
    assert.equal(hasUnsavedEdits(savedDraft, savedSignatures), false);
  });
  check("保存后再编辑：出现未保存标记", () => {
    const edited = [rule("A", 70)].map(toEditable);
    assert.equal(hasUnsavedEdits(edited, savedSignatures), true);
  });
}

// ---- 8. 试算签发凭据后，管理端不应再保存同一草稿（否则修订号被顶掉导致发布失败） ----
{
  const savedDraft = [rule("A", 60)].map(toEditable);
  const savedSignatures = Object.fromEntries(
    savedDraft.map(item => [
      item.rewardKey,
      JSON.stringify({
        value: item.rewardValue,
        status: item.status,
        description: item.description,
        condition: ""
      })
    ])
  );
  check("试算后内容未变：不会触发再次保存", () => {
    assert.equal(hasUnsavedEdits(savedDraft, savedSignatures), false);
  });
}

fs.rmSync(outfile, { force: true });

if (failures.length) {
  console.error(`管理端草稿逻辑回归：${failed()} 项失败`);
  failures.forEach(item => console.error(`  ✗ ${item}`));
  process.exit(1);
}
console.log(`管理端草稿逻辑回归通过：${passed} 项`);

function failed() {
  return failures.length;
}

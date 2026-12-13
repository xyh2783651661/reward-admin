/**
 * 管理端 useRuleVersion 全流程离线回归（node tools/check-rule-version-flow.mjs）。
 *
 * 为什么要有这一层：只测纯比较函数无法发现「保存/重开/试算/发布」编排上的错误
 * （例如把「与生效版的差异」当成「未保存编辑」，导致试算前重复保存、修订号被顶掉、
 * 发布按钮永久禁用）。这里用 esbuild 把真实的组合函数打进来，只替换网络与提示层，
 * 服务端语义（含草稿叠加、CAS、一次性试算凭据）在内存里按后端实现对齐。
 *
 * 覆盖验收复测的三条：
 *   ① 改 60 保存 → 重开 → 试算不再升 revision → 可发布；再编辑 → 试算失效
 *   ② 恢复成生效值必须显式提交（得到 [50,70] 而不是 [60,70]）
 *   ③ 空样本试算不签发凭据时，UI 提示且不发起发布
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
  `ruleVersionFlow-${process.pid}-${Date.now()}.mjs`
);

const apiStub = `
const s = () => globalThis.__rewardServer;
const err = (code, msg) => { const e = new Error(msg); e.code = code; return e; };
const key = r => r.rewardKey;
const digest = rules => JSON.stringify(
  [...rules].sort((a, b) => key(a).localeCompare(key(b))).map(r => ({
    k: key(r), v: r.rewardValue, s: r.status, c: (r.condition ?? "").trim()
  }))
);
const sameAs = (rules, active) => digest(rules) === digest(active);

function applyChanges(baseline, changes) {
  const map = new Map(baseline.map(r => [key(r), { ...r }]));
  (changes || []).forEach(c => {
    if (c.removed) { map.delete(c.rewardKey); return; }
    const old = map.get(c.rewardKey);
    map.set(c.rewardKey, {
      rewardKey: c.rewardKey,
      rewardType: c.rewardType ?? old?.rewardType ?? "EXTRA",
      rewardValue: c.rewardValue ?? old?.rewardValue ?? 0,
      status: c.status ?? old?.status ?? 1,
      description: c.description ?? old?.description ?? "",
      condition: c.condition ?? old?.condition ?? "",
      params: old?.params ?? []
    });
  });
  return [...map.values()].sort((a, b) => key(a).localeCompare(key(b)));
}

function view() {
  const server = s();
  const active = server.active;
  const draft = server.draft && server.draft.baseVersionNo === active.versionNo ? server.draft : null;
  const rules = draft ? draft.rules : active.rules;
  return {
    versionNo: active.versionNo,
    baseVersionNo: active.versionNo,
    revision: draft ? draft.revision : 0,
    rules,
    effectiveRules: active.rules,
    effectiveVersionNo: active.versionNo,
    rulesDigest: digest(rules),
    hasChanges: digest(rules) !== digest(active.rules),
    pendingDiff: [],
    diff: [],
    updatedTime: null,
    note: draft ? draft.note : ""
  };
}

export const getRewardRuleDraft = async () => ({ code: 200, data: view() });
export const getRewardRuleVersions = async () => ({ code: 200, data: [] });
export const getRewardRuleVersion = async versionNo => ({ code: 200, data: { versionNo } });

export const saveRewardRuleDraft = async req => {
  const server = s();
  server.saveCalls.push(req);
  const active = server.active;
  if (req.baseVersionNo == null && active.versionNo != null) throw err(400, "缺少基准版本号");
  if (req.revision == null) throw err(400, "缺少草稿修订号");
  if (req.baseVersionNo != null && req.baseVersionNo !== active.versionNo) {
    throw err(409, "生效版本已变为 V" + active.versionNo);
  }
  let current = server.draft;
  if (current && current.baseVersionNo !== active.versionNo) { current = null; server.draft = null; }
  const currentRevision = current ? current.revision : 0;
  if (req.revision !== currentRevision) throw err(409, "草稿已被他人修改（当前修订 #" + currentRevision + "）");
  const baseline = current ? current.rules : active.rules;
  const candidate = applyChanges(baseline, req.changes || []);
  const d = digest(candidate);
  if (current && d === current.digest) return { code: 200, data: view() };
  if (sameAs(candidate, active.rules)) { server.draft = null; return { code: 200, data: view() }; }
  server.draft = { baseVersionNo: active.versionNo, revision: currentRevision + 1, rules: candidate, digest: d, note: req.note };
  return { code: 200, data: view() };
};

export const discardRewardRuleDraft = async () => { s().draft = null; return { code: 200, data: view() }; };

export const simulateRewardRules = async req => {
  const server = s();
  server.simCalls.push(req);
  const active = server.active;
  if (req.baseVersionNo != null && req.baseVersionNo !== active.versionNo) throw err(409, "基准版本已变化");
  const current = server.draft;
  // 半年试算从生效版本重建候选，只有保存时才叠加到已有草稿。
  const candidate = applyChanges(active.rules, req.changes || []);
  const d = digest(candidate);
  if ((req.changes || []).length && (!current || d !== current.digest)) {
    throw err(400, "候选与已保存的草稿不一致，请先保存草稿再试算");
  }
  const identical = sameAs(candidate, active.rules);
  const draftRevision = current ? current.revision : 0;
  if (server.examCount === 0) {
    return { code: 200, data: {
      baseVersionNo: active.versionNo, candidateDigest: d, simulationToken: null, draftRevision,
      expiresAt: null, candidateSummary: "暂无可比样本", identicalRules: identical,
      from: "2026-06-13", to: "2026-12-13", examCount: 0, userCount: 0,
      totalCurrent: 0, totalCandidate: 0, delta: 0,
      avgCurrent: 0, avgCandidate: 0, medianCurrent: 0, medianCandidate: 0,
      p90Current: 0, p90Candidate: 0, zeroCountCurrent: 0, zeroCountCandidate: 0,
      increased: 0, unchanged: 0, decreased: 0, historicalActual: 0, historicalActualCount: 0,
      monthly: [], rules: [], notes: ["暂无可比样本"], generatedAt: "2026-12-13T15:00:00"
    }};
  }
  const token = "t" + (++server.tokenSeq);
  server.tokens.set(token, { digest: d, baseVersionNo: active.versionNo, draftRevision, consumed: false });
  return { code: 200, data: {
    baseVersionNo: active.versionNo, candidateDigest: d, simulationToken: token, draftRevision,
    expiresAt: "2026-12-13T15:30:00", candidateSummary: "金额 1 项", identicalRules: identical,
    from: "2026-06-13", to: "2026-12-13", examCount: 2, userCount: 1,
    totalCurrent: 100, totalCandidate: 140, delta: 40,
    avgCurrent: 50, avgCandidate: 70, medianCurrent: 50, medianCandidate: 70,
    p90Current: 50, p90Candidate: 70, zeroCountCurrent: 0, zeroCountCandidate: 0,
    increased: 2, unchanged: 0, decreased: 0, historicalActual: 0, historicalActualCount: 0,
    monthly: [], rules: [], notes: [], generatedAt: "2026-12-13T15:00:00"
  }};
};

export const publishRewardRules = async req => {
  const server = s();
  server.publishCalls.push(req);
  const credential = server.tokens.get(req.simulationToken);
  if (!credential || credential.consumed) throw err(409, "试算凭据不存在或已失效");
  if (credential.baseVersionNo !== server.active.versionNo) throw err(409, "基准版本已变化");
  if (!server.draft) throw err(400, "没有待发布的草稿");
  if (credential.digest !== req.candidateDigest) throw err(409, "候选摘要与试算凭据不一致");
  if (credential.draftRevision !== server.draft.revision) throw err(409, "草稿修订号已变化");
  credential.consumed = true;
  const identical = credential.digest === digest(server.active.rules);
  if (!identical) {
    server.active = { versionNo: server.active.versionNo + 1, rules: server.draft.rules };
  }
  server.draft = null;
  return { code: 200, data: { versionNo: server.active.versionNo, changeSummary: identical ? "无变更" : "金额 1 项" } };
};
`;

const messageStub = `
export const message = (text, options) => {
  (globalThis.__rewardMessages = globalThis.__rewardMessages || []).push({ text, type: options?.type });
};
`;

const errorStub = `
export const getErrorMessage = (error, fallback) => (error && error.message) || fallback || "操作失败";
`;

const elementStub = `
export const ElMessageBox = { confirm: async () => "confirm" };
export const ElTag = {};
export default {};
`;

await build({
  entryPoints: [
    path.join(root, "src/views/config/reward/utils/useRuleVersion.ts")
  ],
  outfile,
  bundle: true,
  format: "esm",
  platform: "node",
  target: "node20",
  plugins: [
    {
      name: "stub-host-modules",
      setup(buildApi) {
        const stubs = {
          "@/api/reward": apiStub,
          "@/utils/message": messageStub,
          "@/utils/error": errorStub,
          "element-plus": elementStub
        };
        buildApi.onResolve({ filter: /.*/ }, args => {
          if (stubs[args.path]) {
            return { path: args.path, namespace: "stub" };
          }
          return null;
        });
        buildApi.onLoad({ filter: /.*/, namespace: "stub" }, args => ({
          contents: stubs[args.path],
          loader: "js",
          resolveDir: root
        }));
      }
    }
  ]
});

const { useRuleVersion } = await import(pathToFileURL(outfile).href);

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
async function _checkAsync(name, fn) {
  try {
    await fn();
    passed++;
  } catch (error) {
    failures.push(`${name}: ${error.message}`);
  }
}

function ruleA(value) {
  return {
    rewardKey: "BASE_REWARD_RANK",
    rewardType: "BASE",
    rewardValue: value,
    description: "排名上榜",
    // 刻意用「数字字符串」模拟历史脏格式：打开时不能被判成有改动
    condition: '{"fallbackTopN":"10"}',
    status: 1,
    params: [
      {
        name: "fallbackTopN",
        label: "前 N 名",
        type: "int",
        min: 1,
        max: 100,
        hint: "",
        value: 10
      }
    ]
  };
}
function ruleB(value) {
  return {
    rewardKey: "EXTRA_REWARD_CONTINUOUS",
    rewardType: "EXTRA",
    rewardValue: value,
    description: "全勤学霸",
    condition: null,
    status: 1,
    params: []
  };
}

function resetServer(options = {}) {
  globalThis.__rewardServer = {
    active: { versionNo: 2, rules: [ruleA(50), ruleB(50)] },
    draft: null,
    tokens: new Map(),
    tokenSeq: 0,
    examCount: options.examCount ?? 2,
    saveCalls: [],
    simCalls: [],
    publishCalls: []
  };
  globalThis.__rewardMessages = [];
}
const server = () => globalThis.__rewardServer;
const messages = () => globalThis.__rewardMessages || [];
const findRule = (rules, key) => rules.find(r => r.rewardKey === key);
const values = rules => [
  findRule(rules, "BASE_REWARD_RANK").rewardValue,
  findRule(rules, "EXTRA_REWARD_CONTINUOUS").rewardValue
];

// ---------------------------------------------------------------- ① 主流程
resetServer();
const flow = useRuleVersion();
await flow.open();
check("打开后无改动、无待发布差异", () => {
  assert.equal(flow.dirty.value, false, "打开即 dirty");
  assert.equal(flow.hasChanges.value, false);
  assert.equal(flow.canPublish.value, false);
});

flow.rules.value[0].rewardValue = 60;
flow.onRuleChange();
check("改 60 后 dirty", () => assert.equal(flow.dirty.value, true));

await flow.saveDraft();
check("保存后 revision=1 且不再 dirty", () => {
  assert.equal(server().draft.revision, 1);
  assert.equal(flow.draftRevision.value, 1);
  assert.equal(flow.dirty.value, false, "保存后仍 dirty");
  assert.equal(flow.hasChanges.value, true, "应仍有待发布差异");
});

await flow.open(); // 重开面板
check("重开后仍不 dirty（关键：不能因格式差异误判）", () => {
  assert.equal(flow.draftRevision.value, 1);
  assert.equal(flow.dirty.value, false, "重开后 dirty=true");
  assert.equal(flow.hasChanges.value, true);
});

const saveBefore = server().saveCalls.length;
await flow.runSimulation();
check("重开后试算不再保存（revision 不被顶掉）", () => {
  assert.equal(server().saveCalls.length, saveBefore, "试算前又保存了一次");
  assert.equal(server().draft.revision, 1, "revision 被递增");
  assert.equal(flow.simulation.value.simulationToken, "t1");
});
check("试算后可发布", () =>
  assert.equal(flow.canPublish.value, true, "canPublish=false")
);

await flow.publish();
check("发布成功：V3 且金额生效", () => {
  assert.equal(server().active.versionNo, 3);
  assert.deepEqual(values(server().active.rules), [60, 50]);
});

// 再编辑 → 需要重新试算 → 可再次发布
flow.rules.value[1].rewardValue = 70;
flow.onRuleChange();
check("发布后再编辑：不可直接发布", () => {
  assert.equal(flow.canPublish.value, false, "无试算凭据却允许发布");
});
await flow.runSimulation();
check("重新试算后可再次发布", () => assert.equal(flow.canPublish.value, true));
await flow.publish();
check("第二次发布成功：V4 [60,70]", () => {
  assert.equal(server().active.versionNo, 4);
  assert.deepEqual(values(server().active.rules), [60, 70]);
});

// 试算后再编辑：旧试算必须失效
resetServer();
const stale = useRuleVersion();
await stale.open();
stale.rules.value[0].rewardValue = 60;
stale.onRuleChange();
await stale.saveDraft();
await stale.runSimulation();
stale.rules.value[0].rewardValue = 65;
stale.onRuleChange();
check("试算后再编辑：结果失效且不可发布", () => {
  assert.equal(stale.staleSimulation.value, true, "旧试算未失效");
  assert.equal(stale.canPublish.value, false, "失效后仍允许发布");
});
await stale.runSimulation();
await stale.publish();
check("重算后可发布：生效 [65,50]", () =>
  assert.deepEqual(values(server().active.rules), [65, 50])
);

// ------------------------------------------------- ② 恢复成生效值必须显式提交
resetServer();
const revert = useRuleVersion();
await revert.open();
revert.rules.value[0].rewardValue = 60;
revert.onRuleChange();
await revert.saveDraft();
revert.rules.value[1].rewardValue = 70;
revert.onRuleChange();
revert.rules.value[0].rewardValue = 50; // 改回生效值
revert.onRuleChange();
await revert.saveDraft();
check("恢复 50 + 第二项 70：草稿为 [50,70]", () => {
  assert.deepEqual(
    values(server().draft.rules),
    [50, 70],
    "恢复行被遗漏，草稿仍是 [60,70]"
  );
});
await revert.runSimulation();
check("恢复后可发布且候选为 [50,70]", () =>
  assert.equal(revert.canPublish.value, true)
);
await revert.publish();
check("发布后生效 [50,70]", () =>
  assert.deepEqual(values(server().active.rules), [50, 70])
);

// ------------------------------------------------- ③ 空样本：不发凭据 + 明确提示
resetServer({ examCount: 0 });
const empty = useRuleVersion();
await empty.open();
empty.rules.value[0].rewardValue = 60;
empty.onRuleChange();
await empty.saveDraft();
await empty.runSimulation();
check("空样本：examCount=0 且无凭据", () => {
  assert.equal(empty.simulation.value.examCount, 0);
  assert.equal(empty.simulation.value.simulationToken, null);
  assert.equal(empty.canPublish.value, false, "空样本不应允许发布");
});
check("空样本：提示未签发凭据", () => {
  assert.ok(
    messages().some(m => String(m.text).includes("没有可比考试")),
    "缺少空样本提示"
  );
});
await empty.publish();
check("空样本：publish 不发起请求", () => {
  assert.equal(server().publishCalls.length, 0, "空样本仍在调用发布接口");
  assert.ok(
    messages().some(m => String(m.text).includes("没有可比样本")),
    "缺少拒绝发布提示"
  );
});

// 原配置页移除一条规则后，重开面板应能试算并发布仅含删除的草稿。
resetServer();
const removed = useRuleVersion();
await removed.open();
removed.rules.value.pop();
removed.onRuleChange();
check("移除一条规则应有未保存编辑", () => {
  assert.equal(removed.dirty.value, true);
});
await removed.saveDraft();
await removed.open();
check("重开仅含删除的草稿应保留待发布差异", () => {
  assert.equal(removed.dirty.value, false);
  assert.equal(removed.hasChanges.value, true);
});
await removed.runSimulation();
check("试算应从生效版移除缺少的规则", () => {
  assert.deepEqual(server().simCalls.at(-1).changes, [
    { rewardKey: "EXTRA_REWARD_CONTINUOUS", removed: true }
  ]);
  assert.equal(removed.canPublish.value, true);
});
await removed.publish();
check("发布后只保留未移除的规则", () => {
  assert.deepEqual(
    server().active.rules.map(r => r.rewardKey),
    ["BASE_REWARD_RANK"]
  );
});

fs.rmSync(outfile, { force: true });

if (failures.length) {
  console.error(`管理端全流程回归：${failures.length} 项失败`);
  failures.forEach(item => console.error(`  ✗ ${item}`));
  process.exit(1);
}
console.log(`管理端全流程回归通过：${passed} 项`);

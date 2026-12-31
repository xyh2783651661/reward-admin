// node --test tools/check-workbench.mjs
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { test } from "node:test";
import ts from "typescript";
import * as vue from "vue";

function load(path, modules = {}, globals = {}) {
  const source = readFileSync(
    new URL("../src/" + path, import.meta.url),
    "utf8"
  );
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS
    }
  });
  const exports = {};
  new Function("exports", "require", ...Object.keys(globals), outputText)(
    exports,
    id => modules[id],
    ...Object.values(globals)
  );
  return exports;
}

test("数据缺失、加载中、故障和无执行样本均不能显示全部正常", () => {
  const { healthSummary } = load("views/welcome/overview.ts");
  const light = status => ({ status });
  const healthy = [light("up")];
  assert.equal(healthSummary(healthy, false, "").status, "up");
  assert.equal(healthSummary(healthy, true, "").status, "unknown");
  assert.equal(healthSummary(healthy, false, "网络错误").status, "unknown");
  assert.equal(healthSummary([], false, "").status, "unknown");
  for (const status of ["idle", "unknown", "warn", "down"]) {
    assert.equal(
      healthSummary([...healthy, light(status)], false, "").status,
      status
    );
  }
  assert.equal(
    healthSummary([light("warn"), light("down")], false, "").status,
    "down"
  );
});

test("业务失败不覆盖页面，合法的零计数和已读空响应通过校验", () => {
  const { resultData } = load("utils/error.ts");
  assert.equal(resultData({ code: 200, data: 0 }), 0);
  assert.equal(resultData({ code: 200, success: true, data: null }), null);
  for (const res of [
    null,
    {},
    { code: 200, success: false },
    { code: 500, success: true }
  ]) {
    assert.throws(() => resultData(res));
  }
});

test("收藏按当前菜单过滤，保留顺序，菜单搜索与工作台即时同步", () => {
  const store = new Map();
  const utils = {
    storageLocal: () => ({
      getItem: k => store.get(k),
      setItem: (k, v) => store.set(k, v)
    })
  };
  const { menuPages, readMenuList, saveMenuList, COLLECT_KEY } = load(
    "layout/components/lay-search/menuEntries.ts",
    { vue, "@pureadmin/utils": utils }
  );
  const page = path => ({ path, meta: { title: path } });
  const pages = menuPages([
    {
      path: "/root",
      children: [
        page("/log"),
        page("/ai"),
        page("//external"),
        page("/user/:id"),
        { ...page("/hidden"), meta: { title: "hidden", showLink: false } }
      ]
    }
  ]);
  assert.deepEqual([...pages.keys()], ["/log", "/ai"]);
  store.set(COLLECT_KEY, [page("/old"), page("/ai"), page("/ai")]);
  const pinned = vue.computed(() => readMenuList(COLLECT_KEY, pages));
  assert.deepEqual(
    pinned.value.map(i => i.path),
    ["/ai"]
  );
  saveMenuList(COLLECT_KEY, [pages.get("/log"), pages.get("/ai")]);
  assert.deepEqual(
    pinned.value.map(i => i.path),
    ["/log", "/ai"]
  );
});

function socketHarness() {
  const timeouts = new Set();
  const connections = [];
  const statuses = [];
  class FakeSocket {
    constructor() {
      connections.push(this);
    }
    close() {
      this.closed = true;
    }
    send() {}
  }
  const { NoticeSocket } = load(
    "utils/noticeSocket.ts",
    {},
    {
      WebSocket: FakeSocket,
      location: { protocol: "https:", host: "localhost" },
      setTimeout: fn => {
        timeouts.add(fn);
        return fn;
      },
      clearTimeout: fn => timeouts.delete(fn),
      setInterval: () => 1,
      clearInterval: () => {}
    }
  );
  const socket = new NoticeSocket({
    getToken: () => "fixture",
    onMessage: () => {},
    onStatus: s => statuses.push(s)
  });
  return { socket, timeouts, connections, statuses };
}

test("等待 WebSocket 鉴权时离开页面会清理超时任务，防止登出后重连", () => {
  const { socket, timeouts, connections } = socketHarness();
  socket.connect();
  assert.equal(timeouts.size, 1);
  socket.disconnect();
  assert.equal(timeouts.size, 0);
  assert.equal(connections[0].closed, true);
});

test("鉴权超时进入断开状态，且只安排一次重连", () => {
  const { socket, timeouts, connections, statuses } = socketHarness();
  socket.connect();
  [...timeouts][0]();
  assert.equal(statuses.at(-1), "closed");
  assert.equal(timeouts.size, 1);
  [...timeouts][0]();
  assert.equal(connections.length, 2);
  connections[1].onmessage({ data: JSON.stringify({ type: "AUTH_OK" }) });
  assert.equal(timeouts.size, 0);
  assert.equal(socket.currentStatus, "open");
  socket.disconnect();
});

test("待办筛选保留状态、级别和时间，重置还原未结束告警", () => {
  const { queueFilter, queueQuery } = load("views/welcome/followUp.ts");
  const q = queueFilter("OVERDUE");
  Object.assign(q, {
    keyword: "  重试  ",
    source: "MAIL",
    alertLevel: "URGENT",
    alertDays: 7
  });
  assert.deepEqual(queueQuery(q, 2), {
    current: 2,
    size: 10,
    keyword: "重试",
    source: "MAIL",
    alertLevel: "URGENT",
    alertDays: 7,
    alertState: "OVERDUE"
  });
  assert.deepEqual(JSON.parse(JSON.stringify(queueQuery(queueFilter(), 1))), {
    current: 1,
    size: 10,
    alertState: "OPEN"
  });
});
test("没有样本不显示零耗时，超过一天保留小时", () => {
  const { elapsed } = load("views/welcome/followUp.ts");
  assert.equal(elapsed(null), "—");
  assert.equal(elapsed(0), "不足 1 分钟");
  assert.equal(elapsed(4 * 3600 + 138), "4 小时 2 分");
  assert.equal(elapsed(26 * 3600), "1 天 2 小时");
});
test("AI 告警仅携带有效供应商标识", () => {
  const { businessTarget } = load("views/notice/sysNotice/utils/business.ts");
  assert.deepEqual(
    businessTarget({ source: "AI", reference: "DEEP_SEEK" }).query,
    { alertProvider: "DEEP_SEEK" }
  );
  assert.deepEqual(
    businessTarget({ source: "AI", reference: "abc?user=1" }).query,
    {}
  );
});

test("敏感配置在核对时不会回显新旧值，保留原值时不能变更用途", () => {
  const { configChanges } = load("views/config/system-config/utils/review.ts");
  const item = {
    configKey: "it.demo",
    valueType: "string",
    configGroup: "demo",
    description: "before",
    configValue: "",
    sensitive: 1,
    status: 1
  };
  const keep = { ...item, configValue: undefined };
  assert.deepEqual(configChanges(item, keep), []);
  for (const patch of [
    { sensitive: 0 },
    { valueType: "json" },
    { configKey: "other" }
  ])
    assert.throws(() => configChanges(item, { ...keep, ...patch }), /填写新值/);
  const replace = { ...keep, configValue: "new-secret" };
  for (const sensitive of [0, 1]) {
    const diff = configChanges(
      { ...item, configValue: "old-secret" },
      { ...replace, sensitive }
    );
    assert.ok(diff.length);
    assert.doesNotMatch(JSON.stringify(diff), /secret/);
  }
  assert.doesNotMatch(configChanges(undefined, replace).join(""), /secret/);
  assert.deepEqual(configChanges(item, { ...keep, description: "after" }), [
    "说明  before → after"
  ]);
});

test("授权预览按完整路径展示差异并保留已失效菜单编号", () => {
  const { menuChanges } = load("views/permission/role/utils/review.ts");
  const tree = [
    {
      id: 1,
      menuName: "内容",
      children: [{ id: 2, menuName: "发布", perms: "content:publish" }]
    }
  ];
  assert.deepEqual(menuChanges(tree, [1, 8], [2, 1, 2]), {
    added: ["内容 / 发布 · content:publish"],
    removed: ["菜单 #8"]
  });
  assert.deepEqual(menuChanges(tree, [2, 1], [1, 2]), {
    added: [],
    removed: []
  });
  assert.deepEqual(menuChanges(tree, [1], []).removed, ["内容"]);
});

test("邮件诊断区分退信、未知和可操作的终态", () => {
  const { deliveryAdvice, invalidLabel, canProcess } = load(
    "views/config/mail-task/utils/delivery.ts"
  );
  assert.match(deliveryAdvice("SMTP_550"), /拒收/);
  assert.match(deliveryAdvice("SMTP_AUTH_FAILED"), /授权码/);
  assert.match(deliveryAdvice("SEND_STATUS_WRITEBACK_FAILED"), /可能已经投递/);
  assert.equal(invalidLabel("DUPLICATE_EMAIL"), "重复邮箱");
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6].filter(canProcess), [3, 4, 6]);
});
test("发送核对使用服务端收件快照，取消或过期不报成功", async () => {
  let confirm = false,
    success = 0,
    submitted = [];
  const { confirmAndSend } = load("views/config/mail-task/utils/send.ts", {
    vue: vue,
    "element-plus": {
      ElMessageBox: {
        confirm: () => (confirm ? Promise.resolve() : Promise.reject("cancel"))
      }
    },
    "@/utils/message": {
      message: (_text, opt) => {
        if (opt.type === "success") success++;
      }
    },
    "@/utils/error": load("utils/error.ts"),
    "@/api/mail": {
      checkMailSendTask: async () => ({
        code: 200,
        data: { snapshot: "s11", total: 2, valid: 1 }
      }),
      sendMailSendTask: async (...args) => {
        submitted.push(args);
        return { code: 409, msg: "草稿已修改" };
      }
    }
  });
  assert.equal(await confirmAndSend(1), false);
  assert.equal(submitted.length, 0);
  confirm = true;
  await assert.rejects(confirmAndSend(1), /草稿已修改/);
  assert.deepEqual(submitted, [[1, "s11"]]);
  assert.equal(success, 0);
});

test("晨报按来源检索保留原序号，仅允许无凭据的 HTTP 链接", () => {
  const { sourceUrl, briefRows } = load(
    "views/monitor/content-fetch-record/review.ts"
  );
  for (const value of [
    "javascript:alert(1)",
    "data:text/html,x",
    "//example.org",
    "https://name:pwd@example.org",
    ""
  ])
    assert.equal(sourceUrl(value), "");
  assert.equal(sourceUrl("https://example.org"), "https://example.org/");
  const items = [
    { title: "第一条" },
    {
      title: "第二条",
      events: [{ sources: [{ source: "GitHub", url: "javascript:alert(1)" }] }]
    }
  ];
  const result = briefRows({ items }, " github ");
  assert.deepEqual(
    result.map(r => r.index),
    [2]
  );
  assert.equal(result[0].events[0].sources[0].href, "");
  assert.equal(briefRows(undefined).length, 0);
});
test("视觉覆盖率区分待生成与全部，空图库不显示零覆盖", () => {
  const { visionCoverage, visionFilter } = load(
    "views/daily-image/manage/vision.ts"
  );
  assert.equal(visionCoverage({ total: 0, done: 0 }), "—");
  assert.equal(visionCoverage({ total: 3, done: 2 }), "66.7%");
  assert.equal(visionFilter("0"), 0);
  assert.equal(visionFilter("2"), 2);
  for (const key of ["", null, ["2"], "3"])
    assert.equal(visionFilter(key), undefined);
});
test("计价明细按供应商与模型定位失败记录，币种和缺价独立筛选", () => {
  const { filterCosts, modelQuery, currencyPrefix } = load(
    "views/analytics/ai/cost.ts"
  );
  const rows = [
    {
      provider: "Foo",
      model: "V1",
      failedCalls: 2,
      currency: "CNY",
      priced: true
    },
    {
      provider: "Bar",
      model: "V1",
      failedCalls: 0,
      currency: "USD",
      priced: true
    },
    { model: "V2", failedCalls: 1, priced: false }
  ];
  assert.deepEqual(filterCosts(rows, "v1", "failed", ""), [rows[0]]);
  assert.deepEqual(filterCosts(rows, "bar", "all", "USD"), [rows[1]]);
  assert.deepEqual(filterCosts(rows, "", "unpriced", ""), [rows[2]]);
  assert.deepEqual(modelQuery(rows[0], true), {
    model: "Foo",
    billingModel: "V1",
    status: "FAIL"
  });
  assert.deepEqual(modelQuery(rows[1]), { model: "Bar", billingModel: "V1" });
  assert.equal(currencyPrefix("EUR"), "EUR ");
});

test("下载中心仅保留安全摘要，区分准备、交接、失败与取消", () => {
  const h = load("utils/downloadHistory.ts", { vue });
  let aborted = 0;
  const slow = h.beginTransfer(
    "/api/publish-packages/69/download",
    () => aborted++
  );
  slow.update(10, "10 B");
  assert.equal(h.activeTransfers.value, 1);
  assert.equal(h.transfers.value[0].packageId, 69);
  h.clearTransfers();
  assert.equal(h.transfers.value.length, 1);
  const file = { size: 1024, url: "/api/downloads/secret" };
  const ready = h.beginTransfer("/api/export?identity=private", () => {});
  ready.prepared(file);
  assert.equal(h.transfers.value[0].phase, "ready");
  h.recordSave(file, true);
  assert.equal(h.transfers.value[0].phase, "browser");
  assert.doesNotMatch(JSON.stringify(h.transfers.value), /secret|private/);
  slow.cancel();
  slow.failed("网络异常");
  assert.equal(aborted, 1);
  assert.equal(h.transfers.value[1].phase, "cancelled");
  assert.equal(h.activeTransfers.value, 0);
  const error = { size: 0 };
  h.beginTransfer("/api/export", () => {}).prepared(error);
  h.recordSave(error, false);
  assert.equal(h.transfers.value[0].phase, "failed");
});
test("清理保持进行中的下载，注销终止请求且迟到的响应不会重建记录", () => {
  const h = load("utils/downloadHistory.ts", { vue });
  let stopped = false;
  const first = h.beginTransfer("/api/export", () => (stopped = true));
  for (let i = 0; i < 35; i++)
    h.beginTransfer("/api/export", () => {}).failed("失败");
  assert.equal(h.transfers.value.length, 31);
  h.clearTransfers();
  assert.equal(h.activeTransfers.value, 1);
  h.resetTransfers();
  assert(stopped);
  first.prepared({ size: 3 });
  assert.deepEqual(h.transfers.value, []);
});

test("任务成功率排除未执行记录，超时与普通失败分开下钻", () => {
  const { taskTotals, statusCounts, issueStatus, completedRate } = load(
    "views/analytics/task/outcomes.ts"
  );
  const stats = {
    totalTasks: 20,
    successCount: 6,
    partialCount: 2,
    failCount: 2,
    timeoutCount: 1,
    lockedCount: 10
  };
  assert.deepEqual(taskTotals(stats), { count: 10, rate: 60 });
  assert.equal(completedRate({ success: 0, fail: 0, partial: 0 }), null);
  assert.equal(completedRate({ success: 3, total: 5 }), null);
  const counts = Object.fromEntries(
    statusCounts(stats).map(item => [item.status, item.count])
  );
  assert.equal(counts.TIMEOUT, 1);
  assert.equal(counts.FAILED, 1);
  assert.equal(
    Object.values(counts).reduce((total, n) => total + n, 0),
    20
  );
  assert.equal(
    issueStatus({ fail: 1, partial: 2, timeout: 0 }),
    "PARTIAL_SUCCESS"
  );
  assert.equal(issueStatus({ fail: 2, partial: 0, timeout: 2 }), "TIMEOUT");
});
test("历史成功记录也能呈现归档缺口，未知不计为零", () => {
  const { archiveGap, businessIssues } = load(
    "views/analytics/task/outcomes.ts"
  );
  const row = { targetCount: 10, downloadedCount: 10, status: "SUCCESS" };
  assert.equal(archiveGap(row), null);
  assert.equal(archiveGap({ ...row, archivedCount: 0 }), 10);
  assert.equal(archiveGap({ ...row, archivedCount: 6 }), 4);
  assert.equal(archiveGap({ ...row, archivedCount: 10 }), 0);
  assert.equal(
    businessIssues({
      failedCount: 3,
      totalCount: 8,
      skippedCount: 2,
      pushFailedCount: 1,
      failedStepCount: 0
    }),
    "业务失败 3 / 8 · 跳过 2 · 推送失败 1"
  );
});

test("只按有效库存补缺口，已满足、缺数据或不一致时不提交", () => {
  const { repairSize } = load("views/monitor/task-compensation/runs.ts");
  const preview = {
    quota: { date: "2026-12-30", target: 10, available: 6 },
    gap: 4,
    unavailable: 1,
    duplicates: 2
  };
  assert.equal(repairSize(preview), 4);
  assert.equal(repairSize({ ...preview, gap: 5 }), null);
  assert.equal(repairSize(null), null);
  assert.equal(
    repairSize({
      ...preview,
      gap: 0,
      quota: { ...preview.quota, available: 11 }
    }),
    0
  );
  assert.equal(repairSize({ ...preview, unavailable: -1 }), null);
});
test("异常执行带原执行 ID 进入补偿，图片缺口仅定位库存预览", () => {
  const { compensationRoute, runLabel } = load(
    "views/monitor/task-compensation/runs.ts"
  );
  assert.deepEqual(compensationRoute("daily.check", "source-1").query, {
    taskCode: "daily.check",
    parentExecutionId: "source-1"
  });
  assert.deepEqual(
    compensationRoute("content.image.daily-download", "source-2").query,
    { taskCode: "content.image.fill-gap" }
  );
  assert.match(runLabel({ status: "SKIPPED", ended: 42 }), /跳过/);
});

test("定位率排除本地与缺失地址，未知、无样本和接口缺项有不同展示", () => {
  const { locationRate, validQuality, locationScope } = load(
    "views/monitor/logs/system/location.ts"
  );
  const q = {
    startTime: "2026-12-01 08:00:00",
    endTime: "2026-12-02 08:00:00",
    located: 3,
    unknown: 1,
    local: 20,
    missing: 30
  };
  assert.equal(locationRate(q), "75.0%");
  assert.equal(locationRate({ ...q, located: 0, unknown: 0 }), "—");
  assert.equal(locationRate({ ...q, located: 0 }), "0.0%");
  assert.equal(locationRate({ ...q, located: 10000 }), ">99.9%");
  assert.equal(validQuality({ ...q, missing: undefined }), false);
  assert.equal(validQuality({ ...q, unknown: -1 }), false);
  assert.deepEqual(locationScope(q, "UNKNOWN"), {
    current: 1,
    locationStatus: "UNKNOWN",
    requestTime: [q.startTime, q.endTime]
  });
});

test("调整父级时排除自身、后代和按钮，保留原始菜单树", () => {
  const { parentOptions } = load("views/permission/menu/utils/layout.ts");
  const data = [
    { id: 10, menuType: 0 },
    {
      id: 20,
      menuType: 0,
      children: [{ id: 15, menuType: 1, children: [{ id: 42, menuType: 2 }] }]
    }
  ];
  assert.equal(parentOptions(data, "20").length, 1);
  assert.deepEqual(parentOptions(data, 15)[1].children, []);
  assert.deepEqual(parentOptions(data)[1].children[0].children, []);
  assert.equal(data[1].children[0].children.length, 1);
});

test("访问日志按实际内容选首个标签，敏感接口只显示异常类别", () => {
  const { payloadTabs } = load("views/monitor/logs/system/diagnostics.ts");
  const row = {
    responseBody: {},
    methodResult: false,
    methodParams: [],
    requestHeaders: { x: 1 },
    exceptionType: "BusinessException",
    exceptionMessage: "failed"
  };
  assert.deepEqual(
    payloadTabs(row).map(t => t.name),
    ["exceptionMessage", "exceptionType", "methodResult", "requestHeaders"]
  );
  assert.deepEqual(
    payloadTabs({ ...row, metadataOnly: true }).map(t => t.name),
    ["exceptionType"]
  );
  assert.deepEqual(payloadTabs({ metadataOnly: true, methodResult: 0 }), []);
  assert.equal(payloadTabs({ methodResult: 0 })[0].data, 0);
  assert.equal(
    payloadTabs({ responseBody: { parsed: 0 } })[0].title,
    "HTTP 响应体"
  );
});

test("同一链路按来源分组并拒绝串号、残缺数据和非法路径", () => {
  const { traceGroups, canLookupTrace } = load(
    "views/monitor/logs/system/diagnostics.ts"
  );
  const id = "demo-01";
  for (const candidate of ["../api", "a?b", "", "x".repeat(65)])
    assert.equal(canLookupTrace(candidate), false);
  assert.equal(canLookupTrace(id), true);
  const data = {
    traceId: id,
    accessLogs: [{ uri: "/one", success: false, timeCost: 0 }],
    taskLogs: [{ status: "PARTIAL_SUCCESS" }],
    aiCallRecords: [],
    fetchRecords: [],
    briefs: []
  };
  const groups = traceGroups(data, id);
  assert.deepEqual(
    groups.map(g => g.title),
    ["访问请求", "任务执行"]
  );
  assert.equal(groups[0].rows[0].failed, true);
  assert.equal(groups[0].rows[0].info, "0 ms");
  assert.equal(groups[1].rows[0].status, "部分成功");
  assert.throws(() => traceGroups(data, "other"), /不匹配/);
  assert.throws(() => traceGroups({ ...data, briefs: null }, id), /不完整/);
});

test("管理端口令校验拒绝空值、弱默认值与超过字节上限的密码", () => {
  const { validPassword } = load("utils/managedPassword.ts");
  for (const v of [
    "",
    "123456",
    "abcdefghijkl",
    "abcdefg01234 ",
    "中文1".repeat(14)
  ])
    assert.equal(validPassword(v), false);
  assert.equal(validPassword("example-demo-1234"), true);
});

test("业务导航只归并可见授权根节点，路径与原始授权树保持不变", () => {
  const { domainMenus, menuTrail, limitTabs } = load("router/domains.ts");
  const nodes = [
    { path: "/task", children: [{ path: "/log/operation" }] },
    { path: "/message", children: [{ path: "/log/mail" }] },
    { path: "/love", meta: { showLink: false } }
  ];
  const result = domainMenus(nodes);
  assert.equal(result.length, 1);
  assert.deepEqual(
    menuTrail(result, "/log/mail").map(x => x.path),
    ["/task", "/log/mail"]
  );
  assert.deepEqual(menuTrail(result, "/love"), []);
  assert.equal(nodes[0].children.length, 1);
  const tabs = limitTabs(
    [
      { path: "/welcome" },
      { path: "/a", meta: { fixedTag: true } },
      { path: "/b" },
      { path: "/c" }
    ],
    3
  );
  assert.deepEqual(
    tabs.map(t => t.path),
    ["/welcome", "/a", "/c"]
  );
});
test("全局搜索按授权请求，菜单未授权时不查询用户和参数值", async () => {
  const { findBusiness } = load("layout/components/lay-search/business.ts", {
    "@/api/ai-provider-health": {
      getProviderHealthPage: async () => ({
        data: { records: [{ provider: "BAI_DU", enabled: true, status: "UP" }] }
      })
    },
    "@/constants/ai-provider": { getProviderLabel: () => "百度文心" },
    "@/utils/error": { resultData: r => r.data }
  });
  assert.equal((await findBusiness("百度", new Set())).items.length, 0);
  for (const term of ["百度", "bai_du"]) {
    const result = await findBusiness(
      term,
      new Set(["/monitor/ai-provider-health"])
    );
    assert.equal(
      result.items[0]?.path,
      "/monitor/ai-provider-health?provider=BAI_DU"
    );
  }
});

test("启用分母含暂停，关闭独立于上次探测，分布和筛选一致", () => {
  const { healthCounts, healthMatches } = load(
    "views/monitor/provider-health-shared/health.ts"
  );
  const rows = ["UP", "SUSPENDED", "DOWN", "UP", "INVALID"].map(
    (status, i) => ({ status, enabled: i !== 2 && i !== 3 })
  );
  const summary = healthCounts(rows);
  assert.equal(summary.availability, 33.3);
  assert.equal(summary.counts.DISABLED, 2);
  for (const filter in summary.counts)
    assert.equal(
      rows.filter(v => healthMatches(v, filter)).length,
      summary.counts[filter]
    );
  assert.equal(rows.filter(v => healthMatches(v, "abnormal")).length, 1);
  assert.equal(healthCounts([rows[2]]).availability, null);
});

test("发布失败处理按原因分流，旧版路径不显示和复制", () => {
  const { failureSummary, needsAuthorization } = load(
    "views/content/publish-record/failure.ts"
  );
  const login = { status: "failed", message: "Cookie /Users/example/app" };
  assert.equal(needsAuthorization(login), true);
  assert.doesNotMatch(failureSummary(login), /Users|Cookie/);
  assert.equal(
    needsAuthorization({ ...login, message: "内容校验未通过" }),
    false
  );
  const { businessTarget } = load("views/notice/sysNotice/utils/business.ts");
  assert.equal(
    businessTarget({ source: "AUTO", reference: "YOUTUBE_AUTH:123" }).name,
    "PublishPlatform"
  );
  assert.equal(
    businessTarget({ source: "MANUAL", reference: "YOUTUBE_AUTH:123" }),
    null
  );
});

test("下钻保留服务端截止秒，日期格式非法时不生成错误时间", () => {
  const { dayWindow } = load("utils/dayWindow.ts");
  const day = { startDate: "2026-12-30", endDate: "2026-12-30" };
  assert.deepEqual(dayWindow({ ...day, through: "11:01:10" }), [
    "2026-12-30 00:00:00",
    "2026-12-30 11:01:10"
  ]);
  assert.equal(dayWindow(day)[1], "2026-12-30 23:59:59");
  assert.deepEqual(dayWindow({ ...day, startDate: "2026-11-31" }), []);
});

test("后台用户保留不可用角色的标记，编辑其他资料不重复提交绑定", () => {
  const { roleLabel, sameRoles } = load("views/permission/user/utils/roles.ts");
  const roles = [
    { id: 4, roleName: "教学运营", status: 1 },
    { id: 5, roleName: "旧角色", status: 0 }
  ];
  assert.deepEqual(roleLabel(4, roles), { label: "教学运营", active: true });
  assert.match(roleLabel(5, roles).label, /停用/);
  assert.equal(roleLabel(8, roles).active, false);
  assert.equal(sameRoles([4, 5], [5, 4]), true);
  assert.equal(sameRoles([4, 5], [4]), false);
  assert.equal(sameRoles([4], []), false);
});

test("登录允许生成的强口令和存量口令，只拒绝空输入", () => {
  const { loginRules } = load("views/login/utils/rule.ts", {
    vue,
    "@/plugins/i18n": { $t: k => k, transformI18n: k => k }
  });
  const { generatePassword, validPassword } = load(
    "utils/managedPassword.ts",
    {},
    { crypto: globalThis.crypto }
  );
  const password = generatePassword();
  assert.equal(validPassword(password), true);
  assert.ok(password.length > 18);
  const check = value => {
    let result = "pending";
    loginRules.password[0].validator({}, value, error => {
      result = error;
    });
    return result;
  };
  for (const value of [
    password,
    "A" + "x".repeat(70) + "1",
    "旧版口令3",
    "已有口令中可含空格 3"
  ])
    assert.equal(check(value), undefined);
  for (const value of ["", "   ", null, undefined])
    assert.ok(check(value) instanceof Error);
});

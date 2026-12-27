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

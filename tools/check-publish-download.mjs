/** 离线回归资源包下载。运行 node --test tools/check-publish-download.mjs */
import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { build } from "esbuild";

const { outputFiles } = await build({
  absWorkingDir: path.resolve(import.meta.dirname, ".."),
  entryPoints: ["src/api/publish-package.ts"],
  external: ["@/utils/http", "@/utils/downloadProgress"],
  alias: {
    "@/utils/download": "./src/utils/download.ts",
    "@/utils/http/download": "./src/utils/http/download.ts"
  },
  bundle: true,
  platform: "node",
  format: "cjs",
  write: false
});

// 使用独立的计时器，不实际等待 90 秒，也不修改 Node 的全局对象。
async function download(respond, progress, fetch) {
  let cancel;
  let closed = false;
  const timers = new Set();
  const module = {};
  runInNewContext(outputFiles[0].text, {
    module,
    fetch,
    Blob,
    AbortController,
    window: {
      setTimeout(fn, ms) {
        fn.delay = ms;
        timers.add(fn);
        return fn;
      },
      clearTimeout: fn => timers.delete(fn)
    },
    require(name) {
      if (name === "@/utils/downloadProgress") {
        return {
          showDownloadProgress(onCancel) {
            cancel = onCancel;
            return {
              update() {},
              prepared() {},
              failed() {},
              close() {
                closed = true;
              }
            };
          }
        };
      }
      assert.equal(name, "@/utils/http");
      return {
        http: {
          request: (method, url, config, callbacks) => {
            assert.equal(config.headers["X-Download-Mode"], "ticket");
            assert.equal(method, "get");
            assert.equal(url, "/api/publish-packages/69/download");
            assert.equal(config.responseType, "blob");
            assert.equal(config.timeout, 0);
            return respond(
              config,
              timers,
              callbacks.beforeResponseCallback,
              cancel
            );
          }
        }
      };
    }
  });
  try {
    return await module.exports.downloadPublishPackage(69, progress);
  } finally {
    assert.equal(timers.size, 0);
    assert.equal(closed, true);
  }
}

// 空 ZIP，带两个字节的注释，覆盖结束记录不在最后 22 字节的情况。
const zip = new Blob(["PK\x05\x06", new Uint8Array(16), "\x02\x00ok"]);

test("接收字节数增加时续期，重复上报相同进度不续期", async () => {
  const progress = [];
  const result = await download(
    ({ onDownloadProgress }, timers) => {
      const [initial] = timers;
      assert.equal(initial.delay, 120_000);
      onDownloadProgress({ loaded: 10 });
      assert.equal(timers.size, 1);
      const [next] = timers;
      assert.equal(next.delay, 90_000);
      assert.notEqual(next, initial);
      onDownloadProgress({ loaded: 10 });
      assert.ok(timers.has(next));
      onDownloadProgress({ loaded: zip.size });
      return zip;
    },
    bytes => progress.push(bytes)
  );
  assert.equal(result, zip);
  assert.deepEqual(progress, [10, zip.size]);
});

test("无进度时中止请求并展示超时原因", async () => {
  await assert.rejects(
    download(({ signal, onDownloadProgress }, timers) => {
      onDownloadProgress({ loaded: 1 });
      const [expire] = timers;
      expire();
      signal.throwIfAborted();
    }),
    /连续 90 秒/
  );
});

test("拒绝截断的 ZIP，保留业务错误和 HTTP 错误", async () => {
  await assert.rejects(
    download(() => zip.slice(0, -1)),
    /资源包不完整/
  );
  const json = new Blob(['{"msg":"无权下载"}'], { type: "application/json" });
  assert.equal(await download(() => json), json);
  const error = new Error("403");
  await assert.rejects(
    download(() => Promise.reject(error)),
    e => e === error
  );
});

test("首字节等待超时与用户取消可区分", async () => {
  await assert.rejects(
    download(({ signal }, timers) => {
      const [expire] = timers;
      expire();
      signal.throwIfAborted();
    }),
    /120 秒/
  );
  await assert.rejects(
    download(({ signal }, _, _response, cancel) => {
      cancel();
      signal.throwIfAborted();
    }),
    error => error.constructor.name === "DownloadCanceled"
  );
});

const ticketId = "a".repeat(32);
const ticket =
  (id = ticketId) =>
  (_config, _timers, respond) => {
    respond({
      status: 204,
      headers: { "x-download-id": id, "x-download-size": "12345678" }
    });
    return new Blob([]);
  };

test("仅交接同源且 HEAD 确认附件和长度的快照", async () => {
  const data = await download(ticket(), undefined, async (url, options) => {
    assert.equal(url, "/api/downloads/" + ticketId);
    assert.equal(options.method, "HEAD");
    assert.equal(options.credentials, "same-origin");
    assert.equal(options.redirect, "error");
    return new Response(null, {
      headers: {
        "Content-Disposition": "attachment; filename=file.zip",
        "Content-Length": "12345678"
      }
    });
  });
  assert.equal(data.url, "/api/downloads/" + ticketId);
  assert.equal(data.size, 12345678);
});

test("拒绝无效地址、过期凭证、伪装的页面及长度不符的文件", async () => {
  await assert.rejects(download(ticket("https://example.org/")), /凭证无效/);
  for (const response of [
    new Response(null, { status: 404 }),
    new Response(null, { headers: { "Content-Length": "12345678" } }),
    new Response(null, {
      headers: { "Content-Disposition": "attachment", "Content-Length": "9" }
    })
  ]) {
    await assert.rejects(
      download(ticket(), undefined, async () => response),
      /文件已失效/
    );
  }
  await assert.rejects(
    download(() => new Blob(["<html>"], { type: "text/html" })),
    /未返回文件/
  );
});

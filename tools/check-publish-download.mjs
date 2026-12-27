/** 离线回归资源包下载。运行 node --test tools/check-publish-download.mjs */
import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { build } from "esbuild";

const { outputFiles } = await build({
  absWorkingDir: path.resolve(import.meta.dirname, ".."),
  entryPoints: ["src/api/publish-package.ts"],
  external: ["@/utils/http"],
  alias: { "@/utils/download": "./src/utils/download.ts" },
  bundle: true,
  platform: "node",
  format: "cjs",
  write: false
});

// 使用独立的计时器，不实际等待 90 秒，也不修改 Node 的全局对象。
async function download(respond, progress) {
  const timers = new Set();
  const module = {};
  runInNewContext(outputFiles[0].text, {
    module,
    Blob,
    AbortController,
    window: {
      setTimeout(fn, ms) {
        assert.equal(ms, 90_000);
        timers.add(fn);
        return fn;
      },
      clearTimeout: fn => timers.delete(fn)
    },
    require(name) {
      assert.equal(name, "@/utils/http");
      return {
        http: {
          request: (method, url, config) => {
            assert.equal(method, "get");
            assert.equal(url, "/api/publish-packages/69/download");
            assert.equal(config.responseType, "blob");
            assert.equal(config.timeout, 0);
            return respond(config, timers);
          }
        }
      };
    }
  });
  try {
    return await module.exports.downloadPublishPackage(69, progress);
  } finally {
    assert.equal(timers.size, 0);
  }
}

// 空 ZIP，带两个字节的注释，覆盖结束记录不在最后 22 字节的情况。
const zip = new Blob(["PK\x05\x06", new Uint8Array(16), "\x02\x00ok"]);

test("接收字节数增加时续期，重复上报相同进度不续期", async () => {
  const progress = [];
  const result = await download(
    ({ onDownloadProgress }, timers) => {
      const [initial] = timers;
      onDownloadProgress({ loaded: 10 });
      assert.equal(timers.size, 1);
      const [next] = timers;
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
    download(({ signal }, timers) => {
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

import { http } from "@/utils/http";
import { DownloadError, isErrorResponse } from "@/utils/download";
import { showDownloadProgress } from "@/utils/downloadProgress";
import type { PureHttpResponse } from "./types";

type DownloadOptions = {
  data?: unknown;
  params?: object;
  zip?: boolean;
  json?: boolean;
  onProgress?: (received: number) => void;
};

export type DownloadTicket = { url: string; size: number };
export type DownloadResult = Blob | DownloadTicket;

const PREPARE_MS = 120_000;
const IDLE_MS = 90_000;
const VERIFY_MS = 15_000;

/** 只读 ZIP 尾部，检测没有 Content-Length 的响应是否在中央目录之前被截断。 */
async function hasZipEnd(blob: Blob) {
  // ZIP 的结束记录为 22 字节，之后可带不超过 65535 字节的注释。
  const tail = new DataView(await blob.slice(-(22 + 65535)).arrayBuffer());
  for (let i = tail.byteLength - 22; i >= 0; i--) {
    if (
      tail.getUint32(i, true) === 0x06054b50 &&
      i + 22 + tail.getUint16(i + 20, true) === tail.byteLength
    )
      return true;
  }
  return false;
}

export class DownloadCanceled extends Error {}

/** 业务请求保留原有签名和登录态。仅协商成功的快照交给浏览器，旧版服务仍按 Blob 处理。 */
export async function requestDownload(
  method: "get" | "post",
  url: string,
  options: DownloadOptions = {}
): Promise<DownloadResult> {
  const controller = new AbortController();
  const progress = showDownloadProgress(() => controller.abort(), url);
  function prepared<T extends DownloadResult>(data: T) {
    controller.signal.throwIfAborted();
    progress.prepared(data);
    return data;
  }
  let timeout: string | undefined;
  let timer: number;
  let received = 0;
  let response: PureHttpResponse | undefined;
  const watch = (ms: number, reason: string) => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      timeout = reason;
      controller.abort();
    }, ms);
  };
  watch(PREPARE_MS, "等待文件生成超过 120 秒，请稍后重试");
  try {
    const blob = await http.request<Blob>(
      method,
      url,
      {
        data: options.data,
        params: options.params,
        headers: { "X-Download-Mode": "ticket" },
        signal: controller.signal,
        timeout: 0,
        responseType: "blob",
        onDownloadProgress({ loaded, total, rate }) {
          if (loaded <= received || controller.signal.aborted) return;
          received = loaded;
          watch(IDLE_MS, "下载超时，连续 90 秒未收到数据，请检查网络后重试");
          progress.update(loaded, total, rate);
          options.onProgress?.(loaded);
        }
      },
      {
        beforeResponseCallback: value => {
          response = value;
        }
      }
    );

    if (response?.status === 204) {
      const id = response.headers["x-download-id"];
      const size = Number(response.headers["x-download-size"]);
      if (
        typeof id !== "string" ||
        !/^[a-f0-9]{32}$/.test(id) ||
        !Number.isSafeInteger(size) ||
        size <= 0
      ) {
        throw new DownloadError("下载凭证无效，请重试");
      }
      // 只构造本站固定前缀的地址。先验证凭证和文件长度，避免把登录页或网关错误当成附件。
      watch(VERIFY_MS, "下载链接验证超时，请重试");
      const url = "/api/downloads/" + id;
      const check = await fetch(url, {
        method: "HEAD",
        credentials: "same-origin",
        redirect: "error",
        cache: "no-store",
        signal: controller.signal
      });
      if (
        check.status !== 200 ||
        Number(check.headers.get("content-length")) !== size ||
        !/^attachment\b/i.test(check.headers.get("content-disposition") || "")
      ) {
        throw new DownloadError("文件已失效或下载凭证不可用，请重新下载");
      }
      return prepared({ url, size });
    }

    if (!(blob instanceof Blob) || /^text\/html/i.test(blob.type)) {
      throw new DownloadError("服务器未返回文件，请检查登录状态");
    }
    if (isErrorResponse(blob)) {
      // 提示词接口合法返回 application/json + Content-Disposition，错误 JSON 无附件头。
      if (
        options.json &&
        /filename\*?=/i.test(response?.headers["content-disposition"] || "")
      ) {
        return prepared(blob.slice(0, blob.size, "application/octet-stream"));
      }
      progress.failed("服务端返回了错误信息");
      return blob;
    }
    if (options.zip && !(await hasZipEnd(blob)))
      throw new DownloadError("资源包不完整，请重新下载");
    return prepared(blob);
  } catch (error) {
    if (timeout) {
      progress.failed(timeout);
      throw new DownloadError(timeout);
    }
    if (controller.signal.aborted) {
      progress.failed("已取消");
      throw new DownloadCanceled();
    }
    progress.failed(
      error instanceof DownloadError ? error.message : "下载请求失败"
    );
    throw error;
  } finally {
    window.clearTimeout(timer);
    progress.close();
  }
}

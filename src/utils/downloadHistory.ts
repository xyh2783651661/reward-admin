import { ref, computed, reactive } from "vue";

type Phase =
  | "preparing"
  | "receiving"
  | "ready"
  | "browser"
  | "failed"
  | "cancelled";
export type Transfer = {
  id: number;
  label: string;
  packageId?: number;
  started: number;
  finished?: number;
  phase: Phase;
  progress: string;
  bytes: number;
  reason?: string;
};
let serial = 0;
export const transfers = ref<Transfer[]>([]);
const active = new Map<number, () => void>();
const ready = new WeakMap<object, Transfer>();
export const activeTransfers = computed(
  () => transfers.value.filter(row => !row.finished).length
);

function trim() {
  let count = 0;
  transfers.value = transfers.value.filter(
    row => !row.finished || ++count <= 30
  );
}
function finish(row: Transfer, phase: Phase, reason?: string) {
  if (row.finished) return;
  active.delete(row.id);
  row.phase = phase;
  row.reason = reason;
  row.finished = Date.now();
  trim();
}
export function cancelTransfer(id: number) {
  active.get(id)?.();
}
export function clearTransfers() {
  transfers.value = transfers.value.filter(row => !row.finished);
}
export function resetTransfers() {
  for (const cancel of active.values()) cancel();
  active.clear();
  transfers.value = [];
}
export function beginTransfer(url: string, abort: () => void) {
  const packageId = Number(
    /^\/api\/publish-packages\/(\d+)\/download$/.exec(url)?.[1]
  );
  const pkg =
    Number.isSafeInteger(packageId) && packageId > 0 ? packageId : undefined;
  const label = pkg
    ? "内容包 #" + pkg
    : url.startsWith("/api/daily-images/")
      ? "图片下载"
      : url.startsWith("/api/access-logs/")
        ? "访问日志导出"
        : "文件导出";
  const row = reactive<Transfer>({
    id: ++serial,
    label,
    packageId: pkg,
    started: Date.now(),
    phase: "preparing",
    progress: "",
    bytes: 0
  });
  transfers.value.unshift(row);
  active.set(row.id, () => {
    abort();
    finish(row, "cancelled");
  });
  return {
    cancel: () => cancelTransfer(row.id),
    update(bytes: number, text: string) {
      if (row.finished) return;
      row.bytes = bytes;
      row.phase = "receiving";
      row.progress = text;
    },
    prepared(result: { size: number }) {
      if (row.finished) return;
      active.delete(row.id);
      row.phase = "ready";
      row.bytes = result.size;
      ready.set(result, row);
      // 调用方可能只读取文件，未交给浏览器保存。
      row.finished = Date.now();
      trim();
    },
    failed(reason: string) {
      finish(row, "failed", reason);
    }
  };
}
export function recordSave(result: object, ok: boolean) {
  const row = ready.get(result);
  if (!row) return;
  ready.delete(result);
  row.phase = ok ? "browser" : "failed";
  if (!ok) row.reason = "文件无效或保存失败";
}

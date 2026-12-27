import { sourceId, poolLabel } from "./trends";
import { resultData, getErrorMessage } from "@/utils/error";
import { message } from "@/utils/message";
import { ElMessageBox } from "element-plus";
import { h, type Ref } from "vue";
import type { ApiResult, ApiPageData } from "@/api/types";

type Target = { provider: string; poolName?: string };
type Selection = Target | string;
export type BatchRow = Target & { enabled?: boolean };
const target = (row: Selection) =>
  typeof row === "string" ? { provider: row } : row;
export async function allProviders<T extends Target>(
  load: (current: number) => Promise<ApiPageData<T>>,
  current: () => boolean
) {
  const seen = new Set<string>();
  const rows: T[] = [];
  let expected: number;
  for (let page = 1; ; page++) {
    const response = await load(page);
    if (!current()) return [];
    const total = Number(response?.total);
    if (page === 1) expected = total;
    if (
      !Number.isSafeInteger(total) ||
      total < 0 ||
      expected !== total ||
      !Array.isArray(response.records) ||
      (!response.records.length && total > rows.length)
    )
      throw new Error("来源列表已变化，请刷新重试");
    for (const row of response.records) {
      const id = sourceId(row);
      if (!row.provider || seen.has(id))
        throw new Error("来源列表出现重复或缺失，请刷新重试");
      seen.add(id);
      rows.push(row);
    }
    if (rows.length === total) return rows;
    if (rows.length > total) throw new Error("来源数量不一致，请刷新重试");
  }
}

type Action = "enable" | "disable" | "balance" | "reset";
export async function applyBatch<T extends Selection>(
  action: Action,
  selected: Ref<T[]>,
  working: Ref<boolean>,
  visible: Target[],
  submit: (rows: T[]) => Promise<ApiResult<BatchRow[]>>,
  refresh: () => Promise<void>
) {
  if (working.value || !selected.value.length) return;
  const requested = [...selected.value];
  const names = requested.map(target);
  const shown = new Set(visible.map(sourceId));
  const hidden = names.filter(row => !shown.has(sourceId(row))).length;
  const label = {
    enable: "批量启用",
    disable: "批量禁用",
    balance: "批量查余额",
    reset: "批量重置熔断"
  }[action];
  const describe = (row: Target) =>
    row.poolName
      ? poolLabel(row.poolName) + " / " + row.provider
      : row.provider;
  working.value = true;
  try {
    await ElMessageBox.confirm(
      h("div", [
        h(
          "p",
          "已选 " +
            requested.length +
            " 个来源" +
            (hidden ? "，其中 " + hidden + " 个不在当前筛选结果中" : "") +
            "。"
        ),
        h(
          "ul",
          {
            style: {
              maxHeight: "30vh",
              overflow: "auto",
              margin: "10px 0",
              overflowWrap: "anywhere"
            }
          },
          names.map(row => h("li", describe(row)))
        ),
        ...(action === "reset"
          ? [h("p", "重置会同时关闭对应的未解决告警。")]
          : [])
      ]),
      label,
      { type: "warning", confirmButtonText: label, cancelButtonText: "取消" }
    );
    const rows = resultData(await submit(requested));
    const successful = new Set(
      (Array.isArray(rows) ? rows : [])
        .filter(
          row =>
            row?.provider &&
            (action === "enable"
              ? row.enabled === true
              : action === "disable"
                ? row.enabled === false
                : true)
        )
        .map(sourceId)
    );
    const pending = names.filter(row => !successful.has(sourceId(row)));
    selected.value = selected.value.filter(
      row => !successful.has(sourceId(target(row)))
    );
    if (pending.length) {
      const namesText = pending.slice(0, 4).map(describe).join("、");
      message(
        label +
          "已确认 " +
          (requested.length - pending.length) +
          "/" +
          requested.length +
          "，未确认的来源已保留勾选。" +
          namesText +
          (pending.length > 4 ? "等" : ""),
        { type: "warning", duration: 6500 }
      );
    } else
      message(label + "完成，共 " + requested.length + " 个来源", {
        type: "success"
      });
  } catch (e) {
    if (e !== "cancel" && e !== "close")
      message(getErrorMessage(e, label + "失败"), { type: "error" });
  } finally {
    working.value = false;
  }
  if (selected.value.length !== requested.length) await refresh();
}

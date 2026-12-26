import type { Ref } from "vue";
import type { FailureOrder, ModuleRow } from "../utils/overview";
import { useRouter } from "vue-router";

export type ModuleKey =
  | "ai"
  | "access"
  | "task"
  | "publish"
  | "mail"
  | "reward";

/**
 * 专题页的菜单路径由后端动态下发（形如 /analytics/ai/index），
 * 这里按「以 /analytics/<key> 或 /analytics/<key>/index 结尾」在已注册路由中查找，
 * 找不到时返回 undefined，调用方据此隐藏跳转入口，避免出现死链。
 */
export function useModuleLinks(range: Ref<number>) {
  const router = useRouter();

  function resolvePath(key: ModuleKey | "explore") {
    const suffixes = [`/analytics/${key}`, `/analytics/${key}/index`];
    return router
      .getRoutes()
      .find(r => suffixes.some(suffix => r.path.endsWith(suffix)))?.path;
  }

  function opener(key: ModuleKey): (() => void) | undefined {
    const path = resolvePath(key === "publish" ? "task" : key);
    if (!path) return undefined;
    return () =>
      router.push({
        path,
        query: {
          range: String(range.value),
          ...(key === "publish" ? { tab: "publishing" } : {})
        }
      });
  }

  function explorer(key: ModuleRow["key"]) {
    const path = resolvePath("explore");
    if (!path) return undefined;
    const [dim, count] = {
      ai: ["model", "fail"],
      access: ["failUri", "failCount"],
      task: ["task", "fail"],
      publish: ["platform", "failed"],
      mail: ["reason", "count"]
    }[key];
    return (order: FailureOrder, minSample: number) =>
      router.push({
        path,
        query: {
          module: key,
          dim,
          metric: order === "rate" && key !== "mail" ? "failRate" : count,
          range: String(range.value),
          ...(key !== "mail" ? { minSample: String(minSample) } : {})
        }
      });
  }

  return { opener, explorer, resolvePath };
}

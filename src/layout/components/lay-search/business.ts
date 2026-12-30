import { getProviderHealthPage } from "@/api/ai-provider-health";
import { getProviderLabel } from "@/constants/ai-provider";
import { getRewardUserPage } from "@/api/reward";
import { getSystemConfigList } from "@/api/system-config";
import { getAiPromptPage } from "@/api/prompt";
import { getDailyImagePage } from "@/api/daily-image";
import {
  getPublishPackagePage,
  getPublishPlatformList
} from "@/api/publish-package";
import { getCompensableTasks } from "@/api/task";
import { resultData } from "@/utils/error";

function item(
  path: string,
  field: string,
  value: string | number,
  title: string,
  icon: string
) {
  return {
    path: path + "?" + field + "=" + encodeURIComponent(value),
    meta: { title, icon },
    business: true
  };
}

/** 只检索菜单授权的页面，不把业务名称写进菜单历史。 */
export async function findBusiness(term: string, allowed: Set<string>) {
  const packages = "/publish/package",
    images = "/daily-image/manage",
    tasks = "/monitor/task-compensation";
  const requests: Promise<ReturnType<typeof item>[]>[] = [];
  if (allowed.has(tasks)) {
    requests.push(
      getCompensableTasks().then(res =>
        resultData(res)
          .filter(t =>
            [t.name, t.code, t.description].some(s =>
              s?.toLowerCase().includes(term.toLowerCase())
            )
          )
          .slice(0, 5)
          .map(t =>
            item(tasks, "taskCode", t.code, "任务 · " + t.name, "ri:timer-line")
          )
      )
    );
  }
  if (allowed.has(packages)) {
    requests.push(
      getPublishPackagePage({ keyword: term, current: 1, size: 5 }).then(res =>
        resultData(res).records.map(p =>
          item(
            packages,
            "packageId",
            p.id,
            "内容包 · " + (p.title || p.theme || p.bizDate) + " #" + p.id,
            "ri:archive-line"
          )
        )
      )
    );
  }
  if (allowed.has(images)) {
    requests.push(
      getDailyImagePage({ keyword: term, current: 1, size: 5 }).then(res =>
        resultData(res).records.map(p =>
          item(
            images,
            "imageId",
            p.id,
            "图片 · " +
              (p.originalName || p.theme || p.storageName) +
              " #" +
              p.id,
            "ri:image-line"
          )
        )
      )
    );
  }
  const users = "/config/user",
    providers = "/monitor/ai-provider-health",
    platforms = "/publish/platform",
    config = "/config/system-config",
    prompt = "/ai/prompt/index";
  const page = { current: 1, size: 5 };
  const matches = (...values: string[]) =>
    values.some(v => v?.toLowerCase().includes(term.toLowerCase()));
  if (allowed.has(users))
    requests.push(
      getRewardUserPage({
        ...page,
        ...(/^\d+$/.test(term) ? { id: term } : { nickName: term })
      }).then(res =>
        resultData(res).records.map(u =>
          item(
            users,
            "id",
            u.id,
            "奖励用户 · " +
              (u.nickName || "未命名") +
              " #" +
              u.id +
              " · " +
              (Number(u.status) === 1 ? "启用" : "停用"),
            "ri:user-line"
          )
        )
      )
    );
  if (allowed.has(providers))
    requests.push(
      getProviderHealthPage({ current: 1, size: 100 }).then(res =>
        resultData(res)
          .records.filter(p =>
            matches(p.provider, getProviderLabel(p.provider))
          )
          .slice(0, 5)
          .map(p =>
            item(
              providers,
              "provider",
              p.provider,
              "AI · " +
                getProviderLabel(p.provider) +
                " · " +
                (!p.enabled
                  ? "已关闭"
                  : p.status === "UP"
                    ? "可用"
                    : p.status === "SUSPENDED"
                      ? "暂停"
                      : "需关注"),
              "ri:robot-line"
            )
          )
      )
    );
  if (allowed.has(platforms)) {
    if (/google|youtube|谷歌|快手|抖音|授权|登录态/i.test(term))
      requests.push(
        Promise.resolve([
          item(
            platforms,
            "authorization",
            /快手/.test(term)
              ? "kuaishou"
              : /抖音/.test(term)
                ? "douyin"
                : "google",
            "授权排查 · 平台登录与复核",
            "ri:key-line"
          )
        ])
      );
    requests.push(
      getPublishPlatformList().then(res =>
        resultData(res)
          .filter(p => matches(p.code, p.name))
          .slice(0, 5)
          .map(p =>
            item(
              platforms,
              "keyword",
              p.code,
              "发布平台 · " +
                p.name +
                " · " +
                (Number(p.enabled) ? "启用" : "停用"),
              "ri:send-plane-line"
            )
          )
      )
    );
  }
  if (allowed.has(config))
    requests.push(
      getSystemConfigList({ ...page, configKey: term }).then(res =>
        resultData(res).records.map(c =>
          item(
            config,
            "configKey",
            c.configKey,
            "系统参数 · " + c.configKey,
            "ri:settings-3-line"
          )
        )
      )
    );
  if (allowed.has(prompt))
    requests.push(
      getAiPromptPage({ ...page, keyword: term }).then(res =>
        resultData(res).records.map(p =>
          item(
            prompt,
            "keyword",
            p.code,
            "提示词 · " + p.name + " · " + p.code,
            "ri:chat-3-line"
          )
        )
      )
    );
  const results = await Promise.allSettled(requests);
  return {
    items: results.flatMap(r => (r.status === "fulfilled" ? r.value : [])),
    partial: results.some(r => r.status === "rejected")
  };
}

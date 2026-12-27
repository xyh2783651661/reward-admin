import { getDailyImagePage } from "@/api/daily-image";
import { getPublishPackagePage } from "@/api/publish-package";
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
  const results = await Promise.allSettled(requests);
  return {
    items: results.flatMap(r => (r.status === "fulfilled" ? r.value : [])),
    partial: results.some(r => r.status === "rejected")
  };
}

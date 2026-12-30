import type {
  PublishPackageContent,
  PublishPlatform
} from "@/api/publish-package";

export type Draft = { title: string; content: string; tags: string };
export function draftFrom(c?: Partial<PublishPackageContent>): Draft {
  return {
    title: c?.title ?? "",
    content: c?.content ?? "",
    tags: (c?.tags ?? []).map(t => t.replace(/^#/, "")).join(" ")
  };
}
export function sameDraft(a?: Draft, b?: Draft) {
  return (
    a?.title === b?.title && a?.content === b?.content && a?.tags === b?.tags
  );
}
export function parseTags(text: string) {
  return text
    .split(/[\s,，#]+/)
    .map(t => t.trim())
    .filter(Boolean);
}
export function copyText(d: Draft, credit?: string) {
  const tags = parseTags(d.tags)
    .map(t => "#" + t)
    .join(" ");
  if (!d.title.trim() && !d.content.trim() && !tags) return "";
  return [d.title, d.content, tags, credit].filter(Boolean).join("\n\n");
}
export function review(
  p: PublishPlatform,
  d: Draft,
  generated: boolean,
  dirty: boolean
) {
  const issues: string[] = [];
  if (!generated) issues.push("未生成");
  if (dirty) issues.push("有未保存的修改");
  if (!d.title.trim()) issues.push("标题为空");
  if (p.titleMax > 0 && Array.from(d.title.trim()).length > p.titleMax)
    issues.push("标题过长");
  const n = Array.from(d.content.trim()).length;
  if (!n || n < p.contentMin || (p.contentMax > 0 && n > p.contentMax))
    issues.push("正文字数不符合要求");
  const tags = parseTags(d.tags);
  if (tags.length < p.tagMin || (p.tagMax > 0 && tags.length > p.tagMax))
    issues.push("标签数不符合要求");
  if (tags.some(tag => Array.from(tag).length > 12))
    issues.push("单个标签超过 12 字，生成时会截断");
  if (new Set(tags).size !== tags.length) issues.push("标签重复");
  return issues;
}
export function draftKey(user: string, id: number, platform: string) {
  return "publish:draft:" + JSON.stringify([user, id, platform]);
}
export function readDraft(raw: string | null) {
  if (!raw) return;
  try {
    const entry = JSON.parse(raw);
    if (
      [entry.base, entry.draft].every(
        v =>
          v && ["title", "content", "tags"].every(k => typeof v[k] === "string")
      )
    )
      return entry as { draft: Draft; base: Draft };
  } catch {
    return;
  }
}

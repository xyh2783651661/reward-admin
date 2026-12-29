import type { MorningBrief } from "@/api/content-fetch-record";

export function sourceUrl(raw?: string) {
  if (!raw) return "";
  try {
    const url = new URL(raw);
    return ["https:", "http:"].includes(url.protocol) &&
      !url.username &&
      !url.password
      ? url.href
      : "";
  } catch {
    return "";
  }
}

export function briefRows(brief: MorningBrief | undefined, keyword = "") {
  const query = keyword.trim().toLowerCase();
  return (brief?.items ?? [])
    .map((item, index) => {
      const texts = [item.title, item.summary, item.whyItMatters];
      const events = (item.events ?? []).map(event => {
        texts.push(event.title, event.summary);
        const sources = (event.sources ?? []).map(source => {
          texts.push(source.title, source.summary, source.source);
          return { ...source, href: sourceUrl(source.url) };
        });
        return { ...event, sources };
      });
      return {
        ...item,
        index: index + 1,
        events,
        matches: !query || texts.some(t => t?.toLowerCase().includes(query))
      };
    })
    .filter(row => row.matches);
}

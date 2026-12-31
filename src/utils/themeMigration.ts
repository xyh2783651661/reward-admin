import { REWARD_BRAND_PRIMARY } from "@/style/generated/reward-tokens";

export const REWARD_THEME_SCHEMA_VERSION = "2.0.0" as const;

const LEGACY_DEFAULT_THEME_COLORS = new Set([
  "#409eff",
  "#66b1ff",
  "#2f6fed",
  "#1b2a47"
]);

const CUSTOM_PRESET_THEMES = new Set([
  "saucePurple",
  "pink",
  "dusk",
  "volcano",
  "mingQing",
  "auroraGreen"
]);

export interface StoredLayoutConfig {
  layout?: string;
  theme?: string;
  darkMode?: boolean;
  sidebarStatus?: boolean;
  epThemeColor?: string;
  themeColor?: string;
  overallStyle?: string;
  themeSchemaVersion?: string;
  [key: string]: unknown;
}

export interface LayoutMigrationResult {
  layout: StoredLayoutConfig | null;
  migrated: boolean;
}

/**
 * 自动迁移老用户 localStorage 中遗留的旧版默认主题色（如 #409EFF）：
 * - 仅针对未标记当前 REWARD_THEME_SCHEMA_VERSION 的历史缓存执行一次；
 * - 仅当用户使用的是默认/浅色主题（light/default）且缓存主色为旧默认值或空值时，
 *   将其迁移为新版 Reward 品牌主色（#4F46E5）；
 * - 完整保留用户已手动选择的自定义配色预设（如 saucePurple/pink/dusk 等）、
 *   深浅色模式、侧栏折叠、布局模式、国际化及登录态等全部其余设置。
 */
export function migrateLegacyLayoutConfig(
  cachedLayout: StoredLayoutConfig | null | undefined,
  defaultEpThemeColor: string = REWARD_BRAND_PRIMARY
): LayoutMigrationResult {
  if (!cachedLayout || typeof cachedLayout !== "object") {
    return { layout: null, migrated: false };
  }

  if (cachedLayout.themeSchemaVersion === REWARD_THEME_SCHEMA_VERSION) {
    return { layout: cachedLayout, migrated: false };
  }

  const next: StoredLayoutConfig = { ...cachedLayout };
  const themeName = typeof next.theme === "string" ? next.theme : "light";
  const themeColorName =
    typeof next.themeColor === "string" ? next.themeColor : themeName;
  const isCustomPreset =
    CUSTOM_PRESET_THEMES.has(themeName) ||
    CUSTOM_PRESET_THEMES.has(themeColorName);

  const normalizedColor =
    typeof next.epThemeColor === "string"
      ? next.epThemeColor.trim().toLowerCase()
      : "";

  if (
    !isCustomPreset &&
    (!normalizedColor || LEGACY_DEFAULT_THEME_COLORS.has(normalizedColor))
  ) {
    next.epThemeColor = defaultEpThemeColor || REWARD_BRAND_PRIMARY;
  }

  next.themeSchemaVersion = REWARD_THEME_SCHEMA_VERSION;
  return { layout: next, migrated: true };
}

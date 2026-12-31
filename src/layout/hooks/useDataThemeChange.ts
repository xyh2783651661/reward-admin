import { ref } from "vue";
import { getConfig } from "@/config";
import { useLayout } from "./useLayout";
import { removeToken } from "@/utils/auth";
import { routerArrays } from "@/layout/types";
import { router, resetRouter } from "@/router";
import type { themeColorsType } from "../types";
import { useAppStoreHook } from "@/store/modules/app";
import { useEpThemeStoreHook } from "@/store/modules/epTheme";
import { useMultiTagsStoreHook } from "@/store/modules/multiTags";
import { darken, lighten, useGlobal, storageLocal } from "@pureadmin/utils";
import {
  REWARD_BRAND_PRIMARY,
  REWARD_BRAND_PRIMARY_DARK
} from "@/style/generated/reward-tokens";
import { REWARD_THEME_SCHEMA_VERSION } from "@/utils/themeMigration";

export function useDataThemeChange() {
  const { layoutTheme, layout } = useLayout();
  const themeColors = ref<Array<themeColorsType>>([
    /* 亮白色（Reward 默认） */
    { color: "#ffffff", themeColor: "light" },
    /* 靛蓝深侧栏（Reward 暗色/深侧栏默认） */
    { color: "#0f172a", themeColor: "default" },
    /* 深紫罗兰色 */
    { color: "#722ed1", themeColor: "saucePurple" },
    /* 深粉色 */
    { color: "#eb2f96", themeColor: "pink" },
    /* 猩红色 */
    { color: "#f5222d", themeColor: "dusk" },
    /* 橙红色 */
    { color: "#fa541c", themeColor: "volcano" },
    /* 绿宝石 */
    { color: "#13c2c2", themeColor: "mingQing" },
    /* 酸橙绿 */
    { color: "#52c41a", themeColor: "auroraGreen" }
  ]);

  const { $storage } = useGlobal<GlobalPropertiesApi>();
  const dataTheme = ref<boolean>($storage?.layout?.darkMode);
  const overallStyle = ref<string>($storage?.layout?.overallStyle);
  const body = document.documentElement as HTMLElement;

  function toggleClass(flag: boolean, clsName: string, target?: HTMLElement) {
    const targetEl = target || document.body;
    let { className } = targetEl;
    className = className.replace(clsName, "").trim();
    targetEl.className = flag ? `${className} ${clsName}` : className;
  }

  /** 设置导航主题色 */
  function setLayoutThemeColor(
    theme = getConfig().Theme ?? "light",
    isClick = true
  ) {
    layoutTheme.value.theme = theme;
    document.documentElement.setAttribute("data-theme", theme);
    const storageThemeColor = $storage.layout.themeColor;
    $storage.layout = {
      ...$storage.layout,
      layout: layout.value,
      theme,
      darkMode: dataTheme.value,
      sidebarStatus: $storage.layout?.sidebarStatus,
      epThemeColor: $storage.layout?.epThemeColor,
      themeColor: isClick ? theme : storageThemeColor,
      overallStyle: overallStyle.value,
      themeSchemaVersion:
        $storage.layout?.themeSchemaVersion ?? REWARD_THEME_SCHEMA_VERSION
    };

    if (theme === "default" || theme === "light") {
      setEpThemeColor(getConfig().EpThemeColor || REWARD_BRAND_PRIMARY);
    } else {
      const colors = themeColors.value.find(v => v.themeColor === theme);
      setEpThemeColor(colors?.color || REWARD_BRAND_PRIMARY);
    }
  }

  /**
   * 修正 Element Plus light/dark 色阶方向：
   * - 浅色模式：light-i 变浅，dark-i 变深
   * - 深色模式：light-i 变深（融入暗底），dark-i 变浅（高亮按下态）
   */
  function setPropertyPrimary(
    mode: "light" | "dark",
    i: number,
    color: string
  ) {
    const shouldDarken =
      mode === "dark" ? !dataTheme.value : Boolean(dataTheme.value);
    document.documentElement.style.setProperty(
      `--el-color-primary-${mode}-${i}`,
      shouldDarken ? darken(color, i / 10) : lighten(color, i / 10)
    );
  }

  /** 设置 `element-plus` 主题色（深色模式下将品牌主色自动切换为深色高对比主色） */
  const setEpThemeColor = (color: string) => {
    const effectiveColor =
      dataTheme.value &&
      color.toLowerCase() === REWARD_BRAND_PRIMARY.toLowerCase()
        ? REWARD_BRAND_PRIMARY_DARK
        : color;
    useEpThemeStoreHook().setEpThemeColor(color);
    document.documentElement.style.setProperty(
      "--el-color-primary",
      effectiveColor
    );
    for (let i = 1; i <= 2; i++) {
      setPropertyPrimary("dark", i, effectiveColor);
    }
    for (let i = 1; i <= 9; i++) {
      setPropertyPrimary("light", i, effectiveColor);
    }
  };

  /** 浅色、深色整体风格切换 */
  function dataThemeChange(overall?: string | boolean) {
    if (typeof overall === "string") {
      overallStyle.value = overall;
    } else {
      overallStyle.value = dataTheme.value ? "dark" : "light";
    }

    if (useEpThemeStoreHook().epTheme === "light" && dataTheme.value) {
      setLayoutThemeColor("default", false);
    } else {
      setLayoutThemeColor(useEpThemeStoreHook().epTheme, false);
    }

    if (dataTheme.value) {
      document.documentElement.classList.add("dark");
    } else {
      if ($storage.layout.themeColor === "light") {
        setLayoutThemeColor("light", false);
      }
      document.documentElement.classList.remove("dark");
    }
  }

  /** 清空缓存并返回登录页 */
  function onReset() {
    removeToken();
    storageLocal().clear();
    const { Grey, Weak, MultiTagsCache, EpThemeColor, Layout } = getConfig();
    useAppStoreHook().setLayout(Layout);
    setEpThemeColor(EpThemeColor || REWARD_BRAND_PRIMARY);
    useMultiTagsStoreHook().multiTagsCacheChange(MultiTagsCache);
    toggleClass(Grey, "html-grey", document.querySelector("html"));
    toggleClass(Weak, "html-weakness", document.querySelector("html"));
    router.push("/login");
    useMultiTagsStoreHook().handleTags("equal", [...routerArrays]);
    resetRouter();
  }

  return {
    body,
    dataTheme,
    overallStyle,
    layoutTheme,
    themeColors,
    onReset,
    toggleClass,
    dataThemeChange,
    setEpThemeColor,
    setLayoutThemeColor
  };
}

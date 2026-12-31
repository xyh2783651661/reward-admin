// 响应式storage
import type { App } from "vue";
import Storage from "responsive-storage";
import { storageLocal } from "@pureadmin/utils";
import { routerArrays } from "@/layout/types";
import { responsiveStorageNameSpace } from "@/config";
import { REWARD_BRAND_PRIMARY } from "@/style/generated/reward-tokens";
import {
  REWARD_THEME_SCHEMA_VERSION,
  migrateLegacyLayoutConfig,
  type StoredLayoutConfig
} from "@/utils/themeMigration";

export const injectResponsiveStorage = (app: App, config: PlatformConfigs) => {
  const nameSpace = responsiveStorageNameSpace();
  const defaultEpThemeColor = config.EpThemeColor ?? REWARD_BRAND_PRIMARY;
  const rawLayout = Storage.getData("layout", nameSpace) as
    | StoredLayoutConfig
    | undefined;
  const { layout: migratedLayout, migrated } = migrateLegacyLayoutConfig(
    rawLayout,
    defaultEpThemeColor
  );
  if (migrated && migratedLayout) {
    // 仅更新 layout 主题配置键，不影响登录态（user-info/cookie）、locale、configure 或 tags
    storageLocal().setItem(`${nameSpace}layout`, migratedLayout);
  }

  const configObj = Object.assign(
    {
      // 国际化 默认中文zh
      locale: Storage.getData("locale", nameSpace) ?? {
        locale: config.Locale ?? "zh"
      },
      // layout模式以及主题
      layout: migratedLayout ?? {
        layout: config.Layout ?? "vertical",
        theme: config.Theme ?? "light",
        darkMode: config.DarkMode ?? false,
        sidebarStatus: config.SidebarStatus ?? true,
        epThemeColor: defaultEpThemeColor,
        themeColor: config.Theme ?? "light", // 主题色（对应系统配置中的主题色，与theme不同的是它不会受到浅色、深色整体风格切换的影响，只会在手动点击主题色时改变）
        overallStyle: config.OverallStyle ?? "light", // 整体风格（浅色：light、深色：dark、自动：system）
        themeSchemaVersion: REWARD_THEME_SCHEMA_VERSION
      },
      // 系统配置-界面显示
      configure: Storage.getData("configure", nameSpace) ?? {
        grey: config.Grey ?? false,
        weak: config.Weak ?? false,
        hideTabs: config.HideTabs ?? false,
        hideFooter: config.HideFooter ?? true,
        showLogo: config.ShowLogo ?? true,
        showModel: config.ShowModel ?? "smart",
        multiTagsCache: config.MultiTagsCache ?? false,
        stretch: config.Stretch ?? false
      }
    },
    config.MultiTagsCache
      ? {
          // 默认显示顶级菜单tag
          tags: Storage.getData("tags", nameSpace) ?? routerArrays
        }
      : {}
  );

  app.use(Storage, { nameSpace, memory: configObj });
};

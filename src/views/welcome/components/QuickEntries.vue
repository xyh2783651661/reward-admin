<script setup lang="ts">
import { computed, ref } from "vue";
import { transformI18n } from "@/plugins/i18n";
import { usePermissionStoreHook } from "@/store/modules/permission";
import {
  COLLECT_KEY,
  HISTORY_KEY,
  readMenuList,
  saveMenuList,
  menuPages
} from "@/layout/components/lay-search/menuEntries";
import type { WorkbenchQuickEntry } from "@/api/workbench";
import PanelCard from "@/components/PanelCard/index.vue";
import Settings from "~icons/ri/settings-3-line";
import Pin from "~icons/ri/pushpin-2-line";

const props = defineProps<{
  entries: WorkbenchQuickEntry[];
  loading: boolean;
}>();
defineEmits<{ navigate: [path?: string] }>();

const permission = usePermissionStoreHook();
const pages = computed(() => menuPages(permission.wholeMenus));
const favorites = computed(() =>
  readMenuList(COLLECT_KEY, pages.value).filter(p => p.path !== "/welcome")
);
const expanded = ref(false);
const editing = ref(false);
const selection = ref<string[]>([]);
const choices = computed(() =>
  Array.from(pages.value.values()).filter(item => item.path !== "/welcome")
);
const entries = computed(() => {
  const pinned = favorites.value.map(item => ({
    key: item.path,
    title: transformI18n(item.meta.title),
    path: item.path,
    icon:
      typeof item.meta.icon === "string" && item.meta.icon.includes(":")
        ? item.meta.icon
        : "",
    description: "我的收藏",
    accent: "var(--el-color-primary)"
  }));
  const defaults = props.entries.filter(
    item =>
      pages.value.has(item.path) && !pinned.some(p => p.path === item.path)
  );
  return [...pinned, ...defaults.slice(0, Math.max(0, 4 - pinned.length))];
});
function edit() {
  selection.value = favorites.value.map(p => p.path);
  editing.value = true;
}
function apply() {
  const items = selection.value.flatMap(path =>
    pages.value.has(path) ? [pages.value.get(path)!] : []
  );
  const home = readMenuList(COLLECT_KEY, pages.value).filter(
    p => p.path === "/welcome"
  );
  saveMenuList(COLLECT_KEY, [...items, ...home]);
  saveMenuList(
    HISTORY_KEY,
    readMenuList(HISTORY_KEY, pages.value).filter(
      p => !selection.value.includes(p.path)
    )
  );
  expanded.value = false;
  editing.value = false;
}
</script>

<template>
  <PanelCard
    title="常用入口"
    :loading="loading && !favorites.length"
    :empty="!loading && !entries.length"
    empty-text="点击「管理」添加常用页面"
    empty-icon="ri:apps-2-line"
    :min-height="76"
  >
    <template #extra>
      <el-button
        v-if="entries.length > 4"
        text
        size="small"
        @click="expanded = !expanded"
        >{{ expanded ? "收起" : "全部 " + entries.length }}</el-button
      >
      <el-button text type="primary" size="small" :icon="Settings" @click="edit"
        >管理</el-button
      >
    </template>
    <div class="entries">
      <button
        v-for="entry in expanded ? entries : entries.slice(0, 4)"
        :key="entry.key"
        type="button"
        class="entry"
        :title="entry.title + ' · ' + entry.description"
        @click="$emit('navigate', entry.path)"
      >
        <span
          class="entry__icon"
          :style="{
            color: entry.accent,
            background:
              'color-mix(in srgb, ' + entry.accent + ' 12%, transparent)'
          }"
        >
          <IconifyIconOnline v-if="entry.icon" :icon="entry.icon" />
          <IconifyIconOffline v-else :icon="Pin" />
        </span>
        <span class="entry__text"
          ><strong>{{ entry.title }}</strong></span
        >
      </button>
    </div>
  </PanelCard>
  <el-dialog
    v-model="editing"
    title="管理常用入口"
    width="min(460px, 92vw)"
    append-to-body
    destroy-on-close
  >
    <p class="entry-help">
      与菜单搜索的收藏同步。最先选择的 4 个页面会优先展示，空位由分析入口补充。
    </p>
    <el-select
      v-model="selection"
      filterable
      multiple
      clearable
      placeholder="搜索并选择页面"
      aria-label="常用页面"
      style="width: 100%"
    >
      <el-option
        v-for="item in choices"
        :key="item.path"
        :value="item.path"
        :label="transformI18n(item.meta.title)"
      >
        {{ transformI18n(item.meta.title) }} · {{ item.path }}
      </el-option>
    </el-select>
    <template #footer>
      <el-button @click="editing = false">取消</el-button>
      <el-button type="primary" @click="apply">保存</el-button>
    </template>
  </el-dialog>
</template>

<style scoped lang="scss">
.entries {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(135px, 100%), 1fr));
  gap: var(--ra-space-xs);
}

.entry {
  display: flex;
  gap: var(--ra-space-xs);
  align-items: center;
  padding: var(--ra-space-xs);
  font: inherit;
  text-align: left;
  cursor: pointer;
  background: var(--el-fill-color-extra-light);
  border: 1px solid transparent;
  border-radius: var(--ra-radius-lg);
  transition:
    background 0.2s,
    border-color 0.2s;

  &:hover {
    background: var(--el-bg-color-overlay);
    border-color: var(--el-color-primary-light-5);
  }

  &:focus-visible {
    outline: 2px solid var(--el-color-primary);
    outline-offset: 2px;
  }
}

.entry__icon {
  display: grid;
  flex: 0 0 auto;
  place-items: center;
  width: 32px;
  height: 32px;
  font-size: var(--ra-font-lg);
  border-radius: var(--ra-radius-lg);
}

.entry__text {
  display: flex;
  flex-direction: column;
  min-width: 0;

  strong {
    font-size: var(--ra-font-base);
    font-weight: 600;
    color: var(--el-text-color-primary);
    overflow-wrap: anywhere;
  }
}

.entry-help {
  margin: 0 0 var(--ra-space-sm);
  font-size: var(--ra-font-sm);
  color: var(--el-text-color-regular);
}

@media (width <= 640px) {
  .entries {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .entry__text strong {
    font-size: var(--ra-font-sm);
  }
}
</style>

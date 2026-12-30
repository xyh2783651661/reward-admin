<script setup lang="ts">
import { computed } from "vue";
import { useRoute } from "vue-router";
import { transformI18n } from "@/plugins/i18n";
import { usePermissionStoreHook } from "@/store/modules/permission";
import {
  findNavFamily,
  navFamilyOrder,
  normalizeNavPath
} from "@/router/navigation";

type Leaf = { path: string; meta?: { title?: string } };

const route = useRoute();

function collectLeaves(nodes: any[], out: Leaf[] = []): Leaf[] {
  nodes.forEach(node => {
    if (node.children?.length) collectLeaves(node.children, out);
    else out.push(node);
  });
  return out;
}

const family = computed(() => findNavFamily(route.path));

/** 只展示当前账号有权限访问的同族页面，少于两个时不渲染 */
const tabs = computed(() => {
  const current = family.value;
  if (!current) return [];
  return collectLeaves(usePermissionStoreHook().wholeMenus)
    .filter(leaf => findNavFamily(leaf.path)?.key === current.key)
    .sort(
      (a, b) => navFamilyOrder(current, a.path) - navFamilyOrder(current, b.path)
    );
});

const activePath = computed(() => normalizeNavPath(route.path));
</script>

<template>
  <nav v-if="tabs.length > 1" class="related-tabs" :aria-label="family.title">
    <span class="related-tabs__title">{{ family.title }}</span>
    <router-link
      v-for="tab in tabs"
      :key="tab.path"
      :to="tab.path"
      class="related-tabs__item"
      :class="{
        'is-active': normalizeNavPath(tab.path) === activePath
      }"
      :aria-current="
        normalizeNavPath(tab.path) === activePath ? 'page' : undefined
      "
    >
      {{ transformI18n(tab.meta?.title) }}
    </router-link>
  </nav>
</template>

<style scoped lang="scss">
.related-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: var(--ra-space-2xs);
  align-items: center;
  padding: var(--ra-space-xs) var(--ra-space-md);
  margin: var(--ra-space-md) 24px 0;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: var(--ra-radius-card);

  &__title {
    padding-right: var(--ra-space-sm);
    margin-right: var(--ra-space-2xs);
    font-size: var(--ra-font-xs);
    color: var(--el-text-color-secondary);
    border-right: 1px solid var(--el-border-color-lighter);
  }

  &__item {
    padding: var(--ra-space-2xs) var(--ra-space-sm);
    font-size: var(--ra-font-sm);
    color: var(--el-text-color-regular);
    text-decoration: none;
    border-radius: var(--ra-radius-sm);
    transition:
      color 0.2s,
      background-color 0.2s;

    &:hover {
      color: var(--el-color-primary);
      background: var(--el-fill-color-light);
    }

    &:focus-visible {
      outline: 2px solid var(--el-color-primary);
      outline-offset: 1px;
    }

    &.is-active {
      font-weight: 500;
      color: var(--el-color-primary);
      background: var(--el-color-primary-light-9);
    }
  }
}
</style>

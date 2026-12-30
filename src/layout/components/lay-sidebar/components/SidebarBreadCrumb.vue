<script setup lang="ts">
import { computed } from "vue";
import { useRoute } from "vue-router";
import { transformI18n } from "@/plugins/i18n";
import { usePermissionStoreHook } from "@/store/modules/permission";
import { menuTrail } from "@/router/domains";
const route = useRoute();
const menus = usePermissionStoreHook();
const levelList = computed(() => {
  const matched = menuTrail(menus.wholeMenus, route.path);
  return matched.length
    ? matched
    : [{ path: route.path, meta: { title: route.meta.title as string } }];
});
</script>
<template>
  <el-breadcrumb class="leading-[50px]! select-none" separator="/">
    <el-breadcrumb-item v-for="item in levelList" :key="item.path">
      {{ transformI18n(item.meta?.title) }}
    </el-breadcrumb-item>
  </el-breadcrumb>
</template>

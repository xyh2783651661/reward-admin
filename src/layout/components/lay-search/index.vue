<script setup lang="ts">
import { useBoolean } from "../../hooks/useBoolean";
import SearchModal from "./components/SearchModal.vue";

import { onMounted, onBeforeUnmount, ref } from "vue";
const { bool: show, toggle } = useBoolean();
const launcher = ref<HTMLElement>();
function shortcut(e: KeyboardEvent) {
  if (
    e.defaultPrevented ||
    e.isComposing ||
    e.repeat ||
    !(e.ctrlKey || e.metaKey) ||
    e.key.toLowerCase() !== "k"
  )
    return;
  if (!launcher.value?.getClientRects().length) return;
  e.preventDefault();
  show.value = true;
}
onMounted(() => window.addEventListener("keydown", shortcut));
onBeforeUnmount(() => window.removeEventListener("keydown", shortcut));
function handleSearch() {
  toggle();
}
</script>

<template>
  <div>
    <div
      ref="launcher"
      class="search-container w-[40px] h-[48px] flex-c cursor-pointer navbar-bg-hover"
      role="button"
      tabindex="0"
      aria-label="全局搜索"
      title="全局搜索 Ctrl / ⌘ + K"
      @keydown.enter.prevent="handleSearch"
      @keydown.space.prevent="handleSearch"
      @click="handleSearch"
    >
      <IconifyIconOffline icon="ri/search-line" />
    </div>
    <SearchModal v-model:value="show" />
  </div>
</template>

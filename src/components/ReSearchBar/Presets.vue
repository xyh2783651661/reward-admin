<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { useUserStoreHook } from "@/store/modules/user";
import { message } from "@/utils/message";
import { preferenceId, valuesFor } from "@/utils/listPreferences";
import type { SearchField } from "./types";

type Preset = { name: string; values: Record<string, unknown> };
const props = defineProps<{
  fields: SearchField[];
  model: Record<string, unknown>;
  loading: boolean;
}>();
const emit = defineEmits<{ apply: [values: Record<string, unknown>] }>();
const user = useUserStoreHook(),
  path = useRoute().path;
const fields = computed(() => props.fields.map(f => f.prop).sort());
const key = computed(() =>
  preferenceId("filters", user.username, path, fields.value)
);
const list = ref<Preset[]>([]),
  name = ref(""),
  visible = ref(false);
watch(
  key,
  () => {
    list.value = [];
    name.value = "";
    try {
      const data = JSON.parse(localStorage.getItem(key.value) || "[]");
      if (Array.isArray(data))
        list.value = data
          .filter(
            v =>
              typeof v?.name === "string" &&
              v.values &&
              typeof v.values === "object"
          )
          .slice(0, 12);
    } catch {
      /* 损坏的偏好不影响搜索 */
    }
  },
  { immediate: true }
);
function save(next: Preset[]) {
  try {
    localStorage.setItem(key.value, JSON.stringify(next));
    list.value = next;
    return true;
  } catch {
    message("本地存储不可用，无法保存筛选", { type: "warning" });
    return false;
  }
}
function add() {
  const title = name.value.trim();
  if (!title || props.loading) return;
  if (list.value.some(p => p.name === title))
    return message("名称已存在，请更换名称", { type: "warning" });
  if (list.value.length >= 12)
    return message("最多保存 12 个方案，请先移除旧方案", { type: "warning" });
  if (
    save([
      { name: title, values: valuesFor(fields.value, props.model) },
      ...list.value
    ])
  ) {
    name.value = "";
    message("筛选已保存", { type: "success" });
  }
}
function apply(p: Preset) {
  visible.value = false;
  emit("apply", valuesFor(fields.value, p.values));
}
</script>
<template>
  <el-popover
    v-if="user.username"
    v-model:visible="visible"
    trigger="click"
    placement="bottom-end"
    :width="310"
  >
    <template #reference
      ><el-button :disabled="loading" text
        >常用筛选{{ list.length ? " · " + list.length : "" }}</el-button
      ></template
    >
    <div class="saved-filters" @keydown.stop>
      <b>保存当前筛选</b>
      <small>仅保存在此浏览器的当前账号下，日期按原值保存。</small>
      <el-input
        v-model="name"
        placeholder="输入筛选名称"
        maxlength="24"
        @keyup.enter.stop.prevent="add"
      >
        <template #append
          ><el-button :disabled="!name.trim() || loading" @click="add"
            >保存</el-button
          ></template
        >
      </el-input>
      <div v-for="(item, i) in list" :key="item.name" class="preset-row">
        <el-button
          link
          type="primary"
          :disabled="loading"
          @click="apply(item)"
          >{{ item.name }}</el-button
        >
        <el-button
          link
          :aria-label="'删除筛选 ' + item.name"
          @click="save(list.filter((_, index) => index !== i))"
          >移除</el-button
        >
      </div>
    </div>
  </el-popover>
</template>
<style scoped>
.saved-filters {
  display: grid;
  gap: 10px;
  max-height: 55vh;
  overflow: auto;
}

.preset-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.preset-row button:first-child {
  max-width: 210px;
  overflow-wrap: anywhere;
  white-space: normal;
}
</style>

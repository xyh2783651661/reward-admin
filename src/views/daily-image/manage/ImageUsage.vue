<script setup lang="ts">
import { ref, watch } from "vue";
import { useRouter } from "vue-router";
import { imageReferences, type ImageReferences } from "@/api/daily-image";
import { gotoPublishPackage } from "@/views/content/publish-nav";
import { resultData, getErrorMessage } from "@/utils/error";
const props = defineProps<{ id: number }>();
const router = useRouter();
const refs = ref<ImageReferences>(),
  error = ref("");
let seq = 0;
async function load() {
  const id = ++seq;
  refs.value = undefined;
  error.value = "";
  try {
    const data = resultData(await imageReferences(props.id));
    if (id === seq) refs.value = data;
  } catch (e) {
    if (id === seq) error.value = getErrorMessage(e);
  }
}
watch(() => props.id, load, { immediate: true });
</script>
<template>
  <div class="usage">
    <b>使用记录</b>
    <div v-if="error" role="alert">
      {{ error }} <el-button link @click="load">重试</el-button>
    </div>
    <template v-else-if="refs">
      <div v-if="refs.packages.length">
        内容包
        <el-button
          v-for="pkg in refs.packages"
          :key="pkg"
          link
          type="primary"
          @click="gotoPublishPackage(router, pkg)"
          >#{{ pkg }}</el-button
        >
      </div>
      <p v-if="!refs.packages.length && !refs.recent.length">暂无使用记录</p>
      <p v-for="(item, index) in refs.recent" :key="index">
        {{ item.time }} · {{ item.channel }} {{ item.bizType }}
      </p>
      <small v-if="refs.recent.length === 20 || refs.packages.length === 20"
        >按最近 20 条记录展示</small
      >
    </template>
    <span v-else> 加载中…</span>
  </div>
</template>
<style scoped>
.usage {
  max-height: 180px;
  padding: 12px;
  margin-bottom: 12px;
  overflow: auto;
  font-size: 13px;
  line-height: 1.7;
  overflow-wrap: anywhere;
  background: var(--el-fill-color-light);
  border-radius: 8px;
}

p {
  margin: 4px 0;
}
</style>

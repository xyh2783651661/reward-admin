<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";

defineOptions({ name: "LayFrame" });
const props = defineProps<{
  frameInfo?: { frameSrc?: string; fullPath?: string };
}>();
const route = useRoute(),
  router = useRouter();
const source = ref("");
const phase = ref<
  "loading" | "loaded" | "timeout" | "error" | "external" | "invalid"
>("invalid");
const attempt = ref(0);
const options = [
  { path: "/log/operation", label: "任务日志" },
  { path: "/monitor/task-compensation", label: "任务补偿" }
];
const links = computed(() =>
  options.filter(o => router.getRoutes().some(r => r.path === o.path))
);
let timer: ReturnType<typeof setTimeout>;
const hint = computed(
  () =>
    ({
      loading: "正在连接调度服务…",
      loaded: "调度控制台使用独立登录。页面空白或登录受限时可在新窗口打开。",
      timeout: "调度服务超过 8 秒未完成加载。可重试或使用任务日志和补偿入口。",
      error: "调度页面无法加载，请检查服务或访问权限。",
      external: "HTTPS 页面无法嵌入 HTTP 调度服务。请先核对目标地址。",
      invalid: "调度地址缺失或不可用，请联系管理员核对菜单配置。"
    })[phase.value]
);
function start(raw: string) {
  clearTimeout(timer);
  source.value = "";
  attempt.value++;
  if (!raw?.trim()) {
    phase.value = "invalid";
    return;
  }
  try {
    const u = new URL(raw, location.origin);
    if (
      !["http:", "https:"].includes(u.protocol) ||
      u.username ||
      u.password ||
      u.href === location.href
    )
      throw new Error();
    source.value = u.href;
    if (location.protocol === "https:" && u.protocol === "http:") {
      phase.value = "external";
      return;
    }
  } catch {
    phase.value = "invalid";
    return;
  }
  phase.value = "loading";
  timer = setTimeout(() => {
    phase.value = "timeout";
  }, 8000);
}
function loaded(event: Event) {
  if ((event.target as HTMLElement).dataset.attempt !== String(attempt.value))
    return;
  clearTimeout(timer);
  phase.value = event.type === "load" ? "loaded" : "error";
}
watch(
  () => route.fullPath,
  () => {
    if (
      props.frameInfo?.fullPath &&
      props.frameInfo.fullPath !== route.fullPath
    )
      return;
    start(String(route.meta.frameSrc || props.frameInfo?.frameSrc || ""));
  },
  { immediate: true }
);
onBeforeUnmount(() => clearTimeout(timer));
</script>
<template>
  <section class="schedule-frame">
    <div class="schedule-tools">
      <span role="status">{{ hint }}</span>
      <el-button
        v-if="source && phase !== 'external'"
        link
        type="primary"
        @click="start(source)"
        >重新加载</el-button
      >
      <a v-if="source" :href="source" target="_blank" rel="noopener noreferrer"
        >在新窗口打开</a
      >
      <router-link v-for="link in links" :key="link.path" :to="link.path">{{
        link.label
      }}</router-link>
    </div>
    <iframe
      v-if="phase === 'loading' || phase === 'loaded'"
      :key="attempt"
      :data-attempt="attempt"
      title="任务调度控制台"
      :src="source"
      referrerpolicy="no-referrer"
      @load="loaded"
      @error="loaded"
    />
    <el-result
      v-else
      icon="warning"
      title="调度控制台暂不可用"
      sub-title="可先查看执行历史。只有确认需要重跑并拥有权限时才使用任务补偿。"
    />
  </section>
</template>
<style scoped>
.schedule-frame {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 65vh;
  background: var(--el-bg-color);
}

.schedule-tools {
  display: flex;
  flex-wrap: wrap;
  gap: var(--ra-space-sm);
  align-items: center;
  padding: var(--ra-space-md);
  font-size: var(--ra-font-sm);
  color: var(--el-text-color-regular);
}

.schedule-tools a {
  color: var(--el-color-primary);
}

.schedule-frame iframe {
  flex: 1;
  width: 100%;
  min-height: 65vh;
  border: 0;
}
</style>

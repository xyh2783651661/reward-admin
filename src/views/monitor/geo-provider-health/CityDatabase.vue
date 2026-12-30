<script setup lang="ts">
import { onMounted, ref } from "vue";
import dayjs from "dayjs";
import {
  getCityDatabase,
  type CityDatabaseStatus
} from "@/api/geo-provider-health";
import { getErrorMessage, resultData } from "@/utils/error";

const status = ref<CityDatabaseStatus>();
const error = ref("");
const busy = ref(false);
const sources: Record<string, string> = {
  CONFIG: "配置文件",
  REFRESH: "刷新目录",
  DOWNLOAD: "下载目录",
  DEFAULT: "默认目录"
};
const problems: Record<string, string> = {
  MISSING: "未找到城市库，请检查文件位置。",
  INVALID: "存在不可读取的城市库，请检查文件格式和权限。",
  CONFIG_MISSING: "配置路径下未找到文件，已从备用位置加载。",
  INSTALL_FAILED: "新库校验或替换失败，请查看刷新任务记录。"
};
async function refresh() {
  if (busy.value) return;
  busy.value = true;
  error.value = "";
  try {
    const data = resultData(await getCityDatabase());
    if (typeof data?.loaded !== "boolean" || typeof data.enabled !== "boolean")
      throw new Error("城市库状态不完整");
    status.value = data;
  } catch (e) {
    status.value = undefined;
    error.value = getErrorMessage(e, "城市库状态读取失败");
  } finally {
    busy.value = false;
  }
}
onMounted(refresh);
</script>
<template>
  <section class="database" aria-label="离线城市库">
    <strong>离线城市库</strong>
    <template v-if="status">
      <el-tag :type="status.enabled ? 'success' : 'warning'">{{
        status.enabled ? "已启用" : status.loaded ? "已加载 · 未启用" : "未加载"
      }}</el-tag>
      <template v-if="status.loaded">
        <span
          >{{ status.databaseType }} ·
          {{ sources[status.source] || "其他来源" }}</span
        >
        <span v-if="status.buildTime"
          >版本 {{ dayjs(status.buildTime).format("YYYY-MM-DD") }}</span
        >
        <span v-if="status.sizeBytes"
          >{{ (status.sizeBytes / 1048576).toFixed(1) }} MiB</span
        >
        <span v-if="status.loadedAt"
          >加载于
          {{ dayjs(status.loadedAt).format("YYYY-MM-DD HH:mm:ss") }}</span
        >
      </template>
    </template>
    <span v-if="error" role="alert">{{ error }}</span>
    <el-button link type="primary" :loading="busy" @click="refresh">{{
      error ? "重试" : "刷新状态"
    }}</el-button>
    <div v-if="status?.lastProblem" class="problem">
      {{ problems[status.lastProblem] || "请检查城市库配置与刷新任务记录。" }}
    </div>
  </section>
</template>
<style lang="scss" scoped>
.database {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
  align-items: center;
  padding: 12px 16px;
  font-size: 13px;
  color: var(--el-text-color-regular);
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;

  strong {
    font-size: 15px;
    color: var(--el-text-color-primary);
  }

  .el-button {
    margin-left: auto;
  }

  [role="alert"] {
    color: var(--el-color-danger);
  }
}

.problem {
  flex-basis: 100%;
  color: var(--el-color-warning-dark-2);
}
</style>

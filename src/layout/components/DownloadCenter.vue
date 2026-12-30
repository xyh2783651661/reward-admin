<script setup lang="ts">
import ReTableEmpty from "@/components/ReTableEmpty/index.vue";
import { ref, computed } from "vue";
import dayjs from "dayjs";
import Download from "~icons/ep/download";
import { formatBytes } from "@pureadmin/utils";
import { useDownload } from "@/hooks/useDownload";
import { downloadPublishPackage } from "@/api/publish-package";
import {
  transfers,
  activeTransfers,
  clearTransfers,
  cancelTransfer,
  type Transfer
} from "@/utils/downloadHistory";

const visible = ref(false),
  filter = ref("all");
const { loading, runExport } = useDownload();
const names = {
  preparing: "准备文件",
  receiving: "正在接收",
  ready: "文件就绪",
  browser: "已交给浏览器",
  failed: "下载失败",
  cancelled: "已取消"
};
const failures = computed(
  () => transfers.value.filter(r => r.phase === "failed").length
);
const rows = computed(() =>
  transfers.value.filter(
    t =>
      filter.value === "all" ||
      (filter.value === "active" ? !t.finished : t.phase === "failed")
  )
);
function retry(row: Transfer) {
  const id = row.packageId;
  if (
    !id ||
    loading.value ||
    !row.finished ||
    !["failed", "cancelled"].includes(row.phase)
  )
    return;
  if (transfers.value.some(r => r.packageId === id && !r.finished)) return;
  filter.value = "all";
  void runExport(() => downloadPublishPackage(id), `publish-${id}.zip`, {
    successText: "已交给浏览器",
    errorText: "内容包下载失败"
  });
}
</script>
<template>
  <button
    type="button"
    class="download-trigger navbar-bg-hover"
    aria-label="下载中心"
    title="下载中心"
    @click="visible = true"
  >
    <el-badge
      :value="activeTransfers"
      :hidden="!activeTransfers"
      :max="99"
      type="primary"
      ><Download
    /></el-badge>
  </button>
  <el-drawer
    v-model="visible"
    append-to-body
    destroy-on-close
    size="min(480px,100%)"
    title="下载中心"
  >
    <div class="downloads">
      <div class="actions">
        <el-segmented
          v-model="filter"
          aria-label="下载状态"
          :options="[
            { label: '全部', value: 'all' },
            { label: '进行中 ' + activeTransfers, value: 'active' },
            { label: '失败 ' + failures, value: 'failed' }
          ]"
        />
        <el-button
          link
          :disabled="transfers.length === activeTransfers"
          @click="clearTransfers"
          >清除已结束</el-button
        >
      </div>
      <p>
        仅保留本页最近 30
        条已结束记录，刷新或退出后清空。浏览器接管后，请在浏览器下载列表确认保存结果。
      </p>
      <ReTableEmpty
        v-if="!rows.length"
        title="暂无下载记录"
        hint="在内容包点击下载或在列表导出后，这里会显示本页任务进度。"
        :filtered="filter !== 'all'"
        @reset="filter = 'all'"
      />
      <article v-for="row in rows" :key="row.id">
        <div class="actions">
          <strong>{{ row.label }}</strong>
          <el-tag
            size="small"
            :type="
              row.phase === 'failed'
                ? 'danger'
                : row.phase === 'cancelled'
                  ? 'info'
                  : 'primary'
            "
            >{{ names[row.phase] }}</el-tag
          >
        </div>
        <div class="actions">
          <span
            >{{ dayjs(row.started).format("HH:mm:ss") }} ·
            {{
              row.finished
                ? ((row.finished - row.started) / 1000).toFixed(1) + " 秒"
                : "等待完成"
            }}
            {{
              row.finished && row.bytes ? "· " + formatBytes(row.bytes) : ""
            }}</span
          >
          <el-button
            v-if="!row.finished"
            link
            type="danger"
            @click="cancelTransfer(row.id)"
            >取消下载</el-button
          >
          <el-button
            v-else-if="
              row.packageId && ['failed', 'cancelled'].includes(row.phase)
            "
            v-perms="'publishPackage:index:download'"
            link
            type="primary"
            :disabled="
              loading ||
              transfers.some(t => t.packageId === row.packageId && !t.finished)
            "
            @click="retry(row)"
            >重新下载</el-button
          >
        </div>
        <p v-if="!row.finished && row.progress">{{ row.progress }}</p>
        <p v-if="row.reason" class="failure">{{ row.reason }}</p>
      </article>
    </div>
  </el-drawer>
</template>
<style scoped lang="scss">
.download-trigger {
  display: inline-grid;
  flex: none;
  place-items: center;
  width: 36px;
  height: 48px;
  padding: 0;
  font-size: 18px;
  line-height: 1;
  color: inherit;
  cursor: pointer;
  background: transparent;
  border: 0;
}

.downloads {
  display: grid;
  gap: 12px;
  font-size: 14px;
  line-height: 1.55;
  overflow-wrap: anywhere;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
}

article {
  display: grid;
  gap: 6px;
  padding: 14px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
}

p,
span {
  margin: 0;
  font-size: 13px;
  color: var(--el-text-color-regular);
}

.failure {
  color: var(--el-color-danger);
}
</style>

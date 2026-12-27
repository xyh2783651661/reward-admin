<script setup lang="ts">
import { ref } from "vue";
import {
  trashedImages,
  restoreImages,
  type DailyImage
} from "@/api/daily-image";
import { getErrorMessage, resultData } from "@/utils/error";
import { message } from "@/utils/message";
const emit = defineEmits<{ restored: [] }>();
const visible = ref(false),
  busy = ref(false),
  page = ref(1),
  total = ref(0),
  error = ref("");
const rows = ref<DailyImage[]>([]);
async function load(current: number) {
  if (busy.value) return;
  busy.value = true;
  error.value = "";
  try {
    const data = resultData(await trashedImages(current));
    rows.value = data.records;
    page.value = current;
    total.value = Number(data.total);
  } catch (e) {
    error.value = getErrorMessage(e);
    rows.value = [];
  } finally {
    busy.value = false;
  }
}
async function restore(id: number) {
  if (busy.value) return;
  busy.value = true;
  error.value = "";
  try {
    resultData(await restoreImages([id]));
    message("已恢复原图", { type: "success" });
    emit("restored");
  } catch (e) {
    error.value = getErrorMessage(e);
    return;
  } finally {
    busy.value = false;
  }
  await load(
    rows.value.length === 1 ? Math.max(1, page.value - 1) : page.value
  );
}
function open() {
  visible.value = true;
  void load(1);
}
defineExpose({ open });
</script>
<template>
  <el-drawer
    v-model="visible"
    append-to-body
    title="图片回收站"
    size="min(540px, 100%)"
  >
    <p>
      这里保留通过管理端移入的原图。恢复后可以重新选用。旧版本已删除的文件无法恢复。
    </p>
    <el-alert v-if="error" type="error" :title="error" :closable="false"
      ><el-button link @click="load(page)">重试</el-button></el-alert
    >
    <div v-loading="busy">
      <el-empty
        v-if="!error && !rows.length"
        description="回收站为空"
        :image-size="80"
      />
      <article v-for="row in rows" :key="row.id">
        <div>
          <b>{{ row.originalName || row.storageName }}</b>
          <p>#{{ row.id }} · {{ row.source }} · {{ row.updatedTime }}</p>
        </div>
        <el-button :disabled="busy" type="primary" link @click="restore(row.id)"
          >恢复</el-button
        >
      </article>
    </div>
    <el-pagination
      v-if="total > 20"
      :current-page="page"
      :total="total"
      :page-size="20"
      :pager-count="5"
      layout="prev,pager,next"
      @current-change="load"
    />
  </el-drawer>
</template>
<style scoped>
article {
  display: flex;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
  padding: 12px 0;
  overflow-wrap: anywhere;
  border-bottom: 1px solid var(--el-border-color-light);
}

p {
  margin: 4px 0;
  font-size: 13px;
  line-height: 1.6;
  color: var(--el-text-color-regular);
}
</style>

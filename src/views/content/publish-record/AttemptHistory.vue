<script setup lang="ts">
import { failureSummary } from "./failure";
import { ref, onMounted } from "vue";
import dayjs from "dayjs";
import { getPublishRecordPage, type PublishRecord } from "@/api/publish-record";
import { resultData, getErrorMessage } from "@/utils/error";
import { formatDuration } from "@/utils/format";

const props = defineProps<{ record: PublishRecord }>();
defineEmits<{ open: [id: number] }>();
const items = ref<PublishRecord[]>([]);
const total = ref(0),
  current = ref(1),
  busy = ref(false),
  error = ref("");
const size = 5;
async function load(page = 1) {
  if (busy.value) return;
  busy.value = true;
  error.value = "";
  current.value = page;
  try {
    const { packageId, platformCode } = props.record;
    const result = resultData(
      await getPublishRecordPage({
        packageId,
        platformCode,
        current: page,
        size
      })
    );
    items.value = result.records;
    total.value = Number(result.total);
  } catch (e) {
    error.value = getErrorMessage(e, "发布历程查询失败");
  } finally {
    busy.value = false;
  }
}
onMounted(() => load());
</script>
<template>
  <section class="attempts">
    <h3>同一内容包的发布历程</h3>
    <p>
      {{ record.platformName || record.platformCode }} ·
      全部日期，按记录入库时间倒序
    </p>
    <el-skeleton v-if="busy" :rows="2" animated />
    <el-alert v-else-if="error" type="warning" :closable="false" :title="error">
      <el-button link type="primary" @click="load(current)">重试查询</el-button>
    </el-alert>
    <template v-else>
      <el-empty
        v-if="!items.length"
        :image-size="64"
        description="暂无尝试记录"
      />
      <ol>
        <li
          v-for="item in items"
          :key="item.id"
          :class="{ selected: item.id === record.id }"
        >
          <div class="heading">
            <strong>第 {{ item.attemptNo || "—" }} 次</strong>
            <el-tag
              size="small"
              :type="
                item.status === 'success'
                  ? 'success'
                  : item.status === 'failed'
                    ? 'danger'
                    : 'info'
              "
              >{{
                item.status === "success"
                  ? "成功"
                  : item.status === "failed"
                    ? "失败"
                    : item.status
              }}</el-tag
            >
            <span v-if="item.id === record.id">当前记录</span>
            <el-button
              v-else
              link
              type="primary"
              @click="$emit('open', item.id)"
              >查看详情</el-button
            >
          </div>
          <p>
            {{
              item.createdTime
                ? dayjs(item.createdTime).format("YYYY-MM-DD HH:mm:ss")
                : "时间未知"
            }}
            · {{ item.source === "replay" ? "事后补报" : "实时回写" }}
            {{
              item.durationMs == null
                ? ""
                : " · " + formatDuration(item.durationMs)
            }}
          </p>
          <p v-if="item.status === 'failed'" class="reason">
            {{ item.errorTypeLabel || item.errorType || "未分类" }}
            {{ failureSummary(item) }}
          </p>
        </li>
      </ol>
      <el-pagination
        v-if="total > size"
        small
        :page-size="size"
        :total="total"
        :current-page="current"
        layout="prev, pager, next"
        :pager-count="5"
        @current-change="load"
      />
    </template>
  </section>
</template>
<style scoped lang="scss">
.attempts {
  padding: 14px 0;
  font-size: 14px;
  line-height: 1.6;
  overflow-wrap: anywhere;
}

h3 {
  font-size: 15px;
}

ol {
  padding: 0;
  margin: 12px 0;
  list-style: none;
}

li {
  padding: 10px 12px;
  margin-bottom: 8px;
  background: var(--el-fill-color-light);
  border-left: 3px solid var(--el-border-color);
}

.selected {
  border-color: var(--el-color-primary);
}

.heading {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
}

p,
.heading span {
  color: var(--el-text-color-regular);
}

.reason {
  display: -webkit-box;
  overflow: hidden;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}
</style>

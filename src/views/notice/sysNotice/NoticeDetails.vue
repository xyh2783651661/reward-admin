<script setup lang="ts">
import { RA_DRAWER_WIDTH } from "@/constants";
import { ref, computed } from "vue";
import { noticeHistory } from "@/api/notice";
import { hasPerms } from "@/utils/auth";
import { resultData, getErrorMessage } from "@/utils/error";
import AlertHandling from "./AlertHandling.vue";
import type { AlertProgress } from "./utils/types";
import NoticeBusiness from "./NoticeBusiness.vue";
import NoticePreview from "./NoticePreview.vue";
import { stageLabel } from "./utils/model";
import type { FormItemProps } from "./utils/types";
import { type Entry, recordLabel } from "./utils/records";
import NoticeSnapshots from "./NoticeSnapshots.vue";
const emit = defineEmits<{
  changed: [];
  copy: [row: FormItemProps];
  records: [id: string | number];
}>();
const canViewChanges = computed(() =>
  ["add", "edit", "publish", "withdraw", "delete"].some(key =>
    hasPerms("notice:sysNotice:" + key)
  )
);
const visible = ref(false);
const row = ref<FormItemProps>();
const history = ref<Entry[]>([]);
const busy = ref(false);
const error = ref("");
const page = ref(1);
const total = ref(0);
let seq = 0;

async function load(current: number) {
  const noticeId = row.value?.id;
  if (!noticeId || !canViewChanges.value) return;
  const request = ++seq;
  page.value = current;
  busy.value = true;
  error.value = "";
  history.value = [];
  try {
    const data = resultData(await noticeHistory<Entry>(noticeId, current));
    if (request !== seq) return;
    history.value = data.records;
    total.value = Number(data.total);
  } catch (e) {
    if (request === seq) error.value = getErrorMessage(e, "加载操作记录失败");
  } finally {
    if (request === seq) busy.value = false;
  }
}
function open(notice: FormItemProps) {
  row.value = notice;
  visible.value = true;
  total.value = 0;
  void load(1);
}
function changed(id: string | number, alert?: AlertProgress | null) {
  emit("changed");
  if (!row.value || row.value.id !== id || !visible.value) return;
  row.value = { ...row.value, alert };
  void load(1);
}
function copy() {
  if (!row.value) return;
  visible.value = false;
  emit("copy", row.value);
}
defineExpose({ open });
</script>
<template>
  <el-drawer
    v-model="visible"
    title="公告详情"
    :size="RA_DRAWER_WIDTH.detail"
    append-to-body
    destroy-on-close
    @close="seq++"
  >
    <div v-if="row" class="notice-details">
      <div class="version-line">
        <strong
          >#{{ row.id }} · {{ stageLabel(row.stage) }} · v{{
            row.version || 1
          }}</strong
        >
        <el-button
          v-if="!row.source"
          v-perms="'notice:sysNotice:add'"
          type="primary"
          plain
          size="small"
          @click="copy"
          >复制为草稿</el-button
        >
      </div>
      <NoticeBusiness :row="row" @navigate="visible = false" />
      <NoticePreview :row="row" />
      <AlertHandling
        v-if="row.id && row.alert"
        :id="row.id"
        :key="String(row.id)"
        :progress="row.alert"
        @changed="changed"
      />
      <h3>阅读情况</h3>
      <div class="read-stats">
        <div>
          当前版本已读 <strong>{{ row.currentReaders ?? 0 }}</strong>
        </div>
        <div>
          仅旧版已读 <strong>{{ row.earlierReaders ?? 0 }}</strong>
        </div>
      </div>
      <p>
        本版最近已读 {{ row.lastReadTime?.replace("T", " ") || "暂无记录" }}
      </p>
      <p>按账号统计，包含“一键全部已读”。管理预览不会改变已读状态。</p>
      <template v-if="canViewChanges">
        <div class="version-line">
          <h3>操作记录</h3>
          <el-button
            v-if="row.id"
            link
            type="primary"
            @click="emit('records', row.id)"
            >查看公告 #{{ row.id }} 的记录</el-button
          >
        </div>
        <el-skeleton v-if="busy" :rows="3" animated />
        <div v-else-if="error">
          {{ error }}
          <el-button link type="primary" @click="load(page)">重试</el-button>
        </div>
        <el-empty
          v-else-if="!history.length"
          description="暂无操作记录"
          :image-size="70"
        />
        <el-collapse v-else accordion>
          <el-collapse-item
            v-for="item in history"
            :key="item.id"
            :name="item.id"
          >
            <template #title
              ><div class="change-line">
                <b>{{ recordLabel(item) }} · {{ item.operator || "系统" }}</b>
                <span>{{ item.time?.replace("T", " ") }}</span>
              </div></template
            >
            <NoticeBusiness
              v-if="item.action === 'AUTO_REPEAT' && item.after"
              :row="item.after"
              @navigate="visible = false"
            />
            <NoticeSnapshots :item="item" />
          </el-collapse-item>
        </el-collapse>
        <el-pagination
          v-if="total > 10"
          :current-page="page"
          :total="total"
          :page-size="10"
          layout="prev, pager, next"
          :pager-count="5"
          @current-change="load"
        />
      </template>
    </div>
  </el-drawer>
</template>
<style scoped lang="scss">
.notice-details {
  h3 {
    margin: 22px 0 12px;
    font-size: 16px;
    font-weight: 600;
  }

  h4 {
    margin: 10px 0 5px;
    font-weight: 600;
  }

  p {
    margin: 8px 0;
    font-size: 13px;
    color: var(--el-text-color-secondary);
  }
}

.version-line,
.read-stats,
.change-line {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
}

.version-line {
  margin-bottom: 12px;
}

.read-stats {
  padding: 12px;
  background: var(--el-fill-color-light);
  border-radius: var(--ra-radius-md);

  strong {
    margin-left: 5px;
    font-size: 18px;
    color: var(--el-color-primary);
  }
}

.change-line {
  flex: 1;
  margin: 8px 12px 8px 0;
  line-height: 1.5;
  overflow-wrap: anywhere;

  span {
    color: var(--el-text-color-secondary);
  }
}
</style>

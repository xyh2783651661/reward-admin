<script setup lang="ts">
import ReTableEmpty from "@/components/ReTableEmpty/index.vue";
import { ReSelect } from "@/components/ReSelect";
import { ref, reactive, computed, onMounted } from "vue";
import { useRouter } from "vue-router";
import { hasPerms } from "@/utils/auth";
import { deliveryAdvice, invalidLabel, canProcess } from "./utils/delivery";
import { message } from "@/utils/message";
import { getErrorMessage, resultData } from "@/utils/error";
import { ElMessageBox } from "element-plus";
import {
  getDelivery,
  verifyDelivery,
  type Delivery,
  getMailSendTaskRecipients,
  retryMailSendTask
} from "@/api/mail";
import { taskStatusMap } from "./utils/hook";
import {
  DetailFields,
  DetailHeader,
  DetailPage,
  DetailSection,
  DetailSummary,
  type DetailFieldItem,
  type DetailSummaryItem,
  type DetailTagType
} from "@/components/ReDetail";
import dayjs from "dayjs";

defineOptions({
  name: "MailSendTaskDetail"
});

const props = defineProps<{ taskId: string | number }>();
const emit = defineEmits<{ changed: [] }>();
const router = useRouter();
const loading = ref(false);
const busy = ref(false);
const error = ref("");
const recipientError = ref("");
const review = ref<Delivery>();
const detail = computed(() => review.value?.task);
const canEdit = computed(
  () =>
    hasPerms("config:mailTask:retry") && canProcess(detail.value?.status ?? -1)
);
const email = ref("");
const name = ref("");
const applied = ref({ email: "", name: "" });
let request = 0;

const recipientLoading = ref(false);
const recipients = ref<any[]>([]);
const pagination = reactive({
  total: 0,
  pageSize: 10,
  currentPage: 1
});
const filterStatus = ref<number | "">("");

const recipientStatusMap: Record<
  number,
  { label: string; tag: DetailTagType }
> = {
  0: { label: "待发送", tag: "info" },
  1: { label: "成功", tag: "success" },
  2: { label: "失败", tag: "danger" },
  3: { label: "发送中", tag: "warning" },
  4: { label: "重试中", tag: "warning" },
  5: { label: "已取消", tag: "info" },
  6: { label: "待核实", tag: "warning" },
  [-1]: { label: "无效收件人", tag: "info" }
};

const recipientStatusOptions = Object.entries(recipientStatusMap).map(
  ([value, { label }]) => ({ value: Number(value), label })
);

const taskStatus = computed(() => taskStatusMap[detail.value?.status ?? -1]);

const successRate = computed(() => {
  const valid = detail.value?.validCount ?? 0;
  const success = detail.value?.successCount ?? 0;
  return valid > 0 ? ((success / valid) * 100).toFixed(1) + "%" : "-";
});

const summaryItems = computed<DetailSummaryItem[]>(() => [
  {
    label: "任务状态",
    value: taskStatus.value?.label ?? "-",
    tagType: (taskStatus.value?.tag ?? "info") as DetailTagType
  },
  { label: "有效收件人", value: detail.value?.validCount ?? 0 },
  { label: "成功数", value: detail.value?.successCount ?? 0 },
  { label: "失败数", value: detail.value?.failedCount ?? 0 },
  { label: "成功率", value: successRate.value }
]);

const formatTime = (value?: string | null) =>
  value ? dayjs(value).format("YYYY-MM-DD HH:mm:ss") : undefined;

const infoFields = computed<DetailFieldItem[]>(() => [
  { label: "任务编号", value: detail.value?.taskNo, mono: true, copy: true },
  { label: "任务名称", value: detail.value?.taskName },
  { label: "邮件主题", value: detail.value?.subject, full: true },
  { label: "创建时间", value: formatTime(detail.value?.createdTime) },
  { label: "开始时间", value: formatTime(detail.value?.startedAt) },
  { label: "完成时间", value: formatTime(detail.value?.finishedAt) },
  { label: "备注", value: detail.value?.remark, full: true }
]);

async function refresh() {
  loading.value = true;
  error.value = "";
  try {
    const data = resultData(await getDelivery(props.taskId));
    if (!data?.task || !data.revision) throw new Error("未获取到投递摘要");
    review.value = data;
    await loadRecipients();
  } catch (e) {
    review.value = undefined;
    error.value = getErrorMessage(e, "投递摘要加载失败");
  } finally {
    loading.value = false;
  }
}

async function loadRecipients() {
  const current = ++request;
  recipientLoading.value = true;
  recipientError.value = "";
  recipients.value = [];
  try {
    const data = resultData(
      await getMailSendTaskRecipients(props.taskId, {
        status:
          typeof filterStatus.value === "number"
            ? filterStatus.value
            : undefined,
        recipientName: applied.value.name || undefined,
        recipientEmail: applied.value.email || undefined,
        current: pagination.currentPage,
        size: pagination.pageSize
      })
    );
    if (current !== request) return;
    if (data.records.length === 0 && pagination.currentPage > 1) {
      pagination.currentPage = 1;
      await loadRecipients();
      return;
    }
    recipients.value = data.records;
    pagination.total = data.total;
  } catch (e) {
    if (current === request)
      recipientError.value = getErrorMessage(e, "收件人查询失败");
  } finally {
    if (current === request) recipientLoading.value = false;
  }
}

function handleFilterChange() {
  applied.value = { name: name.value.trim(), email: email.value.trim() };
  pagination.currentPage = 1;
  loadRecipients();
}
function showStatus(status: number | "") {
  name.value = "";
  email.value = "";
  filterStatus.value = status;
  handleFilterChange();
}

function handleSizeChange(val: number) {
  pagination.pageSize = val;
  pagination.currentPage = 1;
  loadRecipients();
}

function handleCurrentChange(val: number) {
  pagination.currentPage = val;
  loadRecipients();
}

async function process(
  action: "retry" | "accepted" | "rejected",
  row?: Record<string, any>
) {
  const current = review.value;
  if (
    !current ||
    busy.value ||
    loading.value ||
    !canEdit.value ||
    (row && !row.sendRecordId)
  )
    return;
  const retry = action === "retry";
  const accepted = action === "accepted";
  if (retry ? !current.retryable || (row && !row.retryable) : !row?.verifiable)
    return;
  busy.value = true;
  const scope = row
    ? `记录 #${row.sendRecordId}（${row.recipientEmail}）`
    : `整项任务的 ${current.retryable} 封明确失败邮件，不受列表筛选影响`;
  const confirm = retry
    ? row
      ? "仅重试这一封"
      : `重试 ${current.retryable} 封`
    : accepted
      ? "确认已接收"
      : "确认未接收";
  try {
    const ok = await ElMessageBox.confirm(
      retry
        ? `将重试${scope}。成功、待核实及无效地址均会跳过。请先排除故障。`
        : `请先查阅服务商投递记录。将${scope}标为服务商${accepted ? "已接收" : "未接收"}，该操作只更新结果，不会发送邮件。若尚不确定请取消。`,
      retry ? "核对重试范围" : "人工核实投递结果",
      {
        type: "warning",
        confirmButtonText: confirm,
        cancelButtonText: "取消",
        closeOnClickModal: false
      }
    ).then(
      () => true,
      () => false
    );
    if (!ok) return;
    try {
      if (retry) {
        const count = resultData(
          await retryMailSendTask(
            props.taskId,
            current.revision,
            row?.sendRecordId
          )
        );
        message(`已将 ${count} 封邮件重新排队`, { type: "success" });
      } else {
        resultData(
          await verifyDelivery(
            props.taskId,
            current.revision,
            row!.sendRecordId,
            accepted
          )
        );
        message("核实结果已登记，未重发。请稍后刷新查看汇总。", {
          type: "success"
        });
      }
    } catch (e) {
      message(getErrorMessage(e, "提交结果未确认，请核对最新状态"), {
        type: "error"
      });
    }
    await refresh();
    emit("changed");
  } finally {
    busy.value = false;
  }
}

onMounted(refresh);
</script>

<template>
  <el-result v-if="error" icon="warning" :title="error"
    ><template #extra
      ><el-button @click="refresh">重试</el-button></template
    ></el-result
  >
  <div v-else-if="!detail || !review" v-loading="loading" class="min-h-40" />
  <DetailPage v-else v-loading="loading">
    <DetailHeader :title="detail.taskName || '邮件发送任务'">
      <template #tags>
        <el-tag v-if="taskStatus" :type="taskStatus.tag as any" effect="light">
          {{ taskStatus.label }}
        </el-tag>
      </template>
      <template #subtitle>{{ detail.taskNo || "-" }}</template>
      <template #actions>
        <el-button :disabled="busy" @click="refresh">刷新进度</el-button>
        <el-button
          v-if="review.retryable && canEdit"
          :disabled="busy"
          type="warning"
          @click="process('retry')"
          >重试全部明确失败（{{ review.retryable }}）</el-button
        >
      </template>
    </DetailHeader>

    <DetailSummary :items="summaryItems" />

    <DetailSection
      title="投递诊断"
      description="统计覆盖整个任务，点击数量可查看对应收件人"
    >
      <div class="flex flex-wrap gap-2">
        <el-button :disabled="!detail.failedCount" @click="showStatus(2)"
          >明确失败 {{ detail.failedCount }}</el-button
        >
        <el-button :disabled="!review.uncertain" @click="showStatus(6)"
          >待核实 {{ review.uncertain }}</el-button
        >
        <el-button :disabled="!review.invalid" @click="showStatus(-1)"
          >无效地址 {{ review.invalid }}</el-button
        >
        <el-button link type="primary" @click="showStatus('')"
          >全部收件人</el-button
        >
      </div>
      <el-alert
        v-if="review.uncertain"
        class="mt-3!"
        title="待核实的邮件可能已送达，重试时会跳过。请先核对服务商记录。"
        type="warning"
        :closable="false"
        show-icon
      />
      <el-alert
        v-if="review.inconsistent"
        class="mt-3!"
        :title="`${review.inconsistent} 条记录状态未同步，已排除在重试范围外。请稍后刷新。`"
        type="info"
        :closable="false"
      />
      <div
        v-for="(count, code) in review.failures"
        :key="code"
        class="mt-3 flex flex-wrap items-center gap-2"
      >
        <el-tag effect="plain" type="danger"
          >{{ code }} · {{ count }} 封</el-tag
        >
        <span>{{ deliveryAdvice(String(code)) }}</span>
      </div>
    </DetailSection>
    <DetailSection
      title="收件人明细"
      :description="pagination.total ? `共 ${pagination.total} 人` : undefined"
      flush
    >
      <template #extra>
        <ReSelect
          v-model="filterStatus"
          placeholder="全部状态"
          size="small"
          class="w-[140px]!"
          :block="false"
          :options="recipientStatusOptions"
          @change="handleFilterChange"
        />
      </template>

      <div class="flex flex-wrap gap-2 p-3">
        <el-input
          v-model="name"
          clearable
          placeholder="搜索姓名"
          class="w-40!"
          @keyup.enter="handleFilterChange"
          @clear="handleFilterChange"
        />
        <el-input
          v-model="email"
          clearable
          placeholder="搜索邮箱"
          class="w-52!"
          @keyup.enter="handleFilterChange"
          @clear="handleFilterChange"
        />
        <el-button type="primary" plain @click="handleFilterChange"
          >查询收件人</el-button
        >
      </div>
      <el-alert
        v-if="recipientError"
        type="error"
        :closable="false"
        :title="recipientError"
        ><el-button link @click="loadRecipients">重试</el-button></el-alert
      >
      <el-table v-else v-loading="recipientLoading" :data="recipients">
        <template #empty
          ><ReTableEmpty
            v-if="!recipientLoading"
            title="尚无收件人明细"
            hint="查看任务状态和收件范围，任务生成明细后再刷新。"
            :filtered="filterStatus !== '' || !!name || !!email"
            @reset="
              name = '';
              email = '';
              filterStatus = '';
              handleFilterChange();
            "
        /></template>
        <el-table-column label="姓名" prop="recipientName" min-width="100">
          <template #default="{ row }">
            {{ row.recipientName || "-" }}
          </template>
        </el-table-column>
        <el-table-column label="邮箱" prop="recipientEmail" min-width="200">
          <template #default="{ row }">
            <span v-if="row.recipientEmail">{{ row.recipientEmail }}</span>
            <el-tag v-else type="info" size="small">未设置</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="130" align="center">
          <template #default="{ row }">
            <el-tag v-if="row.invalidReason" type="info" size="small">
              {{ invalidLabel(row.invalidReason) }}
            </el-tag>
            <el-tag
              v-else
              :type="(recipientStatusMap[row.status]?.tag ?? 'info') as any"
              size="small"
            >
              {{ recipientStatusMap[row.status]?.label ?? row.status }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column
          label="诊断信息"
          prop="errorMessage"
          min-width="200"
          show-overflow-tooltip
        >
          <template #default="{ row }">
            <div v-if="row.provider || row.sendAttempts">
              {{ row.provider || "服务商未记录" }} · 尝试
              {{ row.sendAttempts ?? 0 }} 次
            </div>
            <div v-if="row.nextRetryTime && row.status === 4">
              下次重试 {{ formatTime(row.nextRetryTime) }}
            </div>
            <div v-if="row.errorCode">{{ row.errorCode }}</div>
            {{ row.errorMessage || "" }}
          </template>
        </el-table-column>
        <el-table-column label="发送时间" min-width="160">
          <template #default="{ row }">
            {{ formatTime(row.sendTime) ?? "-" }}
          </template>
        </el-table-column>
        <el-table-column label="处理" min-width="165" fixed="right">
          <template #default="{ row }">
            <a
              v-if="row.sendRecordId && router.hasRoute('MailLog')"
              class="text-[var(--el-color-primary)]"
              :href="
                router.resolve({
                  name: 'MailLog',
                  query: { mailRecordId: String(row.sendRecordId) }
                }).href
              "
              target="_blank"
              rel="noopener noreferrer"
              >记录 #{{ row.sendRecordId }}</a
            >
            <span v-else-if="row.sendRecordId">#{{ row.sendRecordId }}</span>
            <div v-if="canEdit && row.retryable">
              <el-button
                link
                type="primary"
                :disabled="busy"
                @click="process('retry', row)"
                >单封重试</el-button
              >
            </div>
            <div v-if="canEdit && row.verifiable">
              <el-button
                type="primary"
                link
                :disabled="busy"
                @click="process('accepted', row)"
                >已接收</el-button
              >
              <el-button
                type="warning"
                link
                :disabled="busy"
                @click="process('rejected', row)"
                >未接收</el-button
              >
            </div>
          </template>
        </el-table-column>
      </el-table>

      <el-pagination
        v-if="!recipientError && pagination.total"
        class="recipient-pagination"
        :current-page="pagination.currentPage"
        :page-size="pagination.pageSize"
        :total="pagination.total"
        :page-sizes="[10, 20, 50]"
        layout="total, sizes, prev, pager, next"
        background
        @size-change="handleSizeChange"
        @current-change="handleCurrentChange"
      />
    </DetailSection>
    <DetailSection title="任务信息">
      <DetailFields :items="infoFields" :min-column-width="220" />
    </DetailSection>
  </DetailPage>
</template>

<style scoped>
.recipient-pagination {
  flex-wrap: wrap;
  justify-content: flex-end;
  padding: 12px 16px;
}
</style>

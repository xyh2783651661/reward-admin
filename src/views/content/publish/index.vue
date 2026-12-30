<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount, watch } from "vue";
import { useUserStoreHook } from "@/store/modules/user";
import { ElMessageBox } from "element-plus";
import {
  draftFrom,
  sameDraft,
  parseTags,
  copyText,
  review,
  draftKey,
  readDraft,
  type Draft
} from "./drafts";
import { getErrorMessage } from "@/utils/error";
import {
  onBeforeRouteLeave,
  onBeforeRouteUpdate,
  useRoute,
  useRouter
} from "vue-router";
import {
  PUBLISH_ROUTES,
  gotoPublishPlatform,
  gotoPublishRecords
} from "../publish-nav";
import {
  usePublishPackage,
  PACKAGE_STATUS_LABELS,
  SELECT_MODE_LABELS,
  TASK_PLATFORM_LABELS
} from "./hook";
import { useRenderIcon } from "@/components/ReIcon/src/hooks";
import { message } from "@/utils/message";
import { PureTableBar } from "@/components/RePureTableBar";
import ReSearchBar from "@/components/ReSearchBar/index.vue";
import TaskProgressDialog from "./components/TaskProgressDialog.vue";
import { preparePublishPackage } from "@/api/publish-package";

import View from "~icons/ep/view";
import ArrowLeft from "~icons/ep/arrow-left";
import Refresh from "~icons/ep/refresh";
import MagicStick from "~icons/ep/magic-stick";
import Picture from "~icons/ep/picture";
import CircleCheck from "~icons/ep/circle-check";
import DocumentCopy from "~icons/ep/document-copy";
import Check from "~icons/ep/check";
import Download from "~icons/ep/download";
import Setting from "~icons/ep/setting";
import Tickets from "~icons/ep/tickets";

defineOptions({
  name: "PublishPackage"
});

const tableRef = ref();
const router = useRouter();
const route = useRoute();
/** 页面自身路径：keep-alive 下离开后 route 会变成别的页面，据此忽略 */
const pagePath = route.path;

/**
 * 跳到发布记录页，看该「包 × 平台」的完整尝试历史。
 *
 * 这里只展示最后一次结果的快照，失败后被重试成功的话，前面的失败原因会被覆盖。
 * 追问「之前失败过几次、为什么」必须去流水页，且带上包与平台的过滤条件，
 * 免得用户过去还要重新筛一遍。
 */
function gotoPublishHistory(platformCode: string) {
  gotoPublishRecords(router, {
    packageId: detail.value?.id,
    platformCode
  });
}

const {
  loading,
  dataList,
  columns,
  searchFields,
  form,
  pagination,
  onSearch,
  handleStatusChange,
  resetForm,
  handleSizeChange,
  handleCurrentChange,
  view,
  detail,
  detailLoading,
  enabledPlatforms,
  loadPlatforms,
  openDetail,
  backToList,
  listError,
  resultsError,
  retryResults,
  detailError,
  activePackage,
  taskState,
  watchTask,
  generating,
  handleGenerate,
  handleForceRegenerate,
  confirming,
  handleConfirm,
  downloading,
  downloadingId,
  downloadLabel,
  handleDownload,
  handleExportJson,
  saving,
  contentOf,
  saveContent,
  pickerVisible,
  pickerLoading,
  pickerImages,
  pickerDate,
  pickerSelected,
  openPicker,
  togglePickerImage,
  submitPicker,
  pickerSubmitting,
  dayImageMap,
  formatDateTime,
  getDailyImageThumbnailUrl
} = usePublishPackage();

/** 文案状态中文标签 */
const CONTENT_STATUS_LABELS: Record<string, string> = {
  pending: "待生成",
  generated: "已生成",
  failed: "生成失败"
};

type TagType = "primary" | "success" | "warning" | "danger" | "info";

function contentStatusType(status?: string): TagType {
  const map: Record<string, TagType> = {
    pending: "info",
    generated: "success",
    failed: "danger"
  };
  return status ? (map[status] ?? "info") : "info";
}

/** 平台级发布状态：与包级状态分开，因为三个平台是分别发布的 */
const PUBLISH_STATUS_LABELS: Record<string, string> = {
  pending: "待发布",
  success: "已发布",
  failed: "发布失败"
};

function publishStatusType(status?: string): TagType {
  const map: Record<string, TagType> = {
    pending: "info",
    success: "success",
    failed: "danger"
  };
  return status ? (map[status] ?? "info") : "info";
}

/**
 * 任务进行中时，某平台在本次任务里的实时状态；无任务时返回 null。
 *
 * 与 contentOf(p.code).status 的区别：后者是落库结果，要等任务跑完刷新才有；
 * 这个是 SSE 推回来的即时状态，生成途中就能看到「谁在跑、谁已好」。
 */
function taskPlatformStatus(code: string): string | null {
  return taskState.value?.platforms?.find(p => p.code === code)?.status ?? null;
}

function taskPlatformTagType(status: string | null): TagType {
  const map: Record<string, TagType> = {
    pending: "info",
    running: "primary",
    success: "success",
    failed: "danger",
    skipped: "info"
  };
  return status ? (map[status] ?? "info") : "info";
}

function packageStatusType(status?: string): TagType {
  const map: Record<string, TagType> = {
    draft: "info",
    generated: "primary",
    ready: "success",
    publishing: "warning",
    published: "success",
    failed: "danger"
  };
  return status ? (map[status] ?? "info") : "info";
}

// ========== 文案编辑草稿 ==========
const user = useUserStoreHook();
const drafts = ref<Record<string, Draft>>({});
const bases = ref<Record<string, Draft>>({});
const recovered = ref<string[]>([]);
const storageFailed = ref(false);
const diffCode = ref("");
const changes = computed(() =>
  Object.keys(drafts.value).filter(
    code => !sameDraft(drafts.value[code], bases.value[code])
  )
);
const locked = computed(
  () => changes.value.length > 0 || Object.values(saving.value).some(Boolean)
);
function key(code: string) {
  return draftKey(user.username, detail.value.id, code);
}
function draftOf(code: string) {
  if (!drafts.value[code]) {
    const saved = draftFrom(contentOf(code));
    drafts.value[code] = { ...saved };
    bases.value[code] = saved;
  }
  return drafts.value[code];
}
function resetDrafts() {
  drafts.value = {};
  bases.value = {};
  recovered.value = [];
  diffCode.value = "";
  storageFailed.value = false;
}
function persist() {
  if (!detail.value || !user.username) return;
  try {
    for (const [code, draft] of Object.entries(drafts.value)) {
      if (sameDraft(draft, bases.value[code]))
        sessionStorage.removeItem(key(code));
      else
        sessionStorage.setItem(
          key(code),
          JSON.stringify({ base: bases.value[code], draft })
        );
    }
    storageFailed.value = false;
  } catch {
    storageFailed.value = true;
  }
}
watch(drafts, persist, { deep: true });
watch(
  detail,
  (current, prev) => {
    if (!current || String(current.id) !== String(prev?.id)) resetDrafts();
    if (!current) return;
    for (const p of enabledPlatforms()) {
      const code = p.code;
      if (changes.value.includes(code)) continue;
      const saved = draftFrom(contentOf(code));
      let cached: ReturnType<typeof readDraft>;
      try {
        if (user.username)
          cached = readDraft(sessionStorage.getItem(key(code)));
      } catch {
        storageFailed.value = true;
      }
      if (cached && !sameDraft(cached.draft, saved)) {
        drafts.value[code] = cached.draft;
        bases.value[code] = cached.base;
        if (!recovered.value.includes(code)) recovered.value.push(code);
      } else {
        drafts.value[code] = { ...saved };
        bases.value[code] = saved;
      }
    }
  },
  { flush: "sync" }
);
function conflict(code: string) {
  return (
    changes.value.includes(code) &&
    !sameDraft(bases.value[code], draftFrom(contentOf(code)))
  );
}
function discard(code: string) {
  const saved = draftFrom(contentOf(code));
  drafts.value[code] = { ...saved };
  bases.value[code] = saved;
  recovered.value = recovered.value.filter(c => c !== code);
  diffCode.value = "";
  persist();
}
async function handleSave(code: string) {
  if (!detail.value || saving.value[code]) return;
  const id = detail.value.id;
  if (conflict(code)) {
    try {
      await ElMessageBox.confirm(
        "服务端文案已变化。确定用当前草稿覆盖吗？",
        "确认覆盖",
        { type: "warning" }
      );
    } catch {
      return;
    }
  }
  if (detail.value?.id !== id) return;
  const d = { ...draftOf(code) };
  try {
    await saveContent(code, { ...d, tags: parseTags(d.tags) });
    if (detail.value?.id !== id) return;
    if (sameDraft(d, drafts.value[code])) discard(code);
    else {
      bases.value[code] = draftFrom(contentOf(code));
      persist();
    }
  } catch (e) {
    message(getErrorMessage(e, "保存失败，已保留草稿"), { type: "error" });
  }
}
async function copyContent(code: string) {
  const text = copyText(draftOf(code), contentOf(code)?.creditLine);
  if (!text) return message("该平台暂无文案", { type: "warning" });
  try {
    await navigator.clipboard.writeText(text);
    message(
      changes.value.includes(code) ? "已复制当前草稿" : "已复制到剪贴板",
      { type: "success" }
    );
  } catch {
    message("复制失败，请手动选择文本复制", { type: "error" });
  }
}
function protectTab(e: BeforeUnloadEvent) {
  if (route.path === pagePath && changes.value.length) {
    persist();
    e.preventDefault();
    e.returnValue = "";
  }
}
onMounted(() => window.addEventListener("beforeunload", protectTab));
onBeforeUnmount(() => window.removeEventListener("beforeunload", protectTab));
async function allowLeave() {
  if (!changes.value.length) return true;
  persist();
  try {
    await ElMessageBox.confirm(
      storageFailed.value || !user.username
        ? "草稿暂存失败，离开将丢失修改。"
        : "修改尚未提交，已暂存在此标签页。关闭标签页会丢失草稿。",
      "离开编辑页？",
      {
        confirmButtonText: "离开",
        cancelButtonText: "继续编辑",
        type: "warning"
      }
    );
    return true;
  } catch {
    return false;
  }
}
onBeforeRouteLeave(allowLeave);
onBeforeRouteUpdate((to, from) =>
  to.query.packageId !== from.query.packageId ? allowLeave() : true
);
const checks = computed(() =>
  detailPlatforms.value
    .filter(p => p.enabled === 1 && p.assetType !== "video")
    .map(p => {
      const c = contentOf(p.code);
      const issues = review(
        p,
        drafts.value[p.code] ?? draftFrom(c),
        c?.status === "generated",
        changes.value.includes(p.code)
      );
      return { name: p.name, code: p.code, issues };
    })
);
const missingImages = computed(() => !detail.value?.images?.length);
const incomplete = computed(
  () =>
    missingImages.value ||
    !checks.value.length ||
    checks.value.some(c => c.issues.length)
);
const serverText = computed(() =>
  copyText(draftFrom(contentOf(diffCode.value)))
);
const editingText = computed(() =>
  diffCode.value && drafts.value[diffCode.value]
    ? copyText(drafts.value[diffCode.value])
    : ""
);

// ========== 准备内容包 ==========
const createVisible = ref(false);
const createDate = ref<string>("");
const createSubmitting = ref(false);

function openCreate() {
  createDate.value = "";
  createVisible.value = true;
}

/**
 * 不传 imageIds，由 AI 从当日图片中选举。
 * 想自己挑就先进详情再用「换一批图」勾选——后端按空集合判断，
 * 传空数组同样走 AI 选举，��以这里不提供"不选图"的选项。
 */
async function submitCreate() {
  createSubmitting.value = true;
  try {
    // 接口返回的是异步任务而非内容包：选图是一次真实的 LLM 调用。
    // 包 ID 要等任务跑完从状���里回读，因���这里订阅进度而不是直接取 data.id。
    const { data } = await preparePublishPackage({
      date: createDate.value || undefined
    });
    createVisible.value = false;
    if (!data?.taskId) return;

    const final = await watchTask(data.taskId);
    if (final?.status === "FAILED") {
      message(`准备失败：${final.error ?? "未知错误"}`, { type: "error" });
    } else if (final?.packageId) {
      await viewDetail(final.packageId);
      message("内容包已准备", { type: "success" });
    }
  } finally {
    createSubmitting.value = false;
    taskState.value = null;
  }
}

// ========== 详情视图 ==========
const activeTab = ref("");
const detailPlatforms = computed(() => enabledPlatforms());

/** 进入详情：清空上次草稿，并把 Tab 定位到第一个平台 */
function fromRecords() {
  const previous = window.history.state?.back;
  return Boolean(
    route.query.packageId &&
    window.history.state?.fromPublishRecords &&
    typeof previous === "string" &&
    previous.split("?")[0] === PUBLISH_ROUTES.record
  );
}

async function returnToList() {
  if (fromRecords()) {
    router.back();
    return;
  }
  if (route.query.packageId) {
    const query = { ...route.query };
    delete query.packageId;
    delete query.platformCode;
    await router.replace({ path: pagePath, query });
    return;
  }
  if (await allowLeave()) backToList();
}

async function viewDetail(id: number) {
  await openDetail(id);
  if (String(activePackage.value) !== String(id)) return;
  activeTab.value = detailPlatforms.value[0]?.code ?? "";
}

/**
 * 从发布记录页点「内容包」跳过来时，query 带着 packageId / platformCode，
 * 直接进入该包详情并定位到对应平台 Tab，不用再回列表里翻。
 */
async function openFromQuery() {
  const id = Number(route.query.packageId);
  if (!Number.isFinite(id) || id <= 0) return;
  await viewDetail(id);
  if (activePackage.value !== id || route.path !== pagePath) return;
  const code = route.query.platformCode;
  if (
    typeof code === "string" &&
    detailPlatforms.value.some(p => p.code === code)
  ) {
    activeTab.value = code;
  }
}

onMounted(async () => {
  await loadPlatforms();
  await onSearch();
  await openFromQuery();
});

// 页面被缓存复用时不会再触发 onMounted，靠 query 变化接力
watch(
  () => route.query,
  () => {
    if (route.path !== pagePath) return;
    if (route.query.packageId) void openFromQuery();
    else if (view.value === "detail") backToList();
  }
);
</script>

<template>
  <div class="main">
    <!-- ==================== 列表视图 ==================== -->
    <template v-if="view === 'list'">
      <el-tag
        v-if="form.createdThrough"
        closable
        @close="
          form.createdThrough = undefined;
          handleStatusChange();
        "
        >创建时间从当日零时至
        {{ form.createdThrough.replace("T", " ") }}</el-tag
      >
      <ReSearchBar
        v-model="form"
        :fields="searchFields"
        :loading="loading"
        @search="handleStatusChange"
        @reset="resetForm"
      />

      <el-alert
        v-if="resultsError || listError"
        type="warning"
        :title="listError || resultsError"
        :closable="false"
        show-icon
      >
        <el-button
          type="primary"
          link
          @click="listError ? onSearch() : retryResults()"
          >重试</el-button
        >
      </el-alert>
      <PureTableBar title="发布内容包" :columns="columns" @refresh="onSearch">
        <template #buttons>
          <el-button
            v-perms="'publishPackage:index:platform'"
            :icon="useRenderIcon(Setting)"
            @click="router.push('/publish/platform')"
          >
            平台管理
          </el-button>
          <el-button
            v-perms="'publishPackage:index:prepare'"
            type="primary"
            :icon="useRenderIcon(MagicStick)"
            @click="openCreate"
          >
            准备内容包
          </el-button>
        </template>
        <template v-slot="{ size, dynamicColumns }">
          <pure-table
            ref="tableRef"
            row-key="id"
            align-whole="center"
            table-layout="fixed"
            adaptive
            showOverflowTooltip
            :adaptiveConfig="{ offsetBottom: 108 }"
            :loading="loading"
            :data="dataList"
            :columns="dynamicColumns"
            :pagination="{ ...pagination, size }"
            :header-cell-style="{
              background: 'var(--el-fill-color-light)'
            }"
            @page-size-change="handleSizeChange"
            @page-current-change="handleCurrentChange"
          >
            <template #operation="{ row }">
              <el-button
                class="reset-margin outline-hidden!"
                link
                type="primary"
                :size="size"
                :icon="useRenderIcon(View)"
                @click="viewDetail(row.id)"
              >
                详情
              </el-button>
              <el-button
                class="reset-margin outline-hidden!"
                link
                type="primary"
                :size="size"
                :icon="useRenderIcon(Tickets)"
                @click="gotoPublishRecords(router, { packageId: row.id })"
              >
                发布记录
              </el-button>
              <el-button
                v-perms="'publishPackage:index:download'"
                class="reset-margin outline-hidden!"
                link
                type="warning"
                :size="size"
                :icon="useRenderIcon(Download)"
                :loading="downloadingId === row.id"
                :disabled="downloading && downloadingId !== row.id"
                @click="handleDownload(row)"
              >
                {{ downloadingId === row.id ? downloadLabel : "下载" }}
              </el-button>
            </template>
          </pure-table>
        </template>
      </PureTableBar>
    </template>

    <!-- ==================== 详情视图 ==================== -->
    <el-result
      v-else-if="detailError"
      icon="warning"
      title="内容包详情加载失败"
      :sub-title="detailError"
    >
      <template #extra>
        <el-button @click="returnToList">{{
          fromRecords() ? "返回发布记录" : "返回列表"
        }}</el-button>
        <el-button
          v-if="activePackage"
          type="primary"
          @click="
            route.query.packageId ? openFromQuery() : viewDetail(activePackage)
          "
          >重试</el-button
        >
      </template>
    </el-result>
    <el-card v-else v-loading="detailLoading" shadow="never">
      <template #header>
        <div class="detail-header">
          <div class="detail-title">
            <el-button
              link
              :icon="useRenderIcon(ArrowLeft)"
              @click="returnToList"
            >
              {{ fromRecords() ? "返回发布记录" : "返回列表" }}
            </el-button>
            <span class="date">{{ detail?.bizDate || "-" }}</span>
            <el-tag
              size="small"
              :type="packageStatusType(detail?.status)"
              effect="plain"
            >
              {{ PACKAGE_STATUS_LABELS[detail?.status] || "草稿" }}
            </el-tag>
            <el-tag size="small" type="info" effect="plain">
              {{ SELECT_MODE_LABELS[detail?.selectMode] || "-" }}
            </el-tag>
            <span v-if="detail?.theme" class="theme">{{ detail.theme }}</span>
          </div>
          <div class="detail-actions">
            <el-button
              v-perms="'publishPackage:index:prepare'"
              :icon="useRenderIcon(Picture)"
              :disabled="locked"
              @click="openPicker()"
            >
              换一批图
            </el-button>
            <el-button
              v-perms="'publishPackage:index:generate'"
              type="primary"
              :loading="generating"
              :icon="useRenderIcon(Refresh)"
              :disabled="locked"
              @click="handleGenerate()"
            >
              生成文案
            </el-button>
            <el-button
              v-perms="'publishPackage:index:generate'"
              :loading="generating"
              :icon="useRenderIcon(MagicStick)"
              :disabled="locked"
              @click="handleForceRegenerate"
            >
              强制重生成
            </el-button>
            <el-button
              v-perms="'publishPackage:index:confirm'"
              type="success"
              :loading="confirming"
              :disabled="
                locked || incomplete || generating || detail?.status === 'ready'
              "
              :icon="useRenderIcon(CircleCheck)"
              @click="handleConfirm"
            >
              {{ detail?.status === "ready" ? "已确认" : "确认发布" }}
            </el-button>
            <el-button
              v-perms="'publishPackage:index:download'"
              type="warning"
              :loading="downloading && downloadingId === detail?.id"
              :disabled="
                locked || (downloading && downloadingId !== detail?.id)
              "
              :icon="useRenderIcon(Download)"
              @click="handleDownload()"
            >
              {{
                downloading && downloadingId === detail?.id
                  ? downloadLabel
                  : "下载资源包"
              }}
            </el-button>
            <el-button
              v-perms="'publishPackage:index:download'"
              :icon="useRenderIcon(DocumentCopy)"
              :disabled="locked"
              @click="handleExportJson()"
            >
              复制清单 JSON
            </el-button>
          </div>
        </div>
      </template>

      <section v-if="detail" class="preflight" aria-label="发布前检查">
        <b>发布前检查</b>
        <span v-if="missingImages">尚未选图</span
        ><span v-if="!checks.length">暂无已启用的图文平台</span>
        <el-button
          v-for="item in checks"
          :key="item.code"
          link
          :type="item.issues.length ? 'warning' : 'success'"
          @click="activeTab = item.code"
        >
          {{ item.name }} · {{ item.issues.join("、") || "已通过" }}
        </el-button>
        <p v-if="changes.length" role="status">
          {{
            storageFailed || !user.username
              ? "无法暂存，请及时保存"
              : recovered.length
                ? "已恢复此标签页的草稿"
                : "草稿已暂存在此标签页"
          }}。请保存或放弃修改后再生成、导出或确认发布。
        </p>
      </section>
      <el-dialog
        :model-value="!!diffCode"
        title="文案对比"
        width="min(840px, 94vw)"
        append-to-body
        @close="diffCode = ''"
      >
        <div class="compare">
          <section>
            <b>服务端版本</b>
            <pre>{{ serverText || "空" }}</pre>
          </section>
          <section>
            <b>当前草稿</b>
            <pre>{{ editingText || "空" }}</pre>
          </section>
        </div>
      </el-dialog>
      <div v-if="detail" class="detail-body">
        <!-- 左：图片序列 -->
        <div class="image-col">
          <div class="col-title">发布图序</div>
          <div
            v-for="(img, idx) in detail.images ?? []"
            :key="img.id"
            class="image-item"
          >
            <div class="order-badge">{{ idx + 1 }}</div>
            <el-image
              :src="getDailyImageThumbnailUrl(img.dailyImageId)"
              :preview-src-list="
                (detail.images ?? []).map(i =>
                  getDailyImageThumbnailUrl(i.dailyImageId)
                )
              "
              :initial-index="idx"
              fit="cover"
              class="thumb"
            />
            <div class="image-meta">
              <div class="name">
                {{ dayImageMap[img.dailyImageId]?.originalName || "-" }}
              </div>
              <div v-if="img.selectReason" class="reason">
                {{ img.selectReason }}
              </div>
              <div
                v-if="dayImageMap[img.dailyImageId]?.authorName"
                class="author"
              >
                {{ dayImageMap[img.dailyImageId]?.authorName }}
              </div>
            </div>
          </div>
          <el-empty
            v-if="!(detail.images ?? []).length"
            description="包内暂无图片"
            :image-size="60"
          />
        </div>

        <!-- 右：平台文案 -->
        <div class="content-col">
          <div class="col-title">平台文案</div>
          <el-tabs v-model="activeTab">
            <el-tab-pane
              v-for="p in detailPlatforms"
              :key="p.code"
              :label="p.name"
              :name="p.code"
            >
              <template #label>
                <span>
                  {{ p.name }}
                  <el-tag
                    size="small"
                    :type="contentStatusType(contentOf(p.code)?.status)"
                    effect="plain"
                  >
                    {{
                      CONTENT_STATUS_LABELS[
                        contentOf(p.code)?.status ?? "pending"
                      ]
                    }}
                  </el-tag>
                  <el-tag
                    v-if="contentOf(p.code)?.edited === 1"
                    size="small"
                    type="warning"
                    effect="plain"
                  >
                    已改
                  </el-tag>
                  <el-tag
                    v-if="
                      contentOf(p.code)?.publishStatus &&
                      contentOf(p.code)?.publishStatus !== 'pending'
                    "
                    size="small"
                    :type="publishStatusType(contentOf(p.code)?.publishStatus)"
                    effect="dark"
                  >
                    {{
                      PUBLISH_STATUS_LABELS[
                        contentOf(p.code)?.publishStatus ?? ""
                      ] || contentOf(p.code)?.publishStatus
                    }}
                  </el-tag>
                  <!-- 任务进行中：平台级实时状态，让用户看清每个平台各自到哪一步 -->
                  <el-tag
                    v-if="taskPlatformStatus(p.code)"
                    size="small"
                    :type="taskPlatformTagType(taskPlatformStatus(p.code))"
                    effect="dark"
                  >
                    {{ TASK_PLATFORM_LABELS[taskPlatformStatus(p.code)] }}
                  </el-tag>
                </span>
              </template>

              <div class="pane">
                <div class="hint">
                  标题 ≤ {{ p.titleMax }} 字 · 正文 {{ p.contentMin }}–{{
                    p.contentMax
                  }}
                  字 · 标签 {{ p.tagMin }}–{{ p.tagMax }} 个
                  <el-button
                    link
                    type="primary"
                    size="small"
                    @click="gotoPublishPlatform(router, p.code)"
                  >
                    调整平台配置
                  </el-button>
                </div>

                <div class="field">
                  <div class="field-label">标题</div>
                  <el-input
                    v-model="draftOf(p.code).title"
                    :maxlength="p.titleMax"
                    show-word-limit
                    placeholder="尚未生成"
                  />
                </div>

                <div class="field">
                  <div class="field-label">正文</div>
                  <el-input
                    v-model="draftOf(p.code).content"
                    type="textarea"
                    :rows="8"
                    :maxlength="p.contentMax"
                    show-word-limit
                    placeholder="尚未生成"
                  />
                </div>

                <div class="field">
                  <div class="field-label">话题标签（空格分隔）</div>
                  <el-input
                    v-model="draftOf(p.code).tags"
                    placeholder="尚未生成"
                  />
                </div>

                <div v-if="contentOf(p.code)?.creditLine" class="credit-line">
                  {{ contentOf(p.code)?.creditLine }}
                </div>
                <div v-else class="credit-missing">
                  无图片版权信息，发布时不会附带署名
                </div>

                <!--
                  发布结果：自动发布跑在无人值守的 Windows 机器上，这里是第一时间
                  看到「到底发出去了没有」的地方。注意这里展示的是【最后一次】结果的
                  快照——之前失败过的记录会被覆盖，完整历史要点「发布历史」去流水页看。
                -->
                <div
                  v-if="
                    contentOf(p.code)?.publishStatus &&
                    contentOf(p.code)?.publishStatus !== 'pending'
                  "
                  class="publish-result"
                >
                  <div class="result-head">
                    <span class="field-label">发布结果</span>
                    <el-tag
                      size="small"
                      :type="
                        publishStatusType(contentOf(p.code)?.publishStatus)
                      "
                      effect="dark"
                    >
                      {{
                        PUBLISH_STATUS_LABELS[
                          contentOf(p.code)?.publishStatus ?? ""
                        ] || contentOf(p.code)?.publishStatus
                      }}
                    </el-tag>
                    <span
                      v-if="contentOf(p.code)?.publishTime"
                      class="result-time"
                    >
                      {{ formatDateTime(contentOf(p.code)?.publishTime) }}
                    </span>
                    <el-button
                      link
                      type="primary"
                      @click="gotoPublishHistory(p.code)"
                    >
                      发布历史
                    </el-button>
                  </div>
                  <div
                    v-if="contentOf(p.code)?.publishStatus === 'failed'"
                    class="result-reason"
                  >
                    {{
                      contentOf(p.code)?.publishMessage ||
                      "（外部程序未上报原因）"
                    }}
                  </div>
                  <el-link
                    v-if="contentOf(p.code)?.externalUrl"
                    class="result-link"
                    :href="contentOf(p.code)?.externalUrl"
                    target="_blank"
                    type="primary"
                  >
                    {{ contentOf(p.code)?.externalUrl }}
                  </el-link>
                </div>

                <div v-if="changes.includes(p.code)" class="preflight">
                  <span>{{
                    conflict(p.code) ? "服务端版本已变化" : "未保存"
                  }}</span>
                  <el-button link type="primary" @click="diffCode = p.code"
                    >对比文案</el-button
                  >
                  <el-popconfirm
                    title="放弃本平台修改，恢复服务端版本？"
                    @confirm="discard(p.code)"
                  >
                    <template #reference
                      ><el-button link :disabled="saving[p.code]"
                        >放弃修改</el-button
                      ></template
                    ></el-popconfirm
                  >
                </div>
                <div class="pane-actions">
                  <el-button
                    v-perms="'publishPackage:index:edit'"
                    :loading="saving[p.code]"
                    :icon="useRenderIcon(Check)"
                    @click="handleSave(p.code)"
                  >
                    保存修改
                  </el-button>
                  <el-button
                    type="primary"
                    :icon="useRenderIcon(DocumentCopy)"
                    @click="copyContent(p.code)"
                  >
                    一键复制
                  </el-button>
                  <el-button
                    v-perms="'publishPackage:index:generate'"
                    :loading="generating"
                    :icon="useRenderIcon(Refresh)"
                    :disabled="locked"
                    @click="handleGenerate([p.code], true)"
                  >
                    重生成该平台
                  </el-button>
                </div>
              </div>
            </el-tab-pane>
          </el-tabs>
        </div>
      </div>
    </el-card>

    <!-- ==================== 换图抽屉 ==================== -->
    <el-drawer
      v-model="pickerVisible"
      :title="`选择发布图片 · ${pickerDate || '今日'}`"
      size="60%"
    >
      <div v-loading="pickerLoading">
        <el-alert
          type="info"
          :closable="false"
          show-icon
          class="picker-tip"
          description="勾选顺序即发布图序。确认后仅重建选图，已人工修改的文案不会被覆盖。"
        />
        <div class="picker-grid">
          <div
            v-for="img in pickerImages"
            :key="img.id"
            class="picker-item"
            :class="{ selected: pickerSelected.includes(img.id) }"
            @click="togglePickerImage(img.id)"
          >
            <el-image
              :src="getDailyImageThumbnailUrl(img.id)"
              fit="cover"
              class="picker-thumb"
            />
            <div class="picker-meta">
              <div class="picker-name">{{ img.originalName || "-" }}</div>
              <div class="picker-sub">
                <el-tag
                  v-if="pickerSelected.includes(img.id)"
                  size="small"
                  type="success"
                  effect="dark"
                >
                  {{ pickerSelected.indexOf(img.id) + 1 }}
                </el-tag>
                <span v-if="img.authorName">{{ img.authorName }}</span>
                <span v-if="img.visionStatus !== 1" class="warn">
                  无视觉描述
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
      <template #footer>
        <div class="drawer-footer">
          <span class="count">已选 {{ pickerSelected.length }} 张</span>
          <div>
            <el-button @click="pickerVisible = false">取消</el-button>
            <el-button
              type="primary"
              :loading="pickerSubmitting"
              :disabled="!pickerSelected.length"
              @click="submitPicker"
            >
              确认选图
            </el-button>
          </div>
        </div>
      </template>
    </el-drawer>

    <!-- ==================== 准备内容包 ==================== -->
    <el-dialog v-model="createVisible" title="准备内容包" width="440px">
      <el-form label-width="88px">
        <el-form-item label="业务日期">
          <el-date-picker
            v-model="createDate"
            type="date"
            value-format="YYYY-MM-DD"
            placeholder="留空表示今天"
            style="width: 100%"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="createVisible = false">取消</el-button>
        <el-button
          type="primary"
          :loading="createSubmitting"
          @click="submitCreate"
        >
          确定
        </el-button>
      </template>
    </el-dialog>

    <!--
      生成 / 选图进行中的实时进度。
      这两类任务都要调 LLM，是分钟级耗时；独立弹窗保证在列表页（准备内容包）
      与详情页（生成文案、换图）都能看到进度，而不是只在详情头部才有。
    -->
    <TaskProgressDialog :state="taskState" />
  </div>
</template>

<style scoped lang="scss">
.main {
  margin: 12px;
}

.detail-header {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  align-items: center;
  justify-content: space-between;
}

.detail-title {
  display: flex;
  gap: 10px;
  align-items: center;

  .date {
    font-size: var(--ra-font-md);
    font-weight: 500;
  }

  .theme {
    font-size: var(--ra-font-sm);
    color: var(--el-text-color-secondary);
  }
}

.detail-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.detail-body {
  display: flex;
  gap: 20px;
  align-items: flex-start;

  @media (width <= 1100px) {
    flex-direction: column;
  }
}

.image-col {
  flex: 0 0 260px;
}

.content-col {
  flex: 1;
  min-width: 0;
}

.col-title {
  margin-bottom: 12px;
  font-size: var(--ra-font-base);
  font-weight: 500;
  color: var(--el-text-color-primary);
}

.image-item {
  position: relative;
  margin-bottom: 14px;
}

.order-badge {
  position: absolute;
  top: 6px;
  left: 6px;
  z-index: 2;
  width: 20px;
  height: 20px;
  font-size: var(--ra-font-xs);
  font-weight: 500;
  line-height: 20px;
  color: #fff;
  text-align: center;
  background: rgb(0 0 0 / 55%);
  border-radius: 50%;
}

.thumb {
  width: 100%;
  height: 160px;
  background: var(--el-fill-color-light);
  border-radius: var(--ra-radius-md);
}

.image-meta {
  margin-top: 6px;
  font-size: var(--ra-font-xs);
  color: var(--el-text-color-secondary);

  .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .reason {
    margin-top: 2px;
    color: var(--el-color-primary);
  }

  .author {
    margin-top: 2px;
    color: var(--el-text-color-tertiary);
  }
}

.pane {
  .hint {
    margin-bottom: 14px;
    font-size: var(--ra-font-xs);
    color: var(--el-text-color-tertiary);
  }

  .field {
    margin-bottom: 14px;
  }

  .field-label {
    margin-bottom: 6px;
    font-size: var(--ra-font-sm);
    color: var(--el-text-color-regular);
  }
}

.credit-line {
  padding: 8px 10px;
  margin-bottom: 14px;
  font-size: var(--ra-font-xs);
  color: var(--el-color-success);
  background: var(--el-color-success-light-9);
  border-radius: var(--ra-radius-md);
}

.credit-missing {
  padding: 8px 10px;
  margin-bottom: 14px;
  font-size: var(--ra-font-xs);
  color: var(--el-text-color-tertiary);
  background: var(--el-fill-color-light);
  border-radius: var(--ra-radius-md);
}

.pane-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

/* 发布结果区块：失败时用红色底强调，因为它需要人立刻处理 */
.publish-result {
  padding: 10px 12px;
  margin-bottom: 14px;
  background: var(--el-fill-color-light);
  border-radius: var(--ra-radius-md);
}

.result-head {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.result-time {
  font-size: var(--ra-font-xs);
  color: var(--el-text-color-secondary);
}

.result-reason {
  max-height: 160px;
  padding: 8px;
  margin-top: 8px;
  overflow: auto;
  font-family: monospace;
  font-size: var(--ra-font-xs);
  line-height: 1.6;
  color: var(--el-color-danger);
  word-break: break-all;
  white-space: pre-wrap;
  background: var(--el-color-danger-light-9);
  border-radius: var(--ra-radius-sm);
}

.result-link {
  display: block;
  margin-top: 8px;
  font-size: var(--ra-font-xs);
  word-break: break-all;
}

.picker-tip {
  margin-bottom: 14px;
}

.picker-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 12px;
}

.picker-item {
  cursor: pointer;
  border: 2px solid transparent;
  border-radius: var(--ra-radius-md);
  transition: border-color 0.15s;

  &.selected {
    border-color: var(--el-color-primary);
  }
}

.picker-thumb {
  width: 100%;
  height: 120px;
  background: var(--el-fill-color-light);
  border-radius: var(--ra-radius-md);
}

.picker-meta {
  margin-top: 4px;
  font-size: var(--ra-font-xs);
}

.picker-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.picker-sub {
  display: flex;
  gap: 6px;
  align-items: center;
  margin-top: 2px;
  font-size: var(--ra-font-2xs);
  color: var(--el-text-color-tertiary);

  .warn {
    color: var(--el-color-warning);
  }
}

.drawer-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;

  .count {
    font-size: var(--ra-font-sm);
    color: var(--el-text-color-secondary);
  }
}

.preflight {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 14px;
  align-items: center;
  padding: 12px;
  margin-bottom: 14px;
  font-size: 14px;
  background: var(--el-fill-color-light);
  border-radius: 8px;
}

.preflight p {
  flex-basis: 100%;
  margin: 0;
  color: var(--el-text-color-regular);
}

.compare {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(270px, 100%), 1fr));
  gap: 16px;
}

.compare pre {
  max-height: 55vh;
  padding: 12px;
  overflow: auto;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
  background: var(--el-fill-color-light);
}
</style>

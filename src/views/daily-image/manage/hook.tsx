import { usePageSize } from "@/hooks/usePageSize";
import { visionFilter } from "./vision";
import { invertPage } from "./selection";
import { getErrorMessage, resultData } from "@/utils/error";
import { h, ref, reactive, computed, onMounted, onUnmounted, watch } from "vue";
import { message } from "@/utils/message";
import { DownloadError, useDownload, saveDownload } from "@/hooks/useDownload";
import { ElMessageBox, ElNotification } from "element-plus";
import { openImageViewer } from "@/components/ReImageViewer";
import {
  batchImageRemark,
  getDailyImagePage,
  getDailyImageDetail,
  uploadDailyImage,
  deleteDailyImage,
  batchDeleteDailyImage,
  batchDownloadDailyImages,
  getBatchDownloadLinks,
  updateDailyImageRemark,
  regenerateDailyImageVision,
  resetFailedVision,
  getDailyImageThumbnailUrl,
  getDailyImagePreviewUrl,
  downloadDailyImage,
  getDailyImageOptions
} from "@/api/daily-image";
import type { DailyImage } from "@/api/daily-image";
import type { PaginationProps } from "@pureadmin/table";

export type DailyImageItem = DailyImage;

export type UploadTask = {
  uid: number;
  name: string;
  size: number;
  status: "pending" | "uploading" | "success" | "error";
  errorMsg?: string;
};

export type GridDensity = "large" | "medium" | "small";

const DENSITY_STORAGE_KEY = "daily-image-grid-density";

import { useRoute } from "vue-router";
export function useDailyImage() {
  const route = useRoute(),
    path = route.path;
  // ========== 列表与查询 ==========
  const loading = ref(true);
  const dataList = ref<DailyImageItem[]>([]);

  const { initialSize, saveSize } = usePageSize(30);
  const form = reactive({
    source: "",
    duplicates: false,
    createdDate: "" as string | null,
    visionStatus: visionFilter(route.query.visionStatus),
    current: 1,
    size: initialSize
  });

  const sourceOptions = ref<Array<{ value: any; label: string }>>([]);

  const loadError = ref("");
  const keyword = ref("");

  const pagination = reactive<PaginationProps>({
    total: 0,
    pageSize: form.size,
    currentPage: 1,
    background: true
  });

  let searchSeq = 0;
  let debounce: ReturnType<typeof setTimeout>;
  watch(
    () => keyword.value.trim(),
    text => {
      clearTimeout(debounce);
      ++searchSeq;
      form.current = 1;
      loading.value = true;
      if (!text) void onSearch();
      else debounce = setTimeout(onSearch, 300);
    }
  );

  async function onSearch() {
    clearTimeout(debounce);
    const seq = ++searchSeq;
    loading.value = true;
    try {
      const data = resultData(
        await getDailyImagePage<DailyImageItem>({
          ...form,
          createdDate: form.createdDate || undefined,
          keyword: keyword.value.trim() || undefined
        })
      );
      if (seq !== searchSeq) return;
      loadError.value = "";
      dataList.value = data.records;
      if (!data.records.length && Number(data.total) > 0 && form.current > 1) {
        form.current = Math.max(1, Math.ceil(Number(data.total) / form.size));
        if (form.current < Number(data.current)) return onSearch();
      }
      lastToggledId.value = null;
      pagination.total = Number(data.total);
      pagination.pageSize = Number(data.size ?? form.size);
      pagination.currentPage = Number(data.current ?? form.current);
    } catch (e) {
      if (seq !== searchSeq) return;
      loadError.value = getErrorMessage(e, "图片加载失败");
      dataList.value = [];
      pagination.total = 0;
    } finally {
      if (seq === searchSeq) loading.value = false;
    }
  }

  const visionRevision = ref(0);
  const filtered = computed(
    () =>
      !!(
        keyword.value.trim() ||
        form.source ||
        form.duplicates ||
        form.createdDate ||
        form.visionStatus != null
      )
  );
  function filterVision(date = "", status?: number) {
    form.source = "";
    form.duplicates = false;
    form.createdDate = date;
    form.visionStatus = status;
    const needsSearch = !keyword.value.trim();
    keyword.value = "";
    if (needsSearch) handleSourceChange();
  }
  function refreshLibrary() {
    ++visionRevision.value;
    return onSearch();
  }
  function handleSourceChange() {
    form.current = 1;
    onSearch();
  }

  function handleSizeChange(val: number) {
    saveSize(val);
    form.size = val;
    form.current = 1;
    onSearch();
  }

  function handleCurrentChange(val: number) {
    form.current = val;
    onSearch();
  }

  // ========== 网格密度 ==========
  const density = ref<GridDensity>(
    (localStorage.getItem(DENSITY_STORAGE_KEY) as GridDensity) || "medium"
  );

  function setDensity(val: GridDensity) {
    density.value = val;
    localStorage.setItem(DENSITY_STORAGE_KEY, val);
  }

  // ========== 选中交互 ==========
  const selectedIds = ref<number[]>([]);
  /** 上一次点击勾选框的图片 id（Shift 范围选择锚点） */
  const lastToggledId = ref<number | null>(null);

  const selectedCount = computed(() => selectedIds.value.length);
  const hasSelection = computed(() => selectedCount.value > 0);

  const isAllSelected = computed(
    () =>
      dataList.value.length > 0 &&
      dataList.value.every(item => selectedIds.value.includes(item.id))
  );

  const isIndeterminate = computed(
    () =>
      dataList.value.some(item => isSelected(item.id)) && !isAllSelected.value
  );

  function isSelected(id: number) {
    return selectedIds.value.includes(id);
  }

  /** 勾选框点击：支持 Shift 范围选择 */
  function toggleSelect(id: number, event?: MouseEvent | KeyboardEvent) {
    const list = dataList.value;
    if (event?.shiftKey && lastToggledId.value !== null) {
      const fromIndex = list.findIndex(i => i.id === lastToggledId.value);
      const toIndex = list.findIndex(i => i.id === id);
      if (fromIndex > -1 && toIndex > -1) {
        const [start, end] =
          fromIndex < toIndex ? [fromIndex, toIndex] : [toIndex, fromIndex];
        const rangeIds = list.slice(start, end + 1).map(i => i.id);
        const set = new Set(selectedIds.value);
        rangeIds.forEach(rid => set.add(rid));
        selectedIds.value = Array.from(set);
        lastToggledId.value = id;
        return;
      }
    }
    const index = selectedIds.value.indexOf(id);
    if (index > -1) {
      selectedIds.value.splice(index, 1);
    } else {
      selectedIds.value.push(id);
    }
    lastToggledId.value = id;
  }

  function selectAllOnPage() {
    const set = new Set(selectedIds.value);
    dataList.value.forEach(item => set.add(item.id));
    selectedIds.value = Array.from(set);
  }

  function toggleSelectAll() {
    if (isAllSelected.value) {
      const pageIds = new Set(dataList.value.map(i => i.id));
      selectedIds.value = selectedIds.value.filter(id => !pageIds.has(id));
    } else {
      selectAllOnPage();
    }
  }

  function invertSelection() {
    selectedIds.value = invertPage(
      selectedIds.value,
      dataList.value.map(item => item.id)
    );
    lastToggledId.value = null;
  }

  function clearSelection() {
    selectedIds.value = [];
    lastToggledId.value = null;
  }

  /** Ctrl/Cmd + A 全选本页 */
  function handleGridKeydown(event: KeyboardEvent) {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "a") {
      event.preventDefault();
      selectAllOnPage();
    }
  }

  // ========== 详情抽屉 ==========
  const drawerVisible = ref(false);
  const drawerLoading = ref(false);
  const drawerItem = ref<DailyImageItem | null>(null);
  const drawerDetail = ref<DailyImage | null>(null);
  /** 抽屉当前图片在 dataList 中的索引 */
  const drawerIndex = computed(() => {
    if (!drawerItem.value) return -1;
    return dataList.value.findIndex(i => i.id === drawerItem.value!.id);
  });
  const hasPrev = computed(() => drawerIndex.value > 0);
  const hasNext = computed(
    () =>
      drawerIndex.value > -1 && drawerIndex.value < dataList.value.length - 1
  );

  let detailSeq = 0;
  async function loadDetail(id: number) {
    const seq = ++detailSeq;
    drawerLoading.value = true;
    drawerDetail.value = null;
    try {
      const result = await getDailyImageDetail(id);
      if (seq !== detailSeq) return;
      drawerDetail.value = result.code === 200 ? (result.data ?? null) : null;
    } catch {
      if (seq === detailSeq) drawerDetail.value = null;
    } finally {
      if (seq === detailSeq) drawerLoading.value = false;
    }
  }

  function openDrawer(item: DailyImageItem) {
    drawerItem.value = item;
    drawerVisible.value = true;
    remarkDraft.value = item.remark || "";
    loadDetail(item.id);
  }

  function closeDrawer() {
    detailSeq++;
    drawerLoading.value = false;
    drawerVisible.value = false;
    drawerItem.value = null;
    drawerDetail.value = null;
  }

  function goPrev() {
    if (!hasPrev.value) return;
    openDrawer(dataList.value[drawerIndex.value - 1]);
  }

  function goNext() {
    if (!hasNext.value) return;
    openDrawer(dataList.value[drawerIndex.value + 1]);
  }

  /** 抽屉打开时支持左右方向键切换 */
  function handleDrawerKeydown(event: KeyboardEvent) {
    if (!drawerVisible.value) return;
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      goPrev();
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      goNext();
    }
  }

  // ========== 全屏原图预览（可左右切换） ==========
  /**
   * 从任意一张进入全屏原图预览，urlList 为当前过滤后列表全部原图，
   * 左右切换时若抽屉打开则同步抽屉详情。
   */
  function openFullPreview(index: number) {
    const list = dataList.value;
    if (!list.length || index < 0 || index >= list.length) return;
    openImageViewer({
      urlList: list.map(item => getDailyImagePreviewUrl(item.id)),
      initialIndex: index,
      onSwitch: (idx: number) => {
        const target = list[idx];
        if (target && drawerVisible.value) {
          openDrawer(target);
        }
      }
    });
  }

  function openFullPreviewById(id: number) {
    const index = dataList.value.findIndex(item => item.id === id);
    openFullPreview(index);
  }

  // ========== 备注编辑（抽屉内） ==========
  const remarkDraft = ref("");
  const remarkSaving = ref(false);

  async function saveRemark() {
    if (!drawerItem.value || remarkSaving.value) return;
    const item = drawerItem.value;
    const remark = remarkDraft.value;
    remarkSaving.value = true;
    try {
      resultData(await updateDailyImageRemark(item.id, remark));
      item.remark = remark;
      const row = dataList.value.find(r => r.id === item.id);
      if (row) row.remark = remark;
      if (drawerDetail.value?.id === item.id)
        drawerDetail.value.remark = remark;
      message("备注更新成功", { type: "success" });
      if (keyword.value.trim()) void onSearch();
    } catch (e) {
      message(getErrorMessage(e, "更新失败"), { type: "error" });
    } finally {
      remarkSaving.value = false;
    }
  }

  // ========== 视觉描述重跑（详情抽屉 D 组） ==========
  const visionRegenerating = ref(false);

  async function regenerateVision(single = true) {
    const ids =
      single && drawerItem.value
        ? [drawerItem.value.id]
        : single
          ? []
          : [...selectedIds.value];
    if (visionRegenerating.value || !validateBatch(ids)) return;
    visionRegenerating.value = true;
    try {
      await ElMessageBox.confirm(
        (single
          ? "将重置当前图片。"
          : `将检查选中的 ${ids.length} 张图片，包含其他页面的选中项。`) +
          "只清除仍处于失败状态的视觉描述和错误信息，改为待生成。后续任务扫描时可能产生 AI 调用费用。",
        "确认重置失败的视觉描述？",
        {
          confirmButtonText: "确认重置",
          cancelButtonText: "取消",
          type: "warning"
        }
      );
      let changed = 1;
      if (single) resultData(await regenerateDailyImageVision(ids[0]));
      else {
        changed = resultData(await resetFailedVision(ids));
        selectedIds.value = selectedIds.value.filter(id => !ids.includes(id));
      }
      message(`${changed} 张已转为待生成，跳过 ${ids.length - changed} 张`, {
        type: changed ? "success" : "info"
      });
    } catch (e) {
      if (e === "cancel" || e === "close") return;
      message(getErrorMessage(e, "重置失败"), { type: "error" });
    } finally {
      visionRegenerating.value = false;
    }
    if (drawerItem.value && ids.includes(drawerItem.value.id))
      void loadDetail(drawerItem.value.id);
    await refreshLibrary();
  }

  // ========== 上传（弹框内拖拽 + 多文件队列） ==========
  const fileInputRef = ref<HTMLInputElement>();
  const uploadTasks = ref<UploadTask[]>([]);
  const uploading = ref(false);
  const uploadDialogVisible = ref(false);
  const isDraggingOver = ref(false);
  let dragCounter = 0;
  let taskUid = 0;

  function openUploadDialog() {
    uploadDialogVisible.value = true;
  }

  function closeUploadDialog() {
    uploadDialogVisible.value = false;
    dragCounter = 0;
    isDraggingOver.value = false;
    if (!uploading.value) uploadTasks.value = [];
  }

  const uploadDoneCount = computed(
    () =>
      uploadTasks.value.filter(
        t => t.status === "success" || t.status === "error"
      ).length
  );

  function triggerUpload() {
    fileInputRef.value?.click();
  }

  function handleFileChange(event: Event) {
    const input = event.target as HTMLInputElement;
    const files = input.files;
    if (files?.length) {
      enqueueFiles(Array.from(files));
    }
    input.value = "";
  }

  function handleDragEnter(event: DragEvent) {
    if (!event.dataTransfer?.types.includes("Files")) return;
    dragCounter++;
    isDraggingOver.value = true;
  }

  function handleDragLeave() {
    dragCounter = Math.max(0, dragCounter - 1);
    if (dragCounter === 0) isDraggingOver.value = false;
  }

  function handleDrop(event: DragEvent) {
    dragCounter = 0;
    isDraggingOver.value = false;
    const files = Array.from(event.dataTransfer?.files ?? []).filter(f =>
      f.type.startsWith("image/")
    );
    if (!files.length) {
      message("请拖入图片文件", { type: "warning" });
      return;
    }
    enqueueFiles(files);
  }

  async function enqueueFiles(files: File[]) {
    const imageFiles = files.filter(f => f.type.startsWith("image/"));
    if (!imageFiles.length) {
      message("仅支持图片文件", { type: "warning" });
      return;
    }
    const newTasks: Array<{ task: UploadTask; file: File }> = imageFiles.map(
      file => ({
        task: {
          uid: ++taskUid,
          name: file.name,
          size: file.size,
          status: "pending" as const
        },
        file
      })
    );
    uploadTasks.value.push(...newTasks.map(t => t.task));

    if (uploading.value) {
      pendingQueue.push(...newTasks);
      return;
    }
    pendingQueue.push(...newTasks);
    await processQueue();
  }

  const pendingQueue: Array<{ task: UploadTask; file: File }> = [];

  async function processQueue() {
    uploading.value = true;
    let successCount = 0;
    let failCount = 0;
    while (pendingQueue.length > 0) {
      const { task, file } = pendingQueue.shift()!;
      const target = uploadTasks.value.find(t => t.uid === task.uid);
      if (!target) continue;
      target.status = "uploading";
      try {
        const result = await uploadDailyImage(file);
        if (result.code === 200) {
          target.status = "success";
          successCount++;
        } else {
          target.status = "error";
          target.errorMsg = result.msg || "上传失败";
          failCount++;
        }
      } catch {
        target.status = "error";
        target.errorMsg = "上传失败";
        failCount++;
      }
    }
    uploading.value = false;
    if (successCount > 0) {
      message(
        failCount > 0
          ? `上传完成：成功 ${successCount} 张，失败 ${failCount} 张`
          : `成功上传 ${successCount} 张图片`,
        { type: failCount > 0 ? "warning" : "success" }
      );
      refreshLibrary();
    } else if (failCount > 0) {
      message(`上传失败 ${failCount} 张`, { type: "error" });
    }
  }

  function clearUploadTasks() {
    if (uploading.value) return;
    uploadTasks.value = [];
  }

  // ========== 删除 ==========
  const batchDeleteLoading = ref(false);

  async function handleDelete(item: DailyImageItem) {
    return moveToTrash([item.id], item.originalName);
  }
  async function handleBatchDelete() {
    return moveToTrash([...selectedIds.value]);
  }
  function validateBatch(ids: number[]) {
    if (ids.length > 0 && ids.length <= 200) return true;
    message("每次请选择 1 至 200 张图片", { type: "warning" });
    return false;
  }
  async function moveToTrash(ids: number[], name?: string) {
    if (!validateBatch(ids) || batchDeleteLoading.value) return;
    const hidden = ids.filter(
      id => !dataList.value.some(i => i.id === id)
    ).length;
    try {
      await ElMessageBox.confirm(
        "移入回收站后可恢复。已被内容包引用的图片会阻止本次操作。" +
          (hidden ? "其中有 " + hidden + " 张不在当前页。" : ""),
        name ? "移入回收站 · " + name : "移入回收站 · " + ids.length + " 张",
        {
          confirmButtonText: "移入回收站",
          cancelButtonText: "取消",
          type: "warning"
        }
      );
      batchDeleteLoading.value = true;
      if (ids.length === 1) resultData(await deleteDailyImage(ids[0]));
      else resultData(await batchDeleteDailyImage(ids));
      message("已移入回收站", { type: "success" });
      if (drawerItem.value && ids.includes(drawerItem.value.id)) closeDrawer();
      selectedIds.value = selectedIds.value.filter(id => !ids.includes(id));
      await refreshLibrary();
    } catch (e) {
      if (e !== "cancel" && e !== "close")
        message(getErrorMessage(e, "移入回收站失败"), { type: "error" });
    } finally {
      batchDeleteLoading.value = false;
    }
  }
  async function batchRemark() {
    const ids = [...selectedIds.value];
    if (!validateBatch(ids) || batchDeleteLoading.value) return;
    try {
      const { value } = await ElMessageBox.prompt(
        "将覆盖选中图片的原备注，包括其他页面的选中项。",
        "批量备注 · " + ids.length + " 张",
        {
          inputType: "textarea",
          inputValidator: text =>
            (Boolean(text?.trim()) && text.length <= 500) ||
            "请输入 1 至 500 字备注",
          confirmButtonText: "保存备注",
          cancelButtonText: "取消"
        }
      );
      batchDeleteLoading.value = true;
      resultData(await batchImageRemark(ids, value.trim()));
      message("已更新 " + ids.length + " 张图片的备注", { type: "success" });
      clearSelection();
      await onSearch();
    } catch (e) {
      if (e !== "cancel" && e !== "close")
        message(getErrorMessage(e), { type: "error" });
    } finally {
      batchDeleteLoading.value = false;
    }
  }

  // ========== 下载 ==========
  const { loading: batchDownloadLoading, runExport: runBatchDownload } =
    useDownload({
      successText: "已交给浏览器下载",
      errorText: "批量下载失败"
    });

  // 逐个下载自带进度通知，不需要再叠加成功提示
  const { loading: isDownloading, run: runBatchDownloadLinks } = useDownload({
    successText: false,
    errorText: "批量下载失败"
  });

  const { loading: singleDownloadLoading, runExport: runSingle } = useDownload({
    errorText: "原图下载失败"
  });

  function handleDownload(item: DailyImageItem) {
    return runSingle(
      () => downloadDailyImage(item.id),
      item.originalName || item.storageName || `image-${item.id}`
    );
  }

  function handleBatchDownload() {
    if (!hasSelection.value) {
      message("请先选择要下载的图片", { type: "warning" });
      return;
    }

    return runBatchDownload(
      () => batchDownloadDailyImages(selectedIds.value),
      "图片打包下载.zip"
    );
  }

  function handleBatchDownloadLinks() {
    if (!hasSelection.value) {
      message("请先选择要下载的图片", { type: "warning" });
      return;
    }

    return runBatchDownloadLinks(async () => {
      const result = await getBatchDownloadLinks(selectedIds.value);
      if (result.code !== 200 || !result.data?.length) {
        throw new DownloadError(result.msg || "获取下载链接失败");
      }
      const links = result.data;
      const total = links.length;
      // message 传函数时 Element Plus 会将其作为默认插槽渲染，因而具备响应式，
      // 进度才能真正自增；直接改写 notify.message 是无效的
      const progressText = ref(`0/${total}`);
      const notify = ElNotification({
        title: "正在下载",
        message: () => h("span", progressText.value),
        type: "info",
        duration: 0
      });
      try {
        for (let i = 0; i < links.length; i++) {
          const item = links[i];
          await saveDownload(await downloadDailyImage(item.id), item.name);
          progressText.value = `${i + 1}/${total}`;
          if (i < links.length - 1) {
            await new Promise(r => setTimeout(r, 300));
          }
        }
      } finally {
        // 中途失败也要收起进度通知，避免常驻不消失
        notify.close();
      }

      ElNotification({
        title: "已交给浏览器下载",
        message: `共 ${total} 个文件`,
        type: "success"
      });
    });
  }

  async function loadSourceOptions() {
    try {
      const { data } = await getDailyImageOptions();
      sourceOptions.value = data?.sourceOptions ?? [];
    } catch (e) {
      message(getErrorMessage(e, "加载图片来源选项失败"), { type: "error" });
    }
  }

  let incoming = 0;
  async function fromSearch() {
    const request = ++incoming;
    const id = Number(route.query.imageId);
    if (route.path !== path || !Number.isSafeInteger(id) || id <= 0) return;
    const initial = detailSeq;
    try {
      const image = resultData(await getDailyImageDetail(id));
      if (request !== incoming || initial !== detailSeq || route.path !== path)
        return;
      if (!image) throw new Error("图片不存在");
      drawerItem.value = image;
      drawerDetail.value = image;
      drawerVisible.value = true;
      remarkDraft.value = image.remark || "";
    } catch (e) {
      if (request === incoming) message(getErrorMessage(e), { type: "error" });
    }
  }
  watch(
    () => route.fullPath,
    () => {
      if (drawerVisible.value) closeDrawer();
      if (route.path === path && route.query.visionStatus !== undefined)
        filterVision("", visionFilter(route.query.visionStatus));
      void fromSearch();
    }
  );
  onMounted(() => {
    void fromSearch();
    window.addEventListener("keydown", handleDrawerKeydown);
    onSearch();
    loadSourceOptions();
  });

  onUnmounted(() => {
    clearTimeout(debounce);
    ++searchSeq;
    ++detailSeq;
    window.removeEventListener("keydown", handleDrawerKeydown);
  });

  return {
    // 列表与查询
    form,
    keyword,
    sourceOptions,
    loading,
    dataList,
    loadError,
    pagination,
    onSearch,
    handleSourceChange,
    handleSizeChange,
    handleCurrentChange,
    // 密度
    density,
    setDensity,
    // 选中
    selectedIds,
    selectedCount,
    hasSelection,
    isAllSelected,
    isIndeterminate,
    isSelected,
    toggleSelect,
    toggleSelectAll,
    selectAllOnPage,
    invertSelection,
    clearSelection,
    handleGridKeydown,
    // 抽屉
    drawerVisible,
    drawerLoading,
    drawerItem,
    drawerDetail,
    hasPrev,
    hasNext,
    openDrawer,
    closeDrawer,
    goPrev,
    goNext,
    // 全屏预览
    openFullPreview,
    openFullPreviewById,
    // 备注
    remarkDraft,
    remarkSaving,
    saveRemark,
    // 视觉描述重跑
    visionRegenerating,
    visionRevision,
    refreshLibrary,
    filterVision,
    filtered,
    regenerateVision,
    // 上传
    fileInputRef,
    uploadTasks,
    uploading,
    uploadDoneCount,
    uploadDialogVisible,
    openUploadDialog,
    closeUploadDialog,
    isDraggingOver,
    triggerUpload,
    handleFileChange,
    handleDragEnter,
    handleDragLeave,
    handleDrop,
    clearUploadTasks,
    // 删除/下载
    batchRemark,
    batchDeleteLoading,
    singleDownloadLoading,
    batchDownloadLoading,
    isDownloading,
    handleDelete,
    handleBatchDelete,
    handleDownload,
    handleBatchDownload,
    handleBatchDownloadLinks,
    // URL helpers
    getDailyImageThumbnailUrl,
    getDailyImagePreviewUrl
  };
}

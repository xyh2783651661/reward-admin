<script setup lang="ts">
import { ref, reactive, onMounted } from "vue";
import { message } from "@/utils/message";
import { ElMessageBox } from "element-plus";
import { PureTableBar } from "@/components/RePureTableBar";
import { ReImageViewer } from "@/components/ReImageViewer";
import { useRenderIcon } from "@/components/ReIcon/src/hooks";
import {
  getMemoryGallery,
  getPendingMedia,
  type LoveMedia,
  uploadMedia,
  deleteMedia,
  getMediaViewUrl,
  getMediaThumbnailUrl
} from "@/api/love";
import type { PaginationProps } from "@pureadmin/table";
import { RA_PAGINATION } from "@/constants";

import Refresh from "~icons/ep/refresh";
import Upload from "~icons/ep/upload";

defineOptions({
  name: "LoveMedia"
});

const loading = ref(true);
const uploadLoading = ref(false);
const dataList = ref<LoveMedia[]>([]);
const scope = ref<"gallery" | "pending">("gallery");
const fileInputRef = ref<HTMLInputElement>();

const pagination = reactive<PaginationProps>({
  total: 0,
  pageSize: 30,
  currentPage: 1,
  background: true
});

const current = ref(1);
const size = ref(30);

// 快速翻页 / 连续筛选时只采纳最后一次请求的结果，避免慢响应覆盖新结果
let latestSearchId = 0;

async function onSearch() {
  const searchId = ++latestSearchId;
  loading.value = true;
  try {
    const query =
      scope.value === "pending" ? getPendingMedia : getMemoryGallery;
    const { data } = await query({
      current: current.value,
      size: size.value
    });
    if (searchId !== latestSearchId) return;
    dataList.value = data?.records ?? [];
    pagination.total = data?.total ?? 0;
    pagination.pageSize = data?.size ?? size.value;
    pagination.currentPage = data?.current ?? current.value;
  } catch {
    if (searchId !== latestSearchId) return;
    dataList.value = [];
    pagination.total = 0;
    message("媒体列表加载失败", { type: "error" });
  } finally {
    if (searchId === latestSearchId) loading.value = false;
  }
}

function handleSizeChange(val: number) {
  size.value = val;
  current.value = 1;
  onSearch();
}

function handleCurrentChange(val: number) {
  current.value = val;
  onSearch();
}

function triggerUpload() {
  fileInputRef.value?.click();
}

async function handleFileChange(event: Event) {
  const input = event.target as HTMLInputElement;
  const files = input.files;
  if (!files?.length) return;

  uploadLoading.value = true;
  try {
    const result = await uploadMedia(Array.from(files));
    if (result.code === 200 && result.data?.media?.length) {
      message("上传成功，可在编辑记录时选择待关联文件", { type: "success" });
      scope.value = "pending";
      handleCurrentChange(1);
    } else {
      message("未收到上传文件，请重试", { type: "error" });
    }
  } catch {
    message("上传失败", { type: "error" });
  } finally {
    uploadLoading.value = false;
    input.value = "";
  }
}

async function handleDelete(item: LoveMedia) {
  try {
    await ElMessageBox.confirm("是否确认删除该媒体文件？", "提示", {
      confirmButtonText: "确定",
      cancelButtonText: "取消",
      type: "warning"
    });
    const result = await deleteMedia(item.id);
    if (result.code === 200) {
      message("删除成功", { type: "success" });
      onSearch();
    }
  } catch {
    // cancelled
  }
}

onMounted(() => {
  onSearch();
});
</script>

<template>
  <div class="main">
    <PureTableBar title="媒体文件" :columns="[]" @refresh="onSearch">
      <template #buttons>
        <el-radio-group v-model="scope" @change="handleCurrentChange(1)">
          <el-radio-button value="gallery">回忆相册</el-radio-button>
          <el-radio-button value="pending">待关联</el-radio-button>
        </el-radio-group>
        <el-button
          type="primary"
          :loading="uploadLoading"
          :icon="useRenderIcon(Upload)"
          @click="triggerUpload"
        >
          上传文件
        </el-button>
        <el-button :icon="useRenderIcon(Refresh)" @click="onSearch">
          刷新
        </el-button>
        <input
          ref="fileInputRef"
          type="file"
          multiple
          accept="image/*,video/*"
          class="hidden"
          @change="handleFileChange"
        />
      </template>
      <template v-slot="{ size }">
        <div v-loading="loading" class="media-gallery">
          <el-empty
            v-if="!loading && dataList.length === 0"
            :description="
              scope === 'pending' ? '暂无待关联文件' : '暂无回忆附件'
            "
            :image-size="90"
          />
          <div v-else class="media-grid">
            <div v-for="item in dataList" :key="item.id" class="media-card">
              <div class="media-card__image">
                <ReImageViewer
                  :src="getMediaThumbnailUrl(item.id)"
                  :preview-src-list="[getMediaViewUrl(item.id)]"
                  fit="cover"
                />
              </div>
              <div class="media-card__info">
                <span class="media-card__name">
                  {{ item.fileName || `媒体 #${item.id}` }}
                </span>
                <span class="media-card__date">
                  {{ item.recordDate || item.createdAt || "" }}
                </span>
              </div>
              <div
                v-if="scope === 'gallery'"
                class="media-card__actions"
                @click.stop
              >
                <el-button
                  link
                  type="danger"
                  :size="size"
                  @click="handleDelete(item)"
                >
                  删除
                </el-button>
              </div>
            </div>
          </div>
        </div>
        <div v-if="pagination.total > 0" class="mt-4 flex justify-end">
          <el-pagination
            v-model:current-page="pagination.currentPage"
            v-model:page-size="pagination.pageSize"
            :page-sizes="RA_PAGINATION.pageSizes"
            :total="pagination.total"
            :layout="RA_PAGINATION.layout"
            background
            @size-change="handleSizeChange"
            @current-change="handleCurrentChange"
          />
        </div>
      </template>
    </PureTableBar>
  </div>
</template>

<style lang="scss" scoped>
.media-gallery {
  min-height: 200px;
}

.media-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 16px;
}

.media-card {
  overflow: hidden;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: var(--ra-radius-lg);
  transition:
    transform 0.2s ease,
    box-shadow 0.2s ease;

  &:hover {
    box-shadow: 0 8px 24px rgb(0 0 0 / 10%);
    transform: translateY(-2px);

    .media-card__actions {
      opacity: 1;
    }
  }
}

.media-card__image {
  width: 100%;
  height: 180px;
  overflow: hidden;
}

.media-card__info {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 10px 12px;
}

.media-card__name {
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: var(--ra-font-sm);
  font-weight: 500;
  color: var(--el-text-color-primary);
  white-space: nowrap;
}

.media-card__date {
  font-size: var(--ra-font-xs);
  color: var(--el-text-color-secondary);
}

.media-card__actions {
  display: flex;
  justify-content: flex-end;
  padding: 0 12px 10px;
  opacity: 0;
  transition: opacity 0.2s ease;
}
</style>

<script setup lang="ts">
import { ref } from "vue";
import { formRules } from "./utils/rule";
import { FormProps } from "./utils/types";
import {
  uploadMedia,
  getPendingMedia,
  type LoveMedia,
  getMediaViewUrl,
  getMediaThumbnailUrl
} from "@/api/love";
import { ReImageViewer } from "@/components/ReImageViewer";
import { message } from "@/utils/message";
import type { UploadRawFile } from "element-plus";

const props = withDefaults(defineProps<FormProps>(), {
  formInline: () => ({
    id: "",
    recordDate: "",
    text: "",
    mood: "",
    location: { name: "", latitude: 0, longitude: 0 },
    mediaIds: []
  })
});

const ruleFormRef = ref();
const newFormInline = ref(props.formInline);
const uploadLoading = ref(false);
const pending = ref<LoveMedia[]>([]);
const pendingLoading = ref(false);
const pendingPage = ref(1);
const pendingTotal = ref(0);
const pageSize = 20;
let requestId = 0;

async function loadPending(page: number) {
  const id = ++requestId;
  pendingLoading.value = true;
  try {
    const { data } = await getPendingMedia({ current: page, size: pageSize });
    if (id !== requestId) return;
    pending.value = data.records;
    pendingTotal.value = data.total;
    pendingPage.value = page;
  } catch {
    if (id !== requestId) return;
    pending.value = [];
    pendingTotal.value = 0;
    message("待关联文件加载失败", { type: "error" });
  } finally {
    if (id === requestId) pendingLoading.value = false;
  }
}

function attach(id: string) {
  const selected = newFormInline.value.mediaIds;
  if (!selected.includes(id)) selected.push(id);
}

async function handleUpload(file: UploadRawFile) {
  uploadLoading.value = true;
  try {
    const result = await uploadMedia([file]);
    if (result.code !== 200 || !result.data?.media?.length) {
      message("未收到上传文件，请重试", { type: "error" });
      return;
    }
    result.data.media.forEach(item => attach(item.id));
    message("上传成功，保存记录后生效", { type: "success" });
  } catch {
    message("上传失败", { type: "error" });
  } finally {
    uploadLoading.value = false;
  }
}

// 上传前校验
function beforeUpload(file: File) {
  const isImage = file.type.startsWith("image/");
  if (!isImage) {
    message("只能上传图片文件", { type: "error" });
    return false;
  }
  const isLt10M = file.size / 1024 / 1024 < 10;
  if (!isLt10M) {
    message("图片大小不能超过 10MB", { type: "error" });
    return false;
  }
  return true;
}

function getRef() {
  return ruleFormRef.value;
}

defineExpose({ getRef, uploadLoading });
</script>

<template>
  <el-form
    ref="ruleFormRef"
    :model="newFormInline"
    :rules="formRules"
    label-width="82px"
  >
    <el-form-item label="日期" prop="recordDate">
      <el-date-picker
        v-model="newFormInline.recordDate"
        type="date"
        value-format="YYYY-MM-DD"
        placeholder="请选择日期"
        clearable
      />
    </el-form-item>

    <el-form-item label="内容" prop="text">
      <el-input
        v-model="newFormInline.text"
        type="textarea"
        :rows="4"
        placeholder="请输入内容"
      />
    </el-form-item>

    <el-form-item label="心情" prop="mood">
      <el-input
        v-model="newFormInline.mood"
        clearable
        placeholder="请输入心情"
      />
    </el-form-item>

    <el-form-item label="地点" prop="location.name">
      <el-input
        v-model="newFormInline.location.name"
        clearable
        placeholder="请输入地点名称"
      />
    </el-form-item>

    <el-form-item label="附件">
      <div class="media-upload-area">
        <!-- 已有图片列表 -->
        <div v-if="newFormInline.mediaIds.length" class="media-preview-list">
          <div
            v-for="(id, index) in newFormInline.mediaIds"
            :key="id"
            class="media-preview-item"
          >
            <ReImageViewer
              :src="getMediaThumbnailUrl(id)"
              :preview-src-list="[getMediaViewUrl(id)]"
              fit="cover"
            />
            <div class="media-preview-overlay">
              <el-button
                type="danger"
                title="保存后解除关联，保留文件"
                size="small"
                @click="newFormInline.mediaIds.splice(index, 1)"
                >移除</el-button
              >
            </div>
          </div>
        </div>

        <!-- 上传按钮 -->
        <el-upload
          :disabled="uploadLoading"
          :show-file-list="false"
          :before-upload="beforeUpload"
          :http-request="({ file }) => handleUpload(file)"
          accept="image/*"
          class="media-upload-btn"
        >
          <div v-loading="uploadLoading" class="upload-trigger">
            <el-icon v-if="!uploadLoading" class="upload-icon"
              ><Plus
            /></el-icon>
            <span v-if="!uploadLoading" class="upload-text">上传图片</span>
          </div>
        </el-upload>
      </div>
      <div class="upload-tip">
        图片需小于 10 MB。移除后保存，文件会回到待关联列表。
      </div>
    </el-form-item>
    <el-form-item label="待关联">
      <el-select
        :model-value="null"
        placeholder="选择已上传的文件"
        no-data-text="暂无待关联文件"
        :loading="pendingLoading"
        @visible-change="open => open && loadPending(1)"
        @change="attach"
      >
        <el-option
          v-for="item in pending"
          :key="item.id"
          :value="item.id"
          :label="item.fileName || item.id"
          :disabled="newFormInline.mediaIds.includes(item.id)"
        >
          <img
            :src="getMediaThumbnailUrl(item.id)"
            class="mr-2 inline-block size-6 object-cover"
            alt=""
          />
          {{ item.fileName || item.id }}
        </el-option>
        <template v-if="pendingTotal > pageSize" #footer>
          <el-pagination
            size="small"
            layout="prev, pager, next"
            :total="pendingTotal"
            :current-page="pendingPage"
            :page-size="pageSize"
            @current-change="loadPending"
          />
        </template>
      </el-select>
    </el-form-item>
  </el-form>
</template>

<style lang="scss" scoped>
.media-upload-area {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: flex-start;
}

.media-preview-list {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

.media-preview-item {
  position: relative;
  width: 100px;
  height: 100px;
  overflow: hidden;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: var(--ra-radius-md);

  &:hover {
    .media-preview-overlay {
      opacity: 1;
    }
  }
}

.media-preview-overlay {
  position: absolute;
  top: 0;
  left: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  background: rgb(0 0 0 / 50%);
  opacity: 0;
  transition: opacity 0.3s;
}

.media-upload-btn {
  width: 100px;
  height: 100px;
}

.upload-trigger {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  cursor: pointer;
  border: 1px dashed var(--el-border-color);
  border-radius: var(--ra-radius-md);
  transition: border-color 0.3s;

  &:hover {
    border-color: var(--el-color-primary);
  }

  .upload-icon {
    font-size: var(--ra-font-display);
    color: var(--el-text-color-placeholder);
  }

  .upload-text {
    margin-top: 8px;
    font-size: var(--ra-font-xs);
    color: var(--el-text-color-placeholder);
  }
}

.upload-tip {
  margin-top: 8px;
  font-size: var(--ra-font-xs);
  color: var(--el-text-color-secondary);
}
</style>

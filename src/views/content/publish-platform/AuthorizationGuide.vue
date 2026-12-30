<script setup lang="ts">
import { ref, watch } from "vue";
import { useRoute } from "vue-router";
import { hasPerms } from "@/utils/auth";
import { getYoutubeAuthorization } from "@/api/publish-package";
import { resultData } from "@/utils/error";

const route = useRoute();
const open = ref("");
const loading = ref(false);
const error = ref(false);
const status =
  ref<Awaited<ReturnType<typeof getYoutubeAuthorization>>["data"]>();
watch(
  () => route.query.authorization,
  code => {
    open.value =
      code === "google" || code === "youtube"
        ? "google"
        : code
          ? "account"
          : "";
  },
  { immediate: true }
);
async function read() {
  if (loading.value) return;
  loading.value = true;
  error.value = false;
  status.value = undefined;
  try {
    status.value = resultData(await getYoutubeAuthorization());
  } catch {
    error.value = true;
  } finally {
    loading.value = false;
  }
}
</script>
<template>
  <el-collapse
    v-model="open"
    accordion
    class="mb-3 bg-[var(--el-bg-color)] px-4"
  >
    <el-collapse-item title="Google / YouTube 授权核对" name="google">
      <p>
        由运维人员在 YouTube worker 使用原上传账号完成 Google
        OAuth，更新运行环境中的授权。随后核对最新授权时间，再检查下一次令牌巡检与上传记录。
      </p>
      <p>
        此处只读授权时间。有效期按系统参数推算，无法确认令牌是否撤销。新授权进入安全期后，下一次巡检会恢复对应告警。
      </p>
      <el-button
        v-if="hasPerms('publish:platform:view')"
        type="primary"
        plain
        :loading="loading"
        @click="read"
        >核对授权时间</el-button
      >
      <span v-else>请联系有发布平台查看权限的管理员复核。</span>
      <el-alert
        v-if="error"
        title="授权状态未知，请核对 worker 连接及系统参数后重试。"
        type="warning"
        :closable="false"
      />
      <el-alert
        v-if="status"
        :type="status.warning ? 'warning' : 'info'"
        :closable="false"
        :title="
          status.expired
            ? '预计已到期'
            : status.warning
              ? '进入到期提醒期'
              : '未进入提醒期'
        "
      >
        最后授权 {{ status.authorizedAt }} · 预计到期
        {{ status.estimatedExpiry }} · 有效期 {{ status.validDays }} 天 ·
        核对时间 {{ status.checkedAt }}
      </el-alert>
    </el-collapse-item>
    <el-collapse-item title="第三方发布账号与登录态排查" name="account">
      <p>
        在原发布设备核对平台与账号映射，用对应账号打开平台并重新登录。签名异常请由运维核对凭据和系统时间。后台无法代为登录。
      </p>
      <p>
        先查平台作品列表确认有无重复，再从内容包处理未成功项，按平台和内容包复查发布记录。请勿粘贴
        Cookie 或令牌。
      </p>
    </el-collapse-item>
  </el-collapse>
</template>

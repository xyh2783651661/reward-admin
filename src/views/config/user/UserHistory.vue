<script setup lang="ts">
import { RA_DRAWER_WIDTH } from "@/constants";
import { ref, onMounted } from "vue";
import { useRouter } from "vue-router";
import { hasPerms } from "@/utils/auth";
import { resultData } from "@/utils/error";
import {
  getAnalyticsRewardOverview,
  type AnalyticsRewardOverview
} from "@/api/analytics";
import {
  getWeChatIdentityPage,
  type WeChatIdentityRow
} from "@/api/reward-wechat";
import { rewardLabel } from "@/views/analytics/reward/labels";
import { formatPercent } from "@/views/analytics/utils/format";

const props = defineProps<{
  user: { id: number; nickName: string; registerSource?: string };
}>();
const emit = defineEmits<{ close: [] }>();
const router = useRouter();
const id = props.user.id;
const canRead =
  hasPerms("analytics:reward:view") || hasPerms("analytics:data:view");
const canBind = hasPerms("config:wechat-identity:list");
const history = ref<AnalyticsRewardOverview>();
const bindings = ref<WeChatIdentityRow[]>();
const historyError = ref(false);
const bindingError = ref(false);
async function loadHistory() {
  historyError.value = false;
  try {
    history.value = resultData(await getAnalyticsRewardOverview(id)).data;
  } catch {
    historyError.value = true;
  }
}
async function loadBindings() {
  bindingError.value = false;
  try {
    bindings.value = resultData(
      await getWeChatIdentityPage({ userId: id, current: 1, size: 10 })
    ).records;
  } catch {
    bindingError.value = true;
  }
}
onMounted(() => {
  if (canRead) void loadHistory();
  if (canBind) void loadBindings();
});
function visit(path: string) {
  emit("close");
  void router.push({ path, query: { userId: id } });
}
</script>
<template>
  <el-drawer
    :model-value="true"
    title="奖励用户详情"
    :size="RA_DRAWER_WIDTH.related"
    @closed="emit('close')"
  >
    <div class="flex flex-col gap-4">
      <h3>{{ user.nickName || "未命名用户" }} · ID {{ id }}</h3>
      <span>注册来源 {{ user.registerSource || "未记录" }}</span>
      <h4>成绩与奖励</h4>
      <p v-if="!canRead">需授予「学习成绩轨迹」页面的查看权限。</p>
      <el-button v-else-if="historyError" @click="loadHistory"
        >读取失败，重试</el-button
      >
      <el-skeleton v-else-if="!history" :rows="3" animated />
      <template v-else>
        <div>
          {{ history.totalExams }} 场考试 ·
          {{ history.totalRewards }} 条奖励记录
          <el-button
            v-if="
              router.getRoutes().some(r => r.path === '/analytics/reward/index')
            "
            link
            type="primary"
            @click="visit('/analytics/reward/index')"
            >完整成绩轨迹</el-button
          >
        </div>
        <div v-if="history.scoreTrend?.length" class="flex flex-wrap gap-3">
          <span v-for="(s, i) in history.scoreTrend.slice(-4)" :key="i"
            >{{ s.examName }} · 得分率 {{ formatPercent(s.scoreRate) }}</span
          >
        </div>
        <el-table
          :data="history.examResults.slice(0, 5)"
          empty-text="该用户尚无有效考试记录"
        >
          <el-table-column label="最近考试" prop="examName" min-width="120" />
          <el-table-column label="日期" prop="examDate" width="120" />
          <el-table-column label="状态" width="110"
            ><template #default="{ row }">{{
              rewardLabel(row.rewardStatus)
            }}</template></el-table-column
          >
          <el-table-column label="确认奖励" width="105"
            ><template #default="{ row }">{{
              row.totalReward ?? "—"
            }}</template></el-table-column
          >
        </el-table>
      </template>
      <h4>微信绑定</h4>
      <p v-if="!canBind">需授予微信绑定查询权限。</p>
      <el-button v-else-if="bindingError" @click="loadBindings"
        >读取失败，重试绑定查询</el-button
      >
      <el-skeleton v-else-if="!bindings" :rows="1" />
      <template v-else>
        <p v-if="!bindings.length">当前没有绑定到该用户的微信身份。</p>
        <p v-for="item in bindings" :key="item.id">
          {{ item.identityType }} · {{ item.openidMasked || "标识未记录" }}
        </p>
        <el-button link type="primary" @click="visit('/config/wechat-identity')"
          >全部绑定记录</el-button
        >
      </template>
      <h4>零花钱</h4>
      <p>零花钱规则全局生效。确认奖励无法直接推算个人余额。</p>
      <el-button
        v-if="router.getRoutes().some(r => r.path === '/config/pocket-money')"
        class="self-start"
        link
        type="primary"
        @click="
          emit('close');
          router.push('/config/pocket-money');
        "
        >查看零花钱规则</el-button
      >
    </div>
  </el-drawer>
</template>

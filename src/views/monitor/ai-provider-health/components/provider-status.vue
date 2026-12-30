<script setup lang="ts">
import { getProviderLabel } from "@/constants/ai-provider";
import { useRouter } from "vue-router";
import { onMounted } from "vue";
import {
  useProviderStatus,
  formatTime,
  formatRelative,
  getStatusLabel,
  getReasonLabel,
  type ProviderCardItem
} from "../hook/useProviderStatus";
import HealthOverview from "../../provider-health-shared/HealthOverview.vue";
import { useBoardAutoRefresh } from "../../provider-health-shared/useBoardAutoRefresh";

const router = useRouter();

defineOptions({
  name: "ProviderStatus"
});

const emit = defineEmits<{
  (e: "view-records", provider: string): void;
  (e: "view-alerts", provider: string): void;
}>();

const {
  loading,
  loadError,
  statsError,
  canRefresh,
  refreshing,
  lastUpdated,
  keyword,
  dataList,
  filteredList,
  statsOverview,
  statusFilter,
  selectedProviders,
  selectedCount,
  batchWorking,
  toggleStatusFilter,
  toggleSelect,
  clearSelection,
  selectAllVisible,
  onSearch,
  onProbe,
  onToggleEnable,
  onQueryBalance,
  runBatch
} = useProviderStatus();

const {
  enabled: autoRefresh,
  countdown,
  now,
  resetCountdown
} = useBoardAutoRefresh("ai", () => {
  if (canRefresh.value) return onSearch();
});

function manualRefresh() {
  if (!canRefresh.value) return;
  resetCountdown();
  onSearch();
}

function onFilter(value: string) {
  toggleStatusFilter(value as Parameters<typeof toggleStatusFilter>[0]);
}

function clearFilters() {
  keyword.value = "";
  toggleStatusFilter("all");
}

function statusClass(item: ProviderCardItem) {
  return `is-${(item.enabled ? item.status || "unknown" : "suspended").toLowerCase()}`;
}

function isSelected(provider: string) {
  return selectedProviders.value.includes(provider);
}

onMounted(() => {
  onSearch();
});
</script>

<template>
  <div class="provider-board">
    <el-skeleton
      v-if="loading"
      :rows="3"
      animated
      aria-label="正在获取健康状态"
    />
    <HealthOverview
      v-else-if="lastUpdated && dataList.length"
      v-model:keyword="keyword"
      v-model:auto-refresh="autoRefresh"
      :stats="statsOverview"
      :providers="dataList"
      :filter="statusFilter"
      entity-label="供应商"
      :refreshing="refreshing"
      :last-updated="lastUpdated"
      :now="now"
      :countdown="countdown"
      @filter="onFilter"
      @refresh="manualRefresh"
      @view-alerts="emit('view-alerts', '')"
    />

    <!-- 批量操作条（仅勾选时出现） -->
    <el-alert
      v-if="loadError || statsError"
      show-icon
      :closable="false"
      :type="loadError ? 'error' : 'warning'"
      :title="loadError || statsError"
    >
      <span>{{
        loadError
          ? lastUpdated
            ? "刷新失败，保留上次列表。"
            : "暂时无法加载来源。"
          : "概览未更新，来源列表仍可查看。"
      }}</span>
      <el-button
        link
        type="primary"
        :loading="refreshing"
        @click="manualRefresh"
        >重试</el-button
      >
    </el-alert>
    <Transition name="batch-slide">
      <div v-if="selectedCount > 0" class="batch-bar">
        <span class="batch-bar__info">已选 {{ selectedCount }} 个供应商</span>
        <el-button
          link
          type="primary"
          :disabled="batchWorking"
          size="small"
          @click="selectAllVisible"
        >
          全选可见
        </el-button>
        <el-button
          link
          :disabled="batchWorking"
          size="small"
          @click="clearSelection"
          >清空</el-button
        >
        <div class="batch-bar__spacer" />
        <el-button
          size="small"
          type="success"
          plain
          :loading="batchWorking"
          @click="runBatch('enable')"
        >
          批量启用
        </el-button>
        <el-button
          size="small"
          type="danger"
          plain
          :loading="batchWorking"
          @click="runBatch('disable')"
        >
          批量禁用
        </el-button>
        <el-button
          size="small"
          type="warning"
          plain
          :loading="batchWorking"
          @click="runBatch('balance')"
        >
          批量查余额
        </el-button>
      </div>
    </Transition>

    <!-- 卡片网格 -->
    <div v-if="loading" class="card-grid" aria-hidden="true">
      <el-skeleton
        v-for="i in 6"
        :key="i"
        animated
        class="provider-card is-skeleton"
      >
        <template #template>
          <el-skeleton-item variant="h3" style="width: 50%" />
          <el-skeleton-item variant="text" style="margin-top: 16px" />
          <el-skeleton-item variant="text" style="width: 70%" />
          <el-skeleton-item variant="text" style="width: 60%" />
        </template>
      </el-skeleton>
    </div>

    <el-empty
      v-else-if="!loadError && filteredList.length === 0"
      :description="
        statusFilter === 'all' && !keyword
          ? '暂无供应商数据'
          : '当前过滤条件下无供应商'
      "
    >
      <el-button v-if="statusFilter !== 'all' || keyword" @click="clearFilters">
        查看全部
      </el-button>
    </el-empty>

    <TransitionGroup v-else name="card" tag="div" class="card-grid">
      <article
        v-for="(item, index) in filteredList"
        :key="item.provider"
        :style="{ '--i': Math.min(index, 12) }"
        class="provider-card"
        :class="[
          statusClass(item),
          { 'is-selected': isSelected(item.provider) }
        ]"
      >
        <!-- 顶部：勾选 + 名称 + 状态 + 启用开关 -->
        <header class="provider-card__head">
          <el-checkbox
            :disabled="batchWorking"
            :model-value="isSelected(item.provider)"
            :aria-label="`选择 ${item.provider}`"
            @change="toggleSelect(item.provider)"
          />
          <span class="provider-card__dot" aria-hidden="true" />
          <h3 class="provider-card__name" :title="item.provider">
            {{ getProviderLabel(item.provider)
            }}<small v-if="getProviderLabel(item.provider) !== item.provider">
              · {{ item.provider }}</small
            >
          </h3>
          <el-tag
            class="provider-card__status"
            :type="
              !item.enabled
                ? 'info'
                : item.status === 'UP'
                  ? 'success'
                  : item.status === 'WARN'
                    ? 'warning'
                    : item.status === 'DOWN'
                      ? 'danger'
                      : 'info'
            "
            effect="light"
            size="small"
          >
            {{ item.enabled ? getStatusLabel(item.status) : "已关闭" }}
          </el-tag>
          <el-switch
            :model-value="item.enabled"
            :loading="item._toggling"
            size="small"
            inline-prompt
            active-text="启"
            inactive-text="禁"
            :title="item.enabled ? '点击禁用' : '点击启用'"
            @click.prevent="onToggleEnable(item)"
          />
        </header>

        <!-- 指标区 -->
        <dl class="provider-card__metrics">
          <div class="metric">
            <dt>故障原因</dt>
            <dd
              :class="{
                'is-danger':
                  item.enabled &&
                  item.status !== 'UP' &&
                  item.reason &&
                  item.reason !== 'OK'
              }"
            >
              {{ getReasonLabel(item.reason) }}
            </dd>
          </div>
          <div class="metric">
            <dt>连续失败</dt>
            <dd :class="{ 'is-danger': (item.failCount ?? 0) > 0 }">
              {{ item.failCount ?? 0 }}
            </dd>
          </div>
          <div class="metric">
            <dt>余额</dt>
            <dd>
              {{
                item.balanceAmount != null
                  ? `${item.balanceAmount} ${item.balanceCurrency || ""}`
                  : "-"
              }}
            </dd>
          </div>
          <div class="metric">
            <dt>剩余配额</dt>
            <dd>{{ item.quotaRemaining ?? "-" }}</dd>
          </div>
        </dl>

        <!-- 时间区 -->
        <div class="provider-card__times">
          <el-tooltip
            :content="`最后检测：${formatTime(item.lastCheckTime)}`"
            placement="top"
          >
            <span>检测 {{ formatRelative(item.lastCheckTime) }}</span>
          </el-tooltip>
          <el-tooltip
            :content="`最后成功：${formatTime(item.lastSuccessTime)}`"
            placement="top"
          >
            <span>成功 {{ formatRelative(item.lastSuccessTime) }}</span>
          </el-tooltip>
        </div>

        <!-- 失败信息（仅异常时） -->
        <el-tooltip
          v-if="item.enabled && item.lastErrorMessage && item.status !== 'UP'"
          :content="item.lastErrorMessage"
          placement="top"
          :show-after="300"
        >
          <p class="provider-card__error">{{ item.lastErrorMessage }}</p>
        </el-tooltip>

        <!-- 操作区 -->
        <footer class="provider-card__actions">
          <el-button
            size="small"
            type="primary"
            plain
            :loading="item._probing"
            @click="onProbe(item)"
          >
            探测
          </el-button>
          <el-button
            size="small"
            type="warning"
            plain
            :loading="item._queryingBalance"
            @click="onQueryBalance(item)"
          >
            查余额
          </el-button>
          <div class="provider-card__actions-spacer" />
          <el-button
            v-if="
              router
                .getRoutes()
                .some(r => r.path === '/monitor/ai-call-records')
            "
            size="small"
            link
            type="primary"
            @click="
              router.push({
                path: '/monitor/ai-call-records',
                query: { model: item.provider }
              })
            "
            >调用记录</el-button
          >
          <el-button
            size="small"
            link
            type="primary"
            @click="emit('view-records', item.provider)"
          >
            探测流水
          </el-button>
          <el-button
            size="small"
            link
            type="danger"
            @click="emit('view-alerts', item.provider)"
          >
            告警
          </el-button>
        </footer>
      </article>
    </TransitionGroup>
  </div>
</template>

<style lang="scss" scoped>
@keyframes pulse {
  0%,
  100% {
    opacity: 1;
  }

  50% {
    opacity: 0.35;
  }
}

@media (width <= 640px) {
  .card-grid {
    grid-template-columns: 1fr;
  }
}

@media (prefers-reduced-motion: reduce) {
  .card-enter-active,
  .card-leave-active,
  .card-move {
    transition: none;
  }
}

.provider-board {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

/* ===== 批量操作条 ===== */
.batch-bar {
  display: flex;
  gap: 4px;
  align-items: center;
  padding: 8px 12px;
  background: var(--el-color-primary-light-9);
  border: 1px solid var(--el-color-primary-light-7);
  border-radius: var(--ra-radius-md);
}

.batch-bar__info {
  margin-right: 8px;
  font-size: var(--ra-font-sm);
  font-weight: 600;
  color: var(--el-color-primary);
}

.batch-bar__spacer {
  flex: 1;
}

.batch-slide-enter-active,
.batch-slide-leave-active {
  transition:
    opacity 0.2s,
    transform 0.2s;
}

.batch-slide-enter-from,
.batch-slide-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}

/* ===== 卡片网格 ===== */
.card-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
  gap: 12px;
}

.provider-card {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px 16px;
  overflow: hidden;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: var(--ra-radius-lg);
  transition:
    border-color 0.2s,
    box-shadow 0.2s;

  /* 顶部状态色带 */
  &::before {
    position: absolute;
    inset: 0 0 auto;
    height: 3px;
    content: "";
    background: var(--el-border-color);
  }

  &.is-up::before {
    background: var(--el-color-success);
  }

  &.is-warn::before {
    background: var(--el-color-warning);
  }

  &.is-down::before {
    background: var(--el-color-danger);
  }

  &.is-suspended::before {
    background: var(--el-color-info);
  }

  &:hover {
    box-shadow: var(--el-box-shadow-light);
  }

  &.is-selected {
    border-color: var(--el-color-primary);
    box-shadow: 0 0 0 1px var(--el-color-primary) inset;
  }

  &.is-skeleton {
    display: block;
  }
}

.provider-card__head {
  display: flex;
  gap: 8px;
  align-items: center;
}

.provider-card__dot {
  flex-shrink: 0;
  width: 8px;
  height: 8px;
  background: var(--el-border-color);
  border-radius: 50%;

  .provider-card.is-up & {
    background: var(--el-color-success);
  }

  .provider-card.is-warn & {
    background: var(--el-color-warning);
  }

  .provider-card.is-down & {
    background: var(--el-color-danger);
    animation: pulse 1.6s infinite;
  }

  .provider-card.is-suspended & {
    background: var(--el-color-info);
  }
}

.provider-card__name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: var(--ra-font-md);
  font-weight: 600;
  color: var(--el-text-color-primary);
  white-space: nowrap;
}

/* ===== 指标 ===== */
.provider-card__metrics {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px 12px;
  margin: 0;
}

.metric {
  display: flex;
  gap: 6px;
  align-items: baseline;
  min-width: 0;

  dt {
    flex-shrink: 0;
    font-size: var(--ra-font-xs);
    color: var(--el-text-color-secondary);
  }

  dd {
    min-width: 0;
    margin: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    font-size: var(--ra-font-sm);
    font-weight: 500;
    color: var(--el-text-color-primary);
    white-space: nowrap;

    &.is-danger {
      color: var(--el-color-danger);
    }
  }
}

/* ===== 时间 ===== */
.provider-card__times {
  display: flex;
  gap: 16px;
  font-size: var(--ra-font-xs);
  color: var(--el-text-color-secondary);

  span {
    cursor: default;
  }
}

/* ===== 错误信息 ===== */
.provider-card__error {
  padding: 6px 10px;
  margin: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: var(--ra-font-xs);
  color: var(--el-color-danger);
  white-space: nowrap;
  cursor: default;
  background: var(--el-color-danger-light-9);
  border-radius: var(--ra-radius-md);
}

/* ===== 操作 ===== */
.provider-card__actions {
  display: flex;
  gap: 0;
  align-items: center;
  padding-top: 10px;
  margin-top: auto;
  border-top: 1px dashed var(--el-border-color-lighter);
}

.provider-card__actions-spacer {
  flex: 1;
}

/* ===== 卡片过渡 ===== */
.card-enter-active {
  transition:
    opacity 0.32s ease,
    transform 0.32s cubic-bezier(0.22, 1, 0.36, 1);
  transition-delay: calc(var(--i, 0) * 28ms);
}

.card-leave-active {
  transition:
    opacity 0.16s ease,
    transform 0.16s ease;
}

.card-enter-from {
  opacity: 0;
  transform: translateY(8px);
}

.card-leave-to {
  opacity: 0;
  transform: scale(0.97);
}

.card-move {
  transition: transform 0.36s cubic-bezier(0.22, 1, 0.36, 1);
}
</style>

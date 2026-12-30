<script setup lang="ts">
import { onMounted } from "vue";
import {
  useGeoProviderStatus,
  formatTime,
  formatRelative,
  getStatusLabel,
  getReasonLabel,
  type ProviderCardItem
} from "../hook/useGeoProviderStatus";
import HealthOverview from "../../provider-health-shared/HealthOverview.vue";
import { useBoardAutoRefresh } from "../../provider-health-shared/useBoardAutoRefresh";

defineOptions({
  name: "GeoProviderStatus"
});

const emit = defineEmits<{
  (e: "view-records", provider: string, poolName?: string): void;
  (e: "view-alerts", provider: string, poolName?: string): void;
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
  runBatch,
  onReset,
  getPoolLabel
} = useGeoProviderStatus();

const {
  enabled: autoRefresh,
  countdown,
  now,
  resetCountdown
} = useBoardAutoRefresh("geo", () => {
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

function isSelected(provider: string, poolName?: string) {
  return selectedProviders.value.some(
    p => p.provider === provider && p.poolName === poolName
  );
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
      entity-label="来源"
      :refreshing="refreshing"
      :last-updated="lastUpdated"
      :now="now"
      :countdown="countdown"
      @filter="onFilter"
      @refresh="manualRefresh"
      @view-alerts="emit('view-alerts', '')"
    />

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
        <span class="batch-bar__info">已选 {{ selectedCount }} 个来源</span>
        <el-button
          link
          type="primary"
          :disabled="batchWorking"
          size="small"
          @click="selectAllVisible"
          >全选可见</el-button
        >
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
          >批量启用</el-button
        >
        <el-button
          size="small"
          type="danger"
          plain
          :loading="batchWorking"
          @click="runBatch('disable')"
          >批量禁用</el-button
        >
        <el-button
          size="small"
          type="warning"
          plain
          :loading="batchWorking"
          @click="runBatch('reset')"
          >批量重置熔断</el-button
        >
      </div>
    </Transition>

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
          ? '暂无来源数据'
          : '当前过滤条件下无来源'
      "
    >
      <el-button v-if="statusFilter !== 'all' || keyword" @click="clearFilters"
        >查看全部</el-button
      >
    </el-empty>

    <TransitionGroup v-else name="card" tag="div" class="card-grid">
      <article
        v-for="(item, index) in filteredList"
        :key="item.provider + '|' + item.poolName"
        :style="{ '--i': Math.min(index, 12) }"
        class="provider-card"
        :class="[
          statusClass(item),
          { 'is-selected': isSelected(item.provider, item.poolName) }
        ]"
      >
        <header class="provider-card__head">
          <el-checkbox
            :disabled="batchWorking"
            :model-value="isSelected(item.provider, item.poolName)"
            :aria-label="`选择 ${item.poolName}/${item.provider}`"
            @change="() => toggleSelect(item.provider, item.poolName)"
          />
          <span class="provider-card__dot" aria-hidden="true" />
          <h3 class="provider-card__name" :title="item.provider">
            {{ item.provider }}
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
            >{{ item.enabled ? getStatusLabel(item.status) : "已关闭" }}</el-tag
          >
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

        <dl class="provider-card__metrics">
          <div class="metric">
            <dt>池子</dt>
            <dd>{{ getPoolLabel(item.poolName) }}</dd>
          </div>
          <div class="metric">
            <dt>故障原因</dt>
            <dd :class="{ 'is-danger': item.reason && item.reason !== 'OK' }">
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
            <dt>今日失败</dt>
            <dd>{{ item.todayFailureCount ?? 0 }}</dd>
          </div>
        </dl>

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

        <el-tooltip
          v-if="item.lastErrorMessage && item.status !== 'UP'"
          :content="item.lastErrorMessage"
          placement="top"
          :show-after="300"
        >
          <p class="provider-card__error">{{ item.lastErrorMessage }}</p>
        </el-tooltip>

        <footer class="provider-card__actions">
          <el-button
            size="small"
            type="primary"
            plain
            :loading="item._probing"
            @click="onProbe(item)"
            >探测</el-button
          >
          <el-button
            size="small"
            type="warning"
            plain
            :loading="item._resetting"
            @click="onReset(item)"
            >重置</el-button
          >
          <div class="provider-card__actions-spacer" />
          <el-button
            size="small"
            link
            type="primary"
            @click="emit('view-records', item.provider, item.poolName)"
            >流水</el-button
          >
          <el-button
            size="small"
            link
            type="danger"
            @click="emit('view-alerts', item.provider, item.poolName)"
            >告警</el-button
          >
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
}

.provider-card::before {
  position: absolute;
  inset: 0 0 auto;
  height: 3px;
  content: "";
  background: var(--el-border-color);
}

.provider-card.is-up::before {
  background: var(--el-color-success);
}

.provider-card.is-warn::before {
  background: var(--el-color-warning);
}

.provider-card.is-down::before {
  background: var(--el-color-danger);
}

.provider-card.is-suspended::before {
  background: var(--el-color-info);
}

.provider-card.is-selected {
  border-color: var(--el-color-primary);
  box-shadow: 0 0 0 1px var(--el-color-primary) inset;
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
}

.provider-card.is-up .provider-card__dot {
  background: var(--el-color-success);
}

.provider-card.is-warn .provider-card__dot {
  background: var(--el-color-warning);
}

.provider-card.is-down .provider-card__dot {
  background: var(--el-color-danger);
  animation: pulse 1.6s infinite;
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
}

.metric dt {
  flex-shrink: 0;
  font-size: var(--ra-font-xs);
  color: var(--el-text-color-secondary);
}

.metric dd {
  min-width: 0;
  margin: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: var(--ra-font-sm);
  font-weight: 500;
  color: var(--el-text-color-primary);
  white-space: nowrap;
}

.metric dd.is-danger {
  color: var(--el-color-danger);
}

.provider-card__times {
  display: flex;
  gap: 16px;
  font-size: var(--ra-font-xs);
  color: var(--el-text-color-secondary);
}

.provider-card__error {
  padding: 6px 10px;
  margin: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: var(--ra-font-xs);
  color: var(--el-color-danger);
  white-space: nowrap;
  background: var(--el-color-danger-light-9);
  border-radius: var(--ra-radius-md);
}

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

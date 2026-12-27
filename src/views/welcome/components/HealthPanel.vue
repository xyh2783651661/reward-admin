<script setup lang="ts">
import { computed } from "vue";
import { healthSummary } from "../overview";
import type { WorkbenchHealthLight } from "@/api/workbench";
import PanelCard from "@/components/PanelCard/index.vue";

const props = defineProps<{
  updatedAt?: string;
  lights: WorkbenchHealthLight[];
  loading: boolean;
  error: string;
}>();

defineEmits<{ navigate: [path?: string]; retry: [] }>();

const rank = { down: 0, warn: 1, unknown: 2, up: 3, idle: 4 } as const;
const sorted = computed(() =>
  props.lights
    .map((item, index) => ({ item, index }))
    .sort(
      (a, b) => rank[a.item.status] - rank[b.item.status] || a.index - b.index
    )
    .map(({ item }) => item)
);
const summary = computed(() =>
  healthSummary(props.lights, props.loading, props.error)
);
const statusNames = {
  up: "正常",
  warn: "预警",
  down: "异常",
  unknown: "未知",
  idle: "无样本"
};
</script>

<template>
  <PanelCard
    title="运行状态"
    :description="
      updatedAt && !error ? '采集于 ' + updatedAt : '核心服务与近 24 小时记录'
    "
    :loading="loading"
    :error="error"
    :empty="!loading && !lights.length"
    empty-text="暂无运行状态数据"
    empty-icon="ri:pulse-line"
    @retry="$emit('retry')"
  >
    <template #extra>
      <span
        v-if="!error && !loading && lights.length"
        class="badge"
        :class="'is-' + summary.status"
        >{{ summary.text }}</span
      >
    </template>

    <ul class="lights">
      <li v-for="light in sorted" :key="light.key">
        <component
          :is="light.path ? 'button' : 'div'"
          class="light"
          :class="[`is-${light.status}`, { 'is-clickable': light.path }]"
          @click="$emit('navigate', light.path)"
        >
          <span class="light__icon">
            <IconifyIconOnline :icon="light.icon" />
          </span>
          <span class="light__text">
            <span class="light__label"
              >{{ light.label }} ·
              {{ statusNames[light.status] || "未知" }}</span
            >
            <strong>{{ light.primary }}</strong>
            <em v-if="light.status !== 'up' && light.secondary">
              {{ light.secondary }}
            </em>
          </span>
          <i class="light__dot" />
        </component>
      </li>
    </ul>
  </PanelCard>
</template>

<style scoped lang="scss">
.badge {
  padding: 2px 10px;
  font-size: var(--ra-font-xs);
  font-weight: 600;
  color: var(--el-text-color-regular);
  background: var(--el-fill-color-light);
  border-radius: var(--ra-radius-pill);

  &.is-warn {
    color: var(--el-color-warning);
    background: var(--el-color-warning-light-9);
  }

  &.is-down {
    color: var(--el-color-danger);
    background: var(--el-color-danger-light-9);
  }

  &.is-up {
    color: var(--el-color-success);
    background: var(--el-color-success-light-9);
  }
}

.lights {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 0;
  margin: 0;
  list-style: none;
}

.light {
  display: flex;
  gap: 12px;
  align-items: center;
  width: 100%;
  padding: 10px 12px;
  font: inherit;
  text-align: left;
  background: var(--el-fill-color-extra-light);
  border: 1px solid transparent;
  border-radius: var(--ra-radius-lg);
  transition: border-color 0.2s;

  &.is-clickable {
    cursor: pointer;

    &:hover {
      border-color: var(--el-border-color);
    }

    &:focus-visible {
      outline: 2px solid var(--el-color-primary);
      outline-offset: 2px;
    }
  }

  &.is-warn {
    background: var(--el-color-warning-light-9);
  }

  &.is-down {
    background: var(--el-color-danger-light-9);
  }
}

.light__icon {
  display: grid;
  flex: 0 0 auto;
  place-items: center;
  width: 32px;
  height: 32px;
  font-size: var(--ra-font-md);
  color: var(--el-color-success);
  background: var(--el-color-success-light-9);
  border-radius: var(--ra-radius-md);

  .is-warn & {
    color: var(--el-color-warning);
    background: var(--el-bg-color-overlay);
  }

  .is-down & {
    color: var(--el-color-danger);
    background: var(--el-bg-color-overlay);
  }
}

.light__text {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;

  strong {
    font-size: var(--ra-font-base);
    font-weight: 600;
    color: var(--el-text-color-primary);
    overflow-wrap: anywhere;
    white-space: normal;
  }

  em {
    margin-top: 2px;
    font-size: var(--ra-font-xs);
    font-style: normal;
    line-height: 1.4;
    color: var(--el-text-color-regular);
  }
}

.light__label {
  font-size: var(--ra-font-xs);
  color: var(--el-text-color-secondary);
}

.light__dot {
  flex: 0 0 auto;
  width: 8px;
  height: 8px;
  background: var(--el-color-success);
  border-radius: 50%;
  box-shadow: 0 0 0 3px var(--el-color-success-light-8);

  .is-warn & {
    background: var(--el-color-warning);
    box-shadow: 0 0 0 3px var(--el-color-warning-light-7);
  }

  .is-down & {
    background: var(--el-color-danger);
    box-shadow: 0 0 0 3px var(--el-color-danger-light-7);
  }
}

.is-unknown,
.is-idle {
  .light__dot {
    background: var(--el-text-color-secondary);
    box-shadow: none;
  }

  .light__icon {
    color: var(--el-text-color-regular);
    background: var(--el-fill-color-light);
  }
}
</style>

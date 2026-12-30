<script setup lang="ts">
import dayjs from "dayjs";
import { computed } from "vue";
import type {
  HealthLightStatus,
  WorkbenchFocusItem,
  WorkbenchHeadline
} from "@/api/workbench";

const props = defineProps<{
  greeting: string;
  displayName: string;
  headline: WorkbenchHeadline;
  focusItems: WorkbenchFocusItem[];
  status: HealthLightStatus;
  statusText: string;
  updatedAt: string;
  refreshing: boolean;
}>();

defineEmits<{ refresh: [] }>();

const weekNames = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
const today = computed(() => {
  const now = dayjs();
  return `${now.format("YYYY年M月D日")} ${weekNames[now.day()]}`;
});
const statusIcon = computed(() => {
  if (props.status === "down") return "ri:close-circle-fill";
  if (props.status === "warn") return "ri:error-warning-fill";
  return props.status === "up"
    ? "ri:checkbox-circle-fill"
    : "ri:information-fill";
});
</script>

<template>
  <header class="wb-header">
    <div class="wb-header__main">
      <p class="wb-header__eyebrow">
        业务运营与系统管理 · {{ greeting }}，{{ displayName }} · {{ today }}
      </p>
      <h1 class="wb-header__title">{{ headline.title || "运营工作台" }}</h1>
      <p v-if="headline.description" class="wb-header__desc">
        {{ headline.description }}
      </p>
    </div>

    <div class="wb-header__aside">
      <ul
        v-if="focusItems.length"
        class="wb-header__meta"
        aria-label="运行环境信息"
      >
        <li v-for="item in focusItems" :key="item.label" :class="item.type">
          <span>{{ item.label }}</span>
          <strong>{{ item.value }}</strong>
        </li>
      </ul>
      <div class="wb-header__actions">
        <span
          class="wb-header__status"
          :class="`is-${status}`"
          role="status"
          aria-live="polite"
        >
          <IconifyIconOnline :icon="statusIcon" />
          {{ statusText }}
        </span>
        <span v-if="updatedAt" class="wb-header__time"
          >概览
          {{
            dayjs(updatedAt).isSame(dayjs(), "day")
              ? dayjs(updatedAt).format("HH:mm")
              : updatedAt
          }}</span
        >
        <el-button
          size="small"
          :loading="refreshing"
          aria-label="刷新工作台数据"
          @click="$emit('refresh')"
        >
          <IconifyIconOnline
            v-if="!refreshing"
            icon="ri:refresh-line"
            class="mr-1"
          />
          刷新
        </el-button>
      </div>
    </div>
  </header>
</template>

<style scoped lang="scss">
.wb-header {
  display: flex;
  flex-wrap: wrap;
  gap: var(--ra-space-sm) var(--ra-space-lg);
  align-items: flex-end;
  justify-content: space-between;
  padding-bottom: var(--ra-space-md);
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.wb-header__main {
  min-width: 0;
}

.wb-header__eyebrow {
  margin: 0;
  font-size: var(--ra-font-xs);
  color: var(--el-text-color-secondary);
}

.wb-header__title {
  margin: 4px 0 0;
  font-size: var(--ra-font-xl);
  font-weight: 600;
  line-height: 1.4;
  color: var(--el-text-color-primary);
}

.wb-header__desc {
  max-width: 720px;
  margin: 2px 0 0;
  font-size: var(--ra-font-sm);
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}

.wb-header__aside {
  display: flex;
  flex-direction: column;
  gap: var(--ra-space-xs);
  align-items: flex-end;
}

.wb-header__meta {
  display: flex;
  flex-wrap: wrap;
  gap: var(--ra-space-sm);
  padding: 0;
  margin: 0;
  font-size: var(--ra-font-xs);
  list-style: none;

  li {
    display: inline-flex;
    gap: 4px;
  }

  span {
    color: var(--el-text-color-placeholder);
  }

  strong {
    font-family: var(--ra-font-mono);
    font-weight: 500;
    color: var(--el-text-color-regular);
  }

  .danger strong {
    color: var(--el-color-danger);
  }

  .warning strong {
    color: var(--el-color-warning);
  }
}

.wb-header__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--ra-space-sm);
  align-items: center;
}

.wb-header__status {
  display: inline-flex;
  gap: 4px;
  align-items: center;
  font-size: var(--ra-font-sm);
  font-weight: 500;
  color: var(--el-color-success);

  &.is-idle,
  &.is-unknown {
    color: var(--el-text-color-regular);
  }

  &.is-warn {
    color: var(--el-color-warning);
  }

  &.is-down {
    color: var(--el-color-danger);
  }
}

.wb-header__time {
  font-size: var(--ra-font-xs);
  font-variant-numeric: tabular-nums;
  color: var(--el-text-color-secondary);
}

@media (width <= 900px) {
  .wb-header__aside {
    align-items: flex-start;
    width: 100%;
  }

  .wb-header__actions {
    flex-wrap: wrap;
  }
}
</style>

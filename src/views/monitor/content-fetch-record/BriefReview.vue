<script setup lang="ts">
import { computed, ref } from "vue";
import dayjs from "dayjs";
import { useRouter } from "vue-router";
const router = useRouter();
import { getMorningBrief, type MorningBrief } from "@/api/content-fetch-record";
import { getErrorMessage, resultData } from "@/utils/error";
import { message } from "@/utils/message";
import { briefRows } from "./review";

const visible = ref(false),
  loading = ref(false);
const brief = ref<MorningBrief>();
const date = ref(""),
  error = ref(""),
  keyword = ref("");
const statuses = {
  SUCCESS: "生成完整",
  PARTIAL_SUCCESS: "部分生成",
  FALLBACK: "降级内容"
};
const rows = computed(() => briefRows(brief.value, keyword.value));
let sequence = 0;
async function load(target = "") {
  const request = ++sequence;
  visible.value = true;
  date.value = target || "";
  brief.value = undefined;
  error.value = keyword.value = "";
  loading.value = true;
  try {
    const response = await getMorningBrief(date.value);
    if (request !== sequence || Number(response.code) === 1002) return;
    const data = resultData(response);
    if (!data) throw new Error("未收到晨报内容");
    brief.value = data;
    date.value = data.date;
  } catch (e) {
    if (request === sequence && Number(e?.response?.data?.code) !== 1002)
      error.value = getErrorMessage(e, "晨报加载失败");
  } finally {
    if (request === sequence) loading.value = false;
  }
}
function trace(target: string) {
  if (!brief.value?.traceId) return;
  visible.value = false;
  router.push({ path: target, query: { traceId: brief.value.traceId } });
}
async function copyTrace() {
  if (!brief.value?.traceId) return;
  try {
    await navigator.clipboard.writeText(brief.value.traceId);
    message("已复制追踪号", { type: "success" });
  } catch {
    message("请选中追踪号手动复制", { type: "warning" });
  }
}
</script>
<template>
  <el-button @click="load()">晨报审阅</el-button>
  <el-drawer
    v-model="visible"
    title="晨报审阅"
    size="min(760px, 100%)"
    append-to-body
    destroy-on-close
    @close="sequence++"
  >
    <div class="review">
      <div class="controls">
        <el-date-picker
          type="date"
          aria-label="晨报日期"
          :model-value="date"
          value-format="YYYY-MM-DD"
          placeholder="选择业务日期"
          style="width: 160px"
          @change="load($event || '')"
        />
        <el-button
          :disabled="!date"
          @click="load(dayjs(date).subtract(1, 'day').format('YYYY-MM-DD'))"
          >前一天</el-button
        >
        <el-button type="primary" plain @click="load()">最新一期</el-button>
      </div>
      <el-skeleton v-if="loading" :rows="6" animated />
      <el-result
        v-else-if="error"
        icon="warning"
        title="晨报加载失败"
        :sub-title="error"
        ><template #extra
          ><el-button @click="load(date)">重试</el-button></template
        ></el-result
      >
      <el-empty
        v-else-if="!brief"
        :description="date ? '该日没有已生成的晨报' : '暂无已生成的晨报'"
      />
      <template v-else>
        <header>
          <div class="controls">
            <strong>{{ brief.date }} 晨报</strong>
            <el-tag
              :type="brief.status === 'SUCCESS' ? 'success' : 'warning'"
              >{{ statuses[brief.status] || brief.status }}</el-tag
            >
            <span>共 {{ brief.items?.length || 0 }} 条</span>
          </div>
          <div v-if="brief.generatedAt">
            生成时间 {{ brief.generatedAt }} UTC
          </div>
          <div v-if="brief.traceId">
            追踪号 {{ brief.traceId }}
            <el-button link type="primary" @click="copyTrace">复制</el-button>
            <el-button link type="primary" @click="trace('/log/operation')"
              >执行日志</el-button
            >
            <el-button
              link
              type="primary"
              @click="trace('/monitor/ai-call-records')"
              >AI 调用</el-button
            >
          </div>
        </header>
        <el-input
          v-model="keyword"
          placeholder="查找标题、摘要或来源"
          clearable
          maxlength="120"
        />
        <el-empty
          v-if="!rows.length"
          :description="keyword.trim() ? '没有匹配的条目' : '本期没有内容条目'"
        />
        <article v-for="item in rows" :key="item.index">
          <h3>{{ item.index }}. {{ item.title }}</h3>
          <p v-if="item.summary">{{ item.summary }}</p>
          <p v-if="item.whyItMatters" class="why">
            <b>关注原因</b> {{ item.whyItMatters }}
          </p>
          <details
            v-for="(event, ei) in item.events"
            :key="ei"
            :open="!!keyword.trim()"
          >
            <summary>
              {{ event.title || "相关事件" }} ·
              {{ event.sources.length }} 个来源
            </summary>
            <p v-if="event.summary">{{ event.summary }}</p>
            <section v-for="(source, si) in event.sources" :key="si">
              <a
                v-if="source.href"
                :href="source.href"
                target="_blank"
                rel="noopener noreferrer"
                >{{ source.title || source.source || "查看来源" }} ↗</a
              >
              <strong v-else>{{
                source.title || source.source || "未提供链接"
              }}</strong>
              <div>
                {{ source.source }}
                {{
                  source.publishTime ? source.publishTime + " UTC" : source.date
                }}
                {{ source.aiGenerated ? "· AI 生成" : "" }}
              </div>
              <p v-if="source.summary">{{ source.summary }}</p>
            </section>
          </details>
        </article>
      </template>
    </div>
  </el-drawer>
</template>
<style lang="scss" scoped>
.review {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 16px;
  font-size: 14px;
  line-height: 1.7;
  overflow-wrap: anywhere;
}

.controls {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.controls .el-button {
  margin: 0;
}

header {
  padding: 14px 16px;
  color: var(--el-text-color-regular);
  background: var(--el-fill-color-light);
  border-radius: 10px;
}

header strong,
h3 {
  font-size: 16px;
  color: var(--el-text-color-primary);
}

article {
  padding-bottom: 16px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

p,
summary,
section {
  margin-top: 8px;
}

.why,
section {
  padding-left: 12px;
  border-left: 3px solid var(--el-color-primary-light-7);
}

summary {
  cursor: pointer;
}

a,
summary {
  color: var(--el-color-primary);
}

section div {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
</style>

<script setup lang="ts">
import { ref, computed } from "vue";
import { useUserStoreHook } from "@/store/modules/user";
import { noticeRecords } from "@/api/notice";
import { getErrorMessage, resultData } from "@/utils/error";
import {
  operations,
  outcomes,
  recordLabel,
  recordFilter,
  recordQuery,
  type Entry,
  type Kind
} from "./utils/records";
import { sources } from "./utils/business";
import NoticeBusiness from "./NoticeBusiness.vue";
import NoticeSnapshots from "./NoticeSnapshots.vue";

const admin = computed(() => useUserStoreHook().roles.includes("admin"));
const visible = ref(false);
const kind = ref<Kind>("operations");
const form = ref(recordFilter());
const page = ref(1),
  total = ref(0);
const rows = ref<Entry[]>([]);
const busy = ref(false),
  error = ref("");
const labels = computed(() =>
  kind.value === "operations" ? operations : outcomes
);
const date = (value?: string) => value?.replace("T", " ") || "—";
const hint = computed(
  () =>
    ({
      operations: "含已删除公告。展开记录可查看变更前后的快照。",
      signals:
        "记录发布、线上编辑和撤回引发的刷新信号。按连接统计写入结果，不代表用户已收到或阅读。仅包含升级后记录。",
      readers: "按账号保留最新确认的版本，含手动标记与全部已读。仅管理员可查。"
    })[kind.value]
);
let seq = 0;
const applied = ref(recordFilter());
async function load(current = 1) {
  const request = ++seq;
  error.value = "";
  busy.value = true;
  page.value = current;
  rows.value = [];
  total.value = 0;
  try {
    const params = recordQuery(kind.value, current, applied.value);
    const data = resultData(await noticeRecords<Entry>(kind.value, params));
    if (request !== seq) return;
    rows.value = data.records;
    total.value = Number(data.total);
  } catch (e) {
    if (request === seq) error.value = getErrorMessage(e, "公告记录加载失败");
  } finally {
    if (request === seq) busy.value = false;
  }
}
function search() {
  applied.value = { ...form.value, dates: form.value.dates?.slice() ?? null };
  void load();
}
function select(next: Kind, noticeId = form.value.noticeId) {
  if (next === "readers" && !admin.value) return;
  kind.value = next;
  form.value = recordFilter(noticeId);
  if (next === "readers" && !noticeId) {
    seq++;
    busy.value = false;
    error.value = "";
    total.value = 0;
    rows.value = [];
    applied.value = recordFilter();
    return;
  }
  search();
}
function open(noticeId?: string | number) {
  visible.value = true;
  select("operations", String(noticeId ?? ""));
}
defineExpose({ open });
</script>

<template>
  <el-drawer
    v-model="visible"
    title="公告记录"
    size="min(700px, 100vw)"
    append-to-body
    destroy-on-close
    @close="seq++"
  >
    <section class="notice-records">
      <nav aria-label="记录分类">
        <el-button
          :type="kind === 'operations' ? 'primary' : 'default'"
          @click="select('operations')"
          >操作记录</el-button
        >
        <el-button
          :type="kind === 'signals' ? 'primary' : 'default'"
          @click="select('signals')"
          >推送记录</el-button
        >
        <el-button
          v-if="admin"
          :type="kind === 'readers' ? 'primary' : 'default'"
          @click="select('readers')"
          >已读明细</el-button
        >
      </nav>
      <p class="guide">{{ hint }}</p>
      <form class="record-filters" @submit.prevent="search">
        <el-input
          v-model="form.noticeId"
          clearable
          maxlength="19"
          placeholder="公告 ID"
          aria-label="公告 ID"
          inputmode="numeric"
        />
        <template v-if="kind !== 'readers'">
          <el-select
            v-if="admin"
            v-model="form.source"
            clearable
            placeholder="全部来源"
            aria-label="公告来源"
          >
            <el-option
              v-for="s in sources"
              :key="s.value"
              :value="s.value"
              :label="s.label"
            />
          </el-select>
          <el-select
            v-model="form.action"
            clearable
            :placeholder="kind === 'operations' ? '全部操作' : '全部结果'"
          >
            <el-option
              v-for="(label, key) in labels"
              :key="key"
              :label="label"
              :value="key"
            />
          </el-select>
          <el-input
            v-if="kind === 'operations'"
            v-model="form.operator"
            clearable
            maxlength="64"
            placeholder="操作人"
            aria-label="操作人"
          />
          <el-date-picker
            v-model="form.dates"
            type="daterange"
            start-placeholder="开始日期"
            end-placeholder="结束日期"
            value-format="YYYY-MM-DD"
            unlink-panels
          />
        </template>
        <template v-else>
          <el-input
            v-model="form.userId"
            clearable
            maxlength="19"
            placeholder="账号 ID"
            inputmode="numeric"
            aria-label="账号 ID"
          />
          <el-select v-model="form.scope">
            <el-option label="全部版本" value="all" /><el-option
              label="本版已读"
              value="current"
            /><el-option label="仅旧版已读" value="earlier" />
          </el-select>
        </template>
        <div>
          <el-button type="primary" native-type="submit" :loading="busy"
            >查询</el-button
          ><el-button @click="select(kind, '')">重置</el-button>
        </div>
      </form>
      <el-skeleton v-if="busy" :rows="4" animated />
      <div v-else-if="error" role="alert">
        {{ error }}
        <el-button link type="primary" @click="search">重试</el-button>
      </div>
      <el-empty
        v-else-if="!rows.length"
        :image-size="72"
        :description="
          kind === 'readers' && !applied.noticeId
            ? '请填写公告 ID 后查询'
            : '没有符合条件的记录'
        "
      />
      <template v-else>
        <div class="record-count">
          共 {{ total }} 条
          {{ applied.noticeId ? " · 公告 #" + applied.noticeId : "" }}
        </div>
        <article v-for="item in rows" :key="item.id ?? item.userId">
          <template v-if="kind === 'readers'">
            <header>
              <strong>账号 #{{ item.userId }}</strong
              ><el-tag :type="item.current ? 'success' : 'info'"
                >v{{ item.version }} ·
                {{ item.current ? "本版已读" : "仅旧版已读" }}</el-tag
              >
            </header>
            <p>首次记录 {{ date(item.firstTime) }}</p>
            <p>版本确认 {{ date(item.readTime) }}</p>
          </template>
          <template v-else>
            <header>
              <strong
                >{{ recordLabel(item) }} · 公告 #{{ item.noticeId }}</strong
              ><time>{{ date(item.time) }}</time>
            </header>
            <template v-if="kind === 'operations'">
              <p>操作 #{{ item.id }} · {{ item.operator || "系统" }}</p>
              <NoticeBusiness
                v-if="item.after?.source && !item.action?.startsWith('ALERT_')"
                :row="item.after"
                @navigate="visible = false"
              />
              <details>
                <summary>
                  {{
                    item.after?.title || item.before?.title || "查看记录快照"
                  }}
                </summary>
                <NoticeSnapshots :item="item" />
              </details>
            </template>
            <template v-else-if="item.signal">
              <p>
                {{ operations[item.signal.action] || item.signal.action }} ·
                操作 #{{ item.signal.operationId ?? "—" }} · v{{
                  item.signal.version ?? "—"
                }}
              </p>
              <p v-if="item.signal.interrupted">
                广播异常中断，无法确认写入结果
              </p>
              <p v-else>
                成功 {{ item.signal.sent }} 个连接 · 失败
                {{ item.signal.failed }} 个连接 · {{ item.signal.elapsedMs }} ms
              </p>
            </template>
            <p v-else>历史记录未保存广播详情</p>
            <footer v-if="item.noticeId">
              <el-button
                link
                type="primary"
                @click="
                  select(
                    kind === 'signals' ? 'operations' : 'signals',
                    String(item.noticeId)
                  )
                "
                >{{ kind === "signals" ? "查看操作" : "查看推送" }}</el-button
              >
              <el-button
                v-if="admin"
                link
                type="primary"
                @click="select('readers', String(item.noticeId))"
                >查看已读</el-button
              >
            </footer>
          </template>
        </article>
        <el-pagination
          v-if="total > 10"
          layout="prev,pager,next"
          :page-size="10"
          :pager-count="5"
          :current-page="page"
          :total="total"
          @current-change="load"
        />
      </template>
    </section>
  </el-drawer>
</template>
<style scoped lang="scss">
.notice-records {
  nav,
  header,
  .record-filters {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
  }

  nav :deep(.el-button) {
    margin: 0;
  }

  .record-filters {
    padding: 12px;
    margin-bottom: 14px;
    background: var(--el-fill-color-light);
    border-radius: var(--ra-radius-md);

    :deep(.el-input),
    :deep(.el-select) {
      flex: 1 1 130px;
      min-width: 0;
    }

    :deep(.el-date-editor) {
      flex: 1 1 260px;
      width: 100%;
      min-width: 0;
    }
  }

  .guide,
  p,
  time,
  .record-count {
    font-size: 13px;
    line-height: 1.7;
    color: var(--el-text-color-regular);
  }

  p {
    margin: 6px 0;
  }

  .guide {
    margin: 12px 0;
  }

  article {
    padding: 16px 0;
    overflow-wrap: anywhere;
    border-bottom: 1px solid var(--el-border-color-light);
  }

  header {
    justify-content: space-between;
  }

  summary {
    padding: 6px 0;
    color: var(--el-color-primary);
    cursor: pointer;
  }

  footer {
    margin-top: 8px;
  }

  .el-pagination {
    margin-top: 15px;
  }
}
</style>

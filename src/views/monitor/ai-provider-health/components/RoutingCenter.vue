<script setup lang="ts">
import { computed, ref } from "vue";
import dayjs from "dayjs";
import { ElMessageBox } from "element-plus";
import { RA_DRAWER_WIDTH } from "@/constants";
import { message } from "@/utils/message";
import { getErrorMessage, resultData } from "@/utils/error";
import {
  loadRouting,
  loadUserUsage,
  publishRouting,
  probeModel,
  type Dashboard,
  type Model,
  type Route,
  type Metric
} from "@/api/ai-routing";

const visible = ref(false);
const tab = ref("providers");
const busy = ref(false);
const error = ref("");
const probe = ref("");
const data = ref<Dashboard>();
const policy = computed(() => data.value?.policy);
const saved = ref("");
const dirty = computed(() => saved.value !== JSON.stringify(policy.value));
const metrics = computed(() => data.value?.metrics ?? []);
const userId = ref("");
const userUsage = ref<Metric[]>();
const usage = computed(() => [
  ...(userUsage.value ?? []),
  ...metrics.value.filter(m => !m.scope.startsWith("E:"))
]);
function resetUserUsage() {
  userId.value = "";
  userUsage.value = undefined;
}
function queryUserUsage() {
  run(async () => {
    const id = userId.value.trim();
    userUsage.value = undefined;
    if (!/^[1-9][0-9]{0,18}$/.test(id)) throw new Error("请输入有效的用户 ID");
    userUsage.value = resultData(await loadUserUsage(id));
  });
}
const errors = computed(() =>
  metrics.value.filter(m => m.scope.startsWith("E:"))
);
const metric = (scope: string) => metrics.value.find(m => m.scope === scope);
const endpoint = (code: string) =>
  data.value?.endpoints.find(e => e.code === code);
const unused = computed(() =>
  data.value?.endpoints.filter(
    e => !policy.value?.providers.some(p => p.code === e.code)
  )
);
const key = (m: Model) => m.provider + "/" + m.name;
const names = computed(() => policy.value?.models.map(key) ?? []);
const strategies = {
  FREE_FIRST: "免费优先",
  COST: "最低成本",
  SPEED: "响应速度",
  CAPABILITY: "能力优先",
  PRIORITY: "固定优先级",
  ORDER: "主备顺序",
  PINNED: "指定模型"
};
const localTime = (t?: number) =>
  t ? dayjs(Number(t)).format("MM-DD HH:mm:ss") : "暂无";
function health(row?: Metric) {
  if (!row) return "未探测";
  if (row.blockedUntil > Date.now())
    return "熔断至 " + localTime(row.blockedUntil);
  return (row.lastFail ?? 0) > (row.lastOk ?? 0)
    ? "最近失败"
    : row.lastOk
      ? "最近成功"
      : "暂无结果";
}

async function run(action: () => Promise<void>) {
  if (busy.value) return;
  busy.value = true;
  error.value = "";
  try {
    await action();
  } catch (e) {
    if (e !== "cancel" && e !== "close")
      error.value = getErrorMessage(e, "请求失败，请稍后重试");
  } finally {
    busy.value = false;
  }
}
async function fetchData() {
  const response = await loadRouting();
  data.value = resultData(response);
  resetUserUsage();
  saved.value = JSON.stringify(policy.value);
}
function open() {
  visible.value = true;
  probe.value = "";
  data.value = undefined;
  run(fetchData);
}
function close(done: () => void) {
  if (busy.value) return;
  if (!policy.value || !dirty.value) return done();
  ElMessageBox.confirm("关闭后将丢弃未发布的修改。", "放弃修改？")
    .then(() => done())
    .catch(() => {});
}
function refresh() {
  run(async () => {
    if (policy.value && dirty.value)
      await ElMessageBox.confirm("重新加载将丢弃未发布的修改。", "重新加载？");
    await fetchData();
  });
}
function publish() {
  run(async () => {
    const p = policy.value!;
    const paid = p.routes.filter(r => r.allowPaid).map(r => r.scene);
    const removed = (JSON.parse(saved.value).routes as Route[]).filter(
      r => !p.routes.some(s => s.scene === r.scene)
    );
    const warning = [
      paid.length
        ? "允许付费的场景为 " +
          paid.join("、") +
          "，月预算 ¥" +
          p.monthlyCny +
          "。"
        : "",
      removed.length ? "移除的场景将恢复原供应商配置，可能产生费用。" : ""
    ].join("");
    await ElMessageBox.confirm(
      warning + "确认发布当前全部配置？",
      "发布路由策略",
      { type: paid.length || removed.length ? "warning" : "info" }
    );
    const result = await publishRouting(p);
    data.value!.policy = resultData(result);
    saved.value = JSON.stringify(policy.value);
    message("策略已发布", { type: "success" });
  });
}
function test(m: Model) {
  run(async () => {
    await ElMessageBox.confirm(
      "将向已发布的免费模型发送一次固定短文本，占用调用额度。",
      "测试连接？"
    );
    const response = await probeModel(key(m), policy.value!.revision);
    const result = resultData(response);
    probe.value =
      (result.success ? "连接成功" : "连接未完成") +
      " · " +
      result.reason +
      " · " +
      result.traceId;
    await fetchData();
  });
}
function addProvider(code: string) {
  policy.value!.providers.push({
    code,
    baseUrl: endpoint(code)!.baseUrl,
    enabled: false,
    rpm: 5,
    tpm: 8000,
    daily: 50,
    monthly: 500
  });
}
function addModel() {
  policy.value!.models.push({
    provider: policy.value!.providers[0].code,
    name: "",
    free: true,
    enabled: false,
    capabilities: ["TEXT"],
    context: 8192,
    daily: 50,
    priority: 10
  });
}
function addScene() {
  policy.value!.routes.push({
    scene: "",
    strategy: "FREE_FIRST",
    candidates: [],
    allowPaid: false,
    paidFallback: false,
    attempts: 2,
    timeoutMs: 15000,
    budgetMs: 35000,
    maxTokens: 2048,
    daily: 50
  });
}
function move(r: Route, index: number) {
  const [item] = r.candidates.splice(index, 1);
  r.candidates.splice(index - 1, 0, item);
}
</script>

<template>
  <div class="routing-launch">
    <el-button type="primary" plain @click="open">管理 AI 路由与用量</el-button>
  </div>
  <el-drawer
    v-model="visible"
    title="AI 路由与用量"
    :size="RA_DRAWER_WIDTH.wide"
    :before-close="close"
    append-to-body
    destroy-on-close
    @closed="resetUserUsage"
  >
    <section v-loading="busy" class="routing">
      <el-alert
        v-if="error"
        type="error"
        :title="error"
        show-icon
        :closable="false"
      />
      <el-alert v-if="probe" :title="probe" type="info" @close="probe = ''" />
      <template v-if="policy && data">
        <p>
          仅管理已添加的场景。未添加的场景沿用原配置，停用模型不会转到原供应商池。用量按
          UTC 统计。
        </p>
        <el-tabs v-model="tab">
          <el-tab-pane label="供应商" name="providers">
            <p>
              选择服务端核准的 API
              地址。凭证从对应环境变量读取，后台仅显示配置状态。
            </p>
            <el-button
              v-for="e in unused"
              :key="e.code"
              @click="addProvider(e.code)"
              >添加 {{ e.code }}</el-button
            >
            <article v-for="(p, i) in policy.providers" :key="p.code">
              <div class="row">
                <strong>{{ p.code }}</strong
                ><el-switch v-model="p.enabled" active-text="启用" />
                <el-tag
                  :type="endpoint(p.code)?.configured ? 'success' : 'info'"
                  >{{
                    endpoint(p.code)?.configured ? "已配置凭证" : "未配置凭证"
                  }}</el-tag
                >
                <el-tag>{{ health(metric("P:" + p.code)) }}</el-tag>
                <el-button
                  link
                  type="danger"
                  :disabled="policy.models.some(m => m.provider === p.code)"
                  @click="policy.providers.splice(i, 1)"
                  >移除</el-button
                >
              </div>
              <p>{{ p.baseUrl }} · AI_MANAGED_{{ p.code }}_KEY</p>
              <div class="row">
                <label
                  v-for="(label, field) in {
                    rpm: '每分钟请求',
                    tpm: '每分钟 Token',
                    daily: '每日请求',
                    monthly: '每月请求'
                  }"
                  :key="field"
                  >{{ label }}
                  <el-input-number
                    v-model="p[field]"
                    :min="1"
                    :max="100000000"
                    :precision="0"
                    controls-position="right"
                  />
                </label>
              </div>
              <p>
                今日已用 {{ metric("P:" + p.code)?.todayCalls ?? 0 }} /
                {{ p.daily }} · 本月已用
                {{ metric("P:" + p.code)?.calls ?? 0 }} / {{ p.monthly }} ·
                最近成功 {{ localTime(metric("P:" + p.code)?.lastOk) }} ·
                最近失败 {{ localTime(metric("P:" + p.code)?.lastFail) }}
              </p>
            </article>
          </el-tab-pane>
          <el-tab-pane label="模型" name="models">
            <p>
              免费模型需服务端登记。付费模型需在模型单价页配置供应商专属人民币价格。优先级数值越小越优先。
            </p>
            <el-button :disabled="!policy.providers.length" @click="addModel"
              >添加模型</el-button
            >
            <article v-for="(m, i) in policy.models" :key="i">
              <div class="row">
                <el-select
                  v-model="m.provider"
                  aria-label="供应商"
                  @change="m.name = ''"
                >
                  <el-option
                    v-for="p in policy.providers"
                    :key="p.code"
                    :value="p.code"
                  />
                </el-select>
                <el-select
                  v-model="m.name"
                  class="grow"
                  filterable
                  allow-create
                  default-first-option
                  placeholder="选择免费模型或输入完整模型 ID"
                >
                  <el-option
                    v-for="id in endpoint(m.provider)?.freeModels"
                    :key="id"
                    :value="id"
                  />
                </el-select>
                <el-switch
                  v-model="m.free"
                  active-text="免费"
                  inactive-text="付费"
                />
                <el-switch v-model="m.enabled" active-text="启用" />
                <el-button
                  link
                  type="danger"
                  :disabled="
                    policy.routes.some(r => r.candidates.includes(key(m)))
                  "
                  @click="policy.models.splice(i, 1)"
                  >移除</el-button
                >
              </div>
              <div class="row">
                <label
                  >上下文 Token<el-input-number
                    v-model="m.context"
                    :min="512"
                    :max="2000000"
                    :precision="0"
                    controls-position="right"
                /></label>
                <label
                  >每日请求<el-input-number
                    v-model="m.daily"
                    :min="1"
                    :precision="0"
                    controls-position="right"
                /></label>
                <label
                  >优先级<el-input-number
                    v-model="m.priority"
                    :min="0"
                    :max="999"
                    :precision="0"
                    controls-position="right"
                /></label>
                <el-checkbox-group v-model="m.capabilities">
                  <el-checkbox value="TEXT" disabled>文本</el-checkbox
                  ><el-checkbox value="STREAM">流式</el-checkbox>
                  <el-checkbox value="JSON">JSON</el-checkbox
                  ><el-checkbox value="VISION">视觉</el-checkbox>
                </el-checkbox-group>
              </div>
              <div class="row">
                <el-tag>{{ health(metric("M:" + key(m))) }}</el-tag>
                <span
                  >今日已用 {{ metric("M:" + key(m))?.todayCalls ?? 0 }} /
                  {{ m.daily }}</span
                >
                <el-button
                  :disabled="
                    dirty ||
                    !m.enabled ||
                    !m.free ||
                    !endpoint(m.provider)?.configured ||
                    !policy.providers.find(p => p.code === m.provider)?.enabled
                  "
                  @click="test(m)"
                  >测试已发布的免费模型</el-button
                >
              </div>
            </article>
          </el-tab-pane>
          <el-tab-pane label="场景与预算" name="routes">
            <div class="row">
              <label
                >每位用户每日上限<el-input-number
                  v-model="policy.dailyPerUser"
                  :min="1"
                  :precision="0"
              /></label>
              <label
                >受管场景月预算（元）<el-input-number
                  v-model="policy.monthlyCny"
                  :min="0"
                  :max="100000"
                  :precision="2"
              /></label>
              <el-button :disabled="!names.length" @click="addScene"
                >添加场景</el-button
              >
            </div>
            <p>
              按选择顺序设置主备，指定模型只选一项。混合候选需单独开启付费降级，按主备顺序将付费模型放在首位时除外。总时限含重试和切换。
            </p>
            <article v-for="(r, i) in policy.routes" :key="i">
              <div class="row">
                <el-select
                  v-model="r.scene"
                  class="grow"
                  placeholder="业务场景"
                  filterable
                >
                  <el-option
                    v-for="scene in data.scenes"
                    :key="scene"
                    :value="scene"
                    :disabled="
                      policy.routes.some(
                        other => other !== r && other.scene === scene
                      )
                    "
                  />
                </el-select>
                <el-select v-model="r.strategy" aria-label="路由策略">
                  <el-option
                    v-for="(label, code) in strategies"
                    :key="code"
                    :value="code"
                    :label="label"
                  />
                </el-select>
                <el-button
                  link
                  type="danger"
                  @click="policy.routes.splice(i, 1)"
                  >移除场景</el-button
                >
              </div>
              <el-select
                v-model="r.candidates"
                multiple
                filterable
                :multiple-limit="r.strategy === 'PINNED' ? 1 : 8"
                placeholder="按顺序选择供应商与模型"
              >
                <el-option v-for="id in names" :key="id" :value="id" />
              </el-select>
              <div v-for="(id, j) in r.candidates" :key="id" class="row">
                <span>{{ j + 1 }} · {{ id }}</span>
                <el-button v-if="j" link type="primary" @click="move(r, j)"
                  >上移</el-button
                >
              </div>
              <div class="row">
                <label
                  >每日请求<el-input-number
                    v-model="r.daily"
                    :min="1"
                    :precision="0"
                    controls-position="right"
                /></label>
                <label
                  >输出 Token 上限<el-input-number
                    v-model="r.maxTokens"
                    :min="1"
                    :max="65536"
                    :precision="0"
                    controls-position="right"
                /></label>
                <label
                  >最多尝试<el-input-number
                    v-model="r.attempts"
                    :min="1"
                    :max="3"
                    :precision="0"
                    controls-position="right"
                /></label>
                <label
                  >单次时限（毫秒）<el-input-number
                    v-model="r.timeoutMs"
                    :min="500"
                    :max="120000"
                    :precision="0"
                    controls-position="right"
                /></label>
                <label
                  >总时限（毫秒）<el-input-number
                    v-model="r.budgetMs"
                    :min="r.timeoutMs"
                    :max="120000"
                    :precision="0"
                    controls-position="right"
                /></label>
              </div>
              <div class="row">
                <el-switch
                  v-model="r.allowPaid"
                  active-text="允许付费"
                  :disabled="!policy.monthlyCny && !r.allowPaid"
                  @change="!r.allowPaid && (r.paidFallback = false)"
                />
                <el-switch
                  v-model="r.paidFallback"
                  :disabled="!r.allowPaid"
                  active-text="允许付费降级"
                />
              </div>
            </article>
          </el-tab-pane>
          <el-tab-pane label="用量与健康" name="usage">
            <p>
              本月各维度单独统计，请勿相加。成本为本地预估，含未结算预留。Token
              只统计供应商已返回的数量。
            </p>
            <div class="row">
              <strong
                >月预算已用 ¥{{
                  Number(metric("GLOBAL")?.costCny ?? 0).toFixed(6)
                }}
                / ¥{{ policy.monthlyCny }}</strong
              >
              <span
                >近 24 小时最近 1,000 次 P95
                {{ data.p95Ms == null ? "暂无" : data.p95Ms + " ms" }}</span
              >
            </div>
            <p>
              P 为供应商，M 为模型，S 为场景，U 为用户。SYSTEM
              包含未指定额度用户的调用。
              额度按本地请求计数，实际剩余量以供应商控制台为准。
            </p>
            <div class="row">
              <el-input
                v-model="userId"
                class="grow"
                placeholder="输入用户 ID 查询本月用量"
                aria-label="用户 ID"
                clearable
                :disabled="busy"
                @input="userUsage = undefined"
                @keyup.enter="queryUserUsage"
              />
              <el-button
                :disabled="busy || !userId.trim()"
                @click="queryUserUsage"
                >查询用户用量</el-button
              >
            </div>
            <p v-if="userUsage?.length === 0">该用户本月暂无受管调用</p>
            <el-table :data="usage" empty-text="暂无受管调用">
              <el-table-column
                prop="scope"
                label="统计范围"
                min-width="218"
                show-overflow-tooltip
                fixed
              />
              <el-table-column
                prop="todayCalls"
                label="今日"
                width="76"
              /><el-table-column prop="calls" label="本月" width="76" />
              <el-table-column label="成功率" width="90"
                ><template #default="{ row }"
                  >{{
                    ((100 * row.successes) / row.calls).toFixed(1)
                  }}%</template
                ></el-table-column
              >
              <el-table-column label="均值 ms" width="94"
                ><template #default="{ row }">{{
                  Math.round(row.durationMs / row.calls)
                }}</template></el-table-column
              >
              <el-table-column
                prop="inputTokens"
                label="输入 Token"
                width="110"
              /><el-table-column
                prop="outputTokens"
                label="输出 Token"
                width="110"
              />
              <el-table-column prop="costCny" label="预估（元）" width="124" />
              <el-table-column
                prop="fallbacks"
                label="降级"
                width="72"
              /><el-table-column prop="trips" label="熔断" width="72" />
              <el-table-column label="最近成功" width="146">
                <template #default="{ row }">{{
                  localTime(row.lastOk)
                }}</template>
              </el-table-column>
              <el-table-column label="最近失败" width="146">
                <template #default="{ row }">{{
                  localTime(row.lastFail)
                }}</template>
              </el-table-column>
            </el-table>
            <h3>失败原因</h3>
            <div class="row">
              <span v-if="!errors.length">暂无失败</span>
              <el-tag v-for="item in errors" :key="item.scope" type="warning"
                >{{ item.scope.slice(2) }} · {{ item.calls }}</el-tag
              >
            </div>
          </el-tab-pane>
        </el-tabs>
      </template>
    </section>
    <template #footer>
      <span v-if="policy"
        >版本 {{ policy.revision }} {{ dirty ? " · 未发布" : "" }}</span
      >
      <el-button :disabled="busy" @click="refresh">重新加载</el-button>
      <el-button
        type="primary"
        :loading="busy"
        :disabled="!policy || !dirty"
        @click="publish"
        >发布配置</el-button
      >
    </template>
  </el-drawer>
</template>
<style scoped>
.routing-launch {
  margin-bottom: var(--ra-space-md);
}

.routing {
  min-height: 200px;
  color: var(--el-text-color-primary);
}

.routing p,
.routing span,
.routing label {
  font-size: var(--ra-font-sm);
  line-height: 1.8;
  color: var(--el-text-color-regular);
  overflow-wrap: anywhere;
}

.routing p {
  margin: var(--ra-space-sm) 0;
}

.routing article {
  padding: var(--ra-space-md);
  margin-top: var(--ra-space-md);
  border: 1px solid var(--el-border-color-light);
  border-radius: var(--ra-radius-md);
}

.row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--ra-space-sm);
  align-items: center;
  margin: var(--ra-space-sm) 0;
}

.row .el-select {
  width: 190px;
}

.row .grow {
  flex: 1;
  min-width: 230px;
}

.row label {
  display: grid;
  gap: var(--ra-space-2xs);
}

.row :deep(.el-checkbox) {
  margin-right: var(--ra-space-sm);
}
</style>

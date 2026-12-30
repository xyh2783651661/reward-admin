<script setup lang="ts">
import { computed, ref } from "vue";
import { saveBusinessLayout, type SysMenuVo } from "@/api/rbac";
import { hasPerms } from "@/utils/auth";
import { getErrorMessage, resultData } from "@/utils/error";
import { message } from "@/utils/message";
import { reviewLayout } from "./utils/layout";

const props = defineProps<{ tree: SysMenuVo[]; loading: boolean }>();
const emit = defineEmits<{ refresh: [] }>();
const preview = computed(() => reviewLayout(props.tree));
const snapshot = ref<ReturnType<typeof reviewLayout>>();
const open = ref(false);
const saving = ref(false);
const error = ref("");
function inspect() {
  snapshot.value = preview.value;
  error.value = "";
  open.value = true;
}
function reload() {
  open.value = false;
  emit("refresh");
}
async function save() {
  if (saving.value || error.value || !snapshot.value?.rows.length) return;
  saving.value = true;
  try {
    const changes = snapshot.value.rows.map(row => row.change);
    const count = resultData(await saveBusinessLayout(changes));
    if (count !== changes.length)
      throw new Error("保存结果待核对，请重新加载菜单");
    message("业务分组已保存", { type: "success" });
    reload();
  } catch (e) {
    error.value = getErrorMessage(e, "保存结果待核对，请重新加载菜单");
  } finally {
    saving.value = false;
  }
}
</script>
<template>
  <section
    v-if="preview.rows.length && hasPerms('permission:menu:edit')"
    class="layout-summary"
  >
    <div>
      <strong>导航已按业务分组</strong>
      <p>
        菜单表尚未保存本次分组。共
        {{ preview.moved }} 项调整父级，页面链接和角色授权保持不变。
      </p>
    </div>
    <el-button type="primary" plain :disabled="loading" @click="inspect"
      >核对分组</el-button
    >
  </section>
  <el-dialog
    v-model="open"
    title="核对业务分组"
    width="min(780px, 94vw)"
    append-to-body
    :show-close="!saving"
    :close-on-click-modal="false"
    :close-on-press-escape="!saving"
  >
    <template v-if="snapshot">
      <p>
        共 {{ snapshot.rows.length }} 项变更，其中
        {{ snapshot.moved }} 项调整父级。保存后可继续单独编辑菜单。
      </p>
      <div class="changes">
        <div
          v-for="{ change, before, after, moved } in snapshot.rows"
          :key="change.id"
          class="change"
        >
          <span class="before"
            >{{ before }}<small>排序 {{ change.before.rank }}</small></span
          >
          <span class="arrow" aria-label="调整为">→</span>
          <span
            >{{ after }}<small>排序 {{ change.after.rank }}</small></span
          >
          <el-tag :type="moved ? 'primary' : 'info'" size="small">{{
            moved ? "调整父级" : "名称或排序"
          }}</el-tag>
        </div>
      </div>
      <el-alert v-if="error" type="error" :closable="false" :title="error" />
    </template>
    <template #footer>
      <el-button :disabled="saving" @click="open = false">取消</el-button>
      <el-button v-if="error" type="primary" @click="reload"
        >重新加载菜单</el-button
      >
      <el-button v-else type="primary" :loading="saving" @click="save"
        >确认保存分组</el-button
      >
    </template>
  </el-dialog>
</template>
<style lang="scss" scoped>
.layout-summary {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
  padding: 14px 18px;
  margin-bottom: 12px;
  font-size: 14px;
  color: var(--el-text-color-primary);
  background: var(--el-bg-color);
  border-radius: 8px;

  p {
    margin: 4px 0 0;
    font-size: 13px;
    color: var(--el-text-color-regular);
  }
}

.changes {
  max-height: 50vh;
  margin-block: 12px;
  overflow: auto;
}

.change {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 16px minmax(0, 1fr) 84px;
  gap: 10px;
  align-items: center;
  padding: 10px 4px;
  font-size: 13px;
  overflow-wrap: anywhere;
  border-bottom: 1px solid var(--el-border-color-lighter);

  small {
    display: block;
    margin-top: 3px;
    color: var(--el-text-color-secondary);
  }
}

.before,
.arrow {
  color: var(--el-text-color-regular);
}

@media (width <= 560px) {
  .change {
    grid-template-columns: minmax(0, 1fr) 14px minmax(0, 1fr);
    gap: 6px;

    .el-tag {
      grid-column: 3;
      justify-self: start;
    }
  }
}
</style>

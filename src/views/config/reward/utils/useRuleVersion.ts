import { computed, reactive, ref } from "vue";
import { ElMessageBox } from "element-plus";
import { message } from "@/utils/message";
import { getErrorMessage } from "@/utils/error";
import {
  discardRewardRuleDraft,
  getRewardRuleDraft,
  getRewardRuleVersion,
  getRewardRuleVersions,
  publishRewardRules,
  saveRewardRuleDraft,
  simulateRewardRules,
  type RewardRuleDraft,
  type RewardRuleVersion,
  type RewardSimulationResult
} from "@/api/reward";
import {
  collectSubmissionChanges,
  diffAgainstEffective,
  effectiveSignatureMap,
  hasUnsavedEdits,
  pendingKeys as pendingKeysOf,
  savedChangesForSimulation,
  signatureOfItem,
  toEditable,
  type EditableRule
} from "./ruleDraftDiff";

export type { EditableRule } from "./ruleDraftDiff";

export function useRuleVersion() {
  const visible = ref(false);
  const ready = ref(false);
  let draftRequest = 0;
  const loading = ref(false);
  const saving = ref(false);
  const simulating = ref(false);
  const publishing = ref(false);

  const baseVersionNo = ref<number | null>(null);
  const draftRevision = ref(0);
  const rules = ref<EditableRule[]>([]);
  /** 生效版本签名：所有「有没有改动」都相对它判断，而不是相对上次保存的草稿 */
  const effectiveSignatures = ref<Record<string, string>>({});
  /** 已保存草稿的签名：用来判断「还有未保存的编辑」 */
  const savedDraftSignatures = ref<Record<string, string>>({});
  let savedChanges: ReturnType<typeof savedChangesForSimulation> = [];
  /** 草稿相对生效版有差异（= 待发布） */
  const hasChanges = ref(false);
  /** 相对已保存草稿还有改动（= 需要保存） */
  const dirty = ref(false);

  const versions = ref<RewardRuleVersion[]>([]);
  const selectedVersion = ref<RewardRuleVersion | null>(null);

  const simulation = ref<RewardSimulationResult | null>(null);
  const /** 编辑后旧试算作废 */ staleSimulation = ref(false);
  const endDate = ref("");
  const note = ref("");

  const filter = reactive({ keyword: "" });

  const visibleRules = computed(() => {
    const keyword = filter.keyword.trim().toLowerCase();
    if (!keyword) return rules.value;
    return rules.value.filter(
      rule =>
        rule.rewardKey.toLowerCase().includes(keyword) ||
        (rule.description ?? "").toLowerCase().includes(keyword)
    );
  });

  const enabledCount = computed(
    () => rules.value.filter(rule => rule.status === 1).length
  );

  /** 与生效版不同的规则键（草稿待发布项），用于在列表上打标记。 */
  const pendingKeys = computed(() =>
    pendingKeysOf(rules.value, effectiveSignatures.value)
  );

  /** 发布前置条件：没有未保存编辑 + 有可比样本 + 存在针对该候选的试算凭据。 */
  const canPublish = computed(
    () =>
      !dirty.value &&
      !!simulation.value &&
      !staleSimulation.value &&
      simulation.value.identicalRules !== true &&
      !!simulation.value.simulationToken &&
      (simulation.value.examCount ?? 0) > 0
  );

  /** 提交用变更集：相对生效版或相对已保存草稿有差异都要带（含「改回生效值」）。 */
  function collectChanges() {
    return collectSubmissionChanges(
      rules.value,
      effectiveSignatures.value,
      savedDraftSignatures.value
    );
  }

  function recomputeFlags() {
    // 「待发布」只看相对生效版的差异；「未保存」看相对已保存草稿的差异
    hasChanges.value =
      diffAgainstEffective(rules.value, effectiveSignatures.value).length > 0;
    dirty.value = hasUnsavedEdits(rules.value, savedDraftSignatures.value);
  }

  function markDirty() {
    recomputeFlags();
    if (simulation.value) {
      // 试算凭据绑定的是「当时那份草稿」，任何编辑都让结果作废
      staleSimulation.value = true;
    }
  }

  function applyDraft(draft: RewardRuleDraft) {
    baseVersionNo.value = draft.baseVersionNo ?? null;
    draftRevision.value = draft.revision ?? 0;
    rules.value = (draft.rules ?? []).map(toEditable);
    effectiveSignatures.value = effectiveSignatureMap(draft.effectiveRules);
    savedChanges = savedChangesForSimulation(
      draft.rules ?? [],
      draft.effectiveRules ?? []
    );
    // 已保存草稿的签名：直接用服务端返回的原始行，避免「编辑态往返」引入的格式差异
    const saved: Record<string, string> = {};
    (draft.rules ?? []).forEach(item => {
      saved[item.rewardKey] = signatureOfItem(item);
    });
    savedDraftSignatures.value = saved;
    note.value = draft.note ?? "";
    recomputeFlags();
  }

  async function loadDraft() {
    const current = ++draftRequest;
    ready.value = false;
    loading.value = true;
    try {
      const { data } = await getRewardRuleDraft();
      if (current !== draftRequest) return;
      if (!data) throw new Error("未获得规则草稿");
      applyDraft(data);
      ready.value = true;
    } catch (error) {
      if (current !== draftRequest) return;
      message(getErrorMessage(error, "加载规则草稿失败"), { type: "error" });
    } finally {
      if (current === draftRequest) loading.value = false;
    }
  }

  async function loadVersions() {
    try {
      const { data } = await getRewardRuleVersions();
      versions.value = data ?? [];
      selectedVersion.value = null;
    } catch (error) {
      message(getErrorMessage(error, "加载规则版本失败"), { type: "error" });
    }
  }

  async function openVersion(versionNo: number) {
    try {
      const { data } = await getRewardRuleVersion(versionNo);
      selectedVersion.value = data ?? null;
    } catch (error) {
      message(getErrorMessage(error, "加载版本详情失败"), { type: "error" });
    }
  }

  async function open() {
    visible.value = true;
    simulation.value = null;
    staleSimulation.value = false;
    selectedVersion.value = null;
    await Promise.all([loadDraft(), loadVersions()]);
  }

  function close() {
    visible.value = false;
  }

  async function saveDraft(silent = false) {
    const changes = collectChanges();
    if (!dirty.value) {
      if (!silent) message("没有需要保存的改动", { type: "info" });
      return true;
    }
    saving.value = true;
    try {
      const { data } = await saveRewardRuleDraft({
        baseVersionNo: baseVersionNo.value,
        revision: draftRevision.value,
        changes,
        note: note.value
      });
      if (data) {
        applyDraft(data);
        // 保存的若是「刚试算过的那份候选」，试算结果继续有效；否则作废
        if (
          simulation.value &&
          data.rulesDigest !== simulation.value.candidateDigest
        ) {
          simulation.value = null;
        }
        staleSimulation.value = false;
      }
      if (!silent) message("草稿已保存（尚未生效）", { type: "success" });
      return true;
    } catch (error) {
      message(getErrorMessage(error, "保存草稿失败"), { type: "error" });
      await loadDraft();
      await loadVersions();
      return false;
    } finally {
      saving.value = false;
    }
  }

  async function discardDraft() {
    try {
      await ElMessageBox.confirm(
        "将丢弃所有未发布的改动，回到当前生效版本。是否继续？",
        "废弃草稿",
        { type: "warning", confirmButtonText: "废弃", cancelButtonText: "取消" }
      );
    } catch {
      return;
    }
    try {
      const { data } = await discardRewardRuleDraft();
      if (data) applyDraft(data);
      simulation.value = null;
      staleSimulation.value = false;
      message("已废弃草稿", { type: "success" });
    } catch (error) {
      message(getErrorMessage(error, "废弃草稿失败"), { type: "error" });
    }
  }

  async function runSimulation() {
    // 试算凭据绑定草稿修订号：先把改动落库，再跑回放
    if (dirty.value) {
      const saved = await saveDraft(true);
      if (!saved) return;
    }
    simulating.value = true;
    try {
      const { data } = await simulateRewardRules({
        baseVersionNo: baseVersionNo.value,
        changes: savedChanges,
        endDate: endDate.value || undefined
      });
      simulation.value = data ?? null;
      staleSimulation.value = false;
      if (data?.identicalRules) {
        message("两组规则一致，差额为 0（自检通过）", { type: "success" });
      } else if (data && (data.examCount ?? 0) === 0) {
        // 空样本不签发凭据：明确告知原因，避免用户以为「点了没反应」
        message("窗口内没有可比考试，本次未签发试算凭据，无法发布", {
          type: "warning"
        });
      }
    } catch (error) {
      message(getErrorMessage(error, "试算失败"), { type: "error" });
      // 草稿被他人改动等冲突：刷新到最新状态，避免在旧修订上继续操作
      await loadDraft();
    } finally {
      simulating.value = false;
    }
  }

  async function publish() {
    if (simulation.value && (simulation.value.examCount ?? 0) === 0) {
      message("本次试算没有可比样本，未签发试算凭据，不能发布", {
        type: "error"
      });
      return;
    }
    if (simulation.value?.identicalRules) {
      message("两组规则一致，没有需要发布的变化", { type: "info" });
      return;
    }
    if (!simulation.value || !simulation.value.simulationToken) {
      message("缺少试算凭据，请先完成半年试算", { type: "error" });
      return;
    }
    if (dirty.value) {
      message("有未保存的改动，请先保存并重新试算", { type: "error" });
      return;
    }
    const simulated = simulation.value;
    try {
      await ElMessageBox.confirm(
        `将把候选规则正式发布为新版本（基准 V${simulated.baseVersionNo ?? 0}）。` +
          `预计半年总额变化 ${simulated.delta >= 0 ? "+" : ""}${simulated.delta}。是否继续？`,
        "正式发布",
        { type: "warning", confirmButtonText: "发布", cancelButtonText: "取消" }
      );
    } catch {
      return;
    }
    publishing.value = true;
    try {
      const { data } = await publishRewardRules({
        baseVersionNo: simulated.baseVersionNo,
        candidateDigest: simulated.candidateDigest,
        simulationToken: simulated.simulationToken,
        note: note.value
      });
      message(
        data?.versionNo ? `已发布 V${data.versionNo}` : "无变更，未生成新版本",
        { type: "success" }
      );
      simulation.value = null;
      staleSimulation.value = false;
      await Promise.all([loadDraft(), loadVersions()]);
    } catch (error) {
      message(getErrorMessage(error, "发布失败"), { type: "error" });
      await Promise.all([loadDraft(), loadVersions()]);
      staleSimulation.value = true;
    } finally {
      publishing.value = false;
    }
  }

  function onParamChange() {
    markDirty();
  }

  function onRuleChange() {
    markDirty();
  }

  return {
    visible,
    ready,
    loading,
    saving,
    simulating,
    publishing,
    baseVersionNo,
    draftRevision,
    rules,
    visibleRules,
    enabledCount,
    pendingKeys,
    hasChanges,
    dirty,
    canPublish,
    versions,
    selectedVersion,
    simulation,
    staleSimulation,
    endDate,
    note,
    filter,
    open,
    close,
    loadDraft,
    loadVersions,
    openVersion,
    saveDraft,
    discardDraft,
    runSimulation,
    publish,
    onParamChange,
    onRuleChange
  };
}

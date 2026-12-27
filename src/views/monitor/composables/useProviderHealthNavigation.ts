import { ref, watch } from "vue";

import type { RecordFilter } from "../provider-health-shared/trends";
type ProviderHealthTab = "trend" | "status" | "checkRecord" | "alertRecord";

export function useProviderHealthNavigation() {
  const activeTab = ref<ProviderHealthTab>("status");
  const drill = ref<RecordFilter>();
  const activeProvider = ref("");
  const activePoolName = ref("");
  const pendingProvider = ref("");
  const pendingPoolName = ref("");

  function setRecordContext(
    tab: Exclude<ProviderHealthTab, "status">,
    provider = "",
    poolName = ""
  ) {
    drill.value = undefined;
    activeProvider.value = provider;
    activePoolName.value = poolName;
    pendingProvider.value = provider;
    pendingPoolName.value = poolName;
    activeTab.value = tab;
  }

  function gotoCheckRecord(provider = "", poolName = "") {
    setRecordContext("checkRecord", provider, poolName);
  }

  function gotoAlertRecord(provider = "", poolName = "") {
    setRecordContext("alertRecord", provider, poolName);
  }

  function showDay(record: RecordFilter) {
    gotoCheckRecord(record.provider, record.poolName);
    drill.value = record;
  }

  function consumeContext() {
    pendingProvider.value = "";
    pendingPoolName.value = "";
  }

  function clearProviderContext() {
    drill.value = undefined;
    activeProvider.value = "";
    activePoolName.value = "";
    pendingProvider.value = "";
    pendingPoolName.value = "";
  }

  function showStatus() {
    clearProviderContext();
    activeTab.value = "status";
  }

  watch(
    activeTab,
    (tab, previous) => {
      if (previous === "checkRecord" || previous === "alertRecord")
        clearProviderContext();
    },
    { flush: "sync" }
  );

  return {
    activeTab,
    drill,
    showDay,
    activeProvider,
    activePoolName,
    pendingProvider,
    pendingPoolName,
    gotoCheckRecord,
    gotoAlertRecord,
    consumeContext,
    clearProviderContext,
    showStatus
  };
}

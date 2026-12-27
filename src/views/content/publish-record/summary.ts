import dayjs from "dayjs";

/** 统计区间必须在下钻时原样带回，不能让默认的 30 天变为全部历史。 */
export function recordScope(
  form: {
    dateRange?: string[] | null;
    packageId?: number;
    platformCode?: string;
  },
  now = dayjs()
) {
  const [startDate, endDate] =
    form.dateRange?.length === 2
      ? form.dateRange
      : [
          now.subtract(29, "day").format("YYYY-MM-DD"),
          now.format("YYYY-MM-DD")
        ];
  return {
    startDate,
    endDate,
    packageId: form.packageId || undefined,
    platformCode: form.platformCode || undefined
  };
}

export type RecordScope = ReturnType<typeof recordScope>;

export function drillFailures(
  scope: RecordScope,
  filter: { platformCode?: string; errorType?: string } = {}
) {
  return {
    dateRange: [scope.startDate, scope.endDate],
    packageId: scope.packageId,
    platformCode: filter.platformCode || scope.platformCode || "",
    errorType: filter.errorType || "",
    status: "failed",
    current: 1
  };
}

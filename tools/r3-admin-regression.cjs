// UX-W-R3：管理台成绩分析页平均达标/预警口径回归（直接驱动真实 Vue computed）。
// 覆盖：同满分均值达标、跨满分、未知不判达标、四舍五入为 0 不误判、预警与卡片一致、
// 以及总览页不再输出全局“近期 vs 早期”与“历史最佳排名”。
const path = require("node:path");
const fs = require("node:fs");

const base = path.resolve(__dirname, "..");
const pkg = require("node:module").createRequire(path.join(base, "package.json"));
const ts = pkg("typescript");
const vue = pkg("vue");

function loadModule(file, mocks) {
  let src = fs.readFileSync(path.join(base, "src/views/analytics", file), "utf8");
  if (file.endsWith(".vue")) {
    src =
      src.split('<script setup lang="ts">')[1].split("</script>")[0] +
      "\nexport {trendFacts,subjectFacts,findings,gapOption}";
  }
  const js = ts.transpileModule(src, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  }).outputText;
  const out = {};
  new Function("exports", "require", "defineOptions", js)(
    out,
    name => mocks[name] || {},
    () => {}
  );
  return out;
}

const shared = {
  vue,
  "../utils/chartTheme": { SEMANTIC: { neutral: "neutral", positive: "positive", negative: "negative" }, rankingOption: x => x, cartesianOption: x => x }
};
shared["../utils/format"] = loadModule("utils/format.ts", shared);
shared["../utils/series"] = loadModule("utils/series.ts", shared);

function loadReward(overview) {
  const mocks = {
    ...shared,
    "../composables/useAnalyticsQuery": {
      useAnalyticsQuery: () => ({
        data: vue.ref(overview),
        meta: vue.ref(null),
        loading: vue.ref(false),
        error: vue.ref(null),
        load: () => {}
      })
    }
  };
  return loadModule("reward/index.vue", mocks);
}

function targetStat(extra) {
  return {
    subjectName: "英语",
    count: 2,
    aboveCount: 1,
    belowCount: 1,
    achievementRate: 50,
    avgScore: 50,
    avgTarget: 90,
    avgGap: -40,
    avgGapPercentagePoints: -40,
    ...extra
  };
}

function baseOverview(stats, extra = {}) {
  return {
    scoreTrend: [],
    rankTrend: [],
    subjectStats: [],
    targetGapStats: stats,
    ...extra
  };
}

let failed = 0;
let total = 0;
function check(desc, condition, detail) {
  total++;
  if (condition) {
    console.log("PASS", desc);
  } else {
    failed++;
    console.log("FAIL", desc, detail === undefined ? "" : JSON.stringify(detail));
  }
}

function cardValue(page, label) {
  return page.subjectFacts.value.find(x => x.label.includes(label))?.value;
}

function gapColor(page, subject) {
  const opt = page.gapOption.value;
  const items = opt.items ?? opt.series?.[0]?.data ?? [];
  return items.find(x => x.name === subject)?.color;
}

// 1. 同满分：100 与 0 分（目标 90）均值 50、差 -40pp，虽然达标率 50%，均值仍不达标 → 预警。
{
  const page = loadReward(
    baseOverview([
      targetStat({
        avgScore: 50,
        avgTarget: 90,
        avgGap: -40,
        avgGapPercentagePoints: -40,
        meanScoreRateGap: -40,
        meanReached: false
      })
    ])
  );
  check("1.1 案例 100/0 目标 90：平均达标卡片 0 / 1", cardValue(page, "达到目标") === "0 / 1", cardValue(page, "达到目标"));
  check("1.2 达标科次分列 1 / 2", cardValue(page, "达标科次") === "1 / 2", cardValue(page, "达标科次"));
  const finding = page.findings.value.find(x => x.title.includes("英语"));
  check(
    "1.3 预警与卡片一致：低于目标且含 -40pp 与达标科次",
    !!finding &&
      finding.level === "warning" &&
      finding.evidence.includes("-40") &&
      finding.evidence.includes("1 / 2"),
    finding
  );
  check("1.4 图表颜色标记为低于目标", gapColor(page, "英语") === "negative", gapColor(page, "英语"));
}

// 2. 同满分均值恰好达标：100 与 80（目标 90），均值 90、差 0pp，达标率 50% 不能判不达标 → 不预警。
{
  const page = loadReward(
    baseOverview([
      targetStat({
        avgScore: 90,
        avgTarget: 90,
        avgGap: 0,
        avgGapPercentagePoints: 0,
        meanScoreRateGap: 0,
        meanReached: true
      })
    ])
  );
  check("2.1 均值恰好等于目标（差 0）判达标：1 / 1", cardValue(page, "达到目标") === "1 / 1", cardValue(page, "达到目标"));
  check("2.2 达标但达标率 50% 不生成预警", page.findings.value.length === 0, page.findings.value);
  check("2.3 图表颜色标记为达标", gapColor(page, "英语") === "positive", gapColor(page, "英语"));
}

// 3. 跨满分：100/100 vs 60/150（目标 90%），均值差约 -22.78pp，无原始分差（null）也不能当 0 → 不达标。
{
  const page = loadReward(
    baseOverview([
      targetStat({
        avgScore: 80,
        avgTarget: 120,
        avgGap: null,
        avgGapPercentagePoints: -22.8,
        meanScoreRateGap: -22.7778,
        meanReached: false
      })
    ])
  );
  check("3.1 跨满分均值不达标：0 / 1", cardValue(page, "达到目标") === "0 / 1", cardValue(page, "达到目标"));
  const finding = page.findings.value.find(x => x.title.includes("英语"));
  check(
    "3.2 跨满分预警使用百分点差且不出现原始分差 0",
    !!finding && finding.evidence.includes("-22.78") && !finding.evidence.includes("平均分差"),
    finding
  );
  check("3.3 跨满分图表颜色为负向", gapColor(page, "英语") === "negative", gapColor(page, "英语"));
}

// 4. 未知（缺满分/目标或样本不足）：meanReached=null，不判达标、不预警，颜色中性。
{
  const page = loadReward(
    baseOverview([
      targetStat({
        subjectName: "数学",
        count: 1,
        aboveCount: 0,
        belowCount: 0,
        achievementRate: 0,
        avgScore: 60,
        avgTarget: 80,
        avgGap: null,
        avgGapPercentagePoints: null,
        meanScoreRateGap: null,
        meanReached: null
      })
    ])
  );
  check("4.1 未知不判达标：0 / 1", cardValue(page, "达到目标") === "0 / 1", cardValue(page, "达到目标"));
  check("4.2 未知不生成预警", page.findings.value.length === 0, page.findings.value);
  check("4.3 未知图表颜色中性", gapColor(page, "数学") === "neutral", gapColor(page, "数学"));
}

// 5. 旧数据回退：只有四舍五入后的 0，无法分辨正负，按未知处理，不判达标也不预警。
{
  const page = loadReward(
    baseOverview([
      targetStat({
        avgGapPercentagePoints: 0,
        meanScoreRateGap: undefined,
        meanReached: undefined
      })
    ])
  );
  check("5.1 旧字段四舍五入为 0 不判达标：0 / 1", cardValue(page, "达到目标") === "0 / 1", cardValue(page, "达到目标"));
  check("5.2 旧字段四舍五入为 0 不预警", page.findings.value.length === 0, page.findings.value);
  check("5.3 旧字段四舍五入为 0 颜色中性", gapColor(page, "英语") === "neutral", gapColor(page, "英语"));
}

// 6. 微小负差被展示舍入为 0：meanScoreRateGap=-0.04, meanReached=false → 仍不达标且预警。
{
  const page = loadReward(
    baseOverview([
      targetStat({
        avgScore: 89.96,
        avgTarget: 90,
        avgGap: -0.04,
        avgGapPercentagePoints: 0,
        meanScoreRateGap: -0.04,
        meanReached: false
      })
    ])
  );
  check("6.1 微小负差（-0.04pp）不判达标：0 / 1", cardValue(page, "达到目标") === "0 / 1", cardValue(page, "达到目标"));
  check(
    "6.2 微小负差生成预警且展示 -0.04",
    page.findings.value.some(x => x.title.includes("英语") && x.evidence.includes("-0.04")),
    page.findings.value
  );
  check("6.3 微小负差颜色为负向", gapColor(page, "英语") === "negative", gapColor(page, "英语"));
}

// 7. 总览页不再输出全局“近期 vs 早期”个人进步结论与“历史最佳排名”提示，保留单点得分率最高。
{
  const page = loadReward(
    baseOverview([], {
      scoreTrend: [
        { examName: "月考", examDate: "2026-10-01", scoreRate: 60, totalScore: 60, totalFullScore: 100, totalReward: 1 },
        { examName: "期末", examDate: "2026-11-01", scoreRate: 90, totalScore: 90, totalFullScore: 100, totalReward: 2 }
      ],
      rankTrend: [
        { examId: 1, examName: "月考", examDate: "2026-10-01", rankValue: 30, rankScope: "GRADE", comparableWithPrevious: false, change: null },
        { examId: 2, examName: "期末", examDate: "2026-11-01", rankValue: 5, rankScope: "GRADE", comparableWithPrevious: false, change: null }
      ]
    })
  );
  const labels = page.trendFacts.value.map(x => x.label);
  check("7.1 不再输出近期 vs 早期比较", !labels.some(l => l.includes("近期 vs 早期")), labels);
  check("7.2 不再输出历史最佳排名提示", !labels.some(l => l.includes("最佳排名")), labels);
  check("7.3 保留单点得分率最高统计", labels.includes("得分率最高的一次"), labels);
  check(
    "7.4 相邻不可比时不生成排名下降结论",
    !page.findings.value.some(x => x.title.includes("排名下降")),
    page.findings.value
  );
}

// 8. 预警按平均得分率差升序仅取前 3，未知科目不参与排序与预警。
{
  const page = loadReward(
    baseOverview([
      targetStat({ subjectName: "A", meanScoreRateGap: -5, meanReached: false, avgGapPercentagePoints: -5 }),
      targetStat({ subjectName: "B", meanScoreRateGap: null, meanReached: null, avgGapPercentagePoints: null, avgGap: null }),
      targetStat({ subjectName: "C", meanScoreRateGap: -20, meanReached: false, avgGapPercentagePoints: -20 }),
      targetStat({ subjectName: "D", meanScoreRateGap: -10, meanReached: false, avgGapPercentagePoints: -10 }),
      targetStat({ subjectName: "E", meanScoreRateGap: -1, meanReached: false, avgGapPercentagePoints: -1 }),
      targetStat({ subjectName: "F", meanScoreRateGap: 2, meanReached: true, avgGapPercentagePoints: 2 })
    ])
  );
  const titles = page.findings.value.filter(x => x.title.includes("平均得分率低于目标")).map(x => x.title);
  check(
    "8.1 预警仅取差距最大前三且顺序正确（C,D,A）",
    titles.length === 3 &&
      titles[0].startsWith("C") &&
      titles[1].startsWith("D") &&
      titles[2].startsWith("A"),
    titles
  );
  check("8.2 合计 2 个均值达标科目（A-F 中 F 达标）", cardValue(page, "达到目标") === "1 / 6", cardValue(page, "达到目标"));
}

console.log(`R3 admin regression: ${total - failed} / ${total} passed, failed ${failed}`);
if (failed) process.exitCode = 1;

# 设计规范（Design System）

本项目基于 Element Plus + pure-admin，统一接入 `/Users/xyh/project/reward-brand` 跨端 Design System（`src/style/generated/reward-tokens.{css,ts}`），并在其之上维护 `--ra-*` 业务布局 Token（映射至 `--rw-*`，定义于 `src/style/index.scss`）。新增 / 修改页面时一律使用语义 Token，严禁直接手改 `src/style/generated/*` 或写裸色值。

## 1. 颜色

- **默认品牌色（源自 `reward-brand` SSOT）**：浅色主色靛蓝 `#4F46E5` / 辅色翡翠绿 `#10B981`；深色交互主填充 `#6062EE`（严格 WCAG AA 4.69:1）/ 深色 Logo `#6366F1` / 辅色 `#34D399`。
- **老用户主题缓存自动迁移**：由 `src/utils/themeMigration.ts` 在应用启动阶段一次性将旧默认 `#409EFF` 迁移至 `#4F46E5`，完整保留登录态、自定义预设主题与其他偏好。
- **数据可视化（ECharts）**：统一使用 `src/views/analytics/utils/chartTheme.ts` 与 `getRewardDatavizTokens(isDark)`，按需从 `@/plugins/echarts` 导入并监听根元素 `class / data-theme / style` 变化。

| 用途                             | 使用                                                              |
| -------------------------------- | ----------------------------------------------------------------- |
| 主色 / 成功 / 警告 / 危险 / 信息 | `var(--el-color-primary \| success \| warning \| danger \| info)` |
| 浅底（提示块、选中态）           | `var(--el-color-primary-light-9)` 等 `-light-*` 变量              |
| 正文 / 次要 / 辅助文字           | `--el-text-color-primary / regular / secondary / placeholder`     |
| 页面底 / 卡片底 / 填充           | `--el-bg-color-page / --el-bg-color / --el-fill-color-light`      |
| 边框                             | `--el-border-color / -light / -lighter`                           |
| 代码块、JSON、日志预览（深底）   | `--ra-code-bg / --ra-code-text / --ra-code-border`                |

- 禁止在页面中写 `#fff`、`#999` 等裸色值，否则暗色模式会失效。
- 业务语义色（如心情、密码强度）只允许集中定义在常量中，不散落在模板里。

## 2. 字号

`--ra-font-2xs 11` 角标 · `--ra-font-xs 12` 辅助说明 / 表格次要信息 · `--ra-font-sm 13` 次要正文 · `--ra-font-base 14` 正文 · `--ra-font-md 16` 卡片标题 · `--ra-font-lg 18` 区块标题 · `--ra-font-xl 20` 页面标题 · `--ra-font-2xl 24` 指标数值 · `--ra-font-display 28` 大屏指标。

ID、编号、JSON、代码统一使用 `font-family: var(--ra-font-mono)`。

## 3. 间距与圆角

- 间距：`--ra-space-2xs 4 / xs 8 / sm 12 / md 16 / lg 24 / xl 32`。页面内容区间距 `md`，卡片内边距 `md`，表单项间距 `sm`。
- 圆角：`--ra-radius-sm 4`（标签、小按钮、输入框内元素）· `--ra-radius-md 8`（卡片、面板、弹窗内分区）· `--ra-radius-lg 12`（大面板、媒体卡片）· `--ra-radius-pill 999px`（胶囊、徽标）。

## 4. 弹窗宽度

统一使用 `RA_DIALOG_WIDTH`（`src/constants/index.ts`）：

| 尺寸 | 宽度  | 场景                                             |
| ---- | ----- | ------------------------------------------------ |
| `sm` | 520px | 确认类、少量字段（重置密码、分配角色、发布策略） |
| `md` | 680px | 标准新增 / 编辑表单                              |
| `lg` | 960px | 复杂表单、树形分配、富内容查看                   |

小屏通过 `fullscreen: deviceDetection()` 自动全屏。

## 5. 页面骨架

- 列表页：`ReSearchBar`（搜索区）+ `PureTableBar`（工具栏 + 列设置）+ `pure-table`，分页使用 `RA_PAGINATION`，数据由 `useCrudTable` 或页面 hook 管理。
- 搜索字段宽度统一用 `SearchField.width`（`sm / md / lg`），不要在页面内覆盖 EP 宽度。
- 状态开关统一 `ReStatusSwitch`，确认 / 失败回滚由组件处理。
- 只读的二值状态统一 `ReStatusTag`：`preset="enable"`（启用 / 禁用）或 `preset="result"`（成功 / 失败），正向为 success 色，反向为 danger 色，文字始终可见，不只靠颜色区分。多值业务状态仍用各模块的 meta 映射 + `el-tag`。
- 卡片统一 `PanelCard`。

## 6. 状态反馈

- 加载：表格用 `loading` 属性；卡片区用 `v-loading` 或 `el-skeleton`。不要用 `setTimeout` 伪造加载时长。
- 空态：使用 `el-empty`，描述写清楚“暂无 xx”及下一步操作。
- 失败：请求失败必须给出提示 `message(getErrorMessage(error, "xx失败"), { type: "error" })`，不允许只 `console.error` 静默吞掉。

## 7. 导航与业务归属

Reward Admin 管理学习与奖励、内容运营、AI 服务、自动化与通知、数据洞察和系统管理。工作台承接当天待办和异常。每个业务对象只有一个主要维护入口，跨域分析保留在数据洞察，业务页通过带筛选条件的链接引用。

菜单管理仍编辑服务端的真实父级和授权树。侧栏在服务端路由过滤后由 `router/domains.ts` 合并目录，面包屑与搜索跟随这棵树。新增菜单先确认所属域、稳定路径、路由名和按钮权限。保留旧地址，未知分组可独立展示。隐藏业务不进侧栏和搜索，直达路由仍由服务端按授权下发。不能依据同组身份推断有权访问其他页面。

| 页面       | 优先展示                         | 公共能力与交互                                                                                                                |
| ---------- | -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| 工作台     | 待处理告警、当日指标、健康和入口 | 独立加载各区块，失败可单独重试。优先使用服务端 drillPath                                                                      |
| 数据列表   | 常用筛选、结果、分页             | 选用 ReSearchBar 与 useCrudTable，useListQuerySync 只同步白名单字段。清空筛选也清空 URL 对应字段                              |
| 对象详情   | 身份、最近事件和下一步           | 用 ReDetail 或抽屉。RA_DRAWER_WIDTH 的 detail、related、wide 分别用于单条、关联与宽表。按原对象 ID 回查，独立处理缺权和空数据 |
| 分析       | 时间、分母、数据截至时间         | 使用 AnalyticsPage、useAnalyticsQuery 和 StatsMetaLine。图表明细保留业务条件，金额区分币种、缺价与零价                        |
| 健康监控   | 当前可用、异常、上次检查         | 用 HealthOverview，汇总和卡片共用 healthCounts 与 healthMatches。关闭、暂停、未知分列                                         |
| 配置与规则 | 当前生效值、编辑版本、待发布差异 | 沿用 ReDialog。写入期间启用 sureBtnLoading，验证失败也要调用 closeLoading。重试、补偿和发布使用独立确认                       |

## 8. 新页面验收

1. 分别用可写和受限账号走通菜单、搜索、历史链接及返回路径。核对越权访问由服务端拒绝。
2. 用慢响应、空结果、失败重试、快速切换和浏览器返回核对状态。首次加载隐藏假零值，旧请求不可覆盖新结果。表格用 ReTableEmpty 区分确实为空、筛选无结果和读取失败。
3. 验证今日零点、截止秒、空分母、跨用户和删除记录。核对下钻请求与统计查询使用相同字段。全站搜索、URL 与复制内容不得带入口令、签名和原始内部诊断。
4. 核对键盘取消、重复点击、手机窄屏及长文滚动。高风险动作取消时无写请求，执行中禁止重复提交，任务最终结果以服务端回执为准。
5. 保存类型检查、构建、相关自动化测试及关键路径回归证据。记录实际接口与模拟接口的范围，列出未验证的第三方步骤。

## 9. 登录与受限角色

- 登录只检查必填并原样提交。新建、重置使用 `managedPassword`。验收应包含由表单生成的 22 位口令和存量口令。截图与日志不得记录密码及令牌。
- 后台用户列表区分可用角色与已停用或已移除的绑定。只修改昵称等资料时不重复提交角色。用仅有页面查看权限的账号核对可见数据、按钮和跳转，再用混合角色核对停用角色不带来额外权限。
- 展示分析入口前分别核对读取权限与可用路由。学习分析允许 `analytics:reward:view` 或已有的全域读取权限，工作台和分组目录不能代表有权查看个人成绩。

# AGENTS.md — reward-admin AI 协作与视觉开发规范

本仓库为 Reward 全业务统一运营与管理后台（Vue 3 + Element Plus + Tailwind CSS v4 + ECharts 6），已全面接入 `reward-brand` 统一 Design System。

## Design System 硬约束

1. **唯一 Token 源**：`src/style/generated/reward-tokens.{css,ts}` 由 `/Users/xyh/project/reward-brand/scripts/generate-tokens.py --sync` 同步生成。**严禁手工编辑 `src/style/generated/*`**。
2. **颜色与深浅色规范**：
   - 默认品牌主色固定为靛蓝 `#4F46E5`（深色交互主填充自动适配为严格 WCAG AA 达标色 `#6062EE`，深色 Logo 图形为 `#6366F1`），辅色为翡翠绿 `#10B981`（深色 `#34D399`），定义于 `public/platform-config.json` 与 `reward-tokens.ts`。
   - 老用户升级后由 `src/utils/themeMigration.ts`（接入 `src/utils/responsive.ts`）自动一次性迁移历史 `#409EFF` 缓存，不影响登录态、用户自选预设主题与其余偏好设置。
   - 业务页面必须使用 `--rw-*` / `--el-*` / `--ra-*` 语义 Token，严禁裸写 `#fff`、`#999`、`#409EFF`、`#2563eb` 等硬编码色值（合法业务例外须以精确文件路径登记于 `reward-brand/tokens/theme-check-exceptions.json`）。
   - `main.ts` 保持 `element-plus/dist/index.css` → `generated/reward-tokens.css` → `index.scss` 的加载顺序，避免级联反转。
3. **数据可视化（ECharts）**：
   - 必须通过 `@/plugins/echarts` 按需引入，禁止 `import * as echarts from "echarts"` 全量打包。
   - 图表配色统一走 `src/views/analytics/utils/chartTheme.ts` 或 `getRewardDatavizTokens(isDark)`，并监听 `documentElement` 的 `["class", "data-theme", "style"]` 属性变更以实时响应深浅色切换。
4. **菜单与布局保护**：禁止借视觉改造重组后台功能或改动既有导航/菜单结构（详见 [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md)）。
5. **变更验证**：修改后执行 `pnpm run check:theme && pnpm typecheck && pnpm build`（独立仓库即可运行，不依赖本地相邻 `reward-brand`）。

权威规范：[docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md) · `/Users/xyh/project/reward-brand/BRAND_GUIDELINES.md` · `DATAVIZ_GUIDELINES.md`

# 通用约定

本文档记录所有模块共用的联调规则。单个模块的字段、路径和示例以对应模块文档为准。

## 环境

| 项           | 说明                             |
| ------------ | -------------------------------- |
| 默认开发端口 | `86`                             |
| Docker 端口  | `86`                             |
| 生产配置端口 | `8888`                           |
| Context Path | 无，接口直接从根路径开始         |
| 开发示例     | `http://localhost:86/auth/login` |

如果前端 dev server 将 `/api` 代理到后端，前端代码里可以使用 `/api` 前缀；后端 Controller 本身不包含 `/api` 前缀。

## 统一响应

接口默认返回 `Result<T>`：

```json
{
  "code": 200,
  "msg": "success",
  "success": true,
  "data": {}
}
```

| 字段      | 类型    | 说明                           |
| --------- | ------- | ------------------------------ |
| `code`    | number  | 业务状态码，`200~299` 表示成功 |
| `msg`     | string  | 提示信息                       |
| `success` | boolean | 由 `code` 自动推导             |
| `data`    | any     | 返回数据                       |

前端响应拦截器建议统一判断 `success` 或 `code`：

```ts
const { code, success, data, msg } = response.data;
if (!success) {
  throw new Error(msg || `Request failed: ${code}`);
}
return data;
```

## 分页

通用分页请求继承 `PageRequest`：

| 参数      | 类型   | 默认 | 说明     |
| --------- | ------ | ---- | -------- |
| `current` | number | `1`  | 当前页   |
| `size`    | number | `10` | 每页条数 |

常见分页响应来自 MyBatis Plus `IPage`：

```json
{
  "code": 200,
  "msg": "success",
  "success": true,
  "data": {
    "records": [],
    "total": 0,
    "size": 10,
    "current": 1,
    "pages": 0
  }
}
```

## 时间

项目默认时区为 `Asia/Shanghai`。

`LocalDateTime` 的 JSON 序列化格式由 `JacksonConfig` 和 `DateUtil.DATETIME_PATTERN` 控制：

```text
yyyy-MM-dd HH:mm:ss
```

示例：

```text
2026-05-28 10:00:00
```

部分查询条件支持兼容解析，常见支持格式包括 `yyyy-MM-dd HH:mm:ss`、`yyyy/MM/dd HH:mm:ss`、`yyyy-MM-dd HH:mm`、ISO 本地时间等。具体字段仍以接口 DTO 为准。

## 错误码

| code      | 含义         |
| --------- | ------------ |
| `200~299` | 成功         |
| `400`     | 请求参数错误 |
| `401`     | 未授权       |
| `403`     | 禁止访问     |
| `404`     | 资源不存在   |
| `429`     | 限流         |
| `500`     | 系统内部错误 |

全局异常由 `GlobalExceptionHandler` 统一包装为 `Result<Void>`。

## 请求头

| Header             | 使用场景             | 说明                                        |
| ------------------ | -------------------- | ------------------------------------------- |
| `Content-Type`     | 所有接口             | `application/json` 或 `multipart/form-data` |
| `X-Token`          | 登录后接口           | 登录 Token                                  |
| `X-User-Id`        | 公告已读等用户态接口 | 用户 ID                                     |
| `X-Client-Type`    | 客户端区分           | `web`、`android`、`ios`                     |
| `X-Client-Version` | 客户端区分           | 客户端版本                                  |
| `X-App-Id`         | 签名接口             | 应用标识                                    |
| `X-Timestamp`      | 签名接口             | 毫秒时间戳                                  |
| `X-Signature`      | 签名接口             | HMAC 签名                                   |

## 安全注解

| 注解            | 说明                      | 前端配合                     |
| --------------- | ------------------------- | ---------------------------- |
| `@Encrypted`    | 请求/响应加解密或签名校验 | 携带签名相关请求头           |
| `@RepeatSubmit` | 防重复提交                | 短时间内不要重复提交相同操作 |
| `@RateLimit`    | 限流                      | 超限返回 `429`               |
| `@AccessLog`    | 访问日志采集              | 无需额外处理                 |
| `@TaskGuard`    | 定时任务执行保护          | 无需前端处理                 |

### 签名头

标注签名校验的接口需携带：

| Header        | 说明                                                    |
| ------------- | ------------------------------------------------------- |
| `X-App-Id`    | 应用标识                                                |
| `X-Timestamp` | 毫秒时间戳，默认 5 分钟有效期                           |
| `X-Signature` | `HMAC-SHA256(X-App-Id + X-Timestamp, secret)` 的 Base64 |

## 图片预览

项目中图片预览接口统一走 `ImagePreviewService`，支持 HTTP 缓存。

| 模块     | 接口                               | 说明                     |
| -------- | ---------------------------------- | ------------------------ |
| 每日图片 | `GET /daily-images/{id}/thumbnail` | 缩略图，不存在时回退原图 |
| 每日图片 | `GET /daily-images/{id}/preview`   | 原图预览                 |
| 恋爱空间 | `GET /media/{id}/view`             | 原始文件预览             |
| 恋爱空间 | `GET /media/{id}/thumbnail`        | 缩略图，不存在时回退原图 |

图片预览响应通常包含：

| 响应头                | 说明                     |
| --------------------- | ------------------------ |
| `Cache-Control`       | 浏览器缓存策略           |
| `ETag`                | 资源唯一标识             |
| `Last-Modified`       | 文件最后修改时间         |
| `Content-Disposition` | `inline`，浏览器内联显示 |

前端直接使用图片 URL 即可：

```html
<img src="/daily-images/1/thumbnail" alt="缩略图" />
<img src="/media/1/thumbnail" alt="缩略图" />
```

## 下载与导出（前端统一约定）

页面调用 `useDownload().runExport`，API 使用 `requestDownload`。管理端沿用统一登录、签名和错误拦截器，普通请求的 10 秒超时保持原值。

```ts
import { useDownload } from "@/hooks/useDownload";
import { requestDownload } from "@/utils/http/download";

const { loading: exportLoading, runExport } = useDownload();

function onExport(ids: number[]) {
  return runExport(
    () =>
      requestDownload("post", "/api/daily-images/batch-download", {
        data: ids,
        zip: true
      }),
    "图片打包下载.zip"
  );
}
```

按钮绑定 `:loading="exportLoading"`。同一实例加载期间会拦截重复点击。多文件任务用 `run` 包住队列，逐项调用 `saveDownload`，用户取消后停止派发后续请求。

| 阶段           | 行为                                                                                                           |
| -------------- | -------------------------------------------------------------------------------------------------------------- |
| 请求准备       | 等待首批数据最多 120 秒。超过 800 毫秒显示可取消的进度通知                                                     |
| 直接返回文件   | 收到更多字节时重置 90 秒空闲计时。按可用信息展示字节数、速度、百分比和剩余时间                                 |
| 文件交给浏览器 | 服务端返回 204、X-Download-Id 和 X-Download-Size。用 15 秒内的同源 HEAD 核实凭证、附件头与大小，再触发原生下载 |
| 交接之后       | 在浏览器下载列表中查看进度、暂停、恢复或取消，具体能力由浏览器决定。页面提示仅表示已派发                       |

`X-Download-Mode: ticket` 对已接入的后端生效。服务端按文件大小和暂存容量选择传输方式，旧服务仍可返回二进制内容。原生链接依赖路径限定的 HttpOnly Cookie，不能分享给其他浏览器。不要把登录凭证或下载 Cookie 放进 URL。凭证失效时重新点击原业务按钮。

错误响应应使用非 2xx 状态。200 JSON 默认按业务错误处理，合法 JSON 文件需指定 `json: true` 并携带含文件名的 Content-Disposition。ZIP 接口指定 `zip: true`，直接传输路径会检查文件结束记录。回归测试运行 `node --test tools/check-publish-download.mjs`。

## 搜索表单 Enter 触发（前端统一约定）

搜索表单的回车触发统一走全局指令 `v-search-enter`，**禁止**在单个 `el-input` 上手写 `@keyup.enter`（存在中文输入法确认上屏误触发问题，指令内已做 `isComposing` 守卫）。

- 指令位置：`src/directives/searchEnter/index.ts`，已全局注册，无需 import
- 绑定在搜索表单根元素上，一行接入：

```html
<el-form
  v-search-enter="onSearch"
  :inline="true"
  :model="form"
  class="search-form"
></el-form>
```

指令内部统一处理的边界（业务无需关心）：

| 场景                                           | 行为                         |
| ---------------------------------------------- | ---------------------------- |
| 中文输入法组合期 / 确认上屏                    | 忽略（`isComposing` 守卫）   |
| textarea、contentEditable 内                   | 忽略（Enter 为换行语义）     |
| 按钮、链接上的 Enter                           | 忽略（走原生激活）           |
| Ctrl/Shift/Alt/Meta + Enter                    | 忽略（避免与组合快捷键冲突） |
| select / date-picker / cascader 下拉面板展开时 | 忽略（Enter 为确认选中语义） |

不适用场景：无搜索输入框的页面（纯 PureTableBar）、本地即时过滤（如 daily-image 的 keyword）不接。

## 配置和菜单授权

- 「系统配置」的敏感值不回显。编辑时留空会省略 `configValue`，修改键、类型或取消敏感标识需填写新值。敏感值不参与搜索或导出。保存前核对差异，切换状态和删除也携带原始版本。
- 「角色管理 → 权限」按菜单路径列出新增与移除项，包含半选父节点。确认时一并提交打开弹窗时的 `originalMenuIds`。其他人已修改授权或配置版本失效时，重新打开核对后再保存。
- 管理员可从行内「记录」查看本次升级后的操作人、时间、结果和追踪号。记录使用访问日志的保留期，不含配置值。服务重启后需重新加载旧配置表单。

## 邮件投递诊断

- 新建和编辑的「保存并确认发送」先保存草稿，再展示最新主题、有效人数以及跳过原因。取消确认保留草稿。编辑后需重新确认。
- 从邮件任务的「诊断与处理」查看明确失败、待核实、无效地址及原因。按姓名、邮箱、状态筛选，点击记录编号查看单封详情。
- 先向服务商核实未知结果。登记接收状态不会触发发送。未接收时等统计刷新后，可单封重试或重试整个任务的明确失败项。批量操作不受当前分页与筛选影响。状态冲突后核对最新数据再决定。

## 文档索引

完整文档入口见 [README.md](README.md)。

## 内容审阅与排查

- 内容源抓取流水的「晨报审阅」可查最新一期及指定业务日。可按关键词或来源筛选，展开事件核对原文，按追踪号查看执行日志和 AI 调用。没有生成记录的日期显示空态，不会触发生成或推送。
- 图片管理的覆盖率按入库日计算。未筛日期时概览展示服务器当天，列表仍包含全部日期。点击数量按当日全库切换并清空其他过滤条件。单张与批量重置需要上传权限，最多选择 200 张，跨页选择也在范围内。仅重置失败项，后续扫描可能产生 AI 调用费用。历史图片还需等待覆盖其入库时间的补录任务。
- AI 成本明细可按供应商、计价模型、币种以及失败和定价状态筛选，点击失败次数查看同一统计周期的失败调用。未定价时金额留空，失败成本已包含在总额中。清空筛选可回到全量。
- 任务分析支持定位失败和部分成功的具体执行。历史记录缺少执行 ID 时按任务名、状态及统计日期查找。内容生产分析可直接进入全库的失败或待生成图片列表。
- 邮件任务仅允许具有取消权限的用户取消未发送的草稿。确认前可保留草稿，已取消的任务不可直接恢复发送。

## 发布历程与下载中心

- 发布记录详情按内容包和平台列出所有日期的尝试，按入库时间倒序，每页 5 条。补报时间可能晚于实际执行，核对时请同时参考尝试序号、开始和结束时间。打开其他尝试不会再次发布内容。
- 三种导航布局都可以打开「下载中心」。使用统一下载服务的请求可查看准备、接收、取消、失败及交给浏览器的状态。浏览器接管后，最终结果请看浏览器下载列表。已结束记录仅保留本页最近 30 条，刷新或退出后清空。不会保存下载凭证、导出条件或文件内容。
- 内容包失败或取消后可在下载中心重新发起下载，仍需下载权限，重新向服务器申请文件。导出类请求请回原页面重新确认筛选项。清除已结束记录不会中止正在下载的文件。

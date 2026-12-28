# 公告模块

> 通用约定见 [COMMON.md](COMMON.md)

---

## 公告管理

### 管理员跟进业务告警

公告列表和通知中心详情共用处理进度。仅 admin 可跟进已发布且优先级至少为 7 的自动公告。未跟进的过期公告不进入待办，已有跟进记录的公告过期后仍可处理。撤回或删除后停止跟进。

- `GET /notice/sysNotice/alerts/summary` 返回全局数量。分页可用 `alertState` 与其他查询条件组合筛选，支持 `PENDING`、`PROCESSING`、`RESOLVED`、`IGNORED`、`RECOVERED`。
- 列表和详情的 `alert` 包含 `state`、`revision`、`operator`、`time`、`note`。版本是字符串，首次为 `"0"`，后续原样回传。版本冲突时业务码为 409，刷新核对后再提交。
- `POST /notice/sysNotice/alerts/{id}` 接收 `action`、`revision`、`note`。待处理可开始处理（`ALERT_START`）。待处理或处理中可解决（`ALERT_RESOLVE`）或忽略（`ALERT_IGNORE`）。已结束的告警可重新打开（`ALERT_REOPEN`）。备注最多 300 字，除开始处理外均须填写原因。
- 处理记录追加到公告操作历史，操作人由服务端确认。跟进不改正文、公告版本和已读状态，也不会重新广播。收件人打开通知中心详情仍按原规则标记已读。
- 开启业务公告时，AI 不可用、配置异常、余额不足告警恢复后，系统按供应商和原告警编号匹配未结束的公告并记录 `ALERT_RECOVER`。不推断缺少关联编号的旧公告。联动失败会记日志，可人工核对后处理。

### POST /notice/sysNotice/page — 公告分页

**请求体：**

```json
{
  "current": 1,
  "size": 10,
  "filterNoticeType": 1,
  "keyword": "更新"
}
```

| 字段             | 类型   | 说明         |
| ---------------- | ------ | ------------ |
| filterNoticeType | number | 公告类型过滤 |
| keyword          | string | 关键词搜索   |

---

### GET /notice/sysNotice/{id} — 公告详情

---

### POST /notice/sysNotice — 新增公告

**请求体：**

```json
{
  "title": "系统升级通知",
  "content": "系统将于今晚进行升级维护",
  "noticeType": 1,
  "priority": 5,
  "platformMask": 1,
  "minVersion": "1.0.0",
  "publishTime": "2026-05-27 10:00:00",
  "offlineTime": "2026-06-01 00:00:00",
  "operator": "admin"
}
```

| 字段         | 类型   | 说明                                |
| ------------ | ------ | ----------------------------------- |
| title        | string | 公告标题                            |
| content      | string | 公告内容                            |
| noticeType   | number | 类型：1=功能更新, 2=系统公告        |
| priority     | number | 优先级：4=信息/5=普通/7=警告/9=紧急 |
| platformMask | number | 平台位掩码：1=Web, 2=Android, 4=iOS |
| minVersion   | string | 最低可见版本                        |
| publishTime  | string | 发布时间                            |
| offlineTime  | string | 下线时间                            |
| operator     | string | 操作人                              |

---

### PUT /notice/sysNotice — 修改公告

请求体同新增。

---

### DELETE /notice/sysNotice/{id} — 删除公告

---

### POST /notice/sysNotice/{id}/publish — 发布公告

| 参数     | 位置  | 说明           |
| -------- | ----- | -------------- |
| operator | Query | 操作人（可选） |

---

### POST /notice/sysNotice/{id}/withdraw — 撤回公告

| 参数     | 位置  | 说明           |
| -------- | ----- | -------------- |
| operator | Query | 操作人（可选） |

---

## 来源和记录

「系统通知」可按来源筛选。自动公告只在 Web 后台向 admin 展示，可撤回和删除，不能改写、复制成草稿或重新发布。人工公告仍按原有权限及平台规则处理。来源参数 source 支持 MANUAL、AUTO、TASK、PACKAGE、GENERATION、MAIL 和 AI。

「公告记录」的操作与推送页也可用 source 查询。重复提醒显示为 AUTO_REPEAT，包含关联编号时可进入业务页，不增加公告版本。累计次数包含首发及已保存的合并记录。无法识别业务来源或缺少关联编号的原始记录不提供编号跳转。

通知中心支持按级别过滤。priorityOnly=true 表示警告及以上（≥7），priority 指定精确级别。自动公告详情包含来源 source、业务编号 reference、累计合并数 repeatCount 和最近合并时间 lastRepeatTime。

## 用户已读

> 以下接口需携带 `X-User-Id` 请求头

### POST /notice/userNoticeRead/{noticeId}/mark — 标记单个已读

---

### POST /notice/userNoticeRead/batch-mark — 批量标记已读

**请求体：** `[1, 2, 3]`（公告 ID 列表，可选）

---

### POST /notice/userNoticeRead/mark-all — 一键全部已读

无请求体，返回标记数量。

**响应：**

```json
{
  "code": 200,
  "data": 5
}
```

---

### GET /notice/userNoticeRead/unread-count — 获取未读数

支持 `X-Client-Type` 和 `X-Client-Version` 按平台/版本过滤。

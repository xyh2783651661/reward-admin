# 框架扩展

> 通用约定见 [COMMON.md](COMMON.md)

本文档包含工作台首页与顶部通知中心的接口。

**后台请求头**

| Header           | 说明                                                         |
| ---------------- | ------------------------------------------------------------ |
| X-Token          | 后台登录凭证，服务端从登录态取得用户 ID 和对应的公告阅读状态 |
| X-Client-Type    | 可选，按平台过滤公告（web/android/ios/mini），默认 web       |
| X-Client-Version | 可选，按客户端版本筛选可见公告                               |

---

## 工作台首页

### 2.1 GET /api/workbench/summary

用于首页头图、汇总卡片和快捷入口。

成功响应示例：

```json
{
  "code": 200,
  "msg": "success",
  "success": true,
  "data": {
    "headline": {
      "title": "运营工作台",
      "description": "当前有 3 条生效公告，近 7 天未记录到任务或邮件失败。",
      "updatedAt": "2026-05-10 09:30:00"
    },
    "focusItems": [
      {
        "label": "版本",
        "value": "0.0.1-SNAPSHOT",
        "type": "primary"
      },
      {
        "label": "环境",
        "value": "prod",
        "type": "danger"
      }
    ],
    "summaryCards": [
      {
        "key": "effectiveRequests",
        "label": "有效请求量",
        "value": 128,
        "unit": "次",
        "previousValue": 110,
        "comparison": "较昨日同期",
        "delta": 18,
        "trend": "up",
        "description": "已排除轮询请求",
        "icon": "ri:window-line",
        "color": "#0ea5e9",
        "path": "/analytics/access/index"
      }
    ],
    "quickEntries": [
      {
        "key": "analyticsAi",
        "title": "AI 调用分析",
        "description": "模型成功率、业务分布、Fallback 链路与慢调用。",
        "path": "/analytics/ai/index",
        "icon": "ri:bar-chart-2-line",
        "accent": "#2563eb"
      }
    ]
  }
}
```

字段说明：

#### headline

| 字段        | 类型   | 说明                                     |
| ----------- | ------ | ---------------------------------------- |
| title       | string | 顶部标题                                 |
| description | string | 顶部说明文案                             |
| updatedAt   | string | 最近更新时间，格式 `yyyy-MM-dd HH:mm:ss` |

#### focusItems

| 字段  | 类型   | 说明                                                                |
| ----- | ------ | ------------------------------------------------------------------- |
| label | string | 标签名                                                              |
| value | string | 标签值                                                              |
| type  | string | Element Plus `tag` 类型，支持 `primary/success/warning/info/danger` |

#### summaryCards

按服务端本地时间比较今天零点至快照时刻与昨天相同时段。头图单独汇总近 7 天的任务和邮件记录。运行状态取自健康总览。

- AI 成功率按调用总数扣除失败数计算。
- 任务成功率以成功、部分成功、失败、超时的合计为分母，分子只计成功。
- 发布成功率按内容包创建时间归属，仅统计已发布与失败的结果。
- 有效请求量排除已识别的轮询流量，零次是有效数据。

| 字段          | 类型           | 说明                                                                       |
| ------------- | -------------- | -------------------------------------------------------------------------- |
| key           | string         | 唯一标识                                                                   |
| label         | string         | 卡片名称                                                                   |
| value         | number 或 null | 当前值，成功率无样本时为空                                                 |
| unit          | string         | 单位，可空                                                                 |
| previousValue | number 或 null | 昨日同期值                                                                 |
| comparison    | string         | 较昨日同期                                                                 |
| delta         | number 或 null | 当前值减去昨日同期值。成功率用百分点，请求量用次。任一侧无样本时不显示趋势 |
| trend         | string         | `up/down/flat`                                                             |
| description   | string         | 卡片说明                                                                   |
| icon          | string         | Iconify 图标名                                                             |
| color         | string         | 卡片主色                                                                   |
| path          | string         | 点击跳转路由，可空                                                         |

#### quickEntries

后台返回推荐入口。前端优先展示本浏览器中的菜单收藏，按当前可访问菜单过滤并去重。

| 字段        | 类型   | 说明           |
| ----------- | ------ | -------------- |
| key         | string | 唯一标识       |
| title       | string | 快捷入口标题   |
| description | string | 描述           |
| path        | string | 跳转路由       |
| icon        | string | Iconify 图标名 |
| accent      | string | 强调色         |

### 2.2 GET /api/workbench/trends

用于首页趋势图表。

请求参数：

| 参数  | 类型   | 必填 | 说明                           |
| ----- | ------ | ---- | ------------------------------ |
| range | string | 否   | 只支持 `7d` / `30d`，默认 `7d` |

请求示例：

```text
GET /api/workbench/trends?range=7d
```

成功响应示例：

```json
{
  "code": 200,
  "msg": "success",
  "success": true,
  "data": {
    "range": "7d",
    "categories": [
      "05-04",
      "05-05",
      "05-06",
      "05-07",
      "05-08",
      "05-09",
      "05-10"
    ],
    "rewardIssued": [18, 26, 24, 31, 34, 29, 38],
    "aiCallCount": [20, 40, 50, 25, 50, 30, 72],
    "aiFailRate": [0, 2.5, 0, 4, 2, 0, 1.4],
    "taskExecutions": [8, 12, 10, 15, 14, 11, 16]
  }
}
```

字段说明：

| 字段           | 类型     | 说明                       |
| -------------- | -------- | -------------------------- |
| range          | string   | 当前周期                   |
| categories     | string[] | 横轴标签                   |
| rewardIssued   | number[] | 奖励分析记录数量趋势       |
| aiCallCount    | number[] | 每日 AI 调用总数           |
| aiFailRate     | number[] | 每日 AI 调用失败率，单位 % |
| taskExecutions | number[] | 定时任务执行数量趋势       |

注意事项：

- 四个数组长度始终与 `categories` 一致
- `aiFailRate` 保留 1 位小数，零调用日返回 0，应结合调用量解读
- 如果 `range` 传了其他值，后端会返回 `400`

### 2.3 GET /api/workbench/todos

用于首页待办列表。

成功响应示例：

```json
{
  "code": 200,
  "msg": "success",
  "success": true,
  "data": [
    {
      "id": "mail-15",
      "title": "处理邮件发送失败记录",
      "description": "主题：奖励月报，收件人：demo@qq.com，SMTP 认证失败",
      "dueTime": "2026-05-10 11:30",
      "tag": "高优先级",
      "status": "danger",
      "actionText": "去处理",
      "path": "/monitor/mail-logs"
    }
  ]
}
```

字段说明：

| 字段        | 类型   | 说明                                                 |
| ----------- | ------ | ---------------------------------------------------- |
| id          | string | 唯一标识                                             |
| title       | string | 待办标题                                             |
| description | string | 待办说明                                             |
| dueTime     | string | 时间文案，格式 `yyyy-MM-dd HH:mm`                    |
| tag         | string | 右侧标签文字                                         |
| status      | string | 标签颜色，支持 `primary/success/warning/info/danger` |
| actionText  | string | 操作按钮文案                                         |
| path        | string | 点击跳转路由                                         |

### 2.4 GET /api/workbench/activities

用于首页最近动态时间线。

成功响应示例：

```json
{
  "code": 200,
  "msg": "success",
  "success": true,
  "data": [
    {
      "id": "notice-log-1",
      "title": "公告PUBLISH",
      "description": "公告ID：12，发布公告到线上环境",
      "operator": "小毅",
      "time": "2026-05-10 09:12",
      "path": "/notice/sysNotice",
      "icon": "ri:notification-3-line"
    }
  ]
}
```

字段说明：

| 字段        | 类型   | 说明                          |
| ----------- | ------ | ----------------------------- |
| id          | string | 唯一标识                      |
| title       | string | 动态标题                      |
| description | string | 动态说明                      |
| operator    | string | 操作人 / 来源                 |
| time        | string | 时间，格式 `yyyy-MM-dd HH:mm` |
| path        | string | 点击跳转路由                  |
| icon        | string | Iconify 图标名                |

### 2.5 GET /api/workbench/health-overview

返回采集时间 `generatedAt` 和 `lights` 列表，包含 AI 供应商、AI 调用、定时任务、邮件与缓存。各项提供 `key`、`label`、`status`、`primary`、`secondary`、`icon` 和可空的 `path`。

`up` 表示正常，`warn` 表示预警，`down` 表示异常，`idle` 表示近 24 小时无业务样本，`unknown` 表示缺少监测数据。请求失败或列表为空时，页面显示状态暂不可用，并允许单独重试。

## 3. 顶部通知中心

### 3.1 GET /api/notifications/panel

用于顶部铃铛下拉面板，支持“通知 / 消息 / 待办”三类分组。

成功响应示例：

```json
{
  "code": 200,
  "msg": "success",
  "success": true,
  "data": {
    "generatedAt": "2026-05-10 09:30:00",
    "tabs": [
      {
        "key": "notify",
        "name": "通知",
        "emptyText": "暂无通知",
        "total": 1,
        "unread": 1,
        "hasMore": false,
        "list": [
          {
            "id": "notify-12",
            "noticeId": "12",
            "avatar": "",
            "title": "系统配置已同步到预发环境",
            "description": "geo、ai 两个分组的最新配置已经完成预发同步。",
            "datetime": "5 分钟前",
            "occurredAt": "2026-05-10 09:25:00",
            "type": "notify",
            "extra": "新通知",
            "status": "primary",
            "path": "/notice/sysNotice",
            "read": false
          }
        ]
      }
    ]
  }
}
```

字段说明：

#### tabs

| 字段      | 类型    | 说明                                                                         |
| --------- | ------- | ---------------------------------------------------------------------------- |
| key       | string  | 分组唯一标识，固定使用 `notify/message/todo`                                 |
| name      | string  | 分组名称                                                                     |
| emptyText | string  | 空状态文案                                                                   |
| list      | array   | 当前分组消息列表（notify 仅返回首页 20 条，其余分组为全量）                  |
| total     | number  | 该分组数据总量（notify 为全部可见公告数，过滤后口径）                        |
| unread    | number  | 该分组未读数（notify 为全部可见公告未读口径，用于角标；message/todo 恒为 0） |
| hasMore   | boolean | 是否还有更多可加载（notify 超过首页条数时为 true；message/todo 恒为 false）  |

#### list item

| 字段        | 类型    | 说明                                                                       |
| ----------- | ------- | -------------------------------------------------------------------------- |
| id          | string  | 唯一标识                                                                   |
| avatar      | string  | 头像地址，可空                                                             |
| title       | string  | 标题                                                                       |
| description | string  | 描述                                                                       |
| noticeId    | string  | 公告原始 ID，供详情和已读接口使用                                          |
| datetime    | string  | 相对时间文案                                                               |
| occurredAt  | string  | 用于日期分组的本地时间，精确到分钟或秒。公告优先取发布时间，否则取创建时间 |
| type        | string  | 分类标识                                                                   |
| extra       | string  | 右上角补充信息，可空                                                       |
| status      | string  | `tag` 颜色，支持 `primary/success/warning/info/danger`                     |
| path        | string  | 点击跳转路由，可空                                                         |
| read        | boolean | 是否已读                                                                   |

注意事项：

- 角标取 `notify` 分组的 `unread`，涵盖全部可见公告。抽屉收起时仅请求 `GET /api/admin/notice/read/unread-count`。
- 打开公告详情时，内容加载成功后再自动标记已读。用户也可以在列表中手动标记。
- `path` 非空时，点击后可直接做路由跳转

### 3.2 GET /api/notifications/notify-page（通知分组分页 / 下滑加载更多）

面板仅返回前 20 条公告。未读优先，同一阅读状态内依次按创建时间、ID 倒序排列。过滤后从第一页重新查询。

支持关键字 / 未读 / 高优先级过滤，过滤后口径与列表一致；返回总量与未读数供前端展示「共 N 条」「未读角标」。

请求参数（query）：

| 参数         | 类型    | 必填 | 说明                                               |
| ------------ | ------- | ---- | -------------------------------------------------- |
| page         | int     | 否   | 页码，默认 1                                       |
| size         | int     | 否   | 每页条数，默认 20，最大 100                        |
| keyword      | string  | 否   | 标题或完整正文匹配（忽略大小写，先匹配再截取摘要） |
| unreadOnly   | boolean | 否   | 仅返回未读                                         |
| priorityOnly | boolean | 否   | 仅返回高优先级（status = danger）                  |

成功响应示例：

```json
{
  "code": 200,
  "msg": "success",
  "success": true,
  "data": {
    "list": [
      { "id": "notify-12", "title": "系统配置已同步到预发环境", "read": false }
    ],
    "total": 86,
    "unread": 12,
    "hasMore": true
  }
}
```

字段说明：

| 字段    | 类型    | 说明                                                             |
| ------- | ------- | ---------------------------------------------------------------- |
| list    | array   | 当前页通知条目，结构与 3.1 的 list item 一致                     |
| total   | number  | 过滤后的数据总量，用于「共 N 条」                                |
| unread  | number  | 全部可见公告中的未读条数（**不过滤**），用于角标，与面板口径一致 |
| hasMore | boolean | 是否还有下一页                                                   |

当前实现每次查询可见公告后，在内存中过滤、排序和分页。

## 4. TypeScript 类型建议

```ts
export interface WorkbenchSummaryCard {
  key: string;
  label: string;
  value: number | null;
  unit?: string;
  previousValue?: number | null;
  comparison?: string;
  delta: number | null;
  trend: "up" | "down" | "flat";
  description: string;
  icon: string;
  color: string;
  path?: string;
}

export interface WorkbenchQuickEntry {
  key: string;
  title: string;
  description: string;
  path: string;
  icon: string;
  accent: string;
}

export interface WorkbenchTrendData {
  range: "7d" | "30d";
  categories: string[];
  rewardIssued: number[];
  aiCallCount: number[];
  aiFailRate?: number[];
  taskExecutions: number[];
}

export interface WorkbenchTodoItem {
  id: string;
  title: string;
  description: string;
  dueTime: string;
  tag: string;
  status: "primary" | "success" | "warning" | "info" | "danger";
  actionText: string;
  path: string;
}

export interface WorkbenchActivityItem {
  id: string;
  title: string;
  description: string;
  operator: string;
  time: string;
  path: string;
  icon: string;
}

export interface NoticeListItem {
  id: string;
  avatar?: string;
  title: string;
  noticeId?: string;
  datetime: string;
  occurredAt?: string;
  type: string;
  description: string;
  status?: "primary" | "success" | "warning" | "info" | "danger";
  extra?: string;
  path?: string;
  read?: boolean;
}

export interface NoticeTabItem {
  key: "notify" | "message" | "todo";
  name: string;
  list: NoticeListItem[];
  emptyText: string;
  total: number;
  unread: number;
  hasMore: boolean;
}
```

## 5. 联调说明

- 工作台概览缓存 5 分钟，趋势 10 分钟，待办与动态各 3 分钟，健康总览 1 分钟。手动刷新仍可能取到缓存快照。
- 单条已读使用 `POST /api/admin/notice/read/{noticeId}/mark`，全部已读使用 `POST /api/admin/notice/read/mark-all`。全部已读覆盖当前平台和版本下所有可见公告，包括筛选结果之外的公告。
- 详情与列表按最近一次请求更新。收到推送时刷新角标，保留正在阅读的内容，提示用户手动同步。

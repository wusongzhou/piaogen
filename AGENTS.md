# AGENTS.md — 票根 (piaogen)

个人招商银行《每日信用管家》信用卡账单统计、AI 账单分析与轻量化家庭小管家 Web 应用。

---

## 技术栈

- **框架与运行时**：Next.js `16.5.1`（App Router、Turbopack、`src/proxy.ts`）、React `19.3.1`、TypeScript `^5`
- **样式与 UI**：Tailwind CSS v4（`src/app/globals.css`）、shadcn/ui（`src/components/ui/*`）、Lucide Icons、`motion/react` `^15.0.1`、Recharts `^3.11.3`、`react-markdown` + `remark-gfm`
- **数据存储**：SQLite（`better-sqlite3` WAL 模式，默认 `./data/bills.db`）
- **AI 与邮件同步**：`@tencent-ai/agent-sdk`（CodeBuddy Agent SDK，进程内 MCP Server）、`imapflow` + `mailparser` + `cheerio`、`node-cron`
- **认证与校验**：Web Crypto HMAC 会话 + RFC 6238 TOTP 2FA（`src/lib/totp.ts`、`qrcode`）、内存限流（`src/lib/rate-limit.ts`）、`zod` `^4.6.7`

---

## 常用命令

```bash
# 开发服务（启动后会通过 src/instrumentation.ts 初始化 Cron 调度器）
npm run dev

# 类型检查 + 生产构建（主要验证门禁，要求退出码 0）
npm run build

# ESLint 全项目检查（要求 0 error / 0 warning，退出码 0）
npm run lint

# 针对改动文件的 ESLint 检查（快速局部校验）
npx eslint src/components/xxx.tsx src/app/xxx/route.ts

# Docker 部署
docker compose up -d --build
```

---

## 目录与核心架构

```text
src/
├── instrumentation.ts             # Next.js 启动钩子，注册 node-cron 定时同步
├── proxy.ts                       # Next.js 16 请求代理（替代 middleware.ts），鉴权拦截
├── app/
│   ├── page.tsx                   # 首页（force-dynamic SSR 预取统计、环境状态与妞妞驱虫汇总）
│   ├── loading.tsx                # 暖米纸首屏骨架屏
│   ├── login/page.tsx             # 常驻游戏卡包（CardPackShell + KeyCardFrame）登录与 2FA 页
│   └── api/
│       ├── health/route.ts        # 健康检查（DB + 北京时间）
│       ├── dashboard/route.ts     # 看板聚合统计
│       ├── transactions/          # 明细分页/筛选、更新/删除（[id]）、CSV 导出（export）
│       ├── sync/route.ts          # 手动 SSE 流式同步与同步历史
│       ├── chat/route.ts          # AI 账单分析助手 SSE 接口
│       ├── ai/models/route.ts     # 探测 CodeBuddy SDK 可用模型列表
│       ├── imap/test/route.ts     # QQ 邮箱 IMAP 连通性测试（不消耗 Token）
│       ├── settings/route.ts      # 系统设置、Cron、模型配置读取与保存
│       ├── pet/deworming/         # 妞妞驱虫记录 GET / POST / DELETE（[id]）
│       ├── capsules/              # 闪灵胶囊 GET / POST / PATCH / DELETE（[id]）
│       └── auth/                  # login / verify-2fa / logout / 2fa/{setup,enable,recovery,disable}
├── components/
│   ├── dashboard-shell.tsx        # 主壳：Tab 切换、全局告警条、移动端底部栏与按需抽屉
│   ├── dashboard-header.tsx       # 吸顶顶部导航栏（Logo、主导航、妞妞/胶囊/AI 入口）
│   ├── overview-tab.tsx           # 「总览」Tab（KPI、走势图、类目、渠道、近期消费）
│   ├── transactions-tab.tsx       # 「消费明细」Tab 协调器（搜索筛选、导出、弹窗串联）
│   ├── transactions/              # transactions-table / transaction-edit-dialog / transactions-pagination
│   ├── settings-tab.tsx           # 「设置」Tab 协调器（数据拉取、锚点导航、退出登录）
│   ├── settings/                  # sync-section / sync-history-cards / ai-models-section / rules-section / security-totp-section / table-pager
│   ├── shared/                    # editorial-section / confirm-delete-dialog / tx-amount
│   ├── ai-chat-panel.tsx          # AI 账单助手对话主体（移动端独立 Tab 与桌面抽屉共用）
│   ├── ai-chat-sheet.tsx          # AI 账单助手右侧抽屉
│   ├── chat-markdown.tsx          # 编辑风 Markdown / GFM 表格与金额高亮渲染器
│   ├── pet-deworming-sheet.tsx    # 妞妞驱虫记录右侧抽屉（双轨倒计时 + 打卡 + 时间轴）
│   ├── flash-capsule-sheet.tsx    # 闪灵胶囊右侧抽屉（实时计时 + 补录）
│   ├── capsule/                   # capsule-helpers / capsule-edit-dialog / capsule-timeline
│   ├── card-pack.tsx              # Motion 物理拖拽撕开卡包（CardPackShell / KeyCardFrame）
│   ├── login-curtains.tsx         # 登录成功墨板闭幕（ExitPanel）与首页揭幕（RouteCurtainReveal）
│   ├── motion-primitives.tsx      # MotionConfig、Reveal、AnimatedNumber、TypewriterText
│   └── brand-mark.tsx             # 票根几何 SVG 徽标
└── lib/
    ├── db/                        # 按领域拆分的 SQLite 层（index.ts 统一重导出，外部仍从 @/lib/db 导入）
    │   ├── connection.ts          # 连接单例、schema 与幂等迁移（ensureAppTables）
    │   ├── classification.ts      # 退款/返现/还款识别与等价 SQL 谓词（NOT_REPAYMENT_SQL）
    │   ├── pagination.ts          # 分页参数统一规范化
    │   ├── settings.ts / fx.ts / emails.ts / dashboard.ts / transactions.ts
    │   └── sync-runs.ts / ai-usage.ts / pet-deworming.ts / capsules.ts
    ├── api/                       # params.ts（参数校验/readJsonBody）、sse.ts（createSseResponse）
    ├── billing.ts                 # 前后端共享金额/Token/汇率格式化与收支判定
    ├── sse-client.ts              # 浏览器端通用 SSE 流解析器（consumeSseStream）
    ├── time.ts                    # 北京时间（Asia/Shanghai, +08:00）统一工具与日历偏移
    ├── auth.ts                    # Edge 安全 Web Crypto HMAC Cookie 与签名工具
    ├── totp.ts                    # RFC 6238 TOTP + AES-256-GCM 密钥加密 + 备用恢复码
    ├── rate-limit.ts              # 登录/2FA 失败限流
    ├── cron.ts                    # node-cron 定时同步调度（Asia/Shanghai）
    ├── env.ts                     # 环境变量就绪检测与邮箱脱敏
    ├── fx.ts                      # 外币汇率查询与缓存（CNY 口径）
    ├── use-shell-navigation.ts    # 主壳 Tab/抽屉浏览器历史与 Android 返回键 Hook
    ├── use-bill-chat.ts           # AI 账单问答流式状态 Hook
    ├── use-capsule-ticker.ts      # Hydration 安全的秒级计时 Hook
    ├── use-copy-feedback.ts       # 通用剪贴板复制反馈 Hook
    ├── types.ts                   # 共享 TS 类型与 10 个固定消费类目
    ├── mail/qq-imap.ts            # QQ 邮箱 IMAP 检索（withInboxLock）与 cheerio HTML 清洗
    ├── mcp/cmb-mail-mcp.ts        # 进程内 MCP Server（cmb_mail / cmb_analytics）
    └── agent/
        ├── sdk-runner.ts          # CodeBuddy SDK 查询配置与 Usage 提取公共层
        ├── sync-service.ts        # 账单邮件 AI 同步与 Token 记录
        ├── chat-service.ts        # AI 账单问答流式服务
        └── models-service.ts      # 探测 SDK 可用模型
```

---

## 关键开发约定与已踩坑点

1. **视觉风格与极简文案**：
   - 采用暖米纸编辑风：`#FAF9F5` 背景、`#141413` 墨黑文字、`#D97757` 陶土橙主强调色、`#5E7350` 鼠尾草绿正常态；字体使用 `Source_Serif_4`、`Geist`、`Geist_Mono`。
   - **不堆砌解释型副标题**：不要为卡片或页面添加解释“这是干什么用的”的静态说明段落。使用 Radix `SheetDescription` / `DialogDescription` 时若无需视觉展示，保留 `<...Description className="sr-only">` 以满足无障碍要求。
2. **统一北京时间（`Asia/Shanghai`, `UTC+8`）**：
   - 严禁将 `Date.toISOString()`（UTC）直接用于业务展示、邮件时间存储或导出文件名；统一使用 `src/lib/time.ts` 中的 `formatChinaIso`、`formatChinaDate`、`formatChinaDateTime`、`nowChinaIso`、`nowChinaDate`（使用 `hourCycle: "h23"` 防止午夜出现 `24:00:00`）。
   - 招行《每日信用管家》邮件通常在每日 **16:00~17:00（北京时间）** 发送，默认 Cron 表达式为 `0 17 * * *`。
3. **布局吸顶与抽屉滚动**：
   - `html` / `body` 横向溢出防抖必须用 `overflow-x: clip`（不要用 `overflow-x: hidden`，否则会破坏 `position: sticky` 导航栏）。
   - 右侧 `SheetContent` 内部长列表/对话区必须使用 `min-h-0 flex-1 overflow-y-auto overscroll-contain`，配合外层 `flex h-[100dvh] flex-col gap-0 overflow-hidden`。
4. **Next.js 16 规范**：
   - 请求拦截使用 `src/proxy.ts`（导出 `proxy` 函数）；动态路由参数须 `await context.params`。
   - `src/lib/auth.ts` 会被 Edge 兼容的 Proxy 导入，**不得引入 Node 原生模块**（加密用 `crypto.subtle`）。
5. **CodeBuddy Agent SDK（`@tencent-ai/agent-sdk`）**：
   - 调用 `unstable_v2_createSession` 时**禁止传入 `requestTimeoutMs`**（底层 CLI 不识别 `--request-timeout-ms` 会导致 `CLI process stdout closed unexpectedly`）；超时请在 JS 侧用 `Promise.race` 控制。
   - 调用 `query()` 时始终传 `tools: []`，只通过 `allowedTools` 放行进程内 MCP 工具，确保读写权限最小化。
   - 使用国内版 **CodeBuddy CN** 时，必须在运行环境或 `.env` 中配置 `CODEBUDDY_INTERNET_ENVIRONMENT=internal`（对应内置 `product.internal.json`）；未配置时默认走国际版 `https://www.codebuddy.ai`，会报 `401 Authentication required`。
6. **Motion 动画与 React 19 ESLint**：
   - 不要在 `useEffect` 函数体同步调用 `setState`，也不要在渲染期读取 `ref.current`；浏览器端持久化状态优先使用 `useSyncExternalStore`。
   - 带 `exit` 动画的容器不要直接绑定由 `useTransform` 派生的拖拽 `MotionValue`，应将退场容器与内层 `drag` 容器拆分（参见 `src/components/card-pack.tsx` 的 `TearStrip`），并对 `useReducedMotion()` 做优雅降级。
7. **SQLite 热重载与安全红线**：
   - Next.js 开发模式下 `globalThis.__cmbSqliteDb` 会跨热重载复用，新增数据表时应统一纳入 `src/lib/db/connection.ts` 的 `ensureAppTables` 做幂等检查。
   - `.env*`（除 `.env.example`）和 `data/bills.db*` 已在 `.gitignore` 中忽略，严禁提交到仓库；已删除的演示数据与接入指南模块不要重新引入。

---

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

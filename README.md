# 招行《每日信用管家》智能账单统计平台

基于 **Next.js (App Router) + shadcn/ui + `@tencent-ai/agent-sdk`（方案 B 进程内自定义 QQ 邮箱 MCP）+ SQLite + Docker** 构建的个人信用卡账单管理与统计网站，可一键部署至腾讯云轻量应用服务器。

---

## 核心架构

```text
QQ 邮箱 (imap.qq.com:993)
   ↓  [node-cron 定时 / 网页手动触发 SSE]
进程内 MCP Server (cmb_mail)
   ├── list_unsynced_cmb_emails   (仅检索招行《每日信用管家》，按 UID 去重)
   ├── read_cmb_email_content     (cheerio 清洗 HTML 噪音，省 Token 防截断)
   └── save_daily_bill_report     (SHA-256 交易幂等去重，原子写入 SQLite)
   ↑↓
CodeBuddy Agent SDK (@tencent-ai/agent-sdk)
   ↓  [tools: [] 禁用内置危险工具，仅放行上述 MCP 工具]
SQLite (data/bills.db, WAL 模式)
   ↓  [SQL 聚合统计，金额零幻觉]
Next.js + shadcn/ui + Recharts Web 看板 & AI 账单助手
```

---

## 一、前期准备（QQ 邮箱与 CodeBuddy Key）

### 1. 开启 QQ 邮箱 IMAP 并获取 16 位授权码
1. 使用电脑浏览器登录 [QQ 邮箱网页版](https://mail.qq.com)。
2. 点击顶部 **设置** → **账号与安全**（或 **账户**）。
3. 向下滚动找到 **POP3/IMAP/SMTP/Exchange/CardDAV/CalDAV 服务**，开启 **IMAP/SMTP 服务** 并按提示完成扫码/短信验证，保存生成的 **16 位授权码**。
4. **重要坑点**：在同一设置区域找到 **收取选项**，将其从默认的“仅收取最近 30 天的邮件”改为 **“全部邮件”**，否则无法拉取更早的历史账单。

### 2. 获取 `CODEBUDDY_API_KEY`
登录腾讯云 / CodeBuddy 控制台获取你的 API Key，用于后端无人值守运行 `@tencent-ai/agent-sdk`。

---

## 二、本地开发与体验

```bash
# 1. 复制环境变量并填写配置（不填写也可先启动并用演示数据体验）
cp .env.example .env

# 2. 安装依赖
npm install

# 3. 启动本地开发服务器
npm run dev
```

浏览器打开 `http://localhost:3000`：
- 若暂未填环境变量，可点击页面顶部 **“加载演示数据体验”** 按钮查看完整图表与明细交互。
- 演示数据使用独立字段 `is_demo = 1` 标记，在 **系统设置** 中可随时一键清理，不会影响真实同步数据。

---

## 三、部署到腾讯云轻量应用服务器（Docker）

### 1. 服务器上准备环境与配置
确保服务器已安装 Docker 与 Docker Compose，将本项目上传或 `git clone` 到服务器目录后：

```bash
cd piaogen
cp .env.example .env
vim .env
```

公网部署建议在 `.env` 中务必设置访问密码：
```env
CODEBUDDY_API_KEY=你的CodeBuddy_Key
QQ_EMAIL=你的邮箱@qq.com
QQ_IMAP_AUTH_CODE=你的16位IMAP授权码
APP_ACCESS_PASSWORD=请设置一个强访问密码
```

### 2. 一键构建并启动
```bash
docker compose up -d --build
```

查看运行状态与日志：
```bash
docker compose ps
docker compose logs -f
```

SQLite 数据库文件会持久化保存在宿主机的 `./data/bills.db`，升级镜像或重启容器不会丢失账单数据。

### 3. （推荐）配置 Nginx HTTPS 反向代理
在腾讯云轻量服务器控制台防火墙放行 `80`/`443` 端口（建议不要直接暴露 `53000` 端口给公网，仅通过 Nginx 反代）：

```nginx
server {
    listen 443 ssl http2;
    server_name bills.yourdomain.com;

    ssl_certificate     /path/to/fullchain.pem;
    ssl_certificate_key /path/to/privkey.pem;

    location / {
        proxy_pass http://127.0.0.1:53000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        # 支持同步中心与 AI 助手的 SSE 流式响应
        proxy_buffering off;
        proxy_cache off;
        proxy_read_timeout 300s;
    }
}
```

配置 HTTPS 后，可在 `.env` 中将 `COOKIE_SECURE=true` 并执行 `docker compose up -d` 重启生效。

---

## 四、通过 GitHub Actions + 腾讯云 TCR 自动构建与部署

仓库已包含 [.github/workflows/release.yml](.github/workflows/release.yml) 与 [docker-compose.prod.yml](docker-compose.prod.yml)，推送 `v*` 标签后会自动完成 `linux/amd64` 镜像构建、推送腾讯云 TCR 并 SSH 登录轻量服务器重启容器（保留 `./data` 中的 SQLite 账单与驱虫记录）。

### 1. 在 GitHub 仓库配置 Secrets

打开仓库 **Settings → Secrets and variables → Actions → New repository secret**，添加以下变量：

| Secret 名称 | 必填 | 说明 |
|---|---|---|
| `TCR_NAMESPACE` | 是 | 腾讯云 TCR 个人版命名空间名称 |
| `TCR_USERNAME` | 是 | 腾讯云 TCR 访问账号（个人版一般为腾讯云账号 ID 或绑定的用户名） |
| `TCR_PASSWORD` | 是 | 腾讯云 TCR 长期访问凭证密码（在 TCR 控制台「访问凭证」生成） |
| `TCR_REGISTRY` | 否 | 镜像仓库域名，默认 `ccr.ccs.tencentyun.com`（若用企业版/其他地域可填写对应域名） |
| `TCR_IMAGE_NAME` | 否 | 镜像名称，默认 `piaogen` |
| `SERVER_HOST` | 是 | 腾讯云轻量服务器公网 IP |
| `SERVER_USER` | 是 | SSH 登录用户名（如 `root`、`ubuntu` 或 `lighthouse`） |
| `SERVER_SSH_KEY` | 二选一 | SSH 私钥全文（推荐，需先把公钥写入服务器 `~/.ssh/authorized_keys`） |
| `SERVER_PASSWORD` | 二选一 | SSH 登录密码（若不使用私钥登录可填此项） |
| `SERVER_PORT` | 否 | SSH 端口，默认 `22` |
| `SERVER_DEPLOY_DIR` | 否 | 服务器部署目录，默认 `/opt/piaogen` |

### 2. 轻量服务器首次初始化

只需做一次（确保服务器已安装 Docker 与 Docker Compose）：

```bash
sudo mkdir -p /opt/piaogen/data
sudo chown -R $USER:$USER /opt/piaogen
vim /opt/piaogen/.env
```

在 `/opt/piaogen/.env` 中写入生产配置：

```env
CODEBUDDY_API_KEY=你的CodeBuddy_Key
QQ_EMAIL=你的邮箱@qq.com
QQ_IMAP_AUTH_CODE=你的16位IMAP授权码
APP_ACCESS_PASSWORD=请设置一个强访问密码
COOKIE_SECURE=true
# 可选：宿主机默认端口 53000；若本机使用 Nginx 反代并希望仅监听本地回环地址，可取消下一行注释
# PIAOGEN_BIND_HOST=127.0.0.1
```

### 3. 日常打标签发版

```bash
git tag v1.0.0
git push origin v1.0.0
```

推送标签后，GitHub Actions 会自动构建镜像、推送 `<命名空间>/piaogen:v1.0.0` 与 `:latest` 至腾讯云 TCR，并 SSH 登录轻量服务器拉取重启与检验 `/api/health`。也可在 GitHub 网页端 **Actions → Build & Deploy to Tencent Cloud Lighthouse → Run workflow** 手动触发。

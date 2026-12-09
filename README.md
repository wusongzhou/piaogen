# 票根 (piaogen)

个人招商银行《每日信用管家》信用卡账单统计、AI 账单分析与轻量化家庭小管家（支持 TOTP 两步验证与妞妞驱虫记录）Web 应用，基于 **Next.js 16 (App Router) + shadcn/ui + `@tencent-ai/agent-sdk`（进程内自定义 QQ 邮箱 MCP）+ SQLite + Docker** 构建，支持一键部署至腾讯云轻量应用服务器。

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
# 1. 复制环境变量并填写配置
cp .env.example .env

# 2. 安装依赖
npm install

# 3. 启动本地开发服务器
npm run dev
```

浏览器打开 `http://localhost:3000`（若 `.env` 中配置了 `APP_ACCESS_PASSWORD`，会自动跳转至 `/login` 解锁进入看板）。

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
# 国内版 CodeBuddy CN 需设为 internal；国际版 codebuddy.ai 留空
CODEBUDDY_INTERNET_ENVIRONMENT=internal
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

## 四、通过腾讯 CNB（cnb.cool）流水线自动构建与部署

仓库已包含 [.cnb.yml](.cnb.yml) 与 [docker-compose.prod.yml](docker-compose.prod.yml)，推送 `v*` 标签后会在腾讯云 CNB 内网自动构建 `linux/amd64` 镜像、推送到 CNB 内置制品库，并 SSH 登录轻量服务器拉取重启容器（保留 `./data` 中的 SQLite 账单与驱虫记录）。

### 1. 在 CNB 密钥仓库配置部署凭据

在密钥仓库 `https://cnb.cool/betterbyte.fun/key` 的 `main` 分支新建 `piaogen-deploy.yml`：

```yaml
SERVER_HOST: 118.25.230.23
SERVER_USER: root
SERVER_PORT: "22"
SERVER_DEPLOY_DIR: /opt/piaogen
# 可选：若 CNB 仓库设为私有，需填入具备 registry-package-read 权限的个人访问令牌用于远程服务器拉取镜像
# CNB_PULL_TOKEN: 你的CNB个人访问令牌
SERVER_SSH_KEY: |
  -----BEGIN RSA PRIVATE KEY-----
  你的服务器私钥全文
  -----END RSA PRIVATE KEY-----
```

> 流水线构建与推送镜像会自动复用 CNB 构建内建变量 `CNB_DOCKER_REGISTRY`、`CNB_TOKEN_USER_NAME`、`CNB_TOKEN`；公开仓库在远端服务器可直接拉取镜像，若切换为私有仓库，在 `piaogen-deploy.yml` 补充 `CNB_PULL_TOKEN`（勾选 `registry-package-read` 权限）即可。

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
# 国内版 CodeBuddy CN 需设为 internal；国际版 codebuddy.ai 留空
CODEBUDDY_INTERNET_ENVIRONMENT=internal
QQ_EMAIL=你的邮箱@qq.com
QQ_IMAP_AUTH_CODE=你的16位IMAP授权码
APP_ACCESS_PASSWORD=请设置一个强访问密码
COOKIE_SECURE=true
# 可选：宿主机默认端口 53000；若本机使用 Caddy/Nginx 反代并希望仅监听本地回环地址，可取消下一行注释
# PIAOGEN_BIND_HOST=127.0.0.1
```

### 3. 配置 Git 双端推送与打标签发版

配置 `origin` 同时推送 GitHub 与 CNB：

```bash
git remote set-url --add --push origin git@github.com:wusongzhou/piaogen.git
git remote set-url --add --push origin https://cnb.cool/betterbyte.fun/piaogen.git
```

日常提交与发版（一次 `push` 同步双端，打标签即触发 CNB 构建与部署）：

```bash
git push origin main
git tag v1.0.1
git push origin v1.0.1
```

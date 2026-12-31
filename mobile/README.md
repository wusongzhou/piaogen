# 票根 Android 外壳（Capacitor 7）

基于 Capacitor 7 的轻量 Android 原生 WebView 外壳，直接加载 `https://bills.betterbyte.fun`：

- 无外部浏览器 / TWA 握手延迟与域名指纹校验，无顶部地址栏。
- 暖米纸（`#FAF9F5`）原生启动背景与状态栏/导航栏配色，衔接网页入场揭幕动画。
- 内置断网兜底页（`www/offline.html`）、会话 Cookie 持久化与系统下载器接管（支持明细 CSV 导出）。

---

## 获取 APK（CNB 云端自动构建）

[`.cnb.yml`](../.cnb.yml) 已在 `v*` 标签流水线中配置了与 Web 部署并行的 Android 构建任务（`build-android-apk`）：

1. 每次推送 `v*` 标签到 CNB 后，CNB 会同时构建服务端 Docker 镜像并编译 Android Release APK。
2. 构建完成后，会自动创建对应标签的 **CNB Release** 并上传附件 `piaogen-<tag>.apk`，国内打开 CNB 仓库 **发行版（Releases）** 即可高速下载安装。

### 固定签名证书（覆盖升级与应用内更新必需）

未在密钥库配置证书时，CNB 会使用临时证书签名，导致每次安装新包都必须先卸载旧包。若希望直接覆盖升级及使用「设置 → 客户端更新」应用内更新，请在本地生成一次长期证书，并将以下 4 个变量写入 `piaogen-deploy.yml`：

```bash
# 1. 生成长期签名证书（妥善备份 piaogen-release.keystore，勿提交到 Git）
keytool -genkeypair -v \
  -keystore piaogen-release.keystore \
  -alias piaogen \
  -keyalg RSA \
  -keysize 2048 \
  -validity 10000 \
  -dname "CN=Piaogen,O=BetterByte,C=CN"

# 2. 转为单行 Base64（macOS / Linux）
base64 -w 0 piaogen-release.keystore

# Windows PowerShell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("piaogen-release.keystore"))
```

在 `piaogen-deploy.yml` 中配置：

- `ANDROID_KEYSTORE_BASE64`：`.keystore` 文件的 Base64 编码
- `ANDROID_KEYSTORE_PASSWORD`：Keystore 密码
- `ANDROID_KEY_ALIAS`：证书 Alias（上例为 `piaogen`）
- `ANDROID_KEY_PASSWORD`：Key 密码

> 首次切到固定签名包时需卸载旧的临时签名版一次，此后即可在 App 的「设置 → 客户端更新」中手动检查并直接覆盖安装（直连 CNB Release 附件并校验 SHA-256）。

---

## 本地构建命令

```bash
# 安装依赖并同步 Capacitor 配置与资源到 android/
npm install
npm run sync

# 重新根据 ../src/app/icon.svg 更新图标后生成 Android 资源
npm run assets

# 若本机已安装 JDK 21 与 Android SDK，可直接打 Release APK
cd android && ./gradlew assembleRelease
```

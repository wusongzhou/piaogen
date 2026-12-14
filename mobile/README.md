# 票根 Android 外壳（Capacitor 7）

基于 Capacitor 7 的轻量 Android 原生 WebView 外壳，直接加载 `https://bills.betterbyte.fun`：

- 无外部浏览器 / TWA 握手延迟与域名指纹校验，无顶部地址栏。
- 暖米纸（`#FAF9F5`）原生启动背景与状态栏/导航栏配色，衔接网页入场揭幕动画。
- 内置断网兜底页（`www/offline.html`）、会话 Cookie 持久化与系统下载器接管（支持明细 CSV 导出）。

---

## 获取 APK（GitHub Actions 云端自动构建）

仓库已配置 `.github/workflows/android-apk.yml`，无需本地安装 Android Studio：

1. 在 GitHub 仓库进入 **Actions → Android APK**。
2. 每次改动 `mobile/`、推送 `v*` 标签，或手动点击 **Run workflow**，都会自动构建签名后的 `piaogen-android.apk`。
3. 可在对应 Workflow Run 底部的 **Artifacts** 下载 `piaogen-android-apk`；推送 `v*` 标签时还会自动附加到 GitHub **Releases**。

### 可选：固定签名证书以便覆盖升级安装

未配置密钥时，CI 会使用临时证书签名（新包覆盖旧包可能需要先卸载再安装）。若希望后续版本直接覆盖升级，可在仓库 **Settings → Secrets and variables → Actions** 中配置以下 4 个 Secret：

- `ANDROID_KEYSTORE_BASE64`：`.keystore` 文件的 Base64 编码
- `ANDROID_KEYSTORE_PASSWORD`：Keystore 密码
- `ANDROID_KEY_ALIAS`：证书 Alias
- `ANDROID_KEY_PASSWORD`：Key 密码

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

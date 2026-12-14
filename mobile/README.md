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

### 可选：固定签名证书以便覆盖升级安装

未在密钥库配置证书时，CNB 会使用临时证书签名（新包覆盖旧包可能需要先卸载再安装）。若希望后续版本直接覆盖升级，可在 `piaogen-deploy.yml` 密钥文件中补充以下 4 个变量：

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

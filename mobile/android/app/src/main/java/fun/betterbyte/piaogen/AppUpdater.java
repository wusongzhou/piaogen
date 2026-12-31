package fun.betterbyte.piaogen;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import androidx.activity.result.ActivityResultLauncher;
import androidx.core.content.FileProvider;
import androidx.core.content.pm.PackageInfoCompat;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * In-app APK updater exposed to the WebView as {@code window.PiaogenAndroid}.
 * Downloads signed release APKs directly from the public CNB release attachment URL,
 * verifies optional SHA-256 checksum, and launches the system package installer via FileProvider.
 */
public class AppUpdater {
    private static final String ALLOWED_URL_PREFIX = "https://cnb.cool/betterbyte.fun/piaogen/";
    private static final int MAX_REDIRECTS = 5;
    private static final int CONNECT_TIMEOUT_MS = 15_000;
    private static final int READ_TIMEOUT_MS = 60_000;
    private static final long PROGRESS_EMIT_INTERVAL_MS = 120L;

    private final Activity activity;
    private final WebView webView;
    private final ActivityResultLauncher<Intent> unknownSourcesLauncher;
    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final AtomicBoolean downloading = new AtomicBoolean(false);
    private final AtomicBoolean cancelled = new AtomicBoolean(false);

    private volatile File pendingInstallFile;

    public AppUpdater(
        Activity activity,
        WebView webView,
        ActivityResultLauncher<Intent> unknownSourcesLauncher
    ) {
        this.activity = activity;
        this.webView = webView;
        this.unknownSourcesLauncher = unknownSourcesLauncher;
    }

    @JavascriptInterface
    public String getAppInfo() {
        JSONObject info = new JSONObject();
        try {
            PackageInfo pkg = activity.getPackageManager().getPackageInfo(activity.getPackageName(), 0);
            info.put("versionName", pkg.versionName != null ? pkg.versionName : "1.0.0");
            info.put("versionCode", PackageInfoCompat.getLongVersionCode(pkg));
            info.put("packageName", activity.getPackageName());
            info.put("canRequestPackageInstalls", canRequestPackageInstalls());
        } catch (Exception e) {
            try {
                info.put("versionName", "1.0.0");
                info.put("versionCode", 1);
                info.put("packageName", activity.getPackageName());
                info.put("canRequestPackageInstalls", canRequestPackageInstalls());
            } catch (JSONException ignored) {
                // ignore
            }
        }
        return info.toString();
    }

    @JavascriptInterface
    public void startUpdate(String apkUrl, String versionName, String expectedSha256) {
        if (apkUrl == null || !apkUrl.startsWith(ALLOWED_URL_PREFIX)) {
            emitError("不支持的更新下载地址");
            return;
        }
        if (!downloading.compareAndSet(false, true)) {
            emitError("已有更新正在下载中");
            return;
        }

        cancelled.set(false);
        pendingInstallFile = null;

        final String safeVersion = sanitizeVersion(versionName);
        final String normalizedSha = expectedSha256 == null
            ? ""
            : expectedSha256.trim().toLowerCase(Locale.ROOT);

        executor.execute(() -> {
            File updatesDir = new File(activity.getCacheDir(), "updates");
            if (!updatesDir.exists() && !updatesDir.mkdirs()) {
                downloading.set(false);
                emitError("无法创建本地缓存目录");
                return;
            }

            File partFile = new File(updatesDir, "piaogen-" + safeVersion + ".apk.part");
            File targetFile = new File(updatesDir, "piaogen-" + safeVersion + ".apk");

            HttpURLConnection conn = null;
            try {
                emitProgress(0, 0L, -1L);
                conn = openConnectionWithRedirects(apkUrl);
                int status = conn.getResponseCode();
                if (status < 200 || status >= 300) {
                    throw new IOException("下载服务器返回状态码 " + status);
                }

                long totalBytes = conn.getContentLengthLong();
                MessageDigest digest = !normalizedSha.isEmpty()
                    ? MessageDigest.getInstance("SHA-256")
                    : null;

                if (partFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    partFile.delete();
                }

                long downloaded = 0L;
                long lastEmit = 0L;
                byte[] buffer = new byte[16 * 1024];

                try (
                    InputStream in = new BufferedInputStream(conn.getInputStream());
                    FileOutputStream out = new FileOutputStream(partFile)
                ) {
                    int read;
                    while ((read = in.read(buffer)) != -1) {
                        if (cancelled.get()) {
                            throw new CancelledException();
                        }
                        out.write(buffer, 0, read);
                        if (digest != null) {
                            digest.update(buffer, 0, read);
                        }
                        downloaded += read;

                        long now = System.currentTimeMillis();
                        if (now - lastEmit >= PROGRESS_EMIT_INTERVAL_MS) {
                            lastEmit = now;
                            int pct = totalBytes > 0
                                ? (int) Math.min(99L, (downloaded * 100L) / totalBytes)
                                : -1;
                            emitProgress(pct, downloaded, totalBytes);
                        }
                    }
                    out.flush();
                }

                if (cancelled.get()) {
                    throw new CancelledException();
                }

                if (digest != null) {
                    emitState("verifying");
                    String actualSha = bytesToHex(digest.digest());
                    if (!actualSha.equals(normalizedSha)) {
                        throw new IOException("安装包 SHA-256 校验失败，请重试");
                    }
                }

                cleanupOldApks(updatesDir, partFile.getName());
                if (targetFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    targetFile.delete();
                }
                if (!partFile.renameTo(targetFile)) {
                    throw new IOException("保存安装包文件失败");
                }

                emitProgress(100, downloaded, totalBytes > 0 ? totalBytes : downloaded);
                pendingInstallFile = targetFile;
                downloading.set(false);
                triggerInstall(targetFile);
            } catch (CancelledException e) {
                if (partFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    partFile.delete();
                }
                downloading.set(false);
                emitState("cancelled");
            } catch (Exception e) {
                if (partFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    partFile.delete();
                }
                downloading.set(false);
                String msg = e.getMessage();
                emitError(msg != null && !msg.isEmpty() ? msg : "下载安装包失败");
            } finally {
                if (conn != null) {
                    conn.disconnect();
                }
            }
        });
    }

    @JavascriptInterface
    public void cancelUpdate() {
        cancelled.set(true);
    }

    @JavascriptInterface
    public void openInstallPermissionSettings() {
        activity.runOnUiThread(() -> {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                Intent intent = new Intent(
                    Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + activity.getPackageName())
                );
                unknownSourcesLauncher.launch(intent);
            }
        });
    }

    @JavascriptInterface
    public void retryInstall() {
        File file = pendingInstallFile;
        if (file == null || !file.exists()) {
            emitError("未找到已下载的安装包，请重新下载");
            return;
        }
        triggerInstall(file);
    }

    public void onUnknownSourcesResult() {
        File file = pendingInstallFile;
        if (file == null || !file.exists()) {
            return;
        }
        if (canRequestPackageInstalls()) {
            triggerInstall(file);
        } else {
            emitState("permission_required");
        }
    }

    public void shutdown() {
        cancelled.set(true);
        executor.shutdownNow();
    }

    private void triggerInstall(File apkFile) {
        activity.runOnUiThread(() -> {
            if (!canRequestPackageInstalls()) {
                emitState("permission_required");
                openInstallPermissionSettings();
                return;
            }
            try {
                Uri apkUri = FileProvider.getUriForFile(
                    activity,
                    activity.getPackageName() + ".fileprovider",
                    apkFile
                );
                Intent intent = new Intent(Intent.ACTION_VIEW);
                intent.setDataAndType(apkUri, "application/vnd.android.package-archive");
                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                emitState("installing");
                activity.startActivity(intent);
            } catch (Exception e) {
                emitError("拉起系统安装器失败：" + e.getMessage());
            }
        });
    }

    private boolean canRequestPackageInstalls() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            return activity.getPackageManager().canRequestPackageInstalls();
        }
        return true;
    }

    private HttpURLConnection openConnectionWithRedirects(String initialUrl) throws IOException {
        String currentUrl = initialUrl;
        for (int hop = 0; hop <= MAX_REDIRECTS; hop++) {
            URL url = new URL(currentUrl);
            if (!"https".equalsIgnoreCase(url.getProtocol())) {
                throw new IOException("仅允许 HTTPS 下载链接");
            }
            HttpURLConnection conn = (HttpURLConnection) url.openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(CONNECT_TIMEOUT_MS);
            conn.setReadTimeout(READ_TIMEOUT_MS);
            conn.setRequestProperty("User-Agent", "PiaogenApp-Updater");

            int code = conn.getResponseCode();
            if (
                code == HttpURLConnection.HTTP_MOVED_PERM ||
                code == HttpURLConnection.HTTP_MOVED_TEMP ||
                code == HttpURLConnection.HTTP_SEE_OTHER ||
                code == 307 ||
                code == 308
            ) {
                String location = conn.getHeaderField("Location");
                conn.disconnect();
                if (location == null || location.isEmpty()) {
                    throw new IOException("下载重定向地址为空");
                }
                currentUrl = new URL(url, location).toString();
                continue;
            }
            return conn;
        }
        throw new IOException("下载重定向次数过多");
    }

    private void cleanupOldApks(File updatesDir, String keepName) {
        File[] files = updatesDir.listFiles();
        if (files == null) {
            return;
        }
        for (File f : files) {
            if (!f.getName().equals(keepName) && f.getName().endsWith(".apk")) {
                //noinspection ResultOfMethodCallIgnored
                f.delete();
            }
        }
    }

    private String sanitizeVersion(String versionName) {
        if (versionName == null || versionName.trim().isEmpty()) {
            return "latest";
        }
        return versionName.replaceAll("[^0-9A-Za-z._-]", "_");
    }

    private String bytesToHex(byte[] bytes) {
        StringBuilder sb = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) {
            sb.append(String.format(Locale.ROOT, "%02x", b));
        }
        return sb.toString();
    }

    private void emitProgress(int progress, long downloadedBytes, long totalBytes) {
        JSONObject payload = new JSONObject();
        try {
            payload.put("state", "downloading");
            payload.put("progress", progress);
            payload.put("downloadedBytes", downloadedBytes);
            payload.put("totalBytes", totalBytes);
        } catch (JSONException ignored) {
            return;
        }
        emitPayload(payload);
    }

    private void emitState(String state) {
        JSONObject payload = new JSONObject();
        try {
            payload.put("state", state);
        } catch (JSONException ignored) {
            return;
        }
        emitPayload(payload);
    }

    private void emitError(String message) {
        JSONObject payload = new JSONObject();
        try {
            payload.put("state", "error");
            payload.put("message", message);
        } catch (JSONException ignored) {
            return;
        }
        emitPayload(payload);
    }

    private void emitPayload(JSONObject payload) {
        final String js =
            "(function(){try{if(typeof window.__piaogenOnUpdateEvent==='function'){window.__piaogenOnUpdateEvent("
                + payload.toString()
                + ");}}catch(e){}})()";
        activity.runOnUiThread(() -> {
            if (!activity.isFinishing() && !activity.isDestroyed() && webView != null) {
                webView.evaluateJavascript(js, null);
            }
        });
    }

    private static final class CancelledException extends Exception {
    }
}

package fun.betterbyte.piaogen;

import android.app.DownloadManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.Environment;
import android.webkit.CookieManager;
import android.webkit.URLUtil;
import android.webkit.WebView;
import android.widget.Toast;

import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private static final long DOUBLE_BACK_EXIT_INTERVAL_MS = 2000L;
    private long lastBackPressedAt = 0L;
    private Toast exitToast;
    private AppUpdater appUpdater;
    private ActivityResultLauncher<Intent> unknownSourcesLauncher;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        unknownSourcesLauncher = registerForActivityResult(
            new ActivityResultContracts.StartActivityForResult(),
            result -> {
                if (appUpdater != null) {
                    appUpdater.onUnknownSourcesResult();
                }
            }
        );

        super.onCreate(savedInstanceState);

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView webView = getBridge() != null ? getBridge().getWebView() : null;
                if (webView == null) {
                    handleRootBackExit();
                    return;
                }
                webView.evaluateJavascript(
                    "(function(){try{return typeof window.__piaogenHandleBack==='function'?Boolean(window.__piaogenHandleBack()):false;}catch(e){return false;}})()",
                    result -> {
                        if ("true".equals(result)) {
                            return;
                        }
                        if (webView.canGoBack()) {
                            webView.goBack();
                            return;
                        }
                        handleRootBackExit();
                    }
                );
            }
        });

        WindowInsetsControllerCompat insetsController = WindowCompat.getInsetsController(
            getWindow(),
            getWindow().getDecorView()
        );
        if (insetsController != null) {
            insetsController.setAppearanceLightStatusBars(true);
            insetsController.setAppearanceLightNavigationBars(true);
        }

        if (getBridge() != null && getBridge().getWebView() != null) {
            WebView webView = getBridge().getWebView();
            appUpdater = new AppUpdater(this, webView, unknownSourcesLauncher);
            webView.addJavascriptInterface(appUpdater, "PiaogenAndroid");
            String userAgent = webView.getSettings().getUserAgentString();
            webView.setDownloadListener((url, ua, contentDisposition, mimetype, contentLength) -> {
                if (url == null || (!url.startsWith("http://") && !url.startsWith("https://"))) {
                    Toast.makeText(this, "暂不支持此下载链接", Toast.LENGTH_SHORT).show();
                    return;
                }
                try {
                    DownloadManager.Request request = new DownloadManager.Request(Uri.parse(url));
                    String cookies = CookieManager.getInstance().getCookie(url);
                    if (cookies != null && !cookies.isEmpty()) {
                        request.addRequestHeader("Cookie", cookies);
                    }
                    request.addRequestHeader("User-Agent", ua != null && !ua.isEmpty() ? ua : userAgent);
                    request.setMimeType(mimetype);
                    String filename = URLUtil.guessFileName(url, contentDisposition, mimetype);
                    request.setTitle(filename);
                    request.setDescription("正在下载文件");
                    request.setNotificationVisibility(
                        DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED
                    );
                    request.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, filename);

                    DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
                    if (dm != null) {
                        dm.enqueue(request);
                        Toast.makeText(this, "已开始下载 " + filename, Toast.LENGTH_SHORT).show();
                    }
                } catch (Exception e) {
                    Toast.makeText(this, "下载启动失败", Toast.LENGTH_SHORT).show();
                }
            });
        }
    }

    private void handleRootBackExit() {
        long now = System.currentTimeMillis();
        if (now - lastBackPressedAt < DOUBLE_BACK_EXIT_INTERVAL_MS) {
            if (exitToast != null) {
                exitToast.cancel();
            }
            finish();
            return;
        }
        lastBackPressedAt = now;
        if (exitToast != null) {
            exitToast.cancel();
        }
        exitToast = Toast.makeText(this, "再滑一次退出票根", Toast.LENGTH_SHORT);
        exitToast.show();
    }

    @Override
    public void onPause() {
        CookieManager.getInstance().flush();
        super.onPause();
    }

    @Override
    public void onDestroy() {
        if (appUpdater != null) {
            appUpdater.shutdown();
            appUpdater = null;
        }
        if (exitToast != null) {
            exitToast.cancel();
            exitToast = null;
        }
        super.onDestroy();
    }
}

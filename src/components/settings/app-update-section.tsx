"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import {
  CheckCircle2,
  Download,
  ExternalLink,
  RefreshCw,
  ShieldAlert,
  Smartphone,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { EditorialSection } from "@/components/shared/editorial-section";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Spinner } from "@/components/ui/spinner";
import {
  formatApkSize,
  type AndroidLatestRelease,
} from "@/lib/app-version";

interface NativeAppInfo {
  versionName: string;
  versionCode: number;
  packageName: string;
  canRequestPackageInstalls: boolean;
}

interface NativeUpdateEvent {
  state:
    | "downloading"
    | "verifying"
    | "installing"
    | "permission_required"
    | "cancelled"
    | "error";
  progress?: number;
  downloadedBytes?: number;
  totalBytes?: number;
  message?: string;
}

interface PiaogenAndroidBridge {
  getAppInfo: () => string;
  startUpdate: (apkUrl: string, versionName: string, expectedSha256: string) => void;
  cancelUpdate: () => void;
  openInstallPermissionSettings: () => void;
  retryInstall: () => void;
}

declare global {
  interface Window {
    PiaogenAndroid?: PiaogenAndroidBridge;
    __piaogenOnUpdateEvent?: (event: NativeUpdateEvent) => void;
  }
}

interface AndroidClientSnapshot {
  isAndroidApp: boolean;
  hasNativeUpdater: boolean;
  appInfo: NativeAppInfo | null;
}

const SERVER_SNAPSHOT: AndroidClientSnapshot = {
  isAndroidApp: false,
  hasNativeUpdater: false,
  appInfo: null,
};

let cachedClientSnapshot: AndroidClientSnapshot | null = null;

function subscribeNoop(): () => void {
  return () => {};
}

function getClientSnapshot(): AndroidClientSnapshot {
  if (cachedClientSnapshot) return cachedClientSnapshot;
  if (typeof window === "undefined") return SERVER_SNAPSHOT;

  const bridge = window.PiaogenAndroid;
  const isAndroidUa = navigator.userAgent.includes("PiaogenApp");

  let appInfo: NativeAppInfo | null = null;
  if (bridge && typeof bridge.getAppInfo === "function") {
    try {
      appInfo = JSON.parse(bridge.getAppInfo()) as NativeAppInfo;
    } catch {
      appInfo = null;
    }
  }

  cachedClientSnapshot = {
    isAndroidApp: Boolean(bridge) || isAndroidUa,
    hasNativeUpdater: Boolean(bridge && typeof bridge.startUpdate === "function"),
    appInfo,
  };
  return cachedClientSnapshot;
}

export function useIsAndroidApp(): boolean {
  return useSyncExternalStore(
    subscribeNoop,
    () => getClientSnapshot().isAndroidApp,
    () => false
  );
}

function formatPublishedAt(iso: string | null): string {
  if (!iso) return "";
  return iso.slice(0, 16).replace("T", " ");
}

export function AppUpdateSection() {
  const client = useSyncExternalStore(
    subscribeNoop,
    getClientSnapshot,
    () => SERVER_SNAPSHOT
  );

  const [checking, setChecking] = useState(false);
  const [release, setRelease] = useState<AndroidLatestRelease | null>(null);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [updateEvent, setUpdateEvent] = useState<NativeUpdateEvent | null>(null);

  useEffect(() => {
    if (!client.hasNativeUpdater) return;
    const handler = (event: NativeUpdateEvent) => {
      setUpdateEvent(event);
      if (event.state === "error" && event.message) {
        toast.error(event.message);
      } else if (event.state === "cancelled") {
        toast.message("已取消下载");
      } else if (event.state === "permission_required") {
        toast.message("请先允许「票根」安装应用，授权后将自动继续");
      }
    };
    window.__piaogenOnUpdateEvent = handler;
    return () => {
      if (window.__piaogenOnUpdateEvent === handler) {
        delete window.__piaogenOnUpdateEvent;
      }
    };
  }, [client.hasNativeUpdater]);

  if (!client.isAndroidApp) {
    return null;
  }

  const currentVersionCode = client.appInfo?.versionCode ?? 0;
  const currentVersionName = client.appInfo?.versionName ?? null;
  const hasUpdate = Boolean(
    release &&
      release.apk &&
      (!client.hasNativeUpdater || release.versionCode > currentVersionCode)
  );
  const isUpToDate = Boolean(
    release &&
      client.hasNativeUpdater &&
      release.versionCode <= currentVersionCode
  );
  const isDownloading =
    updateEvent?.state === "downloading" || updateEvent?.state === "verifying";

  async function handleCheckUpdate() {
    setChecking(true);
    setCheckError(null);
    try {
      const res = await fetch("/api/app/update", { cache: "no-store" });
      const data = (await res.json()) as AndroidLatestRelease & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "检查更新失败");
      }
      setRelease(data);
      setUpdateEvent(null);

      if (client.hasNativeUpdater && data.versionCode <= currentVersionCode) {
        toast.success("当前已是最新版本");
      } else if (!data.apk) {
        toast.message(`最新版本 ${data.tagName} 暂无 APK 附件`);
      } else {
        toast.success(`发现新版本 ${data.tagName}`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "检查更新失败";
      setCheckError(msg);
      toast.error(msg);
    } finally {
      setChecking(false);
    }
  }

  function handleStartDownload() {
    if (!release?.apk) return;
    if (client.hasNativeUpdater && window.PiaogenAndroid) {
      setUpdateEvent({ state: "downloading", progress: 0 });
      window.PiaogenAndroid.startUpdate(
        release.apk.url,
        release.versionName,
        release.apk.sha256 ?? ""
      );
      return;
    }
    // Fallback for legacy APK without native updater bridge: triggers DownloadManager.
    window.location.href = release.apk.url;
  }

  function handleCancelDownload() {
    window.PiaogenAndroid?.cancelUpdate();
  }

  function handleRetryInstall() {
    window.PiaogenAndroid?.retryInstall();
  }

  const progressPct =
    typeof updateEvent?.progress === "number" && updateEvent.progress >= 0
      ? updateEvent.progress
      : null;

  return (
    <EditorialSection
      id="app-update-section"
      title="客户端更新"
      action={
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={checking || isDownloading}
          onClick={() => void handleCheckUpdate()}
          className="h-9 rounded-full px-4"
        >
          {checking ? (
            <Spinner className="size-3.5" />
          ) : (
            <RefreshCw className="size-3.5" />
          )}
          检查更新
        </Button>
      }
    >
      <Card className="border-border/80 bg-card shadow-none">
        <CardContent className="space-y-4 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Smartphone className="size-4 text-muted-foreground" />
              <span className="text-sm font-medium text-foreground">
                Android 客户端
              </span>
              {currentVersionName ? (
                <Badge variant="secondary" className="font-mono text-xs">
                  v{currentVersionName}
                </Badge>
              ) : (
                <Badge variant="outline" className="text-xs text-muted-foreground">
                  旧版外壳
                </Badge>
              )}
            </div>

            {isUpToDate && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-[#5E7350]">
                <CheckCircle2 className="size-3.5" />
                已是最新版本
              </span>
            )}
          </div>

          {checkError && (
            <p className="text-xs text-destructive">{checkError}</p>
          )}

          {hasUpdate && release && release.apk && (
            <div className="space-y-3 rounded-xl border border-border/80 bg-background/60 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Badge className="bg-primary text-primary-foreground font-mono text-xs">
                    {release.tagName}
                  </Badge>
                  {release.apk.size > 0 && (
                    <span className="font-mono text-xs text-muted-foreground">
                      {formatApkSize(release.apk.size)}
                    </span>
                  )}
                </div>
                {release.publishedAt && (
                  <span className="font-mono text-xs text-muted-foreground">
                    {formatPublishedAt(release.publishedAt)}
                  </span>
                )}
              </div>

              {isDownloading && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>
                      {updateEvent?.state === "verifying"
                        ? "正在校验安装包完整性…"
                        : progressPct !== null
                          ? `正在下载安装包 (${progressPct}%)`
                          : "正在下载安装包…"}
                    </span>
                    {updateEvent?.downloadedBytes && updateEvent?.totalBytes && updateEvent.totalBytes > 0 ? (
                      <span className="font-mono">
                        {formatApkSize(updateEvent.downloadedBytes)} /{" "}
                        {formatApkSize(updateEvent.totalBytes)}
                      </span>
                    ) : null}
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary transition-[width] duration-150"
                      style={{
                        width: `${updateEvent?.state === "verifying" ? 100 : (progressPct ?? 15)}%`,
                      }}
                    />
                  </div>
                </div>
              )}

              {updateEvent?.state === "permission_required" && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-800 dark:text-amber-300">
                  <ShieldAlert className="mt-0.5 size-3.5 shrink-0" />
                  <span>
                    需要开启「允许安装未知来源应用」权限后才能调起系统安装器。
                  </span>
                </div>
              )}

              {updateEvent?.state === "error" && updateEvent.message && (
                <p className="text-xs text-destructive">{updateEvent.message}</p>
              )}

              <div className="flex flex-wrap items-center gap-2">
                {isDownloading ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleCancelDownload}
                    className="h-9 rounded-full px-4"
                  >
                    <X className="size-3.5" />
                    取消下载
                  </Button>
                ) : updateEvent?.state === "permission_required" ? (
                  <>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => window.PiaogenAndroid?.openInstallPermissionSettings()}
                      className="h-9 rounded-full px-4"
                    >
                      前往授权
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleRetryInstall}
                      className="h-9 rounded-full px-4"
                    >
                      已授权，继续安装
                    </Button>
                  </>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleStartDownload}
                    className="h-9 rounded-full px-4"
                  >
                    <Download className="size-3.5" />
                    {client.hasNativeUpdater ? "下载并安装" : "下载最新 APK"}
                  </Button>
                )}

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  asChild
                  className="h-9 rounded-full px-3 text-xs text-muted-foreground"
                >
                  <a
                    href={release.releaseUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    CNB 发布页
                    <ExternalLink className="size-3" />
                  </a>
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </EditorialSection>
  );
}

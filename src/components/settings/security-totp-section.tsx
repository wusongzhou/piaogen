"use client";

import { useCallback, useEffect, useState } from "react";
import { REGEXP_ONLY_DIGITS } from "input-otp";
import { AlertTriangle, Copy, KeyRound, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { EditorialSection } from "@/components/shared/editorial-section";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "@/components/ui/input-otp";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { useCopyFeedback } from "@/lib/use-copy-feedback";

interface TotpStatus {
  enabled: boolean;
  source: "env" | "db" | "none";
  remainingRecoveryCodes: number;
  enabledAt: string | null;
  authPasswordEnabled: boolean;
}

interface SecurityTotpSectionProps {
  refreshSignal?: number;
}

export function SecurityTotpSection({
  refreshSignal = 0,
}: SecurityTotpSectionProps) {
  const [totpStatus, setTotpStatus] = useState<TotpStatus | null>(null);
  const [totpSetup, setTotpSetup] = useState<{
    secret: string;
    qrDataUrl: string;
    otpauthUrl: string;
  } | null>(null);
  const [totpConfirmCode, setTotpConfirmCode] = useState("");
  const [totpActionMode, setTotpActionMode] = useState<
    "none" | "regenerate" | "disable"
  >("none");
  const [totpManageCode, setTotpManageCode] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [totpBusy, setTotpBusy] = useState(false);
  const { copiedKey, copy } = useCopyFeedback<string>();

  const loadTotpStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/2fa");
      if (!res.ok) return;
      const data = (await res.json()) as TotpStatus;
      setTotpStatus(data);
    } catch {
      // ignore transient network errors
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) {
        void loadTotpStatus();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [loadTotpStatus, refreshSignal]);

  async function handleCopyText(label: string, value: string) {
    const ok = await copy(label, value);
    if (ok) {
      toast.success("已复制到剪贴板");
    } else {
      toast.error("复制失败，请手动复制");
    }
  }

  async function handleStartTotpSetup() {
    setTotpBusy(true);
    setRecoveryCodes(null);
    try {
      const res = await fetch("/api/auth/2fa/setup", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "生成绑定二维码失败");
        return;
      }
      setTotpSetup({
        secret: data.secret,
        qrDataUrl: data.qrDataUrl,
        otpauthUrl: data.otpauthUrl,
      });
      setTotpConfirmCode("");
      toast.info("请使用手机验证器扫描二维码完成绑定");
    } catch {
      toast.error("请求失败，请检查服务端状态");
    } finally {
      setTotpBusy(false);
    }
  }

  async function handleConfirmEnableTotp(e: React.FormEvent) {
    e.preventDefault();
    setTotpBusy(true);
    try {
      const res = await fetch("/api/auth/2fa/enable", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: totpConfirmCode }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "验证失败");
        return;
      }
      setTotpSetup(null);
      setTotpConfirmCode("");
      setRecoveryCodes(data.recoveryCodes ?? []);
      toast.success("两步验证（TOTP）已开启，请妥善保存备用恢复码");
      await loadTotpStatus();
    } catch {
      toast.error("启用请求失败，请稍后重试");
    } finally {
      setTotpBusy(false);
    }
  }

  async function handleManageTotpAction(e: React.FormEvent) {
    e.preventDefault();
    if (totpActionMode === "none") return;
    setTotpBusy(true);
    try {
      const endpoint =
        totpActionMode === "regenerate"
          ? "/api/auth/2fa/recovery"
          : "/api/auth/2fa/disable";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: totpManageCode }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "操作失败");
        return;
      }
      if (totpActionMode === "regenerate") {
        setRecoveryCodes(data.recoveryCodes ?? []);
        toast.success("已重新生成 8 个一次性备用恢复码，旧恢复码已作废");
      } else {
        setRecoveryCodes(null);
        toast.success("已关闭两步验证");
      }
      setTotpActionMode("none");
      setTotpManageCode("");
      await loadTotpStatus();
    } catch {
      toast.error("请求失败，请稍后重试");
    } finally {
      setTotpBusy(false);
    }
  }

  return (
    <EditorialSection
      id="security-section"
      title="安全与两步验证（2FA）"
      responsiveHeader
    >
      <div className="space-y-6">
        {totpStatus && !totpStatus.authPasswordEnabled && (
          <Alert className="border-[#E3C9BA] bg-[#FAF1EB] text-[#3D2419]">
            <AlertTriangle className="size-4 text-brand-deep" />
            <AlertTitle className="font-medium">
              当前未设置访问密码（本地免密模式）
            </AlertTitle>
            <AlertDescription className="text-xs leading-relaxed text-[#5D3F30] sm:text-sm">
              <p>
                现在仍可提前扫码绑定两步验证器；待你在{" "}
                <code className="rounded bg-[#EFE1D8] px-1.5 py-0.5 font-mono text-[11px] text-[#3D2419]">
                  .env
                </code>{" "}
                中配置{" "}
                <code className="rounded bg-[#EFE1D8] px-1.5 py-0.5 font-mono text-[11px] text-[#3D2419]">
                  APP_ACCESS_PASSWORD
                </code>{" "}
                并重启后，登录时将自动触发“访问密码 + 6 位动态码”双因子校验。
              </p>
            </AlertDescription>
          </Alert>
        )}

        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <CardTitle className="flex items-center gap-2.5 font-serif text-lg font-medium">
                <span className="flex size-7 items-center justify-center rounded-full bg-brand-soft text-brand-deep">
                  <ShieldCheck className="size-3.5" />
                </span>
                TOTP 动态口令保护
              </CardTitle>
              {totpStatus?.enabled ? (
                <Badge className="border-[#D2DFCA] bg-sage-soft text-sage hover:bg-sage-soft">
                  {totpStatus.source === "env"
                    ? "已开启（环境变量托管）"
                    : "已开启 TOTP"}
                </Badge>
              ) : (
                <Badge variant="secondary">未开启</Badge>
              )}
            </div>
            {totpStatus?.enabled && (
              <CardDescription>
                {totpStatus.source === "env"
                  ? "当前通过服务器环境变量 APP_TOTP_SECRET 启用，不支持在网页端直接修改或关闭。"
                  : `启用时间：${totpStatus.enabledAt ?? "--"} · 剩余可用恢复码：${totpStatus.remainingRecoveryCodes} / 8`}
              </CardDescription>
            )}
          </CardHeader>

          <CardContent className="space-y-5">
            {recoveryCodes && recoveryCodes.length > 0 && (
              <div className="space-y-3 rounded-xl border border-[#E3C9BA] bg-[#FAF1EB] p-4 text-[#3D2419]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-medium">
                    <KeyRound className="size-4 text-brand-deep" />
                    请立即保存你的 8 个一次性备用恢复码
                  </div>
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    className="rounded-full border-[#D6B7A5] bg-card px-3"
                    onClick={() =>
                      void handleCopyText("recovery", recoveryCodes.join("\n"))
                    }
                  >
                    <Copy className="size-3" />
                    {copiedKey === "recovery" ? "已复制" : "复制全部恢复码"}
                  </Button>
                </div>
                <p className="text-xs text-[#5D3F30]">
                  每个恢复码仅可使用一次。当手机丢失或更换设备无法获取动态码时，可用恢复码登录（此处关闭后不再展示明文）。
                </p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {recoveryCodes.map((rc) => (
                    <code
                      key={rc}
                      className="rounded-lg border border-[#E6D5C8] bg-card px-2.5 py-1.5 text-center font-mono text-xs font-medium tracking-wider text-foreground"
                    >
                      {rc}
                    </code>
                  ))}
                </div>
                <div className="flex justify-end">
                  <Button
                    type="button"
                    size="xs"
                    variant="ghost"
                    className="rounded-full text-[#5D3F30]"
                    onClick={() => setRecoveryCodes(null)}
                  >
                    我已妥善保存，收起列表
                  </Button>
                </div>
              </div>
            )}

            {!totpStatus?.enabled && !totpSetup && (
              <Button
                type="button"
                onClick={() => void handleStartTotpSetup()}
                disabled={totpBusy}
                className="rounded-full px-5"
              >
                {totpBusy ? (
                  <>
                    <Spinner className="size-4" />
                    正在生成密钥...
                  </>
                ) : (
                  <>
                    <ShieldCheck className="size-4" />
                    开启两步验证
                  </>
                )}
              </Button>
            )}

            {!totpStatus?.enabled && totpSetup && (
              <div className="grid gap-6 rounded-xl border border-border bg-secondary/35 p-4 sm:grid-cols-[200px_1fr] sm:p-5">
                <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-background p-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={totpSetup.qrDataUrl}
                    alt="两步验证绑定二维码"
                    width={176}
                    height={176}
                    className="size-44 rounded-lg"
                  />
                </div>

                <form
                  onSubmit={handleConfirmEnableTotp}
                  className="flex flex-col justify-between space-y-4"
                >
                  <div className="space-y-3">
                    <div className="text-sm font-medium text-foreground">
                      第 1 步：使用手机验证器扫码绑定
                    </div>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      打开 iPhone「密码」App、Google Authenticator 或 Microsoft Authenticator 扫描左侧二维码；若无法扫码，可手动录入下方密钥：
                    </p>
                    <div className="flex items-center gap-2">
                      <code className="flex-1 truncate rounded-lg border border-border bg-card px-3 py-1.5 font-mono text-xs text-foreground">
                        {totpSetup.secret}
                      </code>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="shrink-0 rounded-full"
                        onClick={() =>
                          void handleCopyText("secret", totpSetup.secret)
                        }
                      >
                        <Copy className="size-3.5" />
                        {copiedKey === "secret" ? "已复制" : "复制"}
                      </Button>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <Label htmlFor="totp-confirm-code">
                      第 2 步：输入验证器显示的 6 位数字完成启用
                    </Label>
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      <InputOTP
                        id="totp-confirm-code"
                        maxLength={6}
                        inputMode="numeric"
                        pattern={REGEXP_ONLY_DIGITS}
                        value={totpConfirmCode}
                        onChange={setTotpConfirmCode}
                      >
                        <InputOTPGroup>
                          {Array.from({ length: 6 }).map((_, idx) => (
                            <InputOTPSlot key={idx} index={idx} />
                          ))}
                        </InputOTPGroup>
                      </InputOTP>
                      <Button
                        type="submit"
                        disabled={totpBusy || totpConfirmCode.length < 6}
                        className="rounded-full px-5"
                      >
                        {totpBusy ? (
                          <>
                            <Spinner className="size-4" />
                            验证中...
                          </>
                        ) : (
                          "验证并启用"
                        )}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        className="rounded-full"
                        onClick={() => {
                          setTotpSetup(null);
                          setTotpConfirmCode("");
                        }}
                      >
                        取消
                      </Button>
                    </div>
                  </div>
                </form>
              </div>
            )}

            {totpStatus?.enabled && totpStatus.source === "db" && (
              <div className="space-y-4">
                <div className="flex flex-wrap gap-2.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="rounded-full"
                    onClick={() => {
                      setTotpActionMode((m) =>
                        m === "regenerate" ? "none" : "regenerate"
                      );
                      setTotpManageCode("");
                    }}
                  >
                    <KeyRound className="size-3.5" />
                    重新生成恢复码
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="rounded-full text-destructive hover:bg-destructive/5 hover:text-destructive"
                    onClick={() => {
                      setTotpActionMode((m) =>
                        m === "disable" ? "none" : "disable"
                      );
                      setTotpManageCode("");
                    }}
                  >
                    关闭两步验证
                  </Button>
                </div>

                {totpActionMode !== "none" && (
                  <form
                    onSubmit={handleManageTotpAction}
                    className="space-y-3 rounded-xl border border-border bg-secondary/35 p-4"
                  >
                    <Label htmlFor="totp-manage-code" className="text-xs">
                      {totpActionMode === "regenerate"
                        ? "请输入当前验证器 6 位动态码以重新生成 8 个恢复码（旧恢复码将立即失效）"
                        : "请输入当前 6 位动态码或恢复码以确认关闭两步验证"}
                    </Label>
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      {totpActionMode === "regenerate" ? (
                        <InputOTP
                          id="totp-manage-code"
                          maxLength={6}
                          inputMode="numeric"
                          pattern={REGEXP_ONLY_DIGITS}
                          value={totpManageCode}
                          onChange={setTotpManageCode}
                        >
                          <InputOTPGroup>
                            {Array.from({ length: 6 }).map((_, idx) => (
                              <InputOTPSlot key={idx} index={idx} />
                            ))}
                          </InputOTPGroup>
                        </InputOTP>
                      ) : (
                        <Input
                          id="totp-manage-code"
                          type="text"
                          value={totpManageCode}
                          onChange={(e) => setTotpManageCode(e.target.value)}
                          placeholder="输入 6 位动态码或 XXXX-XXXX"
                          className="font-mono text-base sm:w-56 sm:text-sm"
                          required
                        />
                      )}
                      <Button
                        type="submit"
                        variant={
                          totpActionMode === "disable"
                            ? "destructive"
                            : "default"
                        }
                        disabled={
                          totpBusy ||
                          (totpActionMode === "regenerate"
                            ? totpManageCode.length < 6
                            : !totpManageCode.trim())
                        }
                        className="rounded-full px-5"
                      >
                        {totpBusy ? (
                          <>
                            <Spinner className="size-4" />
                            处理中...
                          </>
                        ) : totpActionMode === "regenerate" ? (
                          "确认重新生成"
                        ) : (
                          "确认关闭"
                        )}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        className="rounded-full"
                        onClick={() => {
                          setTotpActionMode("none");
                          setTotpManageCode("");
                        }}
                      >
                        取消
                      </Button>
                    </div>
                  </form>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </EditorialSection>
  );
}

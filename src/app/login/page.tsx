"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  ArrowLeft,
  KeyRound,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import { REGEXP_ONLY_DIGITS } from "input-otp";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "@/components/ui/input-otp";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { BeianLinks } from "@/components/beian-links";
import {
  CardPackShell,
  KeyCardFrame,
  type PackStage,
} from "@/components/card-pack";
import { startLoginCurtain } from "@/components/login-curtains";
import { EASE_EDITORIAL } from "@/components/motion-primitives";
import { useIsAppShell } from "@/lib/app-mode";

export default function LoginPage() {
  const router = useRouter();
  const isAppShell = useIsAppShell();
  const reduced = useReducedMotion() ?? false;
  const [packStage, setPackStage] = useState<PackStage>("sealed");
  const stage: PackStage = reduced && packStage === "sealed" ? "drawn" : packStage;
  const [step, setStep] = useState<"password" | "totp">("password");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [useRecovery, setUseRecovery] = useState(false);
  const [trustDevice, setTrustDevice] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const exiting = stage === "exiting";

  const navigateDashboard = useCallback(() => {
    router.replace("/");
  }, [router]);

  const enterDashboard = useCallback(() => {
    if (reduced) {
      navigateDashboard();
      return;
    }
    setPackStage("exiting");
    startLoginCurtain(navigateDashboard);
  }, [reduced, navigateDashboard]);

  const handleOpenPack = useCallback(() => {
    setPackStage((prev) => (prev === "sealed" ? "drawn" : prev));
  }, []);

  const handleReseal = useCallback(() => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    setError(null);
    setStep("password");
    setPackStage("sealed");
  }, []);

  useEffect(() => {
    if (stage !== "drawn") return;
    const timer = window.setTimeout(() => {
      document.getElementById("password")?.focus();
    }, 380);
    return () => window.clearTimeout(timer);
  }, [stage]);

  async function handlePasswordSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "登录失败");
        return;
      }
      if (data.require2fa) {
        setCode("");
        setUseRecovery(false);
        setStep("totp");
        return;
      }
      enterDashboard();
    } catch {
      setError("网络请求失败，请稍后重试");
    } finally {
      setLoading(false);
    }
  }

  async function handleTotpSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/verify-2fa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, trustDevice }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "两步验证失败");
        return;
      }
      enterDashboard();
    } catch {
      setError("网络请求失败，请稍后重试");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="relative flex min-h-[100dvh] flex-col items-center justify-between overflow-x-clip bg-background bg-[radial-gradient(circle_at_50%_0%,rgba(217,119,87,0.09),transparent_55%)] px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]">
      {!isAppShell && <div aria-hidden="true" className="hidden h-6 sm:block" />}
      <div className="flex w-full flex-1 flex-col items-center justify-center">
        <CardPackShell stage={stage} onOpen={handleOpenPack}>
        <KeyCardFrame
          drawn={stage === "drawn"}
          badge={step === "password" ? "KEY · 001" : "2FA · 001"}
        >
          <AnimatePresence mode="wait" initial={false}>
            {step === "password" ? (
              <motion.form
                key="step-password"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2, ease: EASE_EDITORIAL }}
                onSubmit={handlePasswordSubmit}
                className="space-y-3"
              >
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-3 top-3 size-4 text-[#9C6644]" />
                  <Input
                    id="password"
                    type="password"
                    autoComplete="current-password"
                    enterKeyHint="go"
                    aria-label="访问密钥"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="输入 Key..."
                    className="h-10 rounded-xl border-[#C99B6B]/45 bg-[#FAF7F0]/90 pl-9 font-mono text-base placeholder:font-sans placeholder:text-[#9A8B7A] focus-visible:border-[#D97757] focus-visible:ring-[#D97757]/25 sm:text-sm"
                    required
                  />
                </div>

                <AnimatePresence initial={false}>
                  {error && (
                    <motion.div
                      key={error}
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.2, ease: EASE_EDITORIAL }}
                    >
                      <Alert variant="destructive" className="py-2">
                        <AlertDescription className="text-xs">
                          {error}
                        </AlertDescription>
                      </Alert>
                    </motion.div>
                  )}
                </AnimatePresence>

                <Button
                  type="submit"
                  className="h-10 w-full rounded-full bg-[#141413] text-[#FAF9F5] shadow-sm hover:bg-[#2a2927]"
                  disabled={loading || exiting}
                >
                  {loading ? (
                    <>
                      <Spinner className="size-4" />
                      验证中...
                    </>
                  ) : (
                    "解锁"
                  )}
                </Button>
              </motion.form>
            ) : (
              <motion.form
                key="step-totp"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2, ease: EASE_EDITORIAL }}
                onSubmit={handleTotpSubmit}
                className="space-y-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label
                      htmlFor="totp-code"
                      className="text-xs text-[#5E5246]"
                    >
                      {!useRecovery && (
                        <ShieldCheck className="size-3.5 text-brand-deep" />
                      )}
                      {useRecovery ? "备用恢复码" : "6 位动态验证码"}
                    </Label>
                    <Button
                      type="button"
                      variant="link"
                      size="xs"
                      onClick={() => {
                        setUseRecovery((v) => !v);
                        setCode("");
                        setError(null);
                      }}
                      className="h-auto p-0 text-[11px] font-normal text-brand-deep"
                    >
                      {useRecovery ? "动态验证码" : "备用恢复码"}
                    </Button>
                  </div>
                  {useRecovery ? (
                    <div className="relative">
                      <KeyRound className="pointer-events-none absolute left-3 top-2.5 size-4 text-[#9C6644]" />
                      <Input
                        id="totp-code"
                        type="text"
                        inputMode="text"
                        enterKeyHint="go"
                        autoComplete="one-time-code"
                        value={code}
                        onChange={(e) =>
                          setCode(e.target.value.toUpperCase().slice(0, 12))
                        }
                        placeholder="XXXX-XXXX"
                        className="h-10 rounded-xl border-[#C99B6B]/45 bg-[#FAF7F0]/90 pl-9 font-mono text-base uppercase tracking-widest sm:text-sm"
                        required
                        autoFocus
                      />
                    </div>
                  ) : (
                    <InputOTP
                      id="totp-code"
                      maxLength={6}
                      inputMode="numeric"
                      pattern={REGEXP_ONLY_DIGITS}
                      autoComplete="one-time-code"
                      value={code}
                      onChange={setCode}
                      autoFocus
                      containerClassName="w-full"
                    >
                      <InputOTPGroup className="w-full">
                        {Array.from({ length: 6 }).map((_, idx) => (
                          <InputOTPSlot
                            key={idx}
                            index={idx}
                            className="h-10 flex-1 border-[#C99B6B]/45 bg-[#FAF7F0]/90 font-mono text-base"
                          />
                        ))}
                      </InputOTPGroup>
                    </InputOTP>
                  )}
                </div>

                <div className="flex items-center justify-between rounded-xl border border-[#C99B6B]/30 bg-[#F3ECE0]/75 px-3 py-2">
                  <Label
                    htmlFor="trust-device"
                    className="cursor-pointer text-xs text-[#3F372F]"
                  >
                    信任此设备 180 天
                  </Label>
                  <Switch
                    id="trust-device"
                    checked={trustDevice}
                    onCheckedChange={setTrustDevice}
                  />
                </div>

                <AnimatePresence initial={false}>
                  {error && (
                    <motion.div
                      key={error}
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.2, ease: EASE_EDITORIAL }}
                    >
                      <Alert variant="destructive" className="py-2">
                        <AlertDescription className="text-xs">
                          {error}
                        </AlertDescription>
                      </Alert>
                    </motion.div>
                  )}
                </AnimatePresence>

                <Button
                  type="submit"
                  className="h-10 w-full rounded-full bg-[#141413] text-[#FAF9F5] hover:bg-[#2a2927]"
                  disabled={loading || exiting || !code.trim()}
                >
                  {loading ? (
                    <>
                      <Spinner className="size-4" />
                      验证中...
                    </>
                  ) : (
                    "验证并解锁"
                  )}
                </Button>

                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={() => {
                    setStep("password");
                    setCode("");
                    setError(null);
                  }}
                  className="w-full rounded-full text-muted-foreground hover:text-foreground"
                >
                  <ArrowLeft className="size-3" />
                  返回
                </Button>
              </motion.form>
            )}
          </AnimatePresence>
        </KeyCardFrame>
      </CardPackShell>

      <div className="mt-4 flex h-8 items-center justify-center">
        <AnimatePresence>
          {stage === "drawn" && !reduced && (
            <motion.div
              key="reseal-btn"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25, delay: 0.35 }}
            >
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={handleReseal}
                className="rounded-full text-muted-foreground hover:bg-secondary/70 hover:text-foreground"
              >
                <RotateCcw className="size-3" />
                重新封包
              </Button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      </div>

      {!isAppShell && (
        <footer className="mt-6 hidden w-full pb-2 sm:block">
          <BeianLinks className="justify-center" />
        </footer>
      )}
    </main>
  );
}

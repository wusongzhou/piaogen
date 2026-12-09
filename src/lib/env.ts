import fs from "fs";
import os from "os";
import path from "path";
import { isAuthEnabled } from "@/lib/auth";
import { getImapEnvConfig, maskEmail } from "@/lib/mail/qq-imap";
import type { EnvReadiness } from "@/lib/types";

export function hasCodebuddyCliAuth(): boolean {
  try {
    return fs.existsSync(path.join(os.homedir(), ".codebuddy"));
  } catch {
    return false;
  }
}

export function ensureCodebuddyChinaEnv(): void {
  if (!process.env.CODEBUDDY_INTERNET_ENVIRONMENT?.trim()) {
    process.env.CODEBUDDY_INTERNET_ENVIRONMENT = "internal";
  }
}

export function hasCodebuddyAuth(): boolean {
  return Boolean((process.env.CODEBUDDY_API_KEY ?? "").trim()) || hasCodebuddyCliAuth();
}

export function getEnvReadiness(): EnvReadiness {
  const imap = getImapEnvConfig();
  return {
    qqEmailConfigured: Boolean(imap.user),
    qqEmailMasked: maskEmail(imap.user),
    qqAuthCodeConfigured: Boolean(imap.pass),
    codebuddyKeyConfigured: hasCodebuddyAuth(),
    accessPasswordEnabled: isAuthEnabled(),
  };
}

import crypto from "crypto";
import QRCode from "qrcode";
import { deleteRawSetting, getRawSetting, setRawSetting } from "@/lib/db";

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const RECOVERY_CHARSET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

const KEY_ENABLED = "_totp_enabled";
const KEY_SECRET_ENC = "_totp_secret_enc";
const KEY_PENDING_SECRET_ENC = "_totp_pending_secret_enc";
const KEY_RECOVERY_HASHES = "_totp_recovery_hashes";
const KEY_LAST_STEP = "_totp_last_step";
const KEY_ENABLED_AT = "_totp_enabled_at";

const TOTP_PERIOD = 30;
const TOTP_DIGITS = 6;
const TOTP_WINDOW = 1;

interface StoredRecoveryEntry {
  salt: string;
  hash: string;
}

export interface TotpStatus {
  enabled: boolean;
  source: "env" | "db" | "none";
  remainingRecoveryCodes: number;
  enabledAt: string | null;
}

export function base32Encode(buffer: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = "";
  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

export function base32Decode(input: string): Buffer {
  const clean = input.toUpperCase().replace(/[\s=-]+/g, "");
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const ch of clean) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) {
      throw new Error("无效的 Base32 密钥");
    }
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

export function generateTotpCode(secretBase32: string, step: number): string {
  const key = base32Decode(secretBase32);
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const hmac = crypto.createHmac("sha1", key).update(counter).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(binary % 10 ** TOTP_DIGITS).padStart(TOTP_DIGITS, "0");
}

function verifyTotpStep(
  secretBase32: string,
  candidateCode: string,
  lastUsedStep: number | null,
  nowMs = Date.now()
): { valid: boolean; matchedStep: number | null } {
  const clean = candidateCode.replace(/\s+/g, "");
  if (!/^\d{6}$/.test(clean)) {
    return { valid: false, matchedStep: null };
  }

  const currentStep = Math.floor(nowMs / 1000 / TOTP_PERIOD);
  const candidateBuf = Buffer.from(clean, "utf8");

  for (let delta = -TOTP_WINDOW; delta <= TOTP_WINDOW; delta++) {
    const step = currentStep + delta;
    if (lastUsedStep !== null && step <= lastUsedStep) {
      continue;
    }
    const expected = generateTotpCode(secretBase32, step);
    const expectedBuf = Buffer.from(expected, "utf8");
    if (
      expectedBuf.length === candidateBuf.length &&
      crypto.timingSafeEqual(expectedBuf, candidateBuf)
    ) {
      return { valid: true, matchedStep: step };
    }
  }
  return { valid: false, matchedStep: null };
}

function getEncryptionKey(): Buffer {
  const sessionSecret = (process.env.APP_SESSION_SECRET ?? "").trim();
  const material = sessionSecret || "piaogen-totp-secret-v1";
  return crypto.createHash("sha256").update(material).digest();
}

function encryptSecret(plain: string): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plain, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("hex")}.${tag.toString("hex")}.${encrypted.toString("hex")}`;
}

function decryptSecret(payload: string): string {
  const parts = payload.split(".");
  if (parts.length !== 3) {
    throw new Error("TOTP 密钥密文格式无效");
  }
  const [ivHex, tagHex, dataHex] = parts;
  const key = getEncryptionKey();
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(ivHex, "hex")
  );
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, "hex")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

function hashRecoveryCode(normalized: string, salt: string): string {
  return crypto
    .createHash("sha256")
    .update(`${salt}:${normalized}`)
    .digest("hex");
}

function generateRecoveryCodes(): {
  plainCodes: string[];
  entries: StoredRecoveryEntry[];
} {
  const plainCodes: string[] = [];
  const entries: StoredRecoveryEntry[] = [];

  for (let i = 0; i < 8; i++) {
    let raw = "";
    const bytes = crypto.randomBytes(8);
    for (let j = 0; j < 8; j++) {
      raw += RECOVERY_CHARSET[bytes[j] % RECOVERY_CHARSET.length];
    }
    const formatted = `${raw.slice(0, 4)}-${raw.slice(4)}`;
    const salt = crypto.randomBytes(12).toString("hex");
    plainCodes.push(formatted);
    entries.push({
      salt,
      hash: hashRecoveryCode(raw, salt),
    });
  }

  return { plainCodes, entries };
}

function loadRecoveryEntries(): StoredRecoveryEntry[] {
  const raw = getRawSetting(KEY_RECOVERY_HASHES);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as StoredRecoveryEntry[]) : [];
  } catch {
    return [];
  }
}

function getEnvTotpSecret(): string {
  return (process.env.APP_TOTP_SECRET ?? "").trim();
}

function getActiveSecretInfo(): {
  source: "env" | "db" | "none";
  secret: string | null;
} {
  const envSecret = getEnvTotpSecret();
  if (envSecret) {
    return { source: "env", secret: envSecret };
  }
  if (getRawSetting(KEY_ENABLED) === "true") {
    const enc = getRawSetting(KEY_SECRET_ENC);
    if (enc) {
      return { source: "db", secret: decryptSecret(enc) };
    }
  }
  return { source: "none", secret: null };
}

export function isTotpEnabled(): boolean {
  if (getEnvTotpSecret()) return true;
  return (
    getRawSetting(KEY_ENABLED) === "true" &&
    Boolean(getRawSetting(KEY_SECRET_ENC))
  );
}

export function getTotpStatus(): TotpStatus {
  if (getEnvTotpSecret()) {
    return {
      enabled: true,
      source: "env",
      remainingRecoveryCodes: 0,
      enabledAt: null,
    };
  }
  const enabled =
    getRawSetting(KEY_ENABLED) === "true" &&
    Boolean(getRawSetting(KEY_SECRET_ENC));
  return {
    enabled,
    source: enabled ? "db" : "none",
    remainingRecoveryCodes: enabled ? loadRecoveryEntries().length : 0,
    enabledAt: enabled ? getRawSetting(KEY_ENABLED_AT) : null,
  };
}

export async function beginTotpSetup(): Promise<{
  secret: string;
  qrDataUrl: string;
  otpauthUrl: string;
}> {
  const secret = base32Encode(crypto.randomBytes(20));
  setRawSetting(KEY_PENDING_SECRET_ENC, encryptSecret(secret));

  const label = encodeURIComponent("票根:主人");
  const issuer = encodeURIComponent("票根");
  const otpauthUrl = `otpauth://totp/${label}?secret=${secret}&issuer=${issuer}&algorithm=SHA1&digits=${TOTP_DIGITS}&period=${TOTP_PERIOD}`;

  const qrDataUrl = await QRCode.toDataURL(otpauthUrl, {
    width: 220,
    margin: 1,
    color: {
      dark: "#141413",
      light: "#FAF9F5",
    },
  });

  return { secret, qrDataUrl, otpauthUrl };
}

export function confirmEnableTotp(code: string): {
  ok: boolean;
  recoveryCodes?: string[];
  error?: string;
} {
  const pendingEnc = getRawSetting(KEY_PENDING_SECRET_ENC);
  if (!pendingEnc) {
    return { ok: false, error: "请先点击“开启两步验证”生成绑定二维码" };
  }

  let secret: string;
  try {
    secret = decryptSecret(pendingEnc);
  } catch {
    return { ok: false, error: "待绑定密钥已失效，请重新生成二维码" };
  }

  const check = verifyTotpStep(secret, code, null);
  if (!check.valid || check.matchedStep === null) {
    return { ok: false, error: "6 位动态码不正确或已过期，请核对手机时间后重试" };
  }

  const { plainCodes, entries } = generateRecoveryCodes();
  const enabledAt = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(new Date());

  setRawSetting(KEY_SECRET_ENC, encryptSecret(secret));
  setRawSetting(KEY_ENABLED, "true");
  setRawSetting(KEY_LAST_STEP, String(check.matchedStep));
  setRawSetting(KEY_RECOVERY_HASHES, JSON.stringify(entries));
  setRawSetting(KEY_ENABLED_AT, enabledAt);
  deleteRawSetting(KEY_PENDING_SECRET_ENC);

  return { ok: true, recoveryCodes: plainCodes };
}

function tryConsumeRecoveryCode(candidate: string): {
  matched: boolean;
  remaining: number;
} {
  const normalized = candidate.toUpperCase().replace(/[\s-]+/g, "");
  const entries = loadRecoveryEntries();
  if (!/^[A-Z0-9]{8}$/.test(normalized) || entries.length === 0) {
    return { matched: false, remaining: entries.length };
  }

  let matchedIdx = -1;
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const computed = Buffer.from(
      hashRecoveryCode(normalized, entry.salt),
      "hex"
    );
    const stored = Buffer.from(entry.hash, "hex");
    if (
      computed.length === stored.length &&
      crypto.timingSafeEqual(computed, stored)
    ) {
      matchedIdx = i;
      break;
    }
  }

  if (matchedIdx === -1) {
    return { matched: false, remaining: entries.length };
  }

  const next = entries.filter((_, idx) => idx !== matchedIdx);
  setRawSetting(KEY_RECOVERY_HASHES, JSON.stringify(next));
  return { matched: true, remaining: next.length };
}

export function verifyTotpOrRecovery(code: string): {
  valid: boolean;
  usedRecoveryCode: boolean;
  remainingRecoveryCodes: number;
} {
  const { source, secret } = getActiveSecretInfo();
  if (source === "none" || !secret) {
    return { valid: true, usedRecoveryCode: false, remainingRecoveryCodes: 0 };
  }

  const lastStepRaw = getRawSetting(KEY_LAST_STEP);
  const lastStep =
    lastStepRaw !== null && Number.isFinite(Number(lastStepRaw))
      ? Number(lastStepRaw)
      : null;

  const totpCheck = verifyTotpStep(secret, code, lastStep);
  if (totpCheck.valid && totpCheck.matchedStep !== null) {
    setRawSetting(KEY_LAST_STEP, String(totpCheck.matchedStep));
    return {
      valid: true,
      usedRecoveryCode: false,
      remainingRecoveryCodes:
        source === "db" ? loadRecoveryEntries().length : 0,
    };
  }

  if (source === "db") {
    const rec = tryConsumeRecoveryCode(code);
    if (rec.matched) {
      return {
        valid: true,
        usedRecoveryCode: true,
        remainingRecoveryCodes: rec.remaining,
      };
    }
  }

  return {
    valid: false,
    usedRecoveryCode: false,
    remainingRecoveryCodes:
      source === "db" ? loadRecoveryEntries().length : 0,
  };
}

export function regenerateRecoveryCodes(code: string): {
  ok: boolean;
  recoveryCodes?: string[];
  error?: string;
} {
  const { source, secret } = getActiveSecretInfo();
  if (source !== "db" || !secret) {
    return { ok: false, error: "当前未开启可管理的网页两步验证" };
  }

  const lastStepRaw = getRawSetting(KEY_LAST_STEP);
  const lastStep =
    lastStepRaw !== null && Number.isFinite(Number(lastStepRaw))
      ? Number(lastStepRaw)
      : null;

  const check = verifyTotpStep(secret, code, lastStep);
  if (!check.valid || check.matchedStep === null) {
    return { ok: false, error: "6 位动态码不正确或已使用，请重试" };
  }

  setRawSetting(KEY_LAST_STEP, String(check.matchedStep));
  const { plainCodes, entries } = generateRecoveryCodes();
  setRawSetting(KEY_RECOVERY_HASHES, JSON.stringify(entries));
  return { ok: true, recoveryCodes: plainCodes };
}

export function disableTotp(code: string): {
  ok: boolean;
  error?: string;
} {
  const status = getTotpStatus();
  if (!status.enabled) {
    return { ok: false, error: "两步验证尚未开启" };
  }
  if (status.source === "env") {
    return {
      ok: false,
      error: "当前由环境变量 APP_TOTP_SECRET 托管，如需关闭请修改服务器 .env 配置",
    };
  }

  const check = verifyTotpOrRecovery(code);
  if (!check.valid) {
    return { ok: false, error: "验证码或恢复码无效，无法关闭两步验证" };
  }

  deleteRawSetting(KEY_ENABLED);
  deleteRawSetting(KEY_SECRET_ENC);
  deleteRawSetting(KEY_PENDING_SECRET_ENC);
  deleteRawSetting(KEY_RECOVERY_HASHES);
  deleteRawSetting(KEY_LAST_STEP);
  deleteRawSetting(KEY_ENABLED_AT);

  return { ok: true };
}

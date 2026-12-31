export interface AndroidReleaseApk {
  name: string;
  url: string;
  size: number;
  sha256: string | null;
}

export interface AndroidLatestRelease {
  tagName: string;
  versionName: string;
  versionCode: number;
  releaseName: string;
  notes: string;
  publishedAt: string | null;
  releaseUrl: string;
  apk: AndroidReleaseApk | null;
}

/**
 * Converts a semver-like tag (e.g. "v1.0.21" or "1.2.3") to a monotonically
 * increasing Android versionCode matching `.cnb.yml`:
 * major * 10000 + minor * 100 + patch.
 */
export function parseVersionCode(tagOrVersion: string): number {
  const cleaned = tagOrVersion.trim().replace(/^v/i, "");
  const match = cleaned.match(/^(\d+)(?:\.(\d+))?(?:\.(\d+))?/);
  if (!match) return 0;
  const major = Number.parseInt(match[1] ?? "0", 10) || 0;
  const minor = Number.parseInt(match[2] ?? "0", 10) || 0;
  const patch = Number.parseInt(match[3] ?? "0", 10) || 0;
  return major * 10000 + minor * 100 + patch;
}

export function normalizeVersionName(tagOrVersion: string): string {
  return tagOrVersion.trim().replace(/^v/i, "");
}

export function formatApkSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "";
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(0)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

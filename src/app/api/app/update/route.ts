import { NextResponse } from "next/server";
import {
  normalizeVersionName,
  parseVersionCode,
  type AndroidLatestRelease,
} from "@/lib/app-version";
import { formatChinaIso } from "@/lib/time";

export const dynamic = "force-dynamic";

const DEFAULT_CNB_REPO = "betterbyte.fun/piaogen";

interface CnbReleaseAsset {
  name?: string;
  path?: string;
  size?: number;
  hash_algo?: string;
  hash_value?: string;
  browser_download_url?: string;
  brower_download_url?: string;
}

interface CnbReleaseResponse {
  tag_name?: string;
  name?: string;
  body?: string;
  published_at?: string;
  created_at?: string;
  assets?: CnbReleaseAsset[];
}

export async function GET() {
  const repo = (process.env.PIAOGEN_CNB_REPO?.trim() || DEFAULT_CNB_REPO).replace(
    /^\/+|\/+$/g,
    ""
  );
  const latestUrl = `https://cnb.cool/${repo}/-/releases/latest`;

  try {
    const res = await fetch(latestUrl, {
      headers: {
        Accept: "application/json",
        "User-Agent": "PiaogenServer",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });

    if (!res.ok) {
      return NextResponse.json(
        { error: `查询 CNB Release 失败（HTTP ${res.status}）` },
        { status: 502 }
      );
    }

    const data = (await res.json()) as CnbReleaseResponse;
    const tagName = data.tag_name?.trim();
    if (!tagName) {
      return NextResponse.json(
        { error: "未找到有效的 Release 版本信息" },
        { status: 502 }
      );
    }

    const apkAsset = (data.assets ?? []).find((asset) =>
      asset.name?.toLowerCase().endsWith(".apk")
    );

    const rawDownloadUrl =
      apkAsset?.browser_download_url ||
      apkAsset?.brower_download_url ||
      (apkAsset?.path ? `https://cnb.cool${apkAsset.path}` : "");

    const sha256 =
      apkAsset?.hash_algo?.toLowerCase() === "sha256" && apkAsset.hash_value
        ? apkAsset.hash_value.trim()
        : null;

    const publishedRaw = data.published_at || data.created_at || null;
    const publishedAt = publishedRaw ? formatChinaIso(publishedRaw) || null : null;

    const release: AndroidLatestRelease = {
      tagName,
      versionName: normalizeVersionName(tagName),
      versionCode: parseVersionCode(tagName),
      releaseName: data.name?.trim() || `票根 ${tagName}`,
      notes: data.body?.trim() || "",
      publishedAt,
      releaseUrl: `https://cnb.cool/${repo}/-/releases/tag/${encodeURIComponent(tagName)}`,
      apk:
        apkAsset && rawDownloadUrl
          ? {
              name: apkAsset.name || `piaogen-${tagName}.apk`,
              url: rawDownloadUrl,
              size: typeof apkAsset.size === "number" ? apkAsset.size : 0,
              sha256,
            }
          : null,
    };

    return NextResponse.json(release);
  } catch (err) {
    const message =
      err instanceof Error && err.name === "TimeoutError"
        ? "连接 CNB 超时，请稍后再试"
        : "检查更新失败，请检查网络连接";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}

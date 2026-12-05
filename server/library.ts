import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import type { AppConfig } from "./config.ts";
import { driveConfigured } from "./config.ts";
import { readServiceAccount, refreshAccessToken, resetGoogleTokenCache, serviceAccountToken } from "./googleAuth.ts";

export type LibraryPoint = {
  id: string;
  theme: string;
  entryName: string;
  compiledUrl: string;
  point: string;
  disclaimer: string;
  source: "static" | "compiled";
};

export type LibraryLoad = {
  points: LibraryPoint[];
  drive: "live" | "cache" | "unconfigured" | "error";
  message: string;
};

const disclaimer = "参考框架，不是本产品标准。";

const knownFiles: Record<string, string> = {
  "1d1a5gIMB0DtPYdEZnh__GLEAeaRalxh1": "capablanca-fundamentals",
  "16UBnM5K8zWJcVqkLeGp4YtL6qy_xd4Bz": "kotov-think",
  "1b1YIOHkQ_sMmgucez8m74IRNBf-fhl02": "gobet-jansen",
};

export const staticPoints: LibraryPoint[] = [
  {
    id: "capablanca-fundamentals",
    theme: "经典书籍",
    entryName: "Capablanca《Chess Fundamentals》（公共领域全文）",
    compiledUrl: "https://docs.google.com/document/d/1d1a5gIMB0DtPYdEZnh__GLEAeaRalxh1/edit",
    point:
      "目录第一部分第一章是 First Principles: Endings, Middle-game and Openings，其中列有开局一般战略、控制中心。编译页写明更细的讲解以全文原料为准，本页不逐节改写。",
    disclaimer,
    source: "static",
  },
  {
    id: "kotov-think",
    theme: "经典书籍",
    entryName: "Kotov《Think Like a Grandmaster》（书目线索）",
    compiledUrl: "https://docs.google.com/document/d/16UBnM5K8zWJcVqkLeGp4YtL6qy_xd4Bz/edit",
    point:
      "Wikipedia 作者条目称该书讨论对局中应采用的思考方法，Kotov 建议先找出候选着法，再有条理地检查它们以建立分析树。全书未收录。",
    disclaimer,
    source: "static",
  },
  {
    id: "gobet-jansen",
    theme: "训练方法",
    entryName: "Gobet 与 Jansen《国际象棋训练的科学方法》",
    compiledUrl: "https://docs.google.com/document/d/1b1YIOHkQ_sMmgucez8m74IRNBf-fhl02/edit",
    point:
      "预印本面向约 1800 到约 2400 的棋手。作者列出的教学原则包括由简到繁、学习对象应被清楚识别。这是预印本主张的摘要，编译页写明不作为本产品的训练标准。",
    disclaimer,
    source: "static",
  },
];

type DriveFile = { id: string; name: string; mimeType: string; modifiedTime: string };
type CacheFile = DriveFile & { text: string };
type CacheBody = { folderId: string; files: CacheFile[] };

export async function loadLibraryPoints(
  config: AppConfig,
  fetchImpl: typeof fetch = fetch,
): Promise<LibraryLoad> {
  if (!driveConfigured(config)) {
    return {
      points: staticPoints,
      drive: "unconfigured",
      message: "编译页在线读取未配置，这次引用仓库里已核对的公开要点。",
    };
  }
  try {
    const token = await accessToken(config, fetchImpl);
    const remote = await listFolder(config.libraryFolderId, token, fetchImpl);
    const cached = readCache(config.libraryCacheDir, config.libraryFolderId);
    const files: CacheFile[] = [];
    let fromCache = cached !== null;
    for (const file of remote) {
      const hit = cached?.files.find((item) => item.id === file.id && item.modifiedTime === file.modifiedTime);
      if (hit) {
        files.push(hit);
        continue;
      }
      fromCache = false;
      const text = await downloadFile(file, token, fetchImpl);
      files.push({ ...file, text });
    }
    if (!fromCache) writeCache(config.libraryCacheDir, { folderId: config.libraryFolderId, files });
    return {
      points: mergePoints(files),
      drive: fromCache ? "cache" : "live",
      message: fromCache ? "编译页用的是 Mini 上的缓存副本，来源仍是该文件夹。" : "已只读读取编译页文件夹。",
    };
  } catch {
    return {
      points: staticPoints,
      drive: "error",
      message: "编译页这次没有读到。模型仍只用仓库里已核对的公开要点，没有改库。",
    };
  }
}

export function mergePoints(files: CacheFile[]): LibraryPoint[] {
  const points = [...staticPoints];
  for (const file of files) {
    if (knownFiles[file.id]) continue;
    const point = excerptCompiledPage(file.text);
    if (!point) continue;
    if (!/^[A-Za-z0-9_-]{8,80}$/.test(file.id)) continue;
    points.push({
      id: `compiled-${file.id}`,
      theme: "编译页",
      entryName: file.name.replace(/\.md$/i, ""),
      compiledUrl: `https://docs.google.com/document/d/${file.id}/edit`,
      point,
      disclaimer,
      source: "compiled",
    });
  }
  return points;
}

export function excerptCompiledPage(text: string): string | null {
  const cleaned = text.replace(/\r/g, "").trim();
  if (!cleaned || cleaned.length > 20_000) return null;
  const cap = 480;
  if (cleaned.length <= cap) return cleaned;
  const slice = cleaned.slice(0, cap);
  const end = Math.max(slice.lastIndexOf("。"), slice.lastIndexOf("\n"));
  return (end > 80 ? slice.slice(0, end + 1) : slice).trim();
}

async function accessToken(config: AppConfig, fetchImpl: typeof fetch): Promise<string> {
  if (config.googleServiceAccountFile) {
    return serviceAccountToken(readServiceAccount(config.googleServiceAccountFile), fetchImpl);
  }
  return refreshAccessToken({
    clientId: config.googleOAuthClientId,
    clientSecret: config.googleOAuthClientSecret,
    refreshToken: config.googleOAuthRefreshToken,
    fetchImpl,
  });
}

async function listFolder(folderId: string, token: string, fetchImpl: typeof fetch): Promise<DriveFile[]> {
  const query = `'${folderId}' in parents and trashed = false`;
  const url = new URL("https://www.googleapis.com/drive/v3/files");
  url.searchParams.set("q", query);
  url.searchParams.set("fields", "files(id,name,mimeType,modifiedTime)");
  url.searchParams.set("pageSize", "100");
  url.searchParams.set("supportsAllDrives", "true");
  url.searchParams.set("includeItemsFromAllDrives", "true");
  const response = await fetchImpl(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!response.ok) throw new Error("编译页文件夹没有列出来。");
  const json = (await response.json()) as { files?: DriveFile[] };
  return (json.files ?? []).filter((file) => file.id && file.name);
}

async function downloadFile(file: DriveFile, token: string, fetchImpl: typeof fetch): Promise<string> {
  const document = file.mimeType.includes("google-apps.document") || file.mimeType === "text/markdown";
  const url = document
    ? `https://www.googleapis.com/drive/v3/files/${file.id}/export?mimeType=text/plain`
    : `https://www.googleapis.com/drive/v3/files/${file.id}?alt=media`;
  const response = await fetchImpl(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!response.ok) throw new Error("编译页正文没有读到。");
  return await response.text();
}

function readCache(dir: string, folderId: string): CacheBody | null {
  if (!dir) return null;
  try {
    const json = JSON.parse(readFileSync(resolve(dir, "compiled-pages.json"), "utf8")) as CacheBody;
    if (json.folderId !== folderId || !Array.isArray(json.files)) return null;
    return json;
  } catch {
    return null;
  }
}

function writeCache(dir: string, body: CacheBody): void {
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  writeFileSync(resolve(dir, "compiled-pages.json"), JSON.stringify(body));
}

export function forgetGoogleAuthForTests(): void {
  resetGoogleTokenCache();
}

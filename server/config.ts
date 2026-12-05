import { readFileSync } from "node:fs";
import { resolve } from "node:path";

export type AppConfig = {
  hosts: string[];
  port: number;
  allowedOrigins: string[];
  sessionSecret: string;
  logtoEndpoint: string;
  logtoIssuer: string;
  logtoAppId: string;
  logtoAppSecret: string;
  modelBaseUrl: string;
  modelName: string;
  modelApiKey: string;
  libraryFolderId: string;
  googleServiceAccountFile: string;
  googleOAuthClientId: string;
  googleOAuthClientSecret: string;
  googleOAuthRefreshToken: string;
  libraryCacheDir: string;
  devSession: boolean;
  staticDir: string;
};

const publicHosts = new Set(["0.0.0.0", "::", "[::]", "*"]);

export function parseHosts(value: string | undefined): string[] {
  const hosts = (value ?? "127.0.0.1")
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
  if (hosts.length === 0) throw new Error("HOST 为空。只绑定 127.0.0.1 或 NetBird 地址。");
  for (const host of hosts) {
    if (publicHosts.has(host)) {
      throw new Error("不要监听 0.0.0.0。只绑定 127.0.0.1 或 NetBird 地址。");
    }
  }
  return hosts;
}

export function loadConfig(env: NodeJS.ProcessEnv, cwd = process.cwd()): AppConfig {
  const fileEnv = readEnvFile(env.PRECLASS_ENV_FILE, cwd);
  const read = (key: string, fallback = ""): string => {
    const fromEnv = env[key];
    if (typeof fromEnv === "string") return fromEnv;
    return fileEnv[key] ?? fallback;
  };
  const port = Number(read("PORT", "4371"));
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("PORT 不是可用端口。");
  }
  const hosts = parseHosts(read("HOST", "127.0.0.1"));
  const allowed = read("ALLOWED_ORIGINS", `http://127.0.0.1:${String(port)},http://100.121.149.22:${String(port)}`)
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
  return {
    hosts,
    port,
    allowedOrigins: allowed,
    sessionSecret: read("SESSION_SECRET"),
    logtoEndpoint: read("LOGTO_ENDPOINT", "https://auth.mindvector.cn").replace(/\/$/, ""),
    logtoIssuer: read("LOGTO_ISSUER", "https://auth.mindvector.cn/oidc").replace(/\/$/, ""),
    logtoAppId: read("LOGTO_APP_ID"),
    logtoAppSecret: read("LOGTO_APP_SECRET"),
    modelBaseUrl: read("MODELHUB_BASE_URL", "https://modelhub.wuhancloud.cn/v1").replace(/\/$/, ""),
    modelName: read("MODELHUB_MODEL", "gpt-6.2-sol"),
    modelApiKey: read("MODELHUB_API_KEY"),
    libraryFolderId: read("LIBRARY_FOLDER_ID", "1XBvV-It6w2FBlEEJOxORPSZkO78LV-ku"),
    googleServiceAccountFile: read("GOOGLE_SERVICE_ACCOUNT_FILE"),
    googleOAuthClientId: read("GOOGLE_OAUTH_CLIENT_ID"),
    googleOAuthClientSecret: read("GOOGLE_OAUTH_CLIENT_SECRET"),
    googleOAuthRefreshToken: read("GOOGLE_OAUTH_REFRESH_TOKEN"),
    libraryCacheDir: read("LIBRARY_CACHE_DIR"),
    devSession: read("PRECLASS_DEV_SESSION") === "1",
    staticDir: resolve(cwd, read("PRECLASS_STATIC_DIR", "dist")),
  };
}

export function logtoConfigured(config: AppConfig): boolean {
  return Boolean(config.logtoAppId && config.logtoAppSecret && config.logtoIssuer && config.sessionSecret);
}

export function modelConfigured(config: AppConfig): boolean {
  return Boolean(config.modelApiKey && config.modelBaseUrl && config.modelName);
}

export function driveConfigured(config: AppConfig): boolean {
  if (config.googleServiceAccountFile) return true;
  return Boolean(config.googleOAuthClientId && config.googleOAuthClientSecret && config.googleOAuthRefreshToken);
}

function readEnvFile(explicit: string | undefined, cwd: string): Record<string, string> {
  const path = explicit ? resolve(explicit) : resolve(cwd, ".env");
  let text = "";
  try {
    text = readFileSync(path, "utf8");
  } catch {
    return {};
  }
  return parseEnv(text);
}

export function parseEnv(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq < 1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
      (value.startsWith("'") && value.endsWith("'") && value.length >= 2)
    ) {
      value = value.slice(1, -1);
    }
    out[key] = value;
  }
  return out;
}

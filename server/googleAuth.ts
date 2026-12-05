import { createSign } from "node:crypto";
import { readFileSync } from "node:fs";

type ServiceAccount = {
  client_email: string;
  private_key: string;
  token_uri?: string;
};

type TokenCache = { token: string; exp: number };

const cached = new Map<string, TokenCache>();

export function resetGoogleTokenCache(): void {
  cached.clear();
}

export function readServiceAccount(file: string): ServiceAccount {
  const json = JSON.parse(readFileSync(file, "utf8")) as Partial<ServiceAccount>;
  if (typeof json.client_email !== "string" || typeof json.private_key !== "string") {
    throw new Error("编译页服务账号文件缺少邮箱或私钥。");
  }
  return { client_email: json.client_email, private_key: json.private_key, token_uri: json.token_uri };
}

export async function serviceAccountToken(
  account: ServiceAccount,
  fetchImpl: typeof fetch,
  now = Date.now(),
): Promise<string> {
  const key = `sa:${account.client_email}`;
  const hit = cached.get(key);
  if (hit && hit.exp > now + 60_000) return hit.token;
  const assertion = signServiceJwt(account, now);
  const endpoint = account.token_uri || "https://oauth2.googleapis.com/token";
  const body = new URLSearchParams({
    grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
    assertion,
  });
  const response = await fetchImpl(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!response.ok) throw new Error("编译页服务账号没有换成访问票。");
  const json = (await response.json()) as { access_token?: unknown; expires_in?: unknown };
  if (typeof json.access_token !== "string") throw new Error("编译页服务账号没有换成访问票。");
  const expiresIn = typeof json.expires_in === "number" ? json.expires_in : 3600;
  cached.set(key, { token: json.access_token, exp: now + expiresIn * 1000 });
  return json.access_token;
}

export function signServiceJwt(account: ServiceAccount, now = Date.now()): string {
  const header = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = base64url(
    JSON.stringify({
      iss: account.client_email,
      scope: "https://www.googleapis.com/auth/drive.readonly",
      aud: "https://oauth2.googleapis.com/token",
      iat: Math.floor(now / 1000),
      exp: Math.floor(now / 1000) + 3600,
    }),
  );
  const data = `${header}.${claim}`;
  const signer = createSign("RSA-SHA256");
  signer.update(data);
  signer.end();
  return `${data}.${signer.sign(account.private_key).toString("base64url")}`;
}

export async function refreshAccessToken(input: {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  fetchImpl: typeof fetch;
  now?: number;
}): Promise<string> {
  const now = input.now ?? Date.now();
  const key = `refresh:${input.clientId}`;
  const hit = cached.get(key);
  if (hit && hit.exp > now + 60_000) return hit.token;
  const body = new URLSearchParams({
    grant_type: "refresh_token",
    client_id: input.clientId,
    client_secret: input.clientSecret,
    refresh_token: input.refreshToken,
  });
  const response = await input.fetchImpl("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!response.ok) throw new Error("编译页刷新票没有换成访问票。");
  const json = (await response.json()) as { access_token?: unknown; expires_in?: unknown };
  if (typeof json.access_token !== "string") throw new Error("编译页刷新票没有换成访问票。");
  const expiresIn = typeof json.expires_in === "number" ? json.expires_in : 3600;
  cached.set(key, { token: json.access_token, exp: now + expiresIn * 1000 });
  return json.access_token;
}

function base64url(value: string): string {
  return Buffer.from(value, "utf8").toString("base64url");
}

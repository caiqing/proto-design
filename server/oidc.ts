import { createHash } from "node:crypto";

export type Discovery = {
  issuer: string;
  authorization_endpoint: string;
  token_endpoint: string;
  userinfo_endpoint: string;
  end_session_endpoint: string;
};

const discoveryCache = new Map<string, Discovery>();

export async function discoverIssuer(issuer: string, fetchImpl: typeof fetch): Promise<Discovery> {
  const cached = discoveryCache.get(issuer);
  if (cached) return cached;
  const url = `${issuer.replace(/\/$/, "")}/.well-known/openid-configuration`;
  let response: Response;
  try {
    response = await fetchImpl(url);
  } catch {
    throw new Error("连不上登录中心。");
  }
  if (!response.ok) throw new Error("登录中心暂时读不到。");
  const json = (await response.json()) as Partial<Discovery>;
  if (!json.authorization_endpoint || !json.token_endpoint || !json.userinfo_endpoint) {
    throw new Error("登录中心的配置不完整。");
  }
  if (json.issuer && json.issuer.replace(/\/$/, "") !== issuer.replace(/\/$/, "")) {
    throw new Error("登录中心的 issuer 和配置不一致。");
  }
  const discovery: Discovery = {
    issuer: json.issuer ?? issuer,
    authorization_endpoint: json.authorization_endpoint,
    token_endpoint: json.token_endpoint,
    userinfo_endpoint: json.userinfo_endpoint,
    end_session_endpoint: json.end_session_endpoint ?? "",
  };
  discoveryCache.set(issuer, discovery);
  return discovery;
}

export function clearDiscoveryCache(): void {
  discoveryCache.clear();
}

export function codeChallenge(verifier: string): string {
  return createHash("sha256").update(verifier).digest("base64url");
}

export function authorizeUrl(input: {
  authorizationEndpoint: string;
  clientId: string;
  redirectUri: string;
  state: string;
  verifier: string;
}): string {
  const url = new URL(input.authorizationEndpoint);
  url.searchParams.set("client_id", input.clientId);
  url.searchParams.set("redirect_uri", input.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid profile");
  url.searchParams.set("state", input.state);
  url.searchParams.set("code_challenge", codeChallenge(input.verifier));
  url.searchParams.set("code_challenge_method", "S256");
  return url.toString();
}

export async function exchangeCode(input: {
  tokenEndpoint: string;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  code: string;
  verifier: string;
  fetchImpl: typeof fetch;
}): Promise<{ accessToken: string; idToken: string }> {
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code: input.code,
    redirect_uri: input.redirectUri,
    client_id: input.clientId,
    client_secret: input.clientSecret,
    code_verifier: input.verifier,
  });
  let response: Response;
  try {
    response = await input.fetchImpl(input.tokenEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    });
  } catch {
    throw new Error("登录中心没有完成换票。");
  }
  if (!response.ok) throw new Error("登录中心拒绝了这次登录。");
  const json = (await response.json()) as { access_token?: unknown; id_token?: unknown };
  if (typeof json.access_token !== "string" || !json.access_token) throw new Error("登录中心没有返回访问票。");
  return { accessToken: json.access_token, idToken: typeof json.id_token === "string" ? json.id_token : "" };
}

export async function readUserInfo(
  userinfoEndpoint: string,
  accessToken: string,
  fetchImpl: typeof fetch,
): Promise<{ sub: string; name: string }> {
  let response: Response;
  try {
    response = await fetchImpl(userinfoEndpoint, { headers: { Authorization: `Bearer ${accessToken}` } });
  } catch {
    throw new Error("登录中心没有返回身份。");
  }
  if (!response.ok) throw new Error("登录中心没有返回身份。");
  const json = (await response.json()) as { sub?: unknown; name?: unknown; username?: unknown };
  if (typeof json.sub !== "string" || !json.sub) throw new Error("登录中心没有返回身份。");
  const name =
    typeof json.name === "string" && json.name.trim()
      ? json.name.trim().slice(0, 80)
      : typeof json.username === "string" && json.username.trim()
        ? json.username.trim().slice(0, 80)
        : "已登录教练";
  return { sub: json.sub, name };
}

export function endSessionUrl(input: {
  endpoint: string;
  clientId: string;
  postLogoutRedirectUri: string;
  idToken: string;
}): string {
  const url = new URL(input.endpoint);
  url.searchParams.set("client_id", input.clientId);
  url.searchParams.set("post_logout_redirect_uri", input.postLogoutRedirectUri);
  if (input.idToken && input.idToken.length < 1800) url.searchParams.set("id_token_hint", input.idToken);
  return url.toString();
}

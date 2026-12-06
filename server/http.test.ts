import { createServer } from "node:http";
import { afterEach, describe, expect, it } from "vitest";
import { loadConfig, type AppConfig } from "./config.ts";
import { clearDiscoveryCache } from "./oidc.ts";
import { createHandler } from "./http.ts";
import { injectAuthFlag } from "./pages.ts";

const open: Array<{ close: () => Promise<void> }> = [];

afterEach(async () => {
  clearDiscoveryCache();
  while (open.length > 0) {
    const item = open.pop();
    if (item) await item.close();
  }
});

describe("后端接口", () => {
  it("未配置登录时说明原因，走查会话可以进入，模型失败不冒充成功", async () => {
    const config = baseConfig({ devSession: true, sessionSecret: "test-secret" });
    const { base } = await listen(config);
    const session = await fetch(`${base}/api/session`);
    const anonymous = (await session.json()) as { authenticated: boolean; message: string; devSession: boolean };
    expect(anonymous.authenticated).toBe(false);
    expect(anonymous.devSession).toBe(true);
    expect(anonymous.message).toContain("LOGTO_APP_ID");

    const login = await fetch(`${base}/auth/login`);
    expect(await login.text()).toContain("须在 Mini 配置");

    const entered = await fetch(`${base}/api/dev-session`, { method: "POST", headers: { Origin: base } });
    expect(entered.status).toBe(200);
    const cookie = cookieHeader(entered);
    const authed = await fetch(`${base}/api/session`, { headers: { cookie } });
    const body = (await authed.json()) as { authenticated: boolean; dev: boolean; name: string };
    expect(body.authenticated).toBe(true);
    expect(body.dev).toBe(true);
    expect(body.name).toBe("本机走查");

    const suggest = await fetch(`${base}/api/coach/suggest`, {
      method: "POST",
      headers: { Origin: base, cookie, "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "position",
        pgn: "1. e4 e5 *",
        ply: 0,
        focus: "opening",
        title: "样例",
        student: { name: "小林", goal: "少漏子" },
      }),
    });
    const failed = (await suggest.json()) as { ok: boolean; error?: string; generation?: unknown };
    expect(suggest.status).toBe(502);
    expect(failed.ok).toBe(false);
    expect(failed.generation).toBeUndefined();
    expect(failed.error).toContain("没有生成建议");

    const converse = await fetch(`${base}/api/coach/converse`, {
      method: "POST",
      headers: { Origin: base, cookie, "Content-Type": "application/json" },
      body: JSON.stringify({ utterance: "请模型接着说", mode: "prepare" }),
    });
    const talked = (await converse.json()) as { ok: boolean; error?: string; messages?: unknown };
    expect(converse.status).toBe(502);
    expect(talked.ok).toBe(false);
    expect(talked.messages).toBeUndefined();
    expect(talked.error).toContain("没有生成对话");
  });

  it("配好登录后会跳到登录中心，回调写回会话", async () => {
    const config = baseConfig({
      sessionSecret: "test-secret",
      logtoAppId: "app-id",
      logtoAppSecret: "app-secret",
      logtoIssuer: "https://auth.example.test/oidc",
    });
    const fetchImpl: typeof fetch = async (input, init) => {
      const url = String(input);
      if (url.endsWith("/.well-known/openid-configuration")) {
        return Response.json({
          issuer: "https://auth.example.test/oidc",
          authorization_endpoint: "https://auth.example.test/oidc/auth",
          token_endpoint: "https://auth.example.test/oidc/token",
          userinfo_endpoint: "https://auth.example.test/oidc/me",
          end_session_endpoint: "https://auth.example.test/oidc/session/end",
        });
      }
      if (url.endsWith("/token")) {
        const form = String(init?.body);
        expect(form).toContain("code=abc");
        expect(form).not.toContain("app-secret=app-secret-leaked");
        return Response.json({ access_token: "access", id_token: "id" });
      }
      if (url.endsWith("/me")) return Response.json({ sub: "user-1", name: "教练甲" });
      return new Response("no", { status: 404 });
    };
    const { base } = await listen(config, fetchImpl);
    const login = await fetch(`${base}/auth/login`, { redirect: "manual" });
    expect(login.status).toBe(302);
    const location = login.headers.get("location") ?? "";
    expect(location.startsWith("https://auth.example.test/oidc/auth")).toBe(true);
    const state = new URL(location).searchParams.get("state");
    const callback = await fetch(`${base}/auth/callback?code=abc&state=${state ?? ""}`, {
      redirect: "manual",
      headers: { cookie: cookieHeader(login) },
    });
    expect(callback.status).toBe(302);
    expect(callback.headers.get("location")).toBe(`${base}/#/`);
    const session = await fetch(`${base}/api/session`, { headers: { cookie: cookieHeader(callback) } });
    const body = (await session.json()) as { authenticated: boolean; name: string; dev: boolean };
    expect(body).toMatchObject({ authenticated: true, name: "教练甲", dev: false });
  });

  it("页面注入登录开关", () => {
    const html = injectAuthFlag('<div id="root"></div>\n    <script type="module" src="/assets/index.js"></script>');
    expect(html).toContain("window.__PRECLASS_AUTH__=true");
    expect(injectAuthFlag(html)).toBe(html);
  });
});

function baseConfig(extra: Partial<AppConfig>): AppConfig {
  return {
    ...loadConfig({ PRECLASS_ENV_FILE: "/tmp/proto-design-missing.env", HOST: "127.0.0.1", PORT: "4371" }, "/tmp"),
    allowedOrigins: [],
    modelApiKey: "",
    ...extra,
  };
}

async function listen(config: AppConfig, fetchImpl?: typeof fetch): Promise<{ base: string }> {
  const handler = createHandler({ config, fetchImpl });
  const server = createServer((req, res) => {
    void handler(req, res);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;
  config.allowedOrigins.push(`http://127.0.0.1:${String(port)}`);
  open.push({
    close: () => new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve()))),
  });
  return { base: `http://127.0.0.1:${String(port)}` };
}

function cookieHeader(response: Response): string {
  const cookies = response.headers.getSetCookie();
  return cookies.map((item) => item.split(";")[0] ?? "").filter((item) => item.length > 0).join("; ");
}

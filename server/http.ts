import { readFileSync, statSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { resolve, sep } from "node:path";
import { timingSafeEqual } from "node:crypto";
import { driveConfigured, logtoConfigured, modelConfigured, type AppConfig } from "./config.ts";
import { loadLibraryPoints, type LibraryLoad } from "./library.ts";
import {
  authorizeUrl,
  discoverIssuer,
  endSessionUrl,
  exchangeCode,
  readUserInfo,
} from "./oidc.ts";
import { injectAuthFlag, paperPage } from "./pages.ts";
import {
  clearOauthCookie,
  clearSessionCookie,
  createOauthTxn,
  oauthCookie,
  readOauthTxn,
  readSession,
  sessionCookie,
  type SessionBody,
} from "./session.ts";
import { converseForCoach } from "./converse.ts";
import { suggestForCoach } from "./suggest.ts";

type Deps = {
  config: AppConfig;
  fetchImpl?: typeof fetch;
  loadPoints?: (config: AppConfig, fetchImpl: typeof fetch) => Promise<LibraryLoad>;
  now?: () => number;
};

type AppRoute =
  | { kind: "health" }
  | { kind: "session" }
  | { kind: "dev-session" }
  | { kind: "library" }
  | { kind: "suggest" }
  | { kind: "converse" }
  | { kind: "login" }
  | { kind: "callback" }
  | { kind: "logout" }
  | { kind: "options" }
  | { kind: "static" }
  | { kind: "unknown" };

export function createHandler(deps: Deps): (req: IncomingMessage, res: ServerResponse) => Promise<void> {
  const fetchImpl = deps.fetchImpl ?? fetch;
  let libraryMemo: { at: number; value: LibraryLoad } | null = null;
  return async (req, res) => {
    try {
      await dispatch(req, res, deps, fetchImpl, async () => {
        const now = deps.now?.() ?? Date.now();
        if (libraryMemo && now - libraryMemo.at < 5 * 60 * 1000) return libraryMemo.value;
        const value = await (deps.loadPoints ?? loadLibraryPoints)(deps.config, fetchImpl);
        libraryMemo = { at: now, value };
        return value;
      });
    } catch (error) {
      const name = error instanceof Error ? error.name : "error";
      console.error(`请求没有完成（${name}）`);
      if (!res.headersSent) {
        sendJson(res, 500, { ok: false, error: "后端没有完成这次请求。" });
      }
    }
  };
}

async function dispatch(
  req: IncomingMessage,
  res: ServerResponse,
  deps: Deps,
  fetchImpl: typeof fetch,
  points: () => Promise<LibraryLoad>,
): Promise<void> {
  const url = new URL(req.url ?? "/", "http://127.0.0.1");
  const method = req.method ?? "GET";
  const route = classify(method, url.pathname);
  const origin = routeOrigin(route, method, req.headers.host, header(req, "origin"), deps.config.allowedOrigins);
  if (!origin) {
    if (route.kind === "static") {
      sendHtml(res, 403, paperPage("不能打开", ["这个地址不在允许的来源里。"]));
      return;
    }
    sendJson(res, 403, { ok: false, error: "这个地址不在允许的来源里。" });
    return;
  }
  switch (route.kind) {
    case "options":
      writeCors(res, origin);
      res.writeHead(204);
      res.end();
      return;
    case "health":
      sendJson(res, 200, {
        ok: true,
        service: "preclass",
        logtoConfigured: logtoConfigured(deps.config),
        modelConfigured: modelConfigured(deps.config),
        driveConfigured: driveConfigured(deps.config),
      });
      return;
    case "session":
      sendSession(req, res, deps);
      return;
    case "dev-session":
      sendDevSession(res, deps);
      return;
    case "library":
      await sendLibrary(req, res, deps, points);
      return;
    case "suggest":
      await sendSuggest(req, res, deps, fetchImpl, points);
      return;
    case "converse":
      await sendConverse(req, res, deps, fetchImpl);
      return;
    case "login":
      await sendLogin(res, deps, fetchImpl, origin);
      return;
    case "callback":
      await sendCallback(url, req, res, deps, fetchImpl, origin);
      return;
    case "logout":
      await sendLogout(req, res, deps, fetchImpl, origin);
      return;
    case "static":
      sendStatic(res, deps.config.staticDir, url.pathname, method);
      return;
    case "unknown":
      sendJson(res, 404, { ok: false, error: "没有这个接口。" });
      return;
    default: {
      const neverRoute: never = route;
      void neverRoute;
    }
  }
}

export function allowedHost(host: string | undefined, allowed: readonly string[]): string | null {
  if (!host || host.includes("/") || host.includes(" ")) return null;
  const fromHost = `http://${host}`;
  return allowed.includes(fromHost) ? fromHost : null;
}

function routeOrigin(
  route: AppRoute,
  method: string,
  host: string | undefined,
  originHeader: string | undefined,
  allowed: readonly string[],
): string | null {
  const fromHost = allowedHost(host, allowed);
  if (!fromHost) return null;
  if (route.kind === "login" || route.kind === "callback" || route.kind === "logout" || route.kind === "health") {
    return fromHost;
  }
  if (method === "POST" && originHeader !== fromHost) return null;
  if (originHeader && originHeader !== fromHost) return null;
  return fromHost;
}

export function classify(method: string, pathname: string): AppRoute {
  if (method === "OPTIONS") return { kind: "options" };
  if (method === "GET" && pathname === "/api/health") return { kind: "health" };
  if (method === "GET" && pathname === "/api/session") return { kind: "session" };
  if (method === "POST" && pathname === "/api/dev-session") return { kind: "dev-session" };
  if (method === "GET" && pathname === "/api/library/points") return { kind: "library" };
  if (method === "POST" && pathname === "/api/coach/suggest") return { kind: "suggest" };
  if (method === "POST" && pathname === "/api/coach/converse") return { kind: "converse" };
  if (method === "GET" && pathname === "/auth/login") return { kind: "login" };
  if (method === "GET" && pathname === "/auth/callback") return { kind: "callback" };
  if (method === "GET" && pathname === "/auth/logout") return { kind: "logout" };
  if (method === "GET" || method === "HEAD") return { kind: "static" };
  return { kind: "unknown" };
}

function sendSession(req: IncomingMessage, res: ServerResponse, deps: Deps): void {
  const session = currentSession(deps, req);
  if (session) {
    sendJson(res, 200, { authRequired: true, authenticated: true, name: session.name, dev: session.dev });
    return;
  }
  const ready = logtoConfigured(deps.config);
  sendJson(res, 200, {
    authRequired: true,
    authenticated: false,
    logtoConfigured: ready,
    devSession: deps.config.devSession && Boolean(deps.config.sessionSecret),
    message: ready ? "" : "须在 Mini 配置 LOGTO_APP_ID 与 LOGTO_APP_SECRET 后才能登录。",
  });
}

function currentSession(deps: Deps, req: IncomingMessage | undefined): SessionBody | null {
  if (!req) return null;
  return readSession(header(req, "cookie"), deps.config.sessionSecret, deps.now?.() ?? Date.now());
}

function sendDevSession(res: ServerResponse, deps: Deps): void {
  if (!deps.config.devSession) {
    sendJson(res, 404, { ok: false, error: "本机走查没有打开。" });
    return;
  }
  if (!deps.config.sessionSecret) {
    sendJson(res, 400, { ok: false, error: "SESSION_SECRET 还没有配置。这次没有进入工作台。" });
    return;
  }
  const now = deps.now?.() ?? Date.now();
  const session: SessionBody = { sub: "dev-coach", name: "本机走查", exp: now + 12 * 60 * 60 * 1000, dev: true };
  sendJson(res, 200, { ok: true }, [sessionCookie(session, deps.config.sessionSecret)]);
}

async function sendLibrary(
  req: IncomingMessage,
  res: ServerResponse,
  deps: Deps,
  points: () => Promise<LibraryLoad>,
): Promise<void> {
  if (!readSession(header(req, "cookie"), deps.config.sessionSecret, deps.now?.() ?? Date.now())) {
    sendJson(res, 401, { ok: false, error: "登录之后才能读取编译页。" });
    return;
  }
  const loaded = await points();
  sendJson(res, 200, { ok: true, drive: loaded.drive, message: loaded.message, points: loaded.points });
}

async function sendSuggest(
  req: IncomingMessage,
  res: ServerResponse,
  deps: Deps,
  fetchImpl: typeof fetch,
  points: () => Promise<LibraryLoad>,
): Promise<void> {
  if (!readSession(header(req, "cookie"), deps.config.sessionSecret, deps.now?.() ?? Date.now())) {
    sendJson(res, 401, { ok: false, error: "登录之后才能请模型写建议。" });
    return;
  }
  const raw = await readJson(req);
  if (!raw.ok) {
    sendJson(res, 400, { ok: false, error: raw.error });
    return;
  }
  const loaded = await points();
  const result = await suggestForCoach({
    body: raw.value,
    points: loaded.points,
    driveMessage: loaded.message,
    baseUrl: deps.config.modelBaseUrl,
    model: deps.config.modelName,
    apiKey: deps.config.modelApiKey,
    fetchImpl,
  });
  sendJson(res, result.ok ? 200 : 502, result);
}

async function sendConverse(
  req: IncomingMessage,
  res: ServerResponse,
  deps: Deps,
  fetchImpl: typeof fetch,
): Promise<void> {
  if (!readSession(header(req, "cookie"), deps.config.sessionSecret, deps.now?.() ?? Date.now())) {
    sendJson(res, 401, { ok: false, error: "登录之后才能请模型对话。" });
    return;
  }
  const raw = await readJson(req, "这次没有生成对话。");
  if (!raw.ok) {
    sendJson(res, 400, { ok: false, error: raw.error });
    return;
  }
  const result = await converseForCoach({
    body: raw.value,
    baseUrl: deps.config.modelBaseUrl,
    model: deps.config.modelName,
    apiKey: deps.config.modelApiKey,
    fetchImpl,
  });
  sendJson(res, result.ok ? 200 : 502, result);
}

async function sendLogin(
  res: ServerResponse,
  deps: Deps,
  fetchImpl: typeof fetch,
  origin: string | null,
): Promise<void> {
  if (!origin) {
    sendHtml(res, 403, paperPage("不能登录", ["这个地址不在允许的来源里。"]));
    return;
  }
  if (!logtoConfigured(deps.config)) {
    sendHtml(
      res,
      200,
      paperPage(
        "还不能登录",
        ["课前复盘使用已有的登录中心 auth.mindvector.cn。这里不另建账号。", "返回工作台后再试。"],
        "须在 Mini 配置 LOGTO_APP_ID 与 LOGTO_APP_SECRET 后才能登录。",
      ),
    );
    return;
  }
  try {
    const discovery = await discoverIssuer(deps.config.logtoIssuer, fetchImpl);
    const txn = createOauthTxn(origin);
    const location = authorizeUrl({
      authorizationEndpoint: discovery.authorization_endpoint,
      clientId: deps.config.logtoAppId,
      redirectUri: `${origin}/auth/callback`,
      state: txn.state,
      verifier: txn.verifier,
    });
    redirect(res, location, [oauthCookie(txn, deps.config.sessionSecret)]);
  } catch (error) {
    const message = error instanceof Error ? error.message : "登录中心没有打开。";
    sendHtml(res, 502, paperPage("登录没有开始", [message, "工作台没有打开。"]));
  }
}

async function sendCallback(
  url: URL,
  req: IncomingMessage,
  res: ServerResponse,
  deps: Deps,
  fetchImpl: typeof fetch,
  origin: string | null,
): Promise<void> {
  if (!origin || !logtoConfigured(deps.config)) {
    sendHtml(res, 400, paperPage("登录没有完成", ["登录配置不完整，工作台没有打开。"]));
    return;
  }
  const oauthError = url.searchParams.get("error");
  if (oauthError) {
    sendHtml(res, 400, paperPage("登录没有完成", ["登录中心没有放行。工作台没有打开。", "可以回到工作台再试。"]));
    return;
  }
  const code = url.searchParams.get("code") ?? "";
  const state = url.searchParams.get("state") ?? "";
  const txn = readOauthTxn(header(req, "cookie"), deps.config.sessionSecret);
  if (!txn || txn.origin !== origin || !same(txn.state, state) || !code) {
    sendHtml(res, 400, paperPage("登录没有完成", ["这次登录对不上，工作台没有打开。请再试一次。"]));
    return;
  }
  try {
    const discovery = await discoverIssuer(deps.config.logtoIssuer, fetchImpl);
    const token = await exchangeCode({
      tokenEndpoint: discovery.token_endpoint,
      clientId: deps.config.logtoAppId,
      clientSecret: deps.config.logtoAppSecret,
      redirectUri: `${origin}/auth/callback`,
      code,
      verifier: txn.verifier,
      fetchImpl,
    });
    const user = await readUserInfo(discovery.userinfo_endpoint, token.accessToken, fetchImpl);
    const now = deps.now?.() ?? Date.now();
    const session: SessionBody = {
      sub: user.sub,
      name: user.name,
      exp: now + 12 * 60 * 60 * 1000,
      dev: false,
      idToken: token.idToken.length > 0 && token.idToken.length < 1500 ? token.idToken : undefined,
    };
    redirect(res, `${origin}/#/`, [sessionCookie(session, deps.config.sessionSecret), clearOauthCookie()]);
  } catch (error) {
    const message = error instanceof Error ? error.message : "登录没有完成。";
    sendHtml(res, 502, paperPage("登录没有完成", [message, "工作台没有打开。"]));
  }
}

async function sendLogout(
  req: IncomingMessage,
  res: ServerResponse,
  deps: Deps,
  fetchImpl: typeof fetch,
  origin: string | null,
): Promise<void> {
  const session = readSession(header(req, "cookie"), deps.config.sessionSecret, deps.now?.() ?? Date.now());
  const cookies = [clearSessionCookie(), clearOauthCookie()];
  const home = origin ? `${origin}/` : "/";
  if (!session || session.dev || !logtoConfigured(deps.config) || !origin) {
    redirect(res, home, cookies);
    return;
  }
  try {
    const discovery = await discoverIssuer(deps.config.logtoIssuer, fetchImpl);
    if (!discovery.end_session_endpoint) {
      redirect(res, home, cookies);
      return;
    }
    redirect(
      res,
      endSessionUrl({
        endpoint: discovery.end_session_endpoint,
        clientId: deps.config.logtoAppId,
        postLogoutRedirectUri: home,
        idToken: session.idToken ?? "",
      }),
      cookies,
    );
  } catch {
    redirect(res, home, cookies);
  }
}

function sendStatic(res: ServerResponse, staticDir: string, pathname: string, method: string): void {
  const file = readStatic(staticDir, pathname);
  if (file) {
    sendBytes(res, 200, file.type, method === "HEAD" ? Buffer.alloc(0) : file.body, false);
    return;
  }
  const extension = pathname.includes(".") ? pathname.slice(pathname.lastIndexOf(".")) : "";
  if (extension && extension !== ".html") {
    sendHtml(res, 404, paperPage("没有这个文件", ["这个地址没有页面。"]));
    return;
  }
  const index = readStatic(staticDir, "/index.html");
  if (!index) {
    sendHtml(res, 500, paperPage("页面还没有构建", ["先在仓库里运行 npm run build，再启动后端。"]));
    return;
  }
  const html = injectAuthFlag(index.body.toString("utf8"));
  sendBytes(res, 200, "text/html; charset=utf-8", method === "HEAD" ? Buffer.alloc(0) : Buffer.from(html), true);
}

function readStatic(staticDir: string, pathname: string): { body: Buffer; type: string } | null {
  let decoded = pathname;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (decoded.includes("\0")) return null;
  const full = resolve(staticDir, `.${decoded}`);
  if (full !== staticDir && !full.startsWith(`${staticDir}${sep}`)) return null;
  try {
    if (!statSync(full).isFile()) return null;
    return { body: readFileSync(full), type: contentType(full) };
  } catch {
    return null;
  }
}

function contentType(file: string): string {
  if (file.endsWith(".html")) return "text/html; charset=utf-8";
  if (file.endsWith(".js")) return "text/javascript; charset=utf-8";
  if (file.endsWith(".css")) return "text/css; charset=utf-8";
  if (file.endsWith(".svg")) return "image/svg+xml";
  if (file.endsWith(".png")) return "image/png";
  if (file.endsWith(".woff2")) return "font/woff2";
  if (file.endsWith(".json")) return "application/json; charset=utf-8";
  return "application/octet-stream";
}

async function readJson(
  req: IncomingMessage,
  failed = "这次没有请模型写建议。",
): Promise<{ ok: true; value: unknown } | { ok: false; error: string }> {
  try {
    const text = await readBody(req, 200_000);
    if (!text.trim()) return { ok: false, error: `请求是空的。${failed}` };
    return { ok: true, value: JSON.parse(text) as unknown };
  } catch (error) {
    if (error instanceof Error && error.message === "too-large") {
      return { ok: false, error: `请求太长。${failed}` };
    }
    return { ok: false, error: `请求读不下来。${failed}` };
  }
}

async function readBody(req: IncomingMessage, limit: number): Promise<string> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buf.length;
    if (size > limit) throw new Error("too-large");
    chunks.push(buf);
  }
  return Buffer.concat(chunks).toString("utf8");
}

function header(req: IncomingMessage, name: string): string | undefined {
  const value = req.headers[name];
  return Array.isArray(value) ? value[0] : value;
}

function same(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

function redirect(res: ServerResponse, location: string, cookies: string[]): void {
  const headers: Record<string, string | string[]> = { Location: location };
  if (cookies.length > 0) headers["Set-Cookie"] = cookies;
  res.writeHead(302, headers);
  res.end();
}

function sendJson(res: ServerResponse, status: number, body: unknown, cookies: string[] = []): void {
  const headers: Record<string, string | string[]> = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  };
  if (cookies.length > 0) headers["Set-Cookie"] = cookies;
  res.writeHead(status, headers);
  res.end(JSON.stringify(body));
}

function sendHtml(res: ServerResponse, status: number, html: string): void {
  sendBytes(res, status, "text/html; charset=utf-8", Buffer.from(html), true);
}

function sendBytes(res: ServerResponse, status: number, type: string, body: Buffer, noStore: boolean): void {
  res.writeHead(status, {
    "Content-Type": type,
    "Cache-Control": noStore ? "no-store" : "public, max-age=3600",
    "X-Content-Type-Options": "nosniff",
    "X-Robots-Tag": "noindex",
  });
  res.end(body);
}

function writeCors(res: ServerResponse, origin: string | null): void {
  if (!origin) return;
  res.setHeader("Access-Control-Allow-Origin", origin);
  res.setHeader("Access-Control-Allow-Credentials", "true");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Vary", "Origin");
}

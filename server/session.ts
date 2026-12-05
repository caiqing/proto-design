import { createHmac, timingSafeEqual, randomBytes } from "node:crypto";

export type SessionBody = {
  sub: string;
  name: string;
  exp: number;
  dev: boolean;
  idToken?: string;
};

const cookieName = "preclass_session";
const oauthCookieName = "preclass_oauth";

export function sessionCookieName(): string {
  return cookieName;
}

export function signValue(payload: unknown, secret: string): string {
  if (!secret) throw new Error("SESSION_SECRET 还没有配置。");
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = createHmac("sha256", secret).update(body).digest("base64url");
  return `${body}.${sig}`;
}

export function verifyValue<T>(token: string, secret: string): T | null {
  if (!secret) return null;
  const dot = token.lastIndexOf(".");
  if (dot < 1) return null;
  const body = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const expected = createHmac("sha256", secret).update(body).digest("base64url");
  const left = Buffer.from(sig);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) return null;
  try {
    return JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as T;
  } catch {
    return null;
  }
}

export function readSession(cookieHeader: string | undefined, secret: string, now = Date.now()): SessionBody | null {
  const token = readCookie(cookieHeader, cookieName);
  if (!token) return null;
  const session = verifyValue<SessionBody>(token, secret);
  if (!session || typeof session.exp !== "number" || session.exp < now) return null;
  if (typeof session.sub !== "string" || typeof session.name !== "string") return null;
  return session;
}

export function sessionCookie(session: SessionBody, secret: string): string {
  const token = signValue(session, secret);
  return serializeCookie(cookieName, token, 12 * 60 * 60);
}

export function clearSessionCookie(): string {
  return serializeCookie(cookieName, "", 0);
}

export type OauthTxn = {
  state: string;
  verifier: string;
  origin: string;
};

export function createOauthTxn(origin: string): OauthTxn {
  return { state: randomBytes(24).toString("base64url"), verifier: randomBytes(32).toString("base64url"), origin };
}

export function oauthCookie(txn: OauthTxn, secret: string): string {
  return serializeCookie(oauthCookieName, signValue(txn, secret), 10 * 60);
}

export function readOauthTxn(cookieHeader: string | undefined, secret: string): OauthTxn | null {
  const token = readCookie(cookieHeader, oauthCookieName);
  if (!token) return null;
  const txn = verifyValue<OauthTxn>(token, secret);
  if (!txn || typeof txn.state !== "string" || typeof txn.verifier !== "string" || typeof txn.origin !== "string") return null;
  return txn;
}

export function clearOauthCookie(): string {
  return serializeCookie(oauthCookieName, "", 0);
}

export function readCookie(header: string | undefined, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const trimmed = part.trim();
    const eq = trimmed.indexOf("=");
    if (eq < 1) continue;
    if (trimmed.slice(0, eq) !== name) continue;
    try {
      return decodeURIComponent(trimmed.slice(eq + 1));
    } catch {
      return null;
    }
  }
  return null;
}

function serializeCookie(name: string, value: string, maxAge: number): string {
  const encoded = encodeURIComponent(value);
  return `${name}=${encoded}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${String(maxAge)}`;
}

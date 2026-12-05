import { describe, expect, it } from "vitest";
import { readSession, sessionCookie, sessionCookieName, signValue, verifyValue } from "./session.ts";

describe("会话", () => {
  it("签名被改过就作废", () => {
    const secret = "test-secret";
    const token = signValue({ sub: "coach", name: "教练甲", exp: Date.now() + 1000, dev: false }, secret);
    const session = verifyValue<{ name: string }>(token, secret);
    expect(session?.name).toBe("教练甲");
    const tampered = `${token.slice(0, -2)}aa`;
    expect(verifyValue(tampered, secret)).toBeNull();
    expect(verifyValue(token, "other")).toBeNull();
  });

  it("过期会话不能再读", () => {
    const secret = "test-secret";
    const header = `${sessionCookieName()}=${encodeURIComponent(
      signValue({ sub: "coach", name: "教练甲", exp: Date.now() - 1000, dev: false }, secret),
    )}`;
    expect(readSession(header, secret)).toBeNull();
    const fresh = sessionCookie({ sub: "coach", name: "教练甲", exp: Date.now() + 1000, dev: true }, secret);
    expect(readSession(fresh.split(";")[0], secret)?.dev).toBe(true);
  });
});

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadConfig, parseEnv, parseHosts } from "./config.ts";

describe("本机配置", () => {
  it("拒绝监听所有网卡", () => {
    expect(() => parseHosts("0.0.0.0")).toThrow(/0\.0\.0\.0/);
    expect(() => parseHosts("::")).toThrow(/0\.0\.0\.0/);
    expect(parseHosts("127.0.0.1, 100.121.149.22")).toEqual(["127.0.0.1", "100.121.149.22"]);
  });

  it("示例文件只有键名，没有钥匙", () => {
    const text = readFileSync(new URL("../.env.example", import.meta.url), "utf8");
    expect(text).toContain("MODELHUB_API_KEY=");
    expect(text).not.toMatch(/MODELHUB_API_KEY=.+/);
    expect(text).not.toMatch(/LOGTO_APP_SECRET=.+/);
    expect(text).not.toMatch(/SESSION_SECRET=.+/);
    expect(text).not.toMatch(/GOOGLE_OAUTH_CLIENT_SECRET=.+/);
    expect(text).not.toMatch(/GOOGLE_OAUTH_REFRESH_TOKEN=.+/);
    expect(text).not.toMatch(/BEGIN PRIVATE KEY/);
    expect(text).toContain("https://modelhub.wuhancloud.cn/v1");
    expect(text).toContain("gpt-6.2-sol");
    expect(text).toContain("https://auth.mindvector.cn/oidc");
  });

  it("缺省只绑回环，并读环境文件", () => {
    const parsed = parseEnv('# 注释\nPORT=4371\nSESSION_SECRET="abc"\n');
    expect(parsed.PORT).toBe("4371");
    expect(parsed.SESSION_SECRET).toBe("abc");
    const config = loadConfig(
      {
        PRECLASS_ENV_FILE: "/tmp/proto-design-missing.env",
        HOST: "127.0.0.1",
        PORT: "4371",
      },
      "/tmp",
    );
    expect(config.hosts).toEqual(["127.0.0.1"]);
    expect(config.modelName).toBe("gpt-6.2-sol");
    expect(config.modelApiKey).toBe("");
    expect(config.logtoIssuer).toBe("https://auth.mindvector.cn/oidc");
    expect(config.devSession).toBe(false);
  });
});

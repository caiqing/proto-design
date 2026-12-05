import { createVerify, generateKeyPairSync } from "node:crypto";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadConfig } from "./config.ts";
import { resetGoogleTokenCache, signServiceJwt } from "./googleAuth.ts";
import { excerptCompiledPage, loadLibraryPoints, mergePoints, staticPoints } from "./library.ts";

describe("编译页", () => {
  it("过长正文不当作要点，已知三条不重复收录", () => {
    expect(excerptCompiledPage("")).toBeNull();
    expect(excerptCompiledPage("a".repeat(20_001))).toBeNull();
    expect(excerptCompiledPage("先出子。控制中心。")).toBe("先出子。控制中心。");
    const points = mergePoints([
      {
        id: "1d1a5gIMB0DtPYdEZnh__GLEAeaRalxh1",
        name: "Capablanca.md",
        mimeType: "text/markdown",
        modifiedTime: "2026-12-03T00:00:00.000Z",
        text: "这页已经在静态引用里。",
      },
      {
        id: "newFile01",
        name: "公开要点.md",
        mimeType: "text/markdown",
        modifiedTime: "2026-12-03T00:00:00.000Z",
        text: "只收录这一句公开要点。",
      },
    ]);
    expect(points.filter((item) => item.id === "capablanca-fundamentals")).toHaveLength(1);
    expect(points.some((item) => item.id === "compiled-newFile01" && item.point === "只收录这一句公开要点。")).toBe(true);
  });

  it("静态要点与仓库里已核对的条目一致", () => {
    const source = readFileSync(new URL("../src/data/library.ts", import.meta.url), "utf8");
    expect(staticPoints.map((item) => item.id)).toEqual([
      "capablanca-fundamentals",
      "kotov-think",
      "gobet-jansen",
    ]);
    for (const item of staticPoints) {
      expect(source).toContain(item.id);
      expect(source).toContain(item.point);
      expect(source).toContain(item.compiledUrl);
    }
  });

  it("没有凭据时不访问网盘", async () => {
    const config = loadConfig({ PRECLASS_ENV_FILE: "/tmp/proto-design-missing.env", HOST: "127.0.0.1" }, "/tmp");
    let called = false;
    const loaded = await loadLibraryPoints(config, async () => {
      called = true;
      return new Response("no");
    });
    expect(called).toBe(false);
    expect(loaded.drive).toBe("unconfigured");
    expect(loaded.points).toEqual(staticPoints);
  });

  it("服务账号只换只读票，编译页按文件夹读取", async () => {
    resetGoogleTokenCache();
    const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    const pem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
    const assertion = signServiceJwt({ client_email: "reader@example.com", private_key: pem }, 1_700_000_000_000);
    const [header, claim, sig] = assertion.split(".");
    const verify = createVerify("RSA-SHA256");
    verify.update(`${header}.${claim}`);
    verify.end();
    expect(verify.verify(publicKey, Buffer.from(sig ?? "", "base64url"))).toBe(true);
    const decoded = JSON.parse(Buffer.from(claim ?? "", "base64url").toString("utf8")) as { scope?: string };
    expect(decoded.scope).toBe("https://www.googleapis.com/auth/drive.readonly");

    const dir = mkdtempSync(join(tmpdir(), "preclass-library-"));
    const keyPath = join(dir, "sa.json");
    writeFileSync(keyPath, JSON.stringify({ client_email: "reader@example.com", private_key: pem }));
    const config = loadConfig(
      {
        PRECLASS_ENV_FILE: "/tmp/proto-design-missing.env",
        HOST: "127.0.0.1",
        GOOGLE_SERVICE_ACCOUNT_FILE: keyPath,
        LIBRARY_CACHE_DIR: join(dir, "cache"),
        LIBRARY_FOLDER_ID: "folder-1",
      },
      "/tmp",
    );
    const fetchImpl: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes("oauth2.googleapis.com/token")) {
        return new Response(JSON.stringify({ access_token: "drive-token", expires_in: 3600 }));
      }
      if (url.includes("/export")) {
        return new Response("编译页上的公开一句。");
      }
      return new Response(
        JSON.stringify({
          files: [
            {
              id: "brandNew1",
              name: "另一条.md",
              mimeType: "text/markdown",
              modifiedTime: "2026-12-05T00:00:00.000Z",
            },
          ],
        }),
      );
    };
    const loaded = await loadLibraryPoints(config, fetchImpl);
    expect(loaded.drive).toBe("live");
    expect(loaded.points.some((item) => item.id === "compiled-brandNew1")).toBe(true);
    const again = await loadLibraryPoints(config, fetchImpl);
    expect(again.drive).toBe("cache");
  });
});

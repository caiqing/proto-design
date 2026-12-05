import { describe, expect, it } from "vitest";
import { staticPoints } from "./library.ts";
import { buildMessages, callModel, suggestForCoach } from "./suggest.ts";

const pgn = "1. e4 e5 *";

function modelBody() {
  return {
    dialogue: "先看中心。这是给教练的草稿，请再改。",
    moments: [
      {
        ply: 0,
        title: "中心",
        candidates: [
          {
            san: "Nf3",
            gloss: "马到 f3",
            character: "solid",
            engine: true,
            suitable: false,
            engineReason: "先出动王翼的马。",
            suitableReason: "",
            citationIds: ["capablanca-fundamentals"],
            note: "",
          },
          {
            san: "Nc3",
            gloss: "马到 c3",
            character: "simple",
            engine: false,
            suitable: true,
            engineReason: "",
            suitableReason: "计算少，不对攻，符合先出子的训练目标。",
            citationIds: ["missing-book"],
            note: "",
          },
        ],
        skillNotes: ["开局原则"],
      },
    ],
  };
}

describe("模型建议", () => {
  it("没有钥匙时不请求模型，也不假装成功", async () => {
    let called = false;
    const result = await suggestForCoach({
      body: { kind: "position", pgn, ply: 1, title: "样例", focus: "opening", student: { name: "小林" } },
      points: staticPoints,
      driveMessage: "编译页在线读取未配置，这次引用仓库里已核对的公开要点。",
      baseUrl: "https://modelhub.example/v1",
      model: "gpt-6.2-sol",
      apiKey: "",
      fetchImpl: async () => {
        called = true;
        return new Response("no");
      },
    });
    expect(called).toBe(false);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toContain("MODELHUB_API_KEY");
    expect(result.error).toContain("没有生成建议");
  });

  it("模型写成的建议只保留合法着法和已收录引用", async () => {
    const result = await suggestForCoach({
      body: {
        kind: "position",
        pgn,
        ply: 0,
        title: "样例",
        focus: "opening",
        student: { name: "小林", goal: "少漏子", ageBand: "小学中高年级", tendency: "偏稳健", ratingLabel: "样例" },
      },
      points: staticPoints,
      driveMessage: "",
      baseUrl: "https://modelhub.example/v1",
      model: "gpt-6.2-sol",
      apiKey: "test-key",
      fetchImpl: async (input, init) => {
        const headers = new Headers(init?.headers);
        expect(headers.get("Authorization")).toBe("Bearer test-key");
        expect(String(input)).toBe("https://modelhub.example/v1/chat/completions");
        const sent = JSON.parse(String(init?.body)) as { model?: string; messages?: { content: string }[] };
        expect(sent.model).toBe("gpt-6.2-sol");
        expect(sent.messages?.some((item) => item.content.includes("test-key"))).toBe(false);
        expect(sent.messages?.some((item) => item.content.includes("全书未收录"))).toBe(true);
        return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(modelBody()) } }] }));
      },
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const moment = result.generation.moments[0];
    expect(moment?.candidates.map((item) => item.san)).toEqual(["Nf3", "Nc3"]);
    expect(moment?.candidates.find((item) => item.suitable)?.citationIds).toEqual([]);
    expect(result.citations.map((item) => item.id)).toEqual(["capablanca-fundamentals"]);
    expect(JSON.stringify(result)).not.toContain("test-key");
  });

  it("模型拒绝钥匙时给出可读错误", async () => {
    const result = await callModel({
      baseUrl: "https://modelhub.example/v1",
      model: "gpt-6.2-sol",
      apiKey: "test-key",
      system: "系统",
      user: "用户",
      fetchImpl: async () => new Response("no", { status: 401 }),
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toContain("MODELHUB_API_KEY");
    expect(result.error).not.toContain("test-key");
  });

  it("提示词要求分开写引擎偏好和适合的原因", () => {
    const messages = buildMessages(
      {
        kind: "position",
        pgn,
        ply: 0,
        title: "样例",
        focus: "opening",
        student: { name: "小林", goal: "少漏子", ageBand: "小学", tendency: "不写", ratingLabel: "样例" },
      },
      { startFen: "", moves: [] },
      [0],
      { 0: ["e4", "d4"] },
      "开局",
      staticPoints,
    );
    expect(messages.system).toContain("计算负担");
    expect(messages.system).toContain("对攻");
    expect(messages.system).toContain("训练目标");
    expect(messages.system).not.toContain("test-key");
  });
});

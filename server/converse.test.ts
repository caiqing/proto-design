import { describe, expect, it } from "vitest";
import { emptyChoices } from "../shared/converse.ts";
import { converseForCoach } from "./converse.ts";

describe("模型对话", () => {
  it("没有钥匙时不请求模型，也不假装成功", async () => {
    let called = false;
    const result = await converseForCoach({
      body: { utterance: "请模型接着说", mode: "prepare", choices: emptyChoices() },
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
    expect(result.error).toContain("没有生成对话");
  });

  it("模型要选着时下发 A2UI，不把评分当成成功", async () => {
    const choices = emptyChoices();
    choices.moves = [
      { san: "Bb3", gloss: "象退到 b3", engine: false, suitable: true },
      { san: "b4", gloss: "兵踢马", engine: true, suitable: false },
    ];
    const ok = await converseForCoach({
      body: { utterance: "请模型发一张选着的表", mode: "review", surfaceId: "model-1", choices },
      baseUrl: "https://modelhub.example/v1",
      model: "gpt-6.2-sol",
      apiKey: "test-key",
      fetchImpl: async () =>
        Response.json({
          choices: [{ message: { content: JSON.stringify({ dialogue: "先看被攻击的象。", surface: "move" }) } }],
        }),
    });
    expect(ok.ok).toBe(true);
    if (!ok.ok) return;
    expect(ok.dialogue).toContain("被攻击的象");
    expect(JSON.stringify(ok.messages)).toContain("createSurface");
    expect(JSON.stringify(ok.messages)).toContain("Bb3");

    const leaked = await converseForCoach({
      body: { utterance: "请模型接着说", mode: "review", choices },
      baseUrl: "https://modelhub.example/v1",
      model: "gpt-6.2-sol",
      apiKey: "test-key",
      fetchImpl: async () =>
        Response.json({
          choices: [{ message: { content: JSON.stringify({ dialogue: "这是最佳着。", surface: "none" }) } }],
        }),
    });
    expect(leaked.ok).toBe(false);
    if (leaked.ok) return;
    expect(leaked.error).toContain("没有生成对话");
  });
});

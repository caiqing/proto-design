import { describe, expect, it } from "vitest";
import { coachTextLeaks, readModelJson, sanitizeCoachGeneration } from "../../shared/modelOutput.ts";
import { interpretSuggestResponse } from "./modelClient";

const legal = ["Nf3", "Nc3", "d4"];

function payload(extra: Record<string, unknown> = {}) {
  return {
    dialogue: "这步先出马，草稿请教练再改。计算少，也不对攻。",
    moments: [
      {
        ply: 2,
        title: "出子",
        candidates: [
          {
            san: "Nf3",
            gloss: "马到 f3",
            character: "solid",
            engine: true,
            suitable: true,
            engineReason: "先出马，占住中心旁边的格子。",
            suitableReason: "计算少，不对攻，贴着现在的训练目标。",
            citationIds: ["capablanca-fundamentals"],
            note: "",
          },
          {
            san: "Nc3",
            gloss: "马到 c3",
            character: "simple",
            engine: false,
            suitable: false,
            engineReason: "",
            suitableReason: "",
            citationIds: [],
            note: "也是出子，这节不作为主着。",
          },
        ],
        skillNotes: ["开局原则：先出子。", "安全性：先看自己的子。"],
      },
    ],
    ...extra,
  };
}

describe("模型输出", () => {
  it("留下走得通的候选着，并只保留已收录的引用", () => {
    const result = sanitizeCoachGeneration(payload(), {
      allowedPlies: [2],
      legalByPly: { 2: legal },
      allowedCitationIds: ["capablanca-fundamentals"],
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.generation.moments[0]?.candidates.map((item) => item.san)).toEqual(["Nf3", "Nc3"]);
    expect(result.generation.moments[0]?.candidates[0]?.citationIds).toEqual(["capablanca-fundamentals"]);
  });

  it("评分、名次或走不通的着法不会变成成功", () => {
    const scored = sanitizeCoachGeneration(payload({ dialogue: "引擎给了 +0.4，这是最佳着。" }), {
      allowedPlies: [2],
      legalByPly: { 2: legal },
      allowedCitationIds: ["capablanca-fundamentals"],
    });
    expect(scored.ok).toBe(false);
    if (scored.ok) return;
    expect(scored.error).toContain("没有生成建议");
    const illegal = sanitizeCoachGeneration(
      payload({
        moments: [
          {
            ply: 2,
            title: "出子",
            candidates: [
              {
                san: "Qh5",
                gloss: "后",
                character: "sharp",
                engine: true,
                suitable: false,
                engineReason: "压过中心。",
                suitableReason: "",
                citationIds: [],
                note: "",
              },
            ],
            skillNotes: [],
          },
        ],
      }),
      { allowedPlies: [2], legalByPly: { 2: legal }, allowedCitationIds: [] },
    );
    expect(illegal.ok).toBe(false);
  });

  it("适合理由必须落到计算、对攻或训练", () => {
    const body = payload();
    const moment = body.moments[0];
    if (!moment) throw new Error("缺少局面");
    moment.candidates[0] = {
      ...moment.candidates[0],
      suitableReason: "因为看起来更整齐。",
    };
    const result = sanitizeCoachGeneration(body, {
      allowedPlies: [2],
      legalByPly: { 2: legal },
      allowedCitationIds: [],
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toContain("计算负担");
  });

  it("读得出包在说明里的 JSON，读不出就失败", () => {
    expect(readModelJson('说明\n{"dialogue":"好"}').ok).toBe(true);
    expect(readModelJson("不是 json").ok).toBe(false);
    expect(coachTextLeaks("第 3 选")).toBe(true);
    expect(coachTextLeaks("计算少，不对攻。")).toBe(false);
  });

  it("前端不把失败或带评分的返回当成生成成功", () => {
    expect(interpretSuggestResponse({ ok: false, error: "Mini 上还没有 MODELHUB_API_KEY。这次没有生成建议。" }).ok).toBe(
      false,
    );
    const leaked = interpretSuggestResponse({
      ok: true,
      generation: payload({ dialogue: "这是最佳着。" }),
      warnings: [],
      citations: [],
    });
    expect(leaked.ok).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import { legalSans, readPgn } from "./chess";
import { seedGames } from "../data/seed";
import { parseRoute } from "./route";
import {
  coreMarkCount,
  createInitialState,
  ensureMark,
  setComment,
  setTaught,
  toggleMark,
} from "./state";
import {
  alternateLines,
  engineColumn,
  gameIntro,
  playedLine,
  prepareOpening,
  reviewOpening,
  sameMove,
  suitableColumn,
  suitableFrame,
  taughtLine,
} from "./talk";

const coachBanned = /最佳|第\s*[0-9一二三四五六七八九十]+\s*选|评分|[+-]\d+\.\d+/u;

describe("课前对话", () => {
  const game = seedGames.find((item) => item.id === "lin-center");
  const bishop = game?.positions.find((item) => item.id === "lin-center-bishop");
  const castle = game?.positions.find((item) => item.id === "lin-center-castle");
  if (!game || !bishop || !castle) throw new Error("缺少样例");

  it("保留原有地址，并单独打开课前对话", () => {
    expect(parseRoute("#/")).toEqual({ name: "students" });
    expect(parseRoute("#/settings")).toEqual({ name: "settings" });
    expect(parseRoute("#/talk")).toEqual({ name: "talk" });
    expect(parseRoute("#/students/lin")).toEqual({ name: "profile", studentId: "lin" });
    expect(parseRoute("#/students/lin/skills")).toEqual({ name: "skills", studentId: "lin" });
    expect(parseRoute("#/students/lin/games/lin-center")).toEqual({
      name: "review",
      studentId: "lin",
      gameId: "lin-center",
    });
    expect(parseRoute("#/students/lin/games/lin-center/preview")).toEqual({
      name: "preview",
      studentId: "lin",
      gameId: "lin-center",
    });
    expect(parseRoute("#/talk/lin")).toEqual({ name: "missing" });
  });

  it("关键局面把引擎偏爱和适合孩子分开，适合的原因只讲三样", () => {
    const engine = engineColumn(bishop);
    const suitable = suitableColumn(bishop);
    expect(engine?.san).toBe("b4");
    expect(suitable?.san).toBe("Bb3");
    expect(engine?.san).not.toBe(suitable?.san);
    expect(suitable?.reason).toBe(bishop.candidates.find((item) => item.suitable)?.suitableReason);
    expect(suitableFrame).toContain("计算负担");
    expect(suitableFrame).toContain("对攻");
    expect(suitableFrame).toContain("训练目标");
    expect(sameMove(bishop)).toBe(false);
    expect(sameMove(castle)).toBe(true);
    const text = [
      prepareOpening,
      reviewOpening("小林", game.title, bishop.title),
      gameIntro(game, "opening"),
      playedLine(bishop),
      suitableFrame,
      engine?.reason ?? "",
      suitable?.reason ?? "",
      ...alternateLines(bishop),
    ].join("\n");
    expect(prepareOpening).toContain("模型");
    expect(text).not.toMatch(coachBanned);
    expect(text).not.toMatch(/Capablanca|Kotov|Gobet|专项知识库/);
    expect(playedLine(bishop)).toContain("Re1");
    expect(alternateLines(bishop).some((line) => line.includes("Bb5"))).toBe(true);
  });

  it("教练可以改成建议之外的着法，并写进同一份草稿", () => {
    const state = createInitialState();
    const lesson = state.lessons["lin-center"];
    const read = readPgn(game.pgn);
    if (!lesson || !read.ok) throw new Error("缺少草稿");
    const legal = legalSans(read, bishop.ply);
    expect(legal).toContain("a4");
    expect(bishop.candidates.some((item) => item.san === "a4")).toBe(false);
    const taught = setTaught(lesson, bishop.id, { mode: "custom", san: "a4", character: "solid" });
    const commented = setComment(taught, bishop.id, "先看被盯着的象。");
    const unmarked = toggleMark(commented, "safety", bishop.id);
    const added = ensureMark(unmarked, {
      skillId: "tactic:pin",
      label: "战术 · 牵制",
      stanceId: "practice",
      evidence: "这盘先不谈牵制。",
      positionId: bishop.id,
      core: true,
      on: true,
    });
    expect(taughtLine(bishop, added.taught[bishop.id] ?? { mode: "none" }, legal)).toContain("建议之外");
    expect(taughtLine(bishop, added.taught[bishop.id] ?? { mode: "none" }, legal)).toContain("a4");
    expect(added.comments[bishop.id]).toBe("先看被盯着的象。");
    expect(added.marks.find((mark) => mark.skillId === "safety")?.on).toBe(false);
    expect(added.marks.find((mark) => mark.skillId === "tactic:pin")?.on).toBe(true);
    expect(coreMarkCount(added)).toBe(2);
    expect(taughtLine(bishop, { mode: "candidate", san: "Bb3" }, legal)).toContain("更适合这个孩子");
    expect(taughtLine(bishop, { mode: "none" }, legal)).toContain("不指定着法");
  });
});

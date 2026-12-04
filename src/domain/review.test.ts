import { describe, expect, it } from "vitest";
import { buildChart } from "./chart";
import { buildChildPreview, isChildSafe } from "./childView";
import { describeChoice, fenAt, legalSans, readPgn } from "./chess";
import { seedConventions, seedGames } from "../data/seed";
import { addTheme, createInitialState, importPgn, removeTheme } from "./state";

const banned = /最佳|引擎|评分|第\s*[0-9一二三四五六七八九十]+\s*选|亏了|专项知识库|[+-]\d+\.\d+/u;

describe("样例对局", () => {
  it("每盘预计算局面都能从 PGN 走到，候选着和孩子的着都合法", () => {
    for (const game of seedGames) {
      const read = readPgn(game.pgn);
      expect(read.ok, game.id).toBe(true);
      if (!read.ok) continue;
      for (const position of game.positions) {
        expect(fenAt(read, position.ply), position.id).toBe(position.fen);
        const legal = legalSans(read, position.ply);
        expect(legal, position.id).toContain(position.playedSan);
        for (const candidate of position.candidates) {
          expect(legal, `${position.id} ${candidate.san}`).toContain(candidate.san);
        }
      }
    }
  });

  it("1200 与 1600 对同一个两步杀的判断不同", () => {
    const lin = seedGames.find((game) => game.id === "lin-two")?.positions[0];
    const chen = seedGames.find((game) => game.id === "chen-two")?.positions[0];
    expect(lin?.fen).toBe(chen?.fen);
    expect(lin?.verdict.kind).toBe("beyond");
    expect(chen?.verdict.kind).toBe("mistake");
  });

  it("象被盯着时，引擎偏爱和适合孩子的不是同一步", () => {
    const position = seedGames.find((game) => game.id === "lin-center")?.positions[1];
    const engine = position?.candidates.find((candidate) => candidate.engine);
    const suitable = position?.candidates.find((candidate) => candidate.suitable);
    expect(engine?.san).toBe("b4");
    expect(suitable?.san).toBe("Bb3");
  });
});

describe("给孩子的预览", () => {
  const state = createInitialState();

  it("样例草稿不出现引擎、评分、名次和知识库占位", () => {
    for (const game of state.games.filter((item) => item.precomputed)) {
      const lesson = state.lessons[game.id];
      const read = readPgn(game.pgn);
      if (!lesson || !read.ok) continue;
      for (const position of game.positions) {
        const preview = buildChildPreview(
          position,
          lesson.focus,
          describeChoice(position, lesson.taught[position.id] ?? { mode: "none" }, legalSans(read, position.ply)),
          lesson.comments[position.id] ?? "",
        );
        const text = preview.paragraphs.join("\n");
        expect(text, position.id).not.toMatch(banned);
        expect(preview.warning, position.id).toBe("");
        expect(isChildSafe(text)).toBe(true);
      }
    }
  });

  it("思路成立时先肯定，再比较", () => {
    const game = state.games.find((item) => item.id === "lin-center");
    const position = game?.positions[0];
    const lesson = game ? state.lessons[game.id] : undefined;
    const read = game ? readPgn(game.pgn) : undefined;
    if (!game || !position || !lesson || !read?.ok) throw new Error("缺少样例");
    const preview = buildChildPreview(
      position,
      lesson.focus,
      describeChoice(position, lesson.taught[position.id] ?? { mode: "none" }, legalSans(read, position.ply)),
      "",
    );
    const text = preview.paragraphs.join("");
    expect(text.indexOf("说得通")).toBeGreaterThan(-1);
    expect(text.indexOf("说得通")).toBeLessThan(text.indexOf("更稳"));
  });

  it("漏看威胁时要求改，两步杀在 1200 不要求改，在 1600 要求看到", () => {
    const hang = previewOf("lin-center", "lin-center-bishop");
    const beyond = previewOf("lin-two", "lin-two-mate");
    const seen = previewOf("chen-two", "chen-two-mate");
    expect(hang).toContain("先看自己的子");
    expect(hang).toContain("更稳");
    expect(beyond).not.toContain("要改");
    expect(beyond).toContain("先不要求");
    expect(seen).toContain("应该看到");
    expect(seen).not.toContain("最佳");
  });

  it("主讲换成另一阶段时，只保留补充", () => {
    const game = state.games.find((item) => item.id === "lin-center");
    const position = game?.positions[1];
    const read = game ? readPgn(game.pgn) : undefined;
    if (!position || !read?.ok) throw new Error("缺少样例");
    const preview = buildChildPreview(
      position,
      "endgame",
      describeChoice(position, { mode: "candidate", san: "Bb3" }, legalSans(read, position.ply)),
      "",
    );
    const text = preview.paragraphs.join("");
    expect(text).toContain("只补充");
    expect(text).not.toContain("走之前要先看自己的子有没有被攻击");
  });

  it("教练可以改成建议之外的着法，最佳着不会进纸面", () => {
    const game = state.games.find((item) => item.id === "lin-center");
    const position = game?.positions[1];
    const read = game ? readPgn(game.pgn) : undefined;
    if (!position || !read?.ok) throw new Error("缺少样例");
    const legal = legalSans(read, position.ply);
    expect(legal).toContain("a4");
    expect(position.candidates.some((candidate) => candidate.san === "a4")).toBe(false);
    const teach = describeChoice(position, { mode: "custom", san: "a4", character: "solid" }, legal);
    expect(teach.outside).toBe(true);
    expect(teach.legal).toBe(true);
    const preview = buildChildPreview(position, "opening", teach, "这是最佳着。另一句可以留。");
    const text = preview.paragraphs.join("");
    expect(text).toContain("a4");
    expect(text).toContain("另一句可以留");
    expect(text).not.toContain("最佳");
    expect(preview.warning).toContain("没有放进");
  });
});

describe("技能图和教学约定", () => {
  it("没出现的残局不占一行，出现过的能找到证据", () => {
    const state = createInitialState();
    const lin = buildChart("lin", state);
    const chen = buildChart("chen", state);
    expect(lin.rows.some((row) => row.label.includes("车"))).toBe(false);
    expect(chen.rows.some((row) => row.label.includes("王和兵"))).toBe(false);
    const pawn = lin.rows.find((row) => row.skillId === "endgame:king-pawn");
    const rook = chen.rows.find((row) => row.skillId === "endgame:rook-cut");
    const tactic = chen.rows.find((row) => row.skillId === "tactic:deflection");
    expect(pawn?.cells.some((cell) => cell.evidence.includes("王和兵"))).toBe(true);
    expect(rook?.cells.some((cell) => cell.evidence.includes("切断"))).toBe(true);
    expect(tactic?.cells.some((cell) => cell.evidence.includes("引开"))).toBe(true);
    expect(lin.rows.some((row) => row.skillId === "safety")).toBe(true);
    expect(chen.rows.some((row) => row.skillId === "opening")).toBe(true);
    expect(chen.rows.some((row) => row.skillId === "thinking")).toBe(true);
    const time = lin.rows.find((row) => row.skillId === "time");
    expect(time?.core).toBe(false);
  });

  it("时限和战术主题可由教练增删，默认不含 3+20，也不写死 14 种", () => {
    const labels = seedConventions.timeControls.map((item) => item.label).join(" ");
    expect(labels).not.toMatch(/3\s*\+\s*20/);
    expect(labels).not.toContain("标准");
    expect(seedConventions.themes).toHaveLength(6);
    const added = addTheme(createInitialState(), "闪将");
    expect(added.conventions.themes).toHaveLength(7);
    const removed = removeTheme(added, "fork");
    expect(removed.conventions.themes.some((theme) => theme.id === "fork")).toBe(false);
  });

  it("新贴的 PGN 能读出棋盘和着法，但不带预计算", () => {
    const read = readPgn("1. e4 e5 2. Nf3 Nc6 *");
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    expect(read.moves.map((move) => move.san)).toEqual(["e4", "e5", "Nf3", "Nc6"]);
    const bad = readPgn("这不是谱");
    expect(bad.ok).toBe(false);
    const imported = importPgn(createInitialState(), "lin", "1. e4 e5 2. Nf3 *");
    expect(imported.ok).toBe(true);
    if (!imported.ok) return;
    const game = imported.state.games.find((item) => item.id === imported.gameId);
    expect(game?.precomputed).toBe(false);
    expect(game?.positions).toEqual([]);
  });
});

function previewOf(gameId: string, positionId: string): string {
  const state = createInitialState();
  const game = state.games.find((item) => item.id === gameId);
  const position = game?.positions.find((item) => item.id === positionId);
  const lesson = game ? state.lessons[game.id] : undefined;
  const read = game ? readPgn(game.pgn) : undefined;
  if (!position || !lesson || !read?.ok) throw new Error(positionId);
  return buildChildPreview(
    position,
    lesson.focus,
    describeChoice(position, lesson.taught[position.id] ?? { mode: "none" }, legalSans(read, position.ply)),
    lesson.comments[position.id] ?? "",
  ).paragraphs.join("");
}

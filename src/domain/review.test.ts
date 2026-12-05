import { describe, expect, it } from "vitest";
import { buildChart } from "./chart";
import { buildChildPreview, isChildSafe } from "./childView";
import { describeChoice, fenAt, legalSans, readPgn } from "./chess";
import {
  formatCitation,
  leaksLibraryCitation,
  libraryCitationIds,
  libraryCitations,
  resolveCitations,
} from "../data/library";
import { seedConventions, seedGames, seedStudents } from "../data/seed";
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

describe("专项知识库引用", () => {
  it("只有三条已核对条目，字段齐全，不把王的安全写成 Capablanca 的话", () => {
    expect(libraryCitations.map((item) => item.id)).toEqual([
      libraryCitationIds.capablanca,
      libraryCitationIds.kotov,
      libraryCitationIds.gobet,
    ]);
    for (const item of libraryCitations) {
      expect(item.theme.length).toBeGreaterThan(0);
      expect(item.entryName.length).toBeGreaterThan(0);
      expect(item.compiledUrl).toMatch(/^https:\/\/docs\.google\.com\/document\/d\//);
      expect(item.point.length).toBeGreaterThan(0);
      expect(item.disclaimer).toBe("参考框架，不是本产品标准。");
      expect(formatCitation(item)).toContain(`专项知识库 · ${item.theme} · ${item.entryName}。`);
      expect(formatCitation(item)).toContain(item.point);
      expect(formatCitation(item)).toContain(item.disclaimer);
      expect(leaksLibraryCitation(item.point)).toBe(true);
      expect(leaksLibraryCitation(item.entryName)).toBe(true);
      for (const sentence of item.point.split("。")) {
        if (sentence.trim().length > 0) expect(leaksLibraryCitation(sentence)).toBe(true);
      }
    }
    const capablanca = libraryCitations[0];
    expect(capablanca?.theme).toBe("经典书籍");
    expect(capablanca?.entryName).toContain("Capablanca");
    expect(capablanca?.entryName).toContain("Chess Fundamentals");
    expect(capablanca?.point).toContain("开局一般战略");
    expect(capablanca?.point).toContain("控制中心");
    expect(capablanca?.point).not.toContain("王的安全");
    expect(capablanca?.compiledUrl).toBe(
      "https://docs.google.com/document/d/1d1a5gIMB0DtPYdEZnh__GLEAeaRalxh1/edit",
    );
    const kotov = libraryCitations[1];
    expect(kotov?.point).toContain("候选着法");
    expect(kotov?.point).toContain("分析树");
    expect(kotov?.point).toContain("全书未收录");
    expect(kotov?.compiledUrl).toBe(
      "https://docs.google.com/document/d/16UBnM5K8zWJcVqkLeGp4YtL6qy_xd4Bz/edit",
    );
    const gobet = libraryCitations[2];
    expect(gobet?.theme).toBe("训练方法");
    expect(gobet?.point).toContain("1800");
    expect(gobet?.point).toContain("2400");
    expect(gobet?.point).toContain("由简到繁");
    expect(gobet?.point).toContain("不作为本产品的训练标准");
    expect(gobet?.compiledUrl).toBe(
      "https://docs.google.com/document/d/1b1YIOHkQ_sMmgucez8m74IRNBf-fhl02/edit",
    );
    expect(resolveCitations(["missing", libraryCitationIds.kotov]).map((item) => item.id)).toEqual([
      libraryCitationIds.kotov,
    ]);
    expect(leaksLibraryCitation("王先离开中心，计算少，也不对攻。")).toBe(false);
  });

  it("占位句已换成真实条目，Gobet 不挂到约 1200 的小林身上", () => {
    const texts = collectStrings({ seedGames, seedStudents, libraryCitations });
    expect(texts.some((text) => text.includes("专项知识库占位"))).toBe(false);
    expect(texts.some((text) => text.includes("库还没有条目，这不是引文"))).toBe(false);
    const linCastle = position("lin-center", "lin-center-castle");
    const linSuitable = linCastle.candidates.find((candidate) => candidate.suitable);
    expect(linSuitable?.citationIds).toEqual([libraryCitationIds.capablanca]);
    expect(linSuitable?.suitableReason).not.toMatch(/专项知识库|占位|Capablanca/);
    expect(linSuitable?.suitableReason).toContain("王");
    const linOpening = seedGames
      .find((game) => game.id === "lin-center")
      ?.marks.find((mark) => mark.skillId === "opening");
    expect(linOpening?.citationIds).toEqual([libraryCitationIds.capablanca]);
    const chenCastle = position("chen-develop", "chen-dev-castle");
    const chenSuitable = chenCastle.candidates.find((candidate) => candidate.suitable);
    expect(chenSuitable?.citationIds).toEqual([libraryCitationIds.capablanca]);
    expect(chenSuitable?.suitableReason).not.toMatch(/专项知识库|占位/);
    const chenGame = seedGames.find((game) => game.id === "chen-develop");
    expect(chenGame?.thinking.citationIds).toEqual([libraryCitationIds.kotov]);
    expect(chenGame?.marks.find((mark) => mark.skillId === "opening")?.citationIds).toEqual([
      libraryCitationIds.capablanca,
    ]);
    const chen = seedStudents.find((student) => student.id === "chen");
    expect(chen?.goalCitationIds).toEqual([libraryCitationIds.kotov, libraryCitationIds.gobet]);
    const chenTwo = position("chen-two", "chen-two-mate");
    expect(chenTwo.candidates.find((candidate) => candidate.san === "Qe8+")?.citationIds).toEqual([
      libraryCitationIds.kotov,
    ]);
    const linIds = collectStrings(seedGames.filter((game) => game.studentId === "lin")).join(" ");
    const linGoal = seedStudents.find((student) => student.id === "lin")?.goalCitationIds ?? [];
    expect(linIds.includes(libraryCitationIds.gobet)).toBe(false);
    expect(linGoal).toEqual([]);
  });

  it("给孩子的纸面不带文献，评语里的引文整句撤下", () => {
    const state = createInitialState();
    for (const game of state.games.filter((item) => item.precomputed)) {
      const lesson = state.lessons[game.id];
      const read = readPgn(game.pgn);
      if (!lesson || !read.ok) continue;
      for (const item of game.positions) {
        const preview = buildChildPreview(
          item,
          lesson.focus,
          describeChoice(item, lesson.taught[item.id] ?? { mode: "none" }, legalSans(read, item.ply)),
          lesson.comments[item.id] ?? "",
        );
        const text = preview.paragraphs.join("\n");
        expect(leaksLibraryCitation(text), item.id).toBe(false);
        expect(text, item.id).not.toMatch(/专项知识库|Capablanca|Kotov|Gobet|Jansen|编译页/);
      }
    }
    const game = state.games.find((item) => item.id === "lin-center");
    const item = game?.positions.find((position) => position.id === "lin-center-castle");
    const read = game ? readPgn(game.pgn) : undefined;
    const citation = libraryCitations.find((entry) => entry.id === libraryCitationIds.capablanca);
    if (!game || !item || !read?.ok || !citation) throw new Error("缺少样例");
    const preview = buildChildPreview(
      item,
      "opening",
      describeChoice(item, { mode: "candidate", san: "O-O" }, legalSans(read, item.ply)),
      formatCitation(citation),
    );
    expect(preview.paragraphs.join("")).not.toMatch(/Capablanca|专项知识库|First Principles|参考框架/);
    expect(preview.warning).toContain("没有放进");
    expect(isChildSafe(formatCitation(citation))).toBe(false);
    const titled = buildChildPreview(
      item,
      "opening",
      describeChoice(item, { mode: "candidate", san: "O-O" }, legalSans(read, item.ply)),
      "可以对照《My System》里的计划。",
    );
    expect(titled.paragraphs.join("")).not.toMatch(/My System|《/);
    expect(titled.warning).toContain("没有放进");
  });
});

function position(gameId: string, positionId: string) {
  const found = seedGames.find((game) => game.id === gameId)?.positions.find((item) => item.id === positionId);
  if (!found) throw new Error(positionId);
  return found;
}

function collectStrings(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap((item) => collectStrings(item));
  if (value && typeof value === "object") return Object.values(value).flatMap((item) => collectStrings(item));
  return [];
}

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

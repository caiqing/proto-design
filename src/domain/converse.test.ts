import { describe, expect, it } from "vitest";
import { legalSans, readPgn } from "./chess";
import { replyToUtterance, resolveGameAction, resolveMoveAction, type ConverseContext } from "./converse";
import { createInitialState } from "./state";
import type { Game, LessonState, Position, Student } from "./types";

const coachBanned = /最佳|第\s*[0-9一二三四五六七八九十]+\s*选|评分|[+-]\d+\.\d+/u;

describe("自然语言课前对话", () => {
  const state = createInitialState();
  const student = must(state.students.find((item) => item.id === "lin"));
  const game = must(state.games.find((item) => item.id === "lin-center"));
  const bishop = must(game.positions.find((item) => item.id === "lin-center-bishop"));
  const lesson = must(state.lessons[game.id]);
  const read = readPgn(game.pgn);
  if (!read.ok) throw new Error("谱读不下来");
  const legal = legalSans(read, bishop.ply);

  it("帮小林准备时给出选谱或贴 PGN 的一次性表单", () => {
    const reply = replyToUtterance("帮小林准备下一节课", prepare(state), "form-1");
    expect(reply.source).toBe("sample");
    if (reply.source !== "sample") return;
    const wire = JSON.stringify(reply.messages);
    expect(wire).toContain("createSurface");
    expect(wire).toContain("updateComponents");
    expect(wire).toContain("updateDataModel");
    expect(wire).toContain("中心开局，象被盯着");
    expect(wire).toContain("或贴上 PGN");
    expect(reply.studentId).toBe("lin");
    expect(reply.lines.join("\n")).not.toMatch(coachBanned);
  });

  it("选定样例对局后用话写清引擎偏爱和更适合的着法", () => {
    const chosen = resolveGameAction({ gameId: ["lin-center"], pgn: "", studentId: "lin" }, prepare(state));
    expect(chosen.ok).toBe(true);
    if (!chosen.ok) return;
    const text = chosen.reply.lines.join("\n");
    expect(text).toContain("引擎更偏爱");
    expect(text).toContain("更适合这个孩子");
    expect(text).toContain("b4");
    expect(text).toContain("Bb3");
    expect(text).toContain("计算负担");
    expect(text).toContain("对攻");
    expect(text).toContain("训练目标");
    expect(text).not.toMatch(coachBanned);
    expect(chosen.reply.messages).toEqual([]);
    expect(chosen.reply.positionId).toBe(game.initialPositionId);
  });

  it("选着的表单允许改写成建议之外的着法，对话也可以直接改", () => {
    const ctx = atBishop(state, student, game, lesson, bishop, legal);
    const form = replyToUtterance("选着", ctx, "form-2");
    expect(form.source).toBe("sample");
    if (form.source !== "sample") return;
    const wire = JSON.stringify(form.messages);
    expect(wire).toContain("__custom__");
    expect(wire).toContain("__none__");
    expect(wire).toContain("Bb3");
    const spoken = replyToUtterance("这节改成 a4", ctx, "form-3");
    expect(spoken.source).toBe("sample");
    if (spoken.source !== "sample") return;
    const effect = spoken.effects.find((item) => item.type === "lesson");
    expect(effect?.type).toBe("lesson");
    if (effect?.type !== "lesson") return;
    expect(effect.lesson.taught[bishop.id]).toEqual({ mode: "custom", san: "a4", character: "solid" });
    expect(spoken.lines.join("\n")).toContain("建议之外");
    const submitted = resolveMoveAction(
      { choice: ["__custom__"], customSan: "a4", character: ["solid"], comment: "先看被攻击的子。" },
      ctx,
    );
    expect(submitted.ok).toBe(true);
    if (!submitted.ok) return;
    const lessonEffect = submitted.reply.effects.find((item) => item.type === "lesson");
    if (lessonEffect?.type !== "lesson") throw new Error("没有写入草稿");
    expect(lessonEffect.lesson.taught[bishop.id]).toMatchObject({ mode: "custom", san: "a4" });
    expect(lessonEffect.lesson.comments[bishop.id]).toBe("先看被攻击的子。");
    expect(submitted.reply.messages).toEqual([]);
  });

  it("技能标记用一次性表单，跟踪图用话打开", () => {
    const ctx = atBishop(state, student, game, lesson, bishop, legal);
    const form = replyToUtterance("给技能打标记", ctx, "form-4");
    expect(form.source).toBe("sample");
    if (form.source !== "sample") return;
    const wire = JSON.stringify(form.messages);
    expect(wire).toContain("安全性");
    expect(wire).toContain("开局原则");
    const chart = replyToUtterance("看技能跟踪图", ctx, "form-5");
    expect(chart.source).toBe("sample");
    if (chart.source !== "sample") return;
    expect(chart.chart).toBe("show");
    expect(chart.messages).toEqual([]);
  });

  it("请模型不把样例回复标成模型结果", () => {
    const ctx = atBishop(state, student, game, lesson, bishop, legal);
    expect(replyToUtterance("请模型写建议", ctx, "form-6")).toEqual({ source: "model-suggest" });
    expect(replyToUtterance("请模型接着说", ctx, "form-7")).toEqual({ source: "model-converse" });
  });

  it("复盘页里不要求重选这盘棋", () => {
    const ctx = atBishop(state, student, game, lesson, bishop, legal);
    const reply = replyToUtterance("导入一盘棋", ctx, "form-8");
    expect(reply.source).toBe("sample");
    if (reply.source !== "sample") return;
    expect(reply.messages).toEqual([]);
    expect(reply.lines.join("\n")).toContain("不必再选一次");
    const looked = replyToUtterance("看象正被盯着", ctx, "form-9");
    expect(looked.source).toBe("sample");
    if (looked.source !== "sample") return;
    expect(looked.positionId).toBe(bishop.id);
    expect(looked.lines.join("\n")).toContain("引擎更偏爱");
  });
});

function prepare(state: ReturnType<typeof createInitialState>): ConverseContext {
  return {
    mode: "prepare",
    students: state.students,
    games: state.games,
    lessons: state.lessons,
    student: null,
    game: null,
    lesson: null,
    position: null,
    legal: [],
  };
}

function atBishop(
  state: ReturnType<typeof createInitialState>,
  student: Student,
  game: Game,
  lesson: LessonState,
  position: Position,
  legal: string[],
): ConverseContext {
  return {
    mode: "review",
    students: state.students,
    games: state.games,
    lessons: state.lessons,
    student,
    game,
    lesson,
    position,
    legal,
  };
}

function must<T>(value: T | undefined): T {
  if (!value) throw new Error("缺少样例");
  return value;
}

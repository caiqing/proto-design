import type { A2uiMessage, SurfaceChoices } from "../../shared/a2ui.ts";
import { gameSurface, moveSurface, skillsSurface } from "../../shared/a2ui.ts";
import { legalSans, readPgn } from "./chess";
import { characterLabel, phaseLabel } from "./labels";
import type { MoveCharacter } from "./types";
import {
  addableSkillOptions,
  coreMarkCount,
  ensureMark,
  importPgn,
  setComment,
  setFocus,
  setLessonPosition,
  setMarkEvidence,
  setTaught,
  setThinkingOn,
  toggleMark,
  updateLesson,
} from "./state";
import {
  alternateLines,
  canTeach,
  engineColumn,
  gameIntro,
  playedLine,
  rawWaiting,
  sameMove,
  suitableColumn,
  suitableFrame,
  taughtLine,
} from "./talk";
import type { CoachState, Game, LessonState, Phase, Position, Student, TaughtChoice } from "./types";

export type ConverseContext = {
  mode: "prepare" | "review";
  students: Student[];
  games: Game[];
  lessons: Record<string, LessonState>;
  student: Student | null;
  game: Game | null;
  lesson: LessonState | null;
  position: Position | null;
  legal: string[];
};

export type TalkEffect = { type: "lesson"; gameId: string; lesson: LessonState } | { type: "import-pgn"; studentId: string; pgn: string };

export type SampleReply = {
  source: "sample";
  lines: string[];
  messages: A2uiMessage[];
  effects: TalkEffect[];
  chart: "show" | "hide" | "keep";
  citationIds: string[];
  studentId: string | null;
  gameId: string | null;
  positionId: string | null;
};

export type UtteranceReply = SampleReply | { source: "model-suggest" } | { source: "model-converse" };

const prepareHelp =
  "可以说「帮小林准备下一节课」，或「导入一盘棋」。已经在看一局时，可以说局面的名字、「选着」、「评语改成……」，或「给技能打标记」。";

const reviewHelp = "这边正在看这盘棋。可以说局面的名字、「选着」、「给技能打标记」，或「看技能跟踪图」。";

const characters: { id: MoveCharacter; label: string }[] = [
  { id: "solid", label: "更稳" },
  { id: "sharp", label: "更激烈" },
  { id: "simple", label: "更简化" },
  { id: "heavy", label: "计算负担更重" },
];

export function replyToUtterance(utterance: string, ctx: ConverseContext, surfaceId: string): UtteranceReply {
  const text = utterance.trim();
  if (/请模型写建议|请模型写这个局面|请模型标出/.test(text)) return { source: "model-suggest" };
  if (/请模型/.test(text)) return { source: "model-converse" };
  if (/跟踪图|技能图/.test(text)) return showChart(ctx);
  if (/技能标记|打标记|标技能/.test(text)) return skillForm(ctx, surfaceId);
  if (/选着|确认着法|改写着法|用表单选/.test(text)) return moveForm(ctx, surfaceId);
  if (/不指定/.test(text)) return teachNone(ctx);
  const comment = /评语(?:改成|改为|是|：|:)\s*(.+)$/.exec(text);
  if (comment?.[1]) return writeComment(ctx, comment[1].trim());
  if (/改评语|写评语/.test(text)) return moveForm(ctx, surfaceId);
  const taught = teachFromUtterance(text, ctx, surfaceId);
  if (taught) return taught;
  const opened = openFromUtterance(text, ctx);
  if (opened) return opened;
  const focus = /主讲(开局|中局|残局)/.exec(text);
  if (focus?.[1]) return setMainFocus(ctx, focus[1]);
  const marked = markFromUtterance(text, ctx);
  if (marked) return marked;
  if (/准备|下一节|导入|贴|选谱|一盘棋|PGN|pgn/.test(text)) return gameForm(ctx, text, surfaceId);
  const named = matchGameTitle(text, ctx.games);
  if (named) return selectNamedGame(ctx, named);
  return sample({ lines: [ctx.mode === "review" ? reviewHelp : prepareHelp] });
}

export function resolveGameAction(
  actionContext: Record<string, unknown>,
  ctx: ConverseContext,
): { ok: false; line: string } | { ok: true; reply: SampleReply } {
  const pgn = typeof actionContext.pgn === "string" ? actionContext.pgn.trim() : "";
  const studentId = firstId(actionContext.studentId) || ctx.student?.id || "";
  if (pgn) {
    if (!studentId || !ctx.students.some((student) => student.id === studentId)) {
      return { ok: false, line: "先选定学员，再导入这盘谱。" };
    }
    if (ctx.mode === "review") {
      return { ok: false, line: "这边对话停在当前这盘。要导入另一盘，去课前对话。" };
    }
    const read = readPgn(pgn);
    if (!read.ok) return { ok: false, line: read.error };
    return {
      ok: true,
      reply: sample({
        lines: [rawWaiting],
        effects: [{ type: "import-pgn", studentId, pgn }],
        studentId,
        chart: "hide",
      }),
    };
  }
  const gameId = firstId(actionContext.gameId);
  const game = ctx.games.find((item) => item.id === gameId);
  if (!game) return { ok: false, line: "先选一盘已有电子谱，或贴上 PGN。" };
  if (ctx.mode === "review" && game.id !== ctx.game?.id) {
    return { ok: false, line: "这边对话停在当前这盘。要换局，去课前对话或打开那一局。" };
  }
  return { ok: true, reply: describeGame(game, lessonFor(ctx, game), ctx.students) };
}

export function resolveMoveAction(
  actionContext: Record<string, unknown>,
  ctx: ConverseContext,
): { ok: false; line: string } | { ok: true; reply: SampleReply } {
  if (!ctx.game || !ctx.lesson || !ctx.position || !canTeach(ctx.position)) {
    return { ok: false, line: "先打开一个要教的局面，再写着法。" };
  }
  const choiceId = firstId(actionContext.choice);
  const customSan = typeof actionContext.customSan === "string" ? actionContext.customSan.trim() : "";
  const character = readCharacter(firstId(actionContext.character));
  const comment = typeof actionContext.comment === "string" ? actionContext.comment : "";
  let choice: TaughtChoice;
  if (choiceId === "__none__") choice = { mode: "none" };
  else if (choiceId === "__custom__" || (!choiceId && customSan)) {
    const san = customSan;
    if (!san || !ctx.legal.includes(san)) return { ok: false, line: "这步在当前局面走不了。表还留着，可以改一句。" };
    choice = { mode: "custom", san, character };
  } else if (ctx.position.candidates.some((candidate) => candidate.san === choiceId)) {
    choice = { mode: "candidate", san: choiceId };
  } else {
    return { ok: false, line: "先选一步，或写下建议之外的合法着法。表还留着。" };
  }
  let lesson = setTaught(ctx.lesson, ctx.position.id, choice);
  lesson = setComment(lesson, ctx.position.id, comment);
  return {
    ok: true,
    reply: sample({
      lines: taughtAck(ctx.position, choice, ctx.legal, comment),
      effects: [{ type: "lesson", gameId: ctx.game.id, lesson }],
      positionId: ctx.position.id,
      chart: "hide",
    }),
  };
}

export function resolveSkillAction(
  actionContext: Record<string, unknown>,
  ctx: ConverseContext,
): { ok: false; line: string } | { ok: true; reply: SampleReply } {
  const position = currentPosition(ctx);
  if (!ctx.game || !ctx.lesson || !position) return { ok: false, line: "先选定一盘有草稿的棋，再打技能标记。" };
  const selected = stringList(actionContext.skillIds);
  if (selected.length === 0) return { ok: false, line: "先勾上要标的技能。表还留着。" };
  const evidence = typeof actionContext.evidence === "string" ? actionContext.evidence : "";
  const lesson = lessonWithSkills(ctx.lesson, position.id, selected, evidence, skillOptions(ctx.game, ctx.lesson));
  const count = coreMarkCount(lesson);
  return {
    ok: true,
    reply: sample({
      lines: [
        `已按这张表写入草稿，核心 ${String(count)} 项。通常一节 2 到 3 项。约定分和引擎偏好无关。`,
        "技能跟踪图在下面。样例。格子里是教学约定，不是引擎评估。",
      ],
      effects: [{ type: "lesson", gameId: ctx.game.id, lesson }],
      chart: "show",
      positionId: position.id,
    }),
  };
}

export function applyTalkEffects(
  state: CoachState,
  effects: readonly TalkEffect[],
): { state: CoachState; importedGameId: string; error: string } {
  let next = state;
  let importedGameId = "";
  let error = "";
  for (const effect of effects) {
    switch (effect.type) {
      case "lesson":
        next = updateLesson(next, effect.gameId, effect.lesson);
        break;
      case "import-pgn": {
        if (error) break;
        const result = importPgn(next, effect.studentId, effect.pgn);
        if (!result.ok) {
          error = result.error;
          break;
        }
        next = result.state;
        importedGameId = result.gameId;
        break;
      }
      default: {
        const neverEffect: never = effect;
        void neverEffect;
      }
    }
  }
  return { state: next, importedGameId, error };
}

export function choiceSnapshot(ctx: ConverseContext): SurfaceChoices {
  const game = ctx.game;
  const student = ctx.student;
  const games = (student ? ctx.games.filter((item) => item.studentId === student.id) : ctx.games).map((item) => ({
    id: item.id,
    title: student ? item.title : `${studentName(ctx, item.studentId)} · ${item.title}`,
    sample: item.precomputed,
  }));
  const position = currentPosition(ctx);
  const lesson = ctx.lesson;
  const taught = position && lesson ? lesson.taught[position.id] : undefined;
  return {
    studentId: student?.id ?? "",
    students: ctx.students.map((item) => ({ id: item.id, name: item.name })),
    games,
    moves:
      position?.candidates.map((candidate) => ({
        san: candidate.san,
        gloss: candidate.gloss,
        engine: candidate.engine,
        suitable: candidate.suitable,
      })) ?? [],
    comment: position && lesson ? (lesson.comments[position.id] ?? "") : "",
    customSan: taught?.mode === "custom" ? taught.san : "",
    selectedMove: taught?.mode === "candidate" ? taught.san : taught?.mode === "custom" ? "__custom__" : taught?.mode === "none" ? "__none__" : "",
    selectedCharacter: taught?.mode === "custom" ? taught.character : "solid",
    skills: game && lesson ? skillOptions(game, lesson).map((item) => ({ id: item.skillId, label: item.label })) : [],
    selectedSkills: game && lesson ? selectedSkillIds(lesson, skillOptions(game, lesson)) : [],
  };
}

function gameForm(ctx: ConverseContext, text: string, surfaceId: string): SampleReply {
  if (ctx.mode === "review") {
    return sample({ lines: ["这边已经在看这盘棋，不必再选一次。直接说局面、着法、评语或技能标记。要另开一盘，去课前对话。"] });
  }
  const named = matchStudent(text, ctx.students) ?? ctx.student;
  const choices = choiceSnapshot({ ...ctx, student: named });
  const who = named ? `${named.name}，样例。${named.ratingLabel}。当前训练目标：${named.goal}` : "先选定样例学员，再选谱或贴 PGN。";
  return sample({
    lines: [`${who}。选一盘已有电子谱，或把 PGN 贴在这张表里。填完就收回。`],
    messages: gameSurface(surfaceId, choices),
    studentId: named?.id ?? null,
    chart: "hide",
  });
}

function selectNamedGame(ctx: ConverseContext, game: Game): SampleReply {
  if (ctx.mode === "review" && game.id !== ctx.game?.id) {
    return sample({ lines: [`「${game.title}」不在这边。这边对话仍停在当前这盘。`] });
  }
  return describeGame(game, lessonFor(ctx, game), ctx.students);
}

function describeGame(game: Game, lesson: LessonState | null, students: Student[]): SampleReply {
  const student = students.find((item) => item.id === game.studentId) ?? null;
  if (!game.precomputed || !lesson) {
    return sample({
      lines: [rawWaiting],
      studentId: student?.id ?? game.studentId,
      gameId: game.id,
      chart: "hide",
    });
  }
  const positionId = lesson.positionId || game.initialPositionId || game.positions[0]?.id || "";
  const nextLesson = positionId ? setLessonPosition(lesson, positionId) : lesson;
  const lines = [gameIntro(game, nextLesson.focus)];
  const citationIds: string[] = [];
  for (const position of game.positions) {
    lines.push(narratePosition(game, position, nextLesson));
    const suitable = suitableColumn(position);
    for (const id of suitable?.citationIds ?? []) citationIds.push(id);
  }
  lines.push("要看其中一个局面，直接说名字。要定这节教的着法，说「选着」。要打标记，说「给技能打标记」。");
  return sample({
    lines,
    effects: [{ type: "lesson", gameId: game.id, lesson: nextLesson }],
    citationIds,
    studentId: game.studentId,
    gameId: game.id,
    positionId: positionId || null,
    chart: "hide",
  });
}

function openFromUtterance(text: string, ctx: ConverseContext): SampleReply | null {
  if (!ctx.game) return null;
  if (/关键局面/.test(text)) {
    if (!ctx.game.precomputed || !ctx.lesson) return sample({ lines: [rawWaiting] });
    return describeGame(ctx.game, ctx.lesson, ctx.students);
  }
  const named = matchPositionTitle(text, ctx.game.positions);
  if (named) return openPosition(ctx, named);
  if (/象/.test(text) && /盯/.test(text) && !matchGameTitle(text, [ctx.game])) {
    const bishop = ctx.game.positions.find((position) => position.title.includes("象"));
    if (bishop) return openPosition(ctx, bishop);
  }
  if (/这个局面|当前局面|候选/.test(text) && ctx.position) return openPosition(ctx, ctx.position);
  return null;
}

function openPosition(ctx: ConverseContext, position: Position): SampleReply {
  if (!ctx.game || !ctx.lesson) return sample({ lines: [prepareHelp] });
  const lesson = setLessonPosition(ctx.lesson, position.id);
  const suitable = suitableColumn(position);
  return sample({
    lines: [narratePosition(ctx.game, position, lesson), "要改着法或评语，直接说，或说「选着」用一次性表单。"],
    effects: [{ type: "lesson", gameId: ctx.game.id, lesson }],
    citationIds: suitable?.citationIds ?? [],
    positionId: position.id,
    gameId: ctx.game.id,
    chart: "hide",
  });
}

function moveForm(ctx: ConverseContext, surfaceId: string): SampleReply {
  const position = currentPosition(ctx);
  if (!ctx.game || !ctx.lesson || !position) return sample({ lines: ["先选定局面，再说「选着」。"] });
  if (!canTeach(position)) return sample({ lines: ["这个局面不指定着法。"] });
  return sample({
    lines: ["选这节要教的着法，或改写成建议之外的着法。填完表就收回，也可以不用表，直接把着法说出来。"],
    messages: moveSurface(surfaceId, choiceSnapshot({ ...ctx, position })),
    positionId: position.id,
    chart: "hide",
  });
}

function skillForm(ctx: ConverseContext, surfaceId: string): SampleReply {
  const position = currentPosition(ctx);
  if (!ctx.game || !ctx.lesson || !position) return sample({ lines: ["先选定一盘有草稿的棋，再给技能打标记。"] });
  if (!ctx.game.precomputed) return sample({ lines: [rawWaiting] });
  return sample({
    lines: ["给这节打标记。通常 2 到 3 项。填完就收回。"],
    messages: skillsSurface(surfaceId, choiceSnapshot({ ...ctx, position })),
    positionId: position.id,
    chart: "hide",
  });
}

function showChart(ctx: ConverseContext): SampleReply {
  if (!ctx.student) return sample({ lines: ["先选定学员，再看技能跟踪图。"] });
  return sample({
    lines: [`${ctx.student.name}的技能跟踪在下面。样例。格子里是教学约定的说法，不是引擎评估。约定分不能拿来算亏了几分。`],
    chart: "show",
  });
}

function teachNone(ctx: ConverseContext): SampleReply {
  if (!ctx.game || !ctx.lesson || !ctx.position || !canTeach(ctx.position)) {
    return sample({ lines: ["先打开一个要教的局面。"] });
  }
  const choice: TaughtChoice = { mode: "none" };
  const lesson = setTaught(ctx.lesson, ctx.position.id, choice);
  return sample({
    lines: taughtAck(ctx.position, choice, ctx.legal, ctx.lesson.comments[ctx.position.id] ?? ""),
    effects: [{ type: "lesson", gameId: ctx.game.id, lesson }],
    positionId: ctx.position.id,
  });
}

function writeComment(ctx: ConverseContext, comment: string): SampleReply {
  if (!ctx.game || !ctx.lesson || !ctx.position || !canTeach(ctx.position)) {
    return sample({ lines: ["先打开一个要教的局面，再写评语。"] });
  }
  const lesson = setComment(ctx.lesson, ctx.position.id, comment);
  return sample({
    lines: [`评语已写成：${comment}`, "这句在决定区的评语里，是同一份草稿。"],
    effects: [{ type: "lesson", gameId: ctx.game.id, lesson }],
    positionId: ctx.position.id,
  });
}

function teachFromUtterance(text: string, ctx: ConverseContext, surfaceId: string): SampleReply | null {
  if (!ctx.game || !ctx.lesson || !ctx.position || !canTeach(ctx.position)) return null;
  const wants =
    /教|改成|写成|就用|改教/.test(text) ||
    ctx.position.candidates.some((candidate) => text.trim().toLowerCase() === candidate.san.toLowerCase()) ||
    ctx.legal.some((san) => text.trim().toLowerCase() === san.toLowerCase());
  if (!wants) return null;
  if (/引擎更偏爱/.test(text)) {
    const engine = engineColumn(ctx.position);
    if (!engine) return sample({ lines: ["这一栏没有单独的着法。"] });
    return commitTaught(ctx, { mode: "candidate", san: engine.san });
  }
  if (/更适合/.test(text)) {
    const suitable = suitableColumn(ctx.position);
    if (!suitable) return sample({ lines: ["这一栏没有单独的着法。"] });
    return commitTaught(ctx, { mode: "candidate", san: suitable.san });
  }
  const san = findSan(text, ctx.position, ctx.legal);
  if (!san) return moveForm(ctx, surfaceId);
  if (ctx.position.candidates.some((candidate) => candidate.san === san)) {
    return commitTaught(ctx, { mode: "candidate", san });
  }
  return commitTaught(ctx, { mode: "custom", san, character: "solid" });
}

function commitTaught(ctx: ConverseContext, choice: TaughtChoice): SampleReply {
  if (!ctx.game || !ctx.lesson || !ctx.position) return sample({ lines: [prepareHelp] });
  if (choice.mode === "custom" && !ctx.legal.includes(choice.san)) {
    return sample({ lines: [`${choice.san} 在当前局面走不了。可以说「选着」，在表里改。`] });
  }
  const lesson = setTaught(ctx.lesson, ctx.position.id, choice);
  return sample({
    lines: taughtAck(ctx.position, choice, ctx.legal, ctx.lesson.comments[ctx.position.id] ?? ""),
    effects: [{ type: "lesson", gameId: ctx.game.id, lesson }],
    positionId: ctx.position.id,
  });
}

function setMainFocus(ctx: ConverseContext, label: string): SampleReply {
  if (!ctx.game || !ctx.lesson) return sample({ lines: ["先选定一盘棋，再定这节主讲哪一段。"] });
  const phase: Phase = label === "中局" ? "middlegame" : label === "残局" ? "endgame" : "opening";
  const lesson = setFocus(ctx.lesson, phase);
  return sample({
    lines: [`这节主讲${phaseLabel(phase)}。另外两段只补充。草稿里的「这节主讲」已一起改。`],
    effects: [{ type: "lesson", gameId: ctx.game.id, lesson }],
  });
}

function markFromUtterance(text: string, ctx: ConverseContext): SampleReply | null {
  if (!ctx.game || !ctx.lesson) return null;
  const position = currentPosition(ctx);
  if (!position) return null;
  const off = /^(?:不标|去掉)(.+)$/.exec(text.trim());
  const on = /^(?:标上|加上|记下)(.+)$/.exec(text.trim());
  const phrase = (off?.[1] ?? on?.[1] ?? "").trim();
  if (!phrase) return null;
  const options = skillOptions(ctx.game, ctx.lesson);
  const option = options.find((item) => item.skillId !== "thinking" && (phrase.includes(item.label) || item.label.includes(phrase)));
  if (!option) return null;
  const selected = new Set(selectedSkillIds(ctx.lesson, options));
  if (off) selected.delete(option.skillId);
  else selected.add(option.skillId);
  const lesson = lessonWithSkills(ctx.lesson, position.id, [...selected], "", options);
  return sample({
    lines: [
      off ? `这节先不标${option.label}。` : `标上${option.label}。`,
      `核心 ${String(coreMarkCount(lesson))} 项。要一次改几项，说「给技能打标记」。`,
    ],
    effects: [{ type: "lesson", gameId: ctx.game.id, lesson }],
    positionId: position.id,
  });
}

function narratePosition(game: Game, position: Position, lesson: LessonState): string {
  const legal = legals(game, position.ply);
  const lines = [`局面「${position.title}」，${phaseLabel(position.phase)}。`, playedLine(position)];
  if (!canTeach(position)) {
    lines.push("这是对照，不讲成课，这里不指定着法。");
    return lines.join("\n");
  }
  const engine = engineColumn(position);
  const suitable = suitableColumn(position);
  lines.push(suitableFrame);
  lines.push(
    engine
      ? `引擎更偏爱的：${engine.gloss}（${engine.san}），${characterLabel(engine.character)}。${engine.reason}`
      : "引擎更偏爱的：这一栏没有单独的着法。",
  );
  lines.push(
    suitable
      ? `更适合这个孩子的：${suitable.gloss}（${suitable.san}），${characterLabel(suitable.character)}。${suitable.reason}`
      : "更适合这个孩子的：这一栏没有单独的着法。",
  );
  const alternates = alternateLines(position);
  if (alternates.length > 0) lines.push(`另外可以对照的着法：${alternates.join("")}`);
  if (sameMove(position)) lines.push("同一步。上面是引擎的理由，下面是适合这个孩子的理由。");
  const choice = lesson.taught[position.id] ?? { mode: "none" as const };
  lines.push(taughtLine(position, choice, legal));
  const comment = (lesson.comments[position.id] ?? "").trim();
  lines.push(comment ? `评语：${comment}` : "评语还没写。");
  return lines.join("\n");
}

function taughtAck(position: Position, choice: TaughtChoice, legal: string[], comment: string): string[] {
  const lines = [taughtLine(position, choice, legal)];
  if (choice.mode === "none") lines.push("系统建议还留着，没有变成必须选的一项。");
  else if (choice.mode === "custom" && !position.candidates.some((candidate) => candidate.san === choice.san)) {
    lines.push("这步不在系统建议里，草稿按你写的着法。决定区会停在同一步。");
  } else lines.push("已写入同一份草稿。可以再改成建议之外的着法，也可以这节不指定。");
  lines.push(comment.trim() ? `评语：${comment.trim()}` : "评语还没写。");
  return lines;
}

function lessonWithSkills(
  lesson: LessonState,
  positionId: string,
  selectedIds: readonly string[],
  evidence: string,
  options: readonly { skillId: string; label: string; core: boolean }[],
): LessonState {
  const selected = new Set(selectedIds);
  let next = setThinkingOn(lesson, selected.has("thinking"));
  const note = evidence.trim();
  for (const option of options) {
    if (option.skillId === "thinking") continue;
    const want = selected.has(option.skillId);
    const existing = next.marks.find((mark) => mark.skillId === option.skillId);
    if (!existing && want) {
      next = ensureMark(next, {
        skillId: option.skillId,
        label: option.label,
        stanceId: "practice",
        evidence: note,
        positionId,
        core: option.core,
        on: true,
      });
    } else if (existing && existing.on !== want) {
      next = toggleMark(next, option.skillId, existing.positionId);
    }
    if (want && note) {
      const mark = next.marks.find((item) => item.skillId === option.skillId);
      if (mark) next = setMarkEvidence(next, option.skillId, mark.positionId, note);
    }
  }
  return next;
}

function skillOptions(game: Game, lesson: LessonState): { skillId: string; label: string; core: boolean }[] {
  const existing = lesson.marks.map((mark) => ({ skillId: mark.skillId, label: mark.label, core: mark.core }));
  const extra = addableSkillOptions(game.endgames, []).filter(
    (option) => !existing.some((item) => item.skillId === option.skillId),
  );
  return [...existing, ...extra.slice(0, 1), { skillId: "thinking", label: "思考过程，由教练标", core: true }];
}

function selectedSkillIds(lesson: LessonState, options: readonly { skillId: string }[]): string[] {
  const ids = lesson.marks.filter((mark) => mark.on && options.some((option) => option.skillId === mark.skillId)).map((mark) => mark.skillId);
  if (lesson.thinkingOn) ids.push("thinking");
  return ids;
}

function currentPosition(ctx: ConverseContext): Position | null {
  if (ctx.position) return ctx.position;
  if (!ctx.game || !ctx.lesson) return null;
  return ctx.game.positions.find((position) => position.id === ctx.lesson?.positionId) ?? ctx.game.positions[0] ?? null;
}

function lessonFor(ctx: ConverseContext, game: Game): LessonState | null {
  return ctx.lessons[game.id] ?? null;
}

function findSan(text: string, position: Position, legal: string[]): string | null {
  const compact = text.replace(/\s+/g, "");
  const pool = [...new Set([...position.candidates.map((candidate) => candidate.san), ...legal])].sort(
    (left, right) => right.length - left.length,
  );
  for (const san of pool) {
    if (san.length < 2) continue;
    if (compact.toLowerCase().includes(san.toLowerCase())) return san;
  }
  for (const candidate of position.candidates) {
    if (candidate.gloss && compact.includes(candidate.gloss)) return candidate.san;
  }
  if (compact.includes("易位")) {
    const castle = position.candidates.find((candidate) => candidate.san === "O-O" || candidate.gloss.includes("易位"));
    if (castle) return castle.san;
  }
  return null;
}

function matchStudent(text: string, students: readonly Student[]): Student | null {
  return students.find((student) => text.includes(student.name)) ?? null;
}

function matchGameTitle(text: string, games: readonly Game[]): Game | null {
  return [...games].filter((game) => text.includes(game.title)).sort((left, right) => right.title.length - left.title.length)[0] ?? null;
}

function matchPositionTitle(text: string, positions: readonly Position[]): Position | null {
  return (
    [...positions].filter((position) => text.includes(position.title)).sort((left, right) => right.title.length - left.title.length)[0] ??
    null
  );
}

function studentName(ctx: ConverseContext, studentId: string): string {
  return ctx.students.find((student) => student.id === studentId)?.name ?? "学员";
}

function readCharacter(value: string): MoveCharacter {
  const found = characters.find((item) => item.id === value);
  return found ? found.id : "solid";
}

function legals(game: Game, ply: number): string[] {
  const read = readPgn(game.pgn);
  if (!read.ok) return [];
  return legalSans(read, ply);
}

function firstId(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (!Array.isArray(value)) return "";
  const found = value.find((item) => typeof item === "string" && item.trim().length > 0);
  return typeof found === "string" ? found.trim() : "";
}

function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
}

function sample(partial: {
  lines: string[];
  messages?: A2uiMessage[];
  effects?: TalkEffect[];
  chart?: SampleReply["chart"];
  citationIds?: string[];
  studentId?: string | null;
  gameId?: string | null;
  positionId?: string | null;
}): SampleReply {
  return {
    source: "sample",
    lines: partial.lines,
    messages: partial.messages ?? [],
    effects: partial.effects ?? [],
    chart: partial.chart ?? "keep",
    citationIds: partial.citationIds ?? [],
    studentId: partial.studentId ?? null,
    gameId: partial.gameId ?? null,
    positionId: partial.positionId ?? null,
  };
}

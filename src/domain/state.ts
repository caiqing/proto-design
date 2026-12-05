import { readPgn } from "./chess";
import { seedConventions, seedGames, seedStudents } from "../data/seed";
import type {
  CoachState,
  Conventions,
  Game,
  LessonState,
  MarkState,
  Phase,
  Student,
  TaughtChoice,
} from "./types";

export const STATE_VERSION = 2 as const;

export function createInitialState(): CoachState {
  const games = structuredClone(seedGames);
  const lessons: Record<string, LessonState> = {};
  for (const game of games) {
    if (game.precomputed) lessons[game.id] = initialLesson(game);
  }
  return {
    version: STATE_VERSION,
    students: structuredClone(seedStudents),
    games,
    lessons,
    conventions: structuredClone(seedConventions),
  };
}

export function initialLesson(game: Game): LessonState {
  const taught: LessonState["taught"] = {};
  const comments: LessonState["comments"] = {};
  for (const position of game.positions) {
    comments[position.id] = position.coachComment;
    if (position.verdict.kind === "beyond" || position.verdict.kind === "contrast") {
      taught[position.id] = { mode: "none" };
      continue;
    }
    const suitable = position.candidates.find((candidate) => candidate.suitable);
    taught[position.id] = suitable
      ? { mode: "candidate", san: suitable.san }
      : { mode: "none" };
  }
  const marks: MarkState[] = game.marks.map((mark) => ({ ...mark, on: true }));
  return {
    focus: game.initialFocus,
    positionId: game.initialPositionId,
    taught,
    comments,
    marks,
    thinkingOn: game.thinking.on,
    thinkingNote: game.thinking.note,
    thinkingStanceId: game.thinking.stanceId,
    timeOn: game.time.on,
    timeNote: game.time.note,
    timeStanceId: game.time.stanceId,
  };
}

export function loadState(raw: string | null): CoachState {
  if (!raw) return createInitialState();
  try {
    const parsed = JSON.parse(raw) as { version?: number };
    if (parsed.version !== STATE_VERSION) return createInitialState();
    return parsed as CoachState;
  } catch {
    return createInitialState();
  }
}

export function updateStudent(state: CoachState, student: Student): CoachState {
  return {
    ...state,
    students: state.students.map((item) => (item.id === student.id ? student : item)),
  };
}

export function updateLesson(state: CoachState, gameId: string, lesson: LessonState): CoachState {
  return { ...state, lessons: { ...state.lessons, [gameId]: lesson } };
}

export function setTaught(
  lesson: LessonState,
  positionId: string,
  choice: TaughtChoice,
): LessonState {
  return { ...lesson, taught: { ...lesson.taught, [positionId]: choice } };
}

export function importPgn(
  state: CoachState,
  studentId: string,
  pgn: string,
): { ok: true; state: CoachState; gameId: string } | { ok: false; error: string } {
  const read = readPgn(pgn);
  if (!read.ok) return read;
  const gameId = `import-${String(Date.now())}`;
  const headers = read.headers;
  const game: Game = {
    id: gameId,
    studentId,
    title: headers.Event && headers.Event !== "?" ? headers.Event : "导入的对局",
    opponent: headers.Black && headers.White ? `${headers.White} 对 ${headers.Black}` : "谱上的双方",
    dateLabel: headers.Date && headers.Date !== "????.??.??" ? headers.Date : "日期未写",
    sortKey: "9999-99-99",
    resultLabel: headers.Result && headers.Result !== "*" ? headers.Result : "结果未写",
    timeControlNote: headers.TimeControl
      ? `谱上写的时限是 ${headers.TimeControl}。这只是记录，不是标准训练时限。`
      : "谱上没有写时限。",
    childColor: "w",
    sampleNote: "",
    pgn: pgn.trim(),
    precomputed: false,
    positions: [],
    marks: [],
    endgames: [],
    initialFocus: "opening",
    initialPositionId: "",
    thinking: { on: false, note: "", stanceId: "uneven" },
    time: { on: false, note: "", stanceId: "uneven" },
  };
  return { ok: true, gameId, state: { ...state, games: [...state.games, game] } };
}

export function updateConventions(state: CoachState, conventions: Conventions): CoachState {
  return { ...state, conventions };
}

export function addTheme(state: CoachState, label: string): CoachState {
  const trimmed = label.trim();
  if (!trimmed) return state;
  const id = `theme-${String(Date.now())}`;
  return updateConventions(state, {
    ...state.conventions,
    themes: [...state.conventions.themes, { id, label: trimmed }],
  });
}

export function removeTheme(state: CoachState, themeId: string): CoachState {
  return updateConventions(state, {
    ...state.conventions,
    themes: state.conventions.themes.filter((theme) => theme.id !== themeId),
  });
}

export function addTimeControl(state: CoachState, label: string): CoachState {
  const trimmed = label.trim();
  if (!trimmed) return state;
  const id = `tc-${String(Date.now())}`;
  return updateConventions(state, {
    ...state.conventions,
    timeControls: [...state.conventions.timeControls, { id, label: trimmed }],
  });
}

export function removeTimeControl(state: CoachState, timeControlId: string): CoachState {
  return updateConventions(state, {
    ...state.conventions,
    timeControls: state.conventions.timeControls.filter((item) => item.id !== timeControlId),
  });
}

export function setFocus(lesson: LessonState, focus: Phase): LessonState {
  return { ...lesson, focus };
}

export function setLessonPosition(lesson: LessonState, positionId: string): LessonState {
  return { ...lesson, positionId };
}

export function setComment(lesson: LessonState, positionId: string, comment: string): LessonState {
  return { ...lesson, comments: { ...lesson.comments, [positionId]: comment } };
}

export function toggleMark(lesson: LessonState, skillId: string, positionId: string): LessonState {
  return {
    ...lesson,
    marks: lesson.marks.map((mark) =>
      mark.skillId === skillId && mark.positionId === positionId ? { ...mark, on: !mark.on } : mark,
    ),
  };
}

export function setMarkStance(
  lesson: LessonState,
  skillId: string,
  positionId: string,
  stanceId: string,
): LessonState {
  return {
    ...lesson,
    marks: lesson.marks.map((mark) =>
      mark.skillId === skillId && mark.positionId === positionId ? { ...mark, stanceId } : mark,
    ),
  };
}

export function setMarkEvidence(
  lesson: LessonState,
  skillId: string,
  positionId: string,
  evidence: string,
): LessonState {
  return {
    ...lesson,
    marks: lesson.marks.map((mark) =>
      mark.skillId === skillId && mark.positionId === positionId ? { ...mark, evidence } : mark,
    ),
  };
}

export function ensureMark(lesson: LessonState, mark: MarkState): LessonState {
  const existing = lesson.marks.find((item) => item.skillId === mark.skillId);
  if (existing) {
    return {
      ...lesson,
      marks: lesson.marks.map((item) => (item.skillId === mark.skillId ? { ...item, on: true } : item)),
    };
  }
  return { ...lesson, marks: [...lesson.marks, mark] };
}

export function setThinkingOn(lesson: LessonState, on: boolean): LessonState {
  return { ...lesson, thinkingOn: on };
}

export function setThinkingNote(lesson: LessonState, note: string): LessonState {
  return { ...lesson, thinkingNote: note };
}

export function setTimeOn(lesson: LessonState, on: boolean): LessonState {
  return { ...lesson, timeOn: on };
}

export function setTimeNote(lesson: LessonState, note: string): LessonState {
  return { ...lesson, timeNote: note };
}

export function coreMarkCount(lesson: LessonState): number {
  return lesson.marks.filter((mark) => mark.on && mark.core).length + (lesson.thinkingOn ? 1 : 0);
}

export function addableSkillOptions(
  endgames: { id: string; label: string }[],
  themes: { id: string; label: string }[],
): { skillId: string; label: string; core: boolean }[] {
  return [
    { skillId: "safety", label: "安全性", core: true },
    { skillId: "opening", label: "开局原则", core: true },
    ...themes.map((theme) => ({ skillId: `tactic:${theme.id}`, label: `战术 · ${theme.label}`, core: true })),
    ...endgames.map((endgame) => ({
      skillId: `endgame:${endgame.id}`,
      label: `残局 · ${endgame.label}`,
      core: true,
    })),
  ];
}

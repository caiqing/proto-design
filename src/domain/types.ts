export type Phase = "opening" | "middlegame" | "endgame";

export type MoveCharacter = "solid" | "sharp" | "simple" | "heavy";

export type AgeBand = "lower" | "upper-primary" | "junior" | "senior";

export type Tendency = "" | "solid" | "sharp";

export type Color = "w" | "b";

export type Verdict =
  | { kind: "affirm" }
  | { kind: "showed" }
  | { kind: "mistake"; issue: "hang" | "mate" | "tactic" }
  | { kind: "beyond" }
  | { kind: "contrast" };

export type Candidate = {
  san: string;
  gloss: string;
  character: MoveCharacter;
  engine: boolean;
  suitable: boolean;
  engineReason: string;
  suitableReason: string;
  citationIds?: string[];
  childLine: string;
  note: string;
};

export type Position = {
  id: string;
  title: string;
  ply: number;
  fen: string;
  phase: Phase;
  alsoPhases: Phase[];
  overlapNote: string;
  crossPhaseNote: string;
  levelNote: string;
  verdict: Verdict;
  playedSan: string;
  playedGloss: string;
  playedIdea: string;
  missed: string;
  supplement: string;
  beyondNote: string;
  watchSquares: string[];
  candidates: Candidate[];
  coachComment: string;
};

export type SeedMark = {
  skillId: string;
  label: string;
  stanceId: string;
  evidence: string;
  positionId: string;
  core: boolean;
  citationIds?: string[];
};

export type Game = {
  id: string;
  studentId: string;
  title: string;
  opponent: string;
  dateLabel: string;
  sortKey: string;
  resultLabel: string;
  timeControlNote: string;
  childColor: Color;
  sampleNote: string;
  pgn: string;
  precomputed: boolean;
  positions: Position[];
  marks: SeedMark[];
  endgames: { id: string; label: string }[];
  initialFocus: Phase;
  initialPositionId: string;
  thinking: { on: boolean; note: string; stanceId: string; citationIds?: string[] };
  time: { on: boolean; note: string; stanceId: string };
};

export type Student = {
  id: string;
  name: string;
  ratingLabel: string;
  ageBand: AgeBand;
  goal: string;
  goalCitationIds?: string[];
  timeControlId: string;
  tendency: Tendency;
  openings: string;
};

export type Stance = { id: string; label: string; points: number };

export type TimeControl = { id: string; label: string };

export type Theme = { id: string; label: string };

export type Conventions = {
  stances: Stance[];
  timeControls: TimeControl[];
  themes: Theme[];
};

export type MarkState = SeedMark & { on: boolean };

export type TaughtChoice =
  | { mode: "candidate"; san: string }
  | { mode: "custom"; san: string; character: MoveCharacter }
  | { mode: "none" };

export type LessonState = {
  focus: Phase;
  positionId: string;
  taught: Record<string, TaughtChoice>;
  comments: Record<string, string>;
  marks: MarkState[];
  thinkingOn: boolean;
  thinkingNote: string;
  thinkingStanceId: string;
  timeOn: boolean;
  timeNote: string;
  timeStanceId: string;
};

export type CoachState = {
  version: 2;
  students: Student[];
  games: Game[];
  lessons: Record<string, LessonState>;
  conventions: Conventions;
};

export type Route =
  | { name: "students" }
  | { name: "settings" }
  | { name: "talk" }
  | { name: "profile"; studentId: string }
  | { name: "skills"; studentId: string }
  | { name: "review"; studentId: string; gameId: string }
  | { name: "preview"; studentId: string; gameId: string }
  | { name: "missing" };

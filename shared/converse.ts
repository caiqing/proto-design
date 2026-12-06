import { coachTextLeaks, readModelJson } from "./modelOutput.ts";
import { gameSurface, moveSurface, skillsSurface, type A2uiMessage, type SurfaceChoices } from "./a2ui.ts";

export type SurfaceKind = "none" | "game" | "pgn" | "move" | "skills";

export type ConverseOk = {
  ok: true;
  dialogue: string;
  surface: SurfaceKind;
  messages: A2uiMessage[];
  warnings: string[];
};

export type ConverseResult = ConverseOk | { ok: false; error: string };

const kinds: readonly SurfaceKind[] = ["none", "game", "pgn", "move", "skills"];

export function readConverseModel(text: string): { ok: true; dialogue: string; surface: SurfaceKind } | { ok: false; error: string } {
  const json = readModelJson(text);
  if (!json.ok) return { ok: false, error: "模型返回的内容读不下来。这次没有生成对话。" };
  const record = asRecord(json.value);
  if (!record || typeof record.dialogue !== "string") {
    return { ok: false, error: "模型没有写下给教练的话。这次没有生成对话。" };
  }
  const dialogue = record.dialogue.trim().slice(0, 600);
  if (!dialogue) return { ok: false, error: "模型没有写下给教练的话。这次没有生成对话。" };
  if (coachTextLeaks(dialogue)) {
    return { ok: false, error: "模型写成了不该出现的评分或名次，已丢弃。这次没有生成对话。" };
  }
  const surface = kinds.find((kind) => kind === record.surface) ?? "none";
  return { ok: true, dialogue, surface };
}

export function messagesForSurface(
  kind: SurfaceKind,
  choices: SurfaceChoices,
  surfaceId: string,
): { messages: A2uiMessage[]; warnings: string[] } {
  if (kind === "none") return { messages: [], warnings: [] };
  if (kind === "game" || kind === "pgn") return { messages: gameSurface(surfaceId, choices), warnings: [] };
  if (kind === "move") {
    if (choices.moves.length < 2) {
      return { messages: [], warnings: ["模型要一张选着的表，但这边没有足够的候选着，表没有下发。"] };
    }
    return { messages: moveSurface(surfaceId, choices), warnings: [] };
  }
  if (choices.skills.length === 0) {
    return { messages: [], warnings: ["模型要一张技能表，但这边没有可标的技能，表没有下发。"] };
  }
  return { messages: skillsSurface(surfaceId, choices), warnings: [] };
}

export function emptyChoices(): SurfaceChoices {
  return {
    studentId: "",
    students: [],
    games: [],
    moves: [],
    comment: "",
    customSan: "",
    selectedMove: "",
    selectedCharacter: "solid",
    skills: [],
    selectedSkills: [],
  };
}

export function readChoices(value: unknown): SurfaceChoices {
  const record = asRecord(value);
  const base = emptyChoices();
  if (!record) return base;
  base.studentId = clipId(record.studentId);
  base.students = readPairs(record.students, "name");
  base.games = readGames(record.games);
  base.moves = readMoves(record.moves);
  base.comment = clipText(record.comment, 240);
  base.customSan = clipText(record.customSan, 12);
  base.selectedMove = clipText(record.selectedMove, 12);
  base.selectedCharacter = clipId(record.selectedCharacter) || "solid";
  base.skills = readPairs(record.skills, "label").map((item) => ({ id: item.id, label: item.name }));
  base.selectedSkills = readIdList(record.selectedSkills);
  return base;
}

function readGames(value: unknown): SurfaceChoices["games"] {
  if (!Array.isArray(value)) return [];
  const games: SurfaceChoices["games"] = [];
  for (const item of value) {
    const record = asRecord(item);
    if (!record) continue;
    const id = clipId(record.id);
    const title = clipText(record.title, 40);
    if (!id || !title) continue;
    games.push({ id, title, sample: record.sample === true });
    if (games.length === 12) break;
  }
  return games;
}

function readMoves(value: unknown): SurfaceChoices["moves"] {
  if (!Array.isArray(value)) return [];
  const moves: SurfaceChoices["moves"] = [];
  for (const item of value) {
    const record = asRecord(item);
    if (!record) continue;
    const san = clipText(record.san, 12);
    const gloss = clipText(record.gloss, 24);
    if (!san || !gloss) continue;
    moves.push({ san, gloss, engine: record.engine === true, suitable: record.suitable === true });
    if (moves.length === 8) break;
  }
  return moves;
}

function readPairs(value: unknown, labelKey: "name" | "label"): { id: string; name: string }[] {
  if (!Array.isArray(value)) return [];
  const pairs: { id: string; name: string }[] = [];
  for (const item of value) {
    const record = asRecord(item);
    if (!record) continue;
    const id = clipId(record.id);
    const name = clipText(record[labelKey], 40);
    if (!id || !name) continue;
    pairs.push({ id, name });
    if (pairs.length === 12) break;
  }
  return pairs;
}

function readIdList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => clipId(item)).filter((item) => item.length > 0).slice(0, 12);
}

function clipId(value: unknown): string {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  if (!/^[A-Za-z0-9:_-]{1,40}$/.test(trimmed)) return "";
  return trimmed;
}

function clipText(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, max);
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

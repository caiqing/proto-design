import {
  coachTextLeaks,
  type CoachCandidate,
  type CoachCharacter,
  type CoachGeneration,
  type CoachMoment,
} from "../../shared/modelOutput.ts";
import type { MoveCharacter, Phase } from "./types";

type Equal<A, B> = A extends B ? (B extends A ? true : never) : never;
const characterMatches: Equal<MoveCharacter, CoachCharacter> = true;
void characterMatches;

export type ModelCitation = {
  id: string;
  theme: string;
  entryName: string;
  compiledUrl: string;
  point: string;
  disclaimer: string;
};

export type SuggestResult =
  | { ok: true; generation: CoachGeneration; warnings: string[]; citations: ModelCitation[] }
  | { ok: false; error: string };

export type SuggestRequest = {
  kind: "position" | "milestones";
  pgn: string;
  ply: number;
  title: string;
  focus: Phase;
  student: {
    name: string;
    goal: string;
    ageBand: string;
    tendency: string;
    ratingLabel: string;
  };
};

const failed = "模型没有写成建议。这次没有生成建议。";

export async function requestCoachModel(body: SuggestRequest): Promise<SuggestResult> {
  let response: Response;
  try {
    response = await fetch("/api/coach/suggest", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    return { ok: false, error: "连不上课前后端。这次没有生成建议。" };
  }
  try {
    return interpretSuggestResponse(await response.json());
  } catch {
    return { ok: false, error: "后端返回的内容读不下来。这次没有生成建议。" };
  }
}

export function interpretSuggestResponse(payload: unknown): SuggestResult {
  const record = asRecord(payload);
  if (!record) return { ok: false, error: "后端返回的内容读不下来。这次没有生成建议。" };
  if (record.ok !== true) {
    return { ok: false, error: typeof record.error === "string" && record.error.trim() ? record.error.trim() : failed };
  }
  const generation = readGeneration(record.generation);
  if (!generation) return { ok: false, error: "后端返回的建议读不下来。这次没有生成建议。" };
  if (generationLeaks(generation)) {
    return { ok: false, error: "模型写成了不该出现的评分或名次，已丢弃。这次没有生成建议。" };
  }
  const warnings = Array.isArray(record.warnings)
    ? record.warnings.filter((item): item is string => typeof item === "string" && item.trim().length > 0)
    : [];
  return { ok: true, generation, warnings, citations: readCitations(record.citations) };
}

function generationLeaks(generation: CoachGeneration): boolean {
  if (coachTextLeaks(generation.dialogue)) return true;
  return generation.moments.some((moment) => {
    if (coachTextLeaks(moment.title)) return true;
    return moment.candidates.some((candidate) =>
      coachTextLeaks(
        [candidate.gloss, candidate.engineReason, candidate.suitableReason, candidate.note, ...candidate.citationIds].join(" "),
      ),
    );
  });
}

function readGeneration(value: unknown): CoachGeneration | null {
  const record = asRecord(value);
  if (!record || typeof record.dialogue !== "string" || !Array.isArray(record.moments) || record.moments.length === 0) {
    return null;
  }
  const moments: CoachMoment[] = [];
  for (const item of record.moments) {
    const moment = readMoment(item);
    if (!moment) return null;
    moments.push(moment);
  }
  return { dialogue: record.dialogue, moments };
}

function readMoment(value: unknown): CoachMoment | null {
  const record = asRecord(value);
  if (!record || typeof record.ply !== "number" || typeof record.title !== "string" || !Array.isArray(record.candidates)) {
    return null;
  }
  const candidates: CoachCandidate[] = [];
  for (const item of record.candidates) {
    const candidate = readCandidate(item);
    if (!candidate) return null;
    candidates.push(candidate);
  }
  if (candidates.length < 2) return null;
  const skillNotes = Array.isArray(record.skillNotes)
    ? record.skillNotes.filter((item): item is string => typeof item === "string")
    : [];
  return { ply: record.ply, title: record.title, candidates, skillNotes };
}

function readCandidate(value: unknown): CoachCandidate | null {
  const record = asRecord(value);
  if (!record || typeof record.san !== "string" || !isCharacter(record.character)) return null;
  if (typeof record.gloss !== "string" || typeof record.engineReason !== "string") return null;
  if (typeof record.suitableReason !== "string" || typeof record.note !== "string") return null;
  const citationIds = Array.isArray(record.citationIds)
    ? record.citationIds.filter((item): item is string => typeof item === "string")
    : [];
  return {
    san: record.san,
    gloss: record.gloss,
    character: record.character,
    engine: record.engine === true,
    suitable: record.suitable === true,
    engineReason: record.engineReason,
    suitableReason: record.suitableReason,
    citationIds,
    note: record.note,
  };
}

function readCitations(value: unknown): ModelCitation[] {
  if (!Array.isArray(value)) return [];
  const citations: ModelCitation[] = [];
  for (const item of value) {
    const record = asRecord(item);
    if (!record) continue;
    if (typeof record.id !== "string" || typeof record.theme !== "string" || typeof record.entryName !== "string") continue;
    if (typeof record.point !== "string" || typeof record.disclaimer !== "string") continue;
    if (typeof record.compiledUrl !== "string" || !record.compiledUrl.startsWith("https://docs.google.com/")) continue;
    citations.push({
      id: record.id,
      theme: record.theme,
      entryName: record.entryName,
      compiledUrl: record.compiledUrl,
      point: record.point,
      disclaimer: record.disclaimer,
    });
  }
  return citations;
}

function isCharacter(value: unknown): value is CoachCharacter {
  return value === "solid" || value === "sharp" || value === "simple" || value === "heavy";
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

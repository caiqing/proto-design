// 模型输出的校验。只保留给教练的草稿，丢掉评分、名次和走不通的着法。

export type CoachCharacter = "solid" | "sharp" | "simple" | "heavy";

export type CoachCandidate = {
  san: string;
  gloss: string;
  character: CoachCharacter;
  engine: boolean;
  suitable: boolean;
  engineReason: string;
  suitableReason: string;
  citationIds: string[];
  note: string;
};

export type CoachMoment = {
  ply: number;
  title: string;
  candidates: CoachCandidate[];
  skillNotes: string[];
};

export type CoachGeneration = {
  dialogue: string;
  moments: CoachMoment[];
};

export type SanitizeOk = {
  ok: true;
  generation: CoachGeneration;
  warnings: string[];
};

export type SanitizeResult = SanitizeOk | { ok: false; error: string };

const leak =
  /最佳|centipawn|\bcp\b|评分|分数|胜率|名次|第\s*[0-9一二三四五六七八九十]+\s*选|[+-]\d+(?:\.\d+)?|\d+\.\d+|引擎分/iu;

const citationIdPattern = /^[A-Za-z0-9:_-]{1,80}$/;

export function coachTextLeaks(text: string): boolean {
  return leak.test(text);
}

export function readModelJson(text: string): { ok: true; value: unknown } | { ok: false; error: string } {
  const trimmed = text.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  const body = (fenced?.[1] ?? trimmed).trim();
  const direct = parseJson(body);
  if (direct.ok) return direct;
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  if (start >= 0 && end > start) return parseJson(body.slice(start, end + 1));
  return { ok: false, error: "模型返回的内容读不下来。这次没有生成建议。" };
}

export function sanitizeCoachGeneration(
  raw: unknown,
  context: {
    allowedPlies: readonly number[];
    legalByPly: Readonly<Record<number, readonly string[]>>;
    allowedCitationIds: readonly string[];
  },
): SanitizeResult {
  const record = asRecord(raw);
  if (!record) return { ok: false, error: "模型返回的内容读不下来。这次没有生成建议。" };
  const dialogue = clip(record.dialogue, 600);
  if (!dialogue) return { ok: false, error: "模型没有写下给教练的话。这次没有生成建议。" };
  if (coachTextLeaks(dialogue)) {
    return { ok: false, error: "模型写成了不该出现的评分或名次，已丢弃。这次没有生成建议。" };
  }
  if (!Array.isArray(record.moments)) {
    return { ok: false, error: "模型没有给出可用的局面。这次没有生成建议。" };
  }
  const warnings: string[] = [];
  const seenPlies = new Set<number>();
  const moments: CoachMoment[] = [];
  let droppedSuitableShape = false;
  for (const item of record.moments) {
    const built = buildMoment(item, context, warnings);
    if (!built.ok) {
      if (built.reason === "suitable") droppedSuitableShape = true;
      continue;
    }
    if (seenPlies.has(built.moment.ply)) {
      warnings.push("同一个局面写了两次，只保留先写的。");
      continue;
    }
    seenPlies.add(built.moment.ply);
    moments.push(built.moment);
    if (moments.length === 3) break;
  }
  if (moments.length === 0) {
    if (droppedSuitableShape) {
      return {
        ok: false,
        error: "模型写的适合理由没有落在计算负担、对攻或训练目标上。这次没有生成建议。",
      };
    }
    return { ok: false, error: "模型写的候选着不够，或走不通。这次没有生成建议。" };
  }
  if (Array.isArray(record.moments) && record.moments.length > moments.length) {
    warnings.push("有的局面没有采用，因为候选着走不通或理由不合约定。");
  }
  return { ok: true, generation: { dialogue, moments }, warnings };
}

function buildMoment(
  raw: unknown,
  context: {
    allowedPlies: readonly number[];
    legalByPly: Readonly<Record<number, readonly string[]>>;
    allowedCitationIds: readonly string[];
  },
  warnings: string[],
): { ok: true; moment: CoachMoment } | { ok: false; reason: "suitable" | "other" } {
  const record = asRecord(raw);
  if (!record || typeof record.ply !== "number" || !Number.isInteger(record.ply)) return { ok: false, reason: "other" };
  if (!context.allowedPlies.includes(record.ply)) return { ok: false, reason: "other" };
  const legal = context.legalByPly[record.ply] ?? [];
  const titleRaw = clip(record.title, 24);
  if (titleRaw && coachTextLeaks(titleRaw)) return { ok: false, reason: "other" };
  const title = titleRaw || `第 ${String(record.ply)} 步前的局面`;
  if (!Array.isArray(record.candidates)) return { ok: false, reason: "other" };
  const candidates: CoachCandidate[] = [];
  const seen = new Set<string>();
  let suitableShape = false;
  for (const item of record.candidates) {
    const built = buildCandidate(item, legal, context.allowedCitationIds, warnings);
    if (!built.ok) {
      if (built.reason === "suitable") suitableShape = true;
      continue;
    }
    if (seen.has(built.candidate.san)) continue;
    seen.add(built.candidate.san);
    candidates.push(built.candidate);
  }
  const picked = pickCandidates(candidates, warnings);
  if (!picked) return { ok: false, reason: suitableShape ? "suitable" : "other" };
  const skillNotes = buildSkillNotes(record.skillNotes, warnings);
  return { ok: true, moment: { ply: record.ply, title, candidates: picked, skillNotes } };
}

function buildCandidate(
  raw: unknown,
  legal: readonly string[],
  allowedCitationIds: readonly string[],
  warnings: string[],
): { ok: true; candidate: CoachCandidate } | { ok: false; reason: "suitable" | "other" } {
  const record = asRecord(raw);
  if (!record || typeof record.san !== "string") return { ok: false, reason: "other" };
  const san = canonicalSan(record.san, legal);
  if (!san) return { ok: false, reason: "other" };
  if (!isCharacter(record.character)) return { ok: false, reason: "other" };
  const engine = record.engine === true;
  const suitable = record.suitable === true;
  const engineReason = clip(record.engineReason, 180);
  const suitableReason = clip(record.suitableReason, 180);
  const note = clip(record.note, 80);
  if ([engineReason, suitableReason, note].some((text) => coachTextLeaks(text))) return { ok: false, reason: "other" };
  if (engine && !engineReason) return { ok: false, reason: "other" };
  if (suitable && !suitableTalksAboutFit(suitableReason)) return { ok: false, reason: "suitable" };
  if (!engine && !suitable && !note) return { ok: false, reason: "other" };
  const citationIds = readCitationIds(record.citationIds, allowedCitationIds, warnings);
  const gloss = clip(record.gloss, 24) || san;
  if (coachTextLeaks(gloss)) return { ok: false, reason: "other" };
  return {
    ok: true,
    candidate: { san, gloss, character: record.character, engine, suitable, engineReason, suitableReason, citationIds, note },
  };
}

function pickCandidates(list: CoachCandidate[], warnings: string[]): CoachCandidate[] | null {
  if (list.length < 2) return null;
  let chosen = list;
  if (list.length > 3) {
    const engine = list.find((item) => item.engine);
    const suitable = list.find((item) => item.suitable);
    const rest = list.filter((item) => item !== engine && item !== suitable);
    const merged = [engine, suitable, ...rest].filter((item): item is CoachCandidate => item !== undefined);
    const unique: CoachCandidate[] = [];
    for (const item of merged) {
      if (!unique.includes(item)) unique.push(item);
    }
    chosen = unique.slice(0, 3);
    warnings.push("模型给的候选着多于三个，只保留三个。");
  }
  const engineIndex = chosen.findIndex((item) => item.engine);
  const suitableIndex = chosen.findIndex((item) => item.suitable);
  if (engineIndex < 0 || suitableIndex < 0) return null;
  if (chosen.filter((item) => item.engine).length > 1 || chosen.filter((item) => item.suitable).length > 1) {
    warnings.push("引擎更偏爱和更适合这个孩子各只留一个。");
  }
  return chosen.map((item, index) => ({
    ...item,
    engine: index === engineIndex,
    suitable: index === suitableIndex,
    engineReason: index === engineIndex ? item.engineReason : "",
    suitableReason: index === suitableIndex ? item.suitableReason : "",
  }));
}

function buildSkillNotes(raw: unknown, warnings: string[]): string[] {
  if (!Array.isArray(raw)) return [];
  const notes: string[] = [];
  for (const item of raw) {
    const text = clip(item, 80);
    if (!text) continue;
    if (coachTextLeaks(text)) {
      warnings.push("有一条技能建议含评分或名次，已去掉。");
      continue;
    }
    notes.push(text);
    if (notes.length === 3) break;
  }
  return notes;
}

function readCitationIds(raw: unknown, allowed: readonly string[], warnings: string[]): string[] {
  if (!Array.isArray(raw)) return [];
  const ids: string[] = [];
  let dropped = false;
  for (const item of raw) {
    if (typeof item !== "string" || !citationIdPattern.test(item)) {
      dropped = true;
      continue;
    }
    if (!allowed.includes(item)) {
      dropped = true;
      continue;
    }
    if (!ids.includes(item)) ids.push(item);
  }
  if (dropped) warnings.push("有的文献不在已收录要点里，没有引用。");
  return ids;
}

function suitableTalksAboutFit(text: string): boolean {
  return text.includes("计算") || text.includes("对攻") || text.includes("训练");
}

function canonicalSan(san: string, legal: readonly string[]): string | null {
  const trimmed = san.trim();
  if (legal.includes(trimmed)) return trimmed;
  const bare = trimmed.replace(/[+#?!]/g, "");
  const castle = bare.replace(/0-0-0/g, "O-O-O").replace(/0-0/g, "O-O");
  return legal.find((item) => item === bare || item === castle || item.replace(/[+#]/g, "") === bare) ?? null;
}

function clip(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  const text = value.replace(/\s+/g, " ").trim();
  if (text.length <= max) return text;
  const slice = text.slice(0, max);
  const end = slice.lastIndexOf("。");
  return (end > 40 ? slice.slice(0, end + 1) : slice).trim();
}

function isCharacter(value: unknown): value is CoachCharacter {
  return value === "solid" || value === "sharp" || value === "simple" || value === "heavy";
}

function parseJson(text: string): { ok: true; value: unknown } | { ok: false; error: string } {
  try {
    return { ok: true, value: JSON.parse(text) as unknown };
  } catch {
    return { ok: false, error: "模型返回的内容读不下来。这次没有生成建议。" };
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

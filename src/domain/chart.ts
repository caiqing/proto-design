import type { CoachState, Conventions, LessonState } from "./types";

export type ChartCell = {
  gameId: string;
  text: string;
  evidence: string;
  positionId: string;
};

export type ChartRow = {
  skillId: string;
  label: string;
  core: boolean;
  cells: ChartCell[];
};

export type SkillChart = {
  games: { id: string; title: string; dateLabel: string }[];
  rows: ChartRow[];
};

type Bucket = {
  skillId: string;
  label: string;
  core: boolean;
  byGame: Map<string, ChartCell>;
};

export function skillLabel(skillId: string, fallback: string, conventions: Conventions): string {
  if (skillId === "safety") return "安全性";
  if (skillId === "opening") return "开局原则";
  if (skillId === "thinking") return "思考过程";
  if (skillId === "time") return "时限意识";
  if (skillId.startsWith("tactic:")) {
    const themeId = skillId.slice("tactic:".length);
    const theme = conventions.themes.find((item) => item.id === themeId);
    return `战术 · ${theme?.label ?? fallback}`;
  }
  if (skillId.startsWith("endgame:")) return fallback;
  return fallback;
}

export function buildChart(studentId: string, state: CoachState): SkillChart {
  const games = state.games
    .filter((game) => game.studentId === studentId && game.precomputed)
    .slice()
    .sort((a, b) => a.sortKey.localeCompare(b.sortKey));
  const buckets = new Map<string, Bucket>();
  for (const game of games) {
    const lesson = state.lessons[game.id];
    if (!lesson) continue;
    for (const entry of entriesOf(lesson)) {
      if (!entry.evidence.trim()) continue;
      const bucket = buckets.get(entry.skillId) ?? {
        skillId: entry.skillId,
        label: skillLabel(entry.skillId, entry.label, state.conventions),
        core: entry.core,
        byGame: new Map<string, ChartCell>(),
      };
      bucket.label = skillLabel(entry.skillId, entry.label, state.conventions);
      bucket.byGame.set(game.id, {
        gameId: game.id,
        text: stanceText(entry.stanceId, state),
        evidence: entry.evidence.trim(),
        positionId: entry.positionId,
      });
      buckets.set(entry.skillId, bucket);
    }
  }
  const rows = [...buckets.values()]
    .sort((a, b) => rank(a.skillId) - rank(b.skillId) || a.label.localeCompare(b.label, "zh"))
    .map((bucket) => ({
      skillId: bucket.skillId,
      label: bucket.label,
      core: bucket.core,
      cells: games.map((game) => {
        return (
          bucket.byGame.get(game.id) ?? {
            gameId: game.id,
            text: "这盘没记",
            evidence: "",
            positionId: "",
          }
        );
      }),
    }));
  return {
    games: games.map((game) => ({ id: game.id, title: game.title, dateLabel: game.dateLabel })),
    rows,
  };
}

function entriesOf(lesson: LessonState): {
  skillId: string;
  label: string;
  stanceId: string;
  evidence: string;
  positionId: string;
  core: boolean;
}[] {
  const entries = lesson.marks
    .filter((mark) => mark.on)
    .map((mark) => ({
      skillId: mark.skillId,
      label: mark.label,
      stanceId: mark.stanceId,
      evidence: mark.evidence,
      positionId: mark.positionId,
      core: mark.core,
    }));
  if (lesson.thinkingOn) {
    entries.push({
      skillId: "thinking",
      label: "思考过程",
      stanceId: lesson.thinkingStanceId,
      evidence: lesson.thinkingNote,
      positionId: lesson.positionId,
      core: true,
    });
  }
  if (lesson.timeOn) {
    entries.push({
      skillId: "time",
      label: "时限意识",
      stanceId: lesson.timeStanceId,
      evidence: lesson.timeNote,
      positionId: lesson.positionId,
      core: false,
    });
  }
  return entries;
}

function stanceText(stanceId: string, state: CoachState): string {
  const stance = state.conventions.stances.find((item) => item.id === stanceId);
  if (!stance) return "这档约定已删";
  return stance.label;
}

function rank(skillId: string): number {
  if (skillId === "opening") return 0;
  if (skillId === "safety") return 1;
  if (skillId.startsWith("tactic:")) return 2;
  if (skillId === "thinking") return 3;
  if (skillId.startsWith("endgame:")) return 4;
  if (skillId === "time") return 5;
  return 6;
}

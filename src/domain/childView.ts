import { leaksLibraryCitation } from "../data/library";
import { characterLabel, phaseLabel } from "./labels";
import type { Phase, Position } from "./types";
import type { ResolvedTeach } from "./chess";

const banned =
  /最佳|引擎|评分|第\s*[0-9一二三四五六七八九十]+\s*选|亏了|专项知识库|centipawn|[+-]\d+\.\d+|《[^》]{1,80}》|全书未收录/u;

export function isChildSafe(text: string): boolean {
  return !banned.test(text) && !leaksLibraryCitation(text);
}

export type ChildPreview = {
  paragraphs: string[];
  warning: string;
};

export function buildChildPreview(
  position: Position,
  focus: Phase,
  teach: ResolvedTeach,
  comment: string,
): ChildPreview {
  const coach = splitCoachComment(comment);
  const paragraphs = compose(position, focus, teach);
  const safe = paragraphs.every((paragraph) => isChildSafe(paragraph));
  const warningParts: string[] = [];
  if (coach.dropped) {
    warningParts.push(
      `有 ${String(coach.dropped)} 句没有放进给孩子的纸面，因为里面有引擎、评分、最佳、名次或文献引用这类说法。`,
    );
  }
  if (teach.san && !teach.legal) {
    warningParts.push("写下的着法在这个局面走不了，纸面上没有采用。");
  }
  if (!safe) {
    return {
      paragraphs: ["这段预览需要教练重写。"],
      warning: "生成的句子里出现了不给孩子看的说法，已整段撤下。",
    };
  }
  if (coach.kept.length && position.verdict.kind !== "contrast") {
    paragraphs.push(`教练写给你的话：${coach.kept.join("")}`);
  }
  return { paragraphs, warning: warningParts.join("") };
}

function compose(position: Position, focus: Phase, teach: ResolvedTeach): string[] {
  if (position.verdict.kind === "contrast") {
    return ["这一段不发给孩子。", position.levelNote];
  }
  if (position.phase !== focus) {
    const lines = [
      `这节主讲${phaseLabel(focus)}。这个${phaseLabel(position.phase)}局面只补充。`,
      position.supplement,
    ];
    if (teach.san && teach.legal) {
      lines.push(
        `若要记着法，用${teach.gloss}（${teach.san}）。这步${characterLabel(teach.character)}。`,
      );
    }
    return lines;
  }
  switch (position.verdict.kind) {
    case "beyond":
      return beyondLines(position, teach);
    case "mistake":
      return mistakeLines(position, teach);
    case "affirm":
    case "showed":
      return compareLines(position, teach);
    default: {
      const neverVerdict: never = position.verdict;
      return [neverVerdict];
    }
  }
}

function beyondLines(position: Position, teach: ResolvedTeach): string[] {
  const lines = [
    `你走了${position.playedGloss}（${position.playedSan}）。`,
    position.beyondNote,
  ];
  if (teach.san && teach.legal) {
    lines.push(
      `若当面要看一眼，着法是${teach.gloss}（${teach.san}），这步${characterLabel(teach.character)}。这节不要求现在算出来。`,
    );
  }
  return lines;
}

function mistakeLines(position: Position, teach: ResolvedTeach): string[] {
  const lines = [
    `你走了${position.playedGloss}（${position.playedSan}）。${position.playedIdea}`,
    position.missed,
  ];
  lines.push(teachSentence(teach, "这节课改走"));
  pushOverlap(lines, position);
  return lines;
}

function compareLines(position: Position, teach: ResolvedTeach): string[] {
  const lines = [
    `你走了${position.playedGloss}（${position.playedSan}）。${position.playedIdea}`,
  ];
  if (teach.san && teach.legal && teach.san !== position.playedSan) {
    lines.push(
      `这节课改记${teach.gloss}（${teach.san}）。这步${characterLabel(teach.character)}。${teach.childLine}`,
    );
  } else {
    lines.push(teachSentence(teach, "这节课就用这一步"));
  }
  pushOverlap(lines, position);
  return lines;
}

function teachSentence(teach: ResolvedTeach, lead: string): string {
  if (teach.san && teach.legal) {
    const gloss = teach.gloss || teach.san;
    const detail = teach.childLine ? `${teach.childLine}` : "";
    return `${lead}：${gloss}（${teach.san}）。这步${characterLabel(teach.character)}。${detail}`;
  }
  if (teach.san && !teach.legal) {
    return "写下的着法在这个局面走不了，纸面上先不写着法。";
  }
  return "这节先不指定要记的着法。";
}

function pushOverlap(lines: string[], position: Position): void {
  if (position.alsoPhases.length && position.overlapNote) {
    lines.push(position.overlapNote);
  }
}

function splitCoachComment(comment: string): { kept: string[]; dropped: number } {
  const parts = comment
    .split(/\n+|(?<=[。！？])/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
  const kept: string[] = [];
  let dropped = 0;
  for (const part of parts) {
    if (isChildSafe(part)) kept.push(part.endsWith("。") || part.endsWith("！") || part.endsWith("？") ? part : `${part}。`);
    else dropped += 1;
  }
  return { kept, dropped };
}

import { describeChoice } from "./chess";
import { characterLabel, phaseLabel } from "./labels";
import type { Game, MoveCharacter, Phase, Position, TaughtChoice } from "./types";

export const prepareOpening =
  "课前单独准备。直接说你要做什么，例如「帮小林准备下一节课」，或「导入一盘棋」。系统用话来回。需要选谱、贴 PGN、选着或打技能标记时，会给出一次性表单，填完就收回。产出是给教练的草稿，不会变成直接给孩子的完成课。这段样例对话会标明样例。要模型另写时，说「请模型写建议」。写不成会说明原因，不会把样例说成模型结果。";

export const rawWaiting =
  "样例限制：这盘棋没有预先准备的关键局面。棋盘和着法可以看。引擎偏好、适合的着法和技能标记都待教练补充。这里不编造引擎评分，也不调用引擎。可以请模型写建议；写不成会说明原因，不会假装已经写成。";

export const suitableFrame = "适合的原因只讲计算负担、是否对攻、是否符合当前训练目标。";

export function reviewOpening(studentName: string, title: string, positionTitle: string): string {
  return `正在看${studentName}的样例对局「${title}」，当前局面是「${positionTitle}」。直接说要看哪个局面、教哪一步、改评语，或给技能打标记。需要选着或打标记时，会给出一次性表单，填完就收回。棋盘和决定区照常可用，和这里读写同一份草稿。给孩子看的内容仍走预览页。要模型另写时，说「请模型写建议」。`;
}

export function reviewRawOpening(studentName: string, title: string): string {
  return `正在看${studentName}的对局「${title}」。${rawWaiting}`;
}

export function gameIntro(game: Game, focus: Phase): string {
  return `已选样例对局「${game.title}」。系统标出 ${String(game.positions.length)} 个关键局面，这节主讲${phaseLabel(focus)}。引擎偏好是事先写好的，这里不调用引擎。下面按局面分开写候选着。`;
}

export function canTeach(position: Position): boolean {
  return position.verdict.kind !== "contrast";
}

export type TalkColumn = {
  san: string;
  gloss: string;
  character: MoveCharacter;
  reason: string;
  citationIds?: string[];
};

export function engineColumn(position: Position): TalkColumn | null {
  const candidate = position.candidates.find((item) => item.engine);
  if (!candidate) return null;
  return {
    san: candidate.san,
    gloss: candidate.gloss,
    character: candidate.character,
    reason: candidate.engineReason,
  };
}

export function suitableColumn(position: Position): TalkColumn | null {
  const candidate = position.candidates.find((item) => item.suitable);
  if (!candidate) return null;
  return {
    san: candidate.san,
    gloss: candidate.gloss,
    character: candidate.character,
    reason: candidate.suitableReason,
    citationIds: candidate.citationIds,
  };
}

export function alternateLines(position: Position): string[] {
  return position.candidates
    .filter((candidate) => !candidate.engine && !candidate.suitable)
    .map(
      (candidate) =>
        `${candidate.gloss}（${candidate.san}），${characterLabel(candidate.character)}。${candidate.note}`,
    );
}

export function sameMove(position: Position): boolean {
  return position.candidates.some((candidate) => candidate.engine && candidate.suitable);
}

export function playedLine(position: Position): string {
  const missed = position.missed ? position.missed : "";
  return `孩子实际走了${position.playedGloss}（${position.playedSan}）。${position.playedIdea}${missed}`;
}

export function taughtLine(position: Position, choice: TaughtChoice, legal: string[]): string {
  if (choice.mode === "none") return "草稿里这节不指定着法。";
  const teach = describeChoice(position, choice, legal);
  if (choice.mode === "custom" && !choice.san.trim()) {
    return "草稿里准备改写成其他着法，还没写下具体着法。";
  }
  if (!teach.san) return "草稿里这节不指定着法。";
  if (!teach.legal) return `草稿里写了 ${teach.san}，这步在当前局面走不了。`;
  const tone = characterLabel(teach.character);
  if (choice.mode === "custom") {
    if (teach.outside) return `草稿里这节教 ${teach.gloss}（${teach.san}）。这是建议之外的着法，${tone}。`;
    return `草稿里这节教 ${teach.gloss}（${teach.san}），${tone}。这步也在建议里，按你写下的为准。`;
  }
  const candidate = position.candidates.find((item) => item.san === teach.san);
  const tags = [candidate?.engine ? "引擎更偏爱" : "", candidate?.suitable ? "更适合这个孩子" : ""].filter(
    (tag) => tag.length > 0,
  );
  const tagText = tags.length > 0 ? `，${tags.join("，")}` : "";
  return `草稿里这节教 ${teach.gloss}（${teach.san}），${tone}${tagText}。`;
}

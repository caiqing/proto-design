import type { AgeBand, MoveCharacter, Phase, Tendency, Verdict } from "./types";

export function phaseLabel(phase: Phase): string {
  switch (phase) {
    case "opening":
      return "开局";
    case "middlegame":
      return "中局";
    case "endgame":
      return "残局";
    default: {
      const neverPhase: never = phase;
      return neverPhase;
    }
  }
}

export function characterLabel(character: MoveCharacter): string {
  switch (character) {
    case "solid":
      return "更稳";
    case "sharp":
      return "更激烈";
    case "simple":
      return "更简化";
    case "heavy":
      return "计算负担更重";
    default: {
      const neverCharacter: never = character;
      return neverCharacter;
    }
  }
}

export function ageBandLabel(band: AgeBand): string {
  switch (band) {
    case "lower":
      return "小学低年级";
    case "upper-primary":
      return "小学中高年级";
    case "junior":
      return "初中";
    case "senior":
      return "高中";
    default: {
      const neverBand: never = band;
      return neverBand;
    }
  }
}

export function tendencyLabel(tendency: Tendency): string {
  switch (tendency) {
    case "":
      return "不写";
    case "solid":
      return "偏稳健";
    case "sharp":
      return "偏喜欢对攻";
    default: {
      const neverTendency: never = tendency;
      return neverTendency;
    }
  }
}

export function verdictLabel(verdict: Verdict): string {
  switch (verdict.kind) {
    case "affirm":
      return "思路成立，再比差别";
    case "showed":
      return "这步可以保留";
    case "mistake":
      return mistakeLabel(verdict.issue);
    case "beyond":
      return "按目前水平，这节不改";
    case "contrast":
      return "对照，不讲成课";
    default: {
      const neverVerdict: never = verdict;
      return neverVerdict;
    }
  }
}

function mistakeLabel(issue: "hang" | "mate" | "tactic"): string {
  switch (issue) {
    case "hang":
      return "要改：漏看被攻击的子";
    case "mate":
      return "要改：漏杀";
    case "tactic":
      return "要改：按目前水平该看到的战术";
    default: {
      const neverIssue: never = issue;
      return neverIssue;
    }
  }
}

export const ageBands: AgeBand[] = ["lower", "upper-primary", "junior", "senior"];

export const tendencies: Tendency[] = ["", "solid", "sharp"];

export const phases: Phase[] = ["opening", "middlegame", "endgame"];

export const characters: MoveCharacter[] = ["solid", "sharp", "simple", "heavy"];

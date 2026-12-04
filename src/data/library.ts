// 专项知识库的静态引用。要点来自已核对的编译页，运行时不访问网盘，也不摘录全书正文。

export const libraryCitationIds = {
  capablanca: "capablanca-fundamentals",
  kotov: "kotov-think",
  gobet: "gobet-jansen",
} as const;

export type LibraryCitation = {
  id: string;
  theme: string;
  entryName: string;
  compiledUrl: string;
  point: string;
  disclaimer: string;
};

const disclaimer = "参考框架，不是本产品标准。";

export const libraryCitations: LibraryCitation[] = [
  {
    id: libraryCitationIds.capablanca,
    theme: "经典书籍",
    entryName: "Capablanca《Chess Fundamentals》（公共领域全文）",
    compiledUrl: "https://docs.google.com/document/d/1d1a5gIMB0DtPYdEZnh__GLEAeaRalxh1/edit",
    point:
      "目录第一部分第一章是 First Principles: Endings, Middle-game and Openings，其中列有开局一般战略、控制中心。编译页写明更细的讲解以全文原料为准，本页不逐节改写。",
    disclaimer,
  },
  {
    id: libraryCitationIds.kotov,
    theme: "经典书籍",
    entryName: "Kotov《Think Like a Grandmaster》（书目线索）",
    compiledUrl: "https://docs.google.com/document/d/16UBnM5K8zWJcVqkLeGp4YtL6qy_xd4Bz/edit",
    point:
      "Wikipedia 作者条目称该书讨论对局中应采用的思考方法，Kotov 建议先找出候选着法，再有条理地检查它们以建立分析树。全书未收录。",
    disclaimer,
  },
  {
    id: libraryCitationIds.gobet,
    theme: "训练方法",
    entryName: "Gobet 与 Jansen《国际象棋训练的科学方法》",
    compiledUrl: "https://docs.google.com/document/d/1b1YIOHkQ_sMmgucez8m74IRNBf-fhl02/edit",
    point:
      "预印本面向约 1800 到约 2400 的棋手。作者列出的教学原则包括由简到繁、学习对象应被清楚识别。这是预印本主张的摘要，编译页写明不作为本产品的训练标准。",
    disclaimer,
  },
];

const leakPattern =
  /专项知识库|知识库占位|这不是引文|编译页|不是本产品标准|不作为本产品的训练标准|参考框架|Capablanca|Kotov|Gobet|Jansen|Chess Fundamentals|Think Like a Grandmaster|First Principles|开局一般战略|分析树|全书未收录|由简到繁|预印本|公共领域全文|书目线索/u;

export function resolveCitations(ids: readonly string[] | undefined): LibraryCitation[] {
  if (!ids) return [];
  const found: LibraryCitation[] = [];
  for (const id of ids) {
    const item = libraryCitations.find((citation) => citation.id === id);
    if (item) found.push(item);
  }
  return found;
}

export function formatCitation(item: LibraryCitation): string {
  const point = item.point.endsWith("。") ? item.point : `${item.point}。`;
  const line = item.disclaimer.endsWith("。") ? item.disclaimer : `${item.disclaimer}。`;
  return `专项知识库 · ${item.theme} · ${item.entryName}。${point}${line}`;
}

export function leaksLibraryCitation(text: string): boolean {
  if (leakPattern.test(text)) return true;
  return libraryCitations.some((item) => {
    if (text.includes(item.compiledUrl) || text.includes(item.entryName)) return true;
    return item.point.split("。").some((sentence) => {
      const trimmed = sentence.trim();
      return trimmed.length >= 6 && text.includes(trimmed);
    });
  });
}

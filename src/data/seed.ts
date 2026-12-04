// 引擎偏好已事先定好，数据里不存放分数。运行时不调用引擎。
import type { Candidate, Conventions, Game, Position, Student } from "../domain/types";
import { libraryCitationIds } from "./library";

export const seedConventions: Conventions = {
  stances: [
    { id: "met", label: "做到了", points: 2 },
    { id: "uneven", label: "还不稳定", points: 1 },
    { id: "practice", label: "这节要练", points: 0 },
  ],
  timeControls: [
    { id: "tc-10", label: "10 分钟，无加秒" },
    { id: "tc-15-10", label: "15 分钟，每步加 10 秒" },
    { id: "tc-30", label: "30 分钟，无加秒" },
  ],
  themes: [
    { id: "fork", label: "捉双" },
    { id: "pin", label: "牵制" },
    { id: "discovery", label: "闪击" },
    { id: "remove", label: "消除保护" },
    { id: "deflection", label: "引入" },
    { id: "double", label: "双重威胁" },
  ],
};

function move(input: Candidate): Candidate {
  return input;
}

const linCastle: Position = {
  id: "lin-center-castle",
  title: "王还在中心",
  ply: 10,
  fen: "r1bqk2r/ppp2ppp/2np1n2/2b1p3/2B1P3/2PP1N2/PP3PPP/RNBQK2R w KQkq - 0 6",
  phase: "opening",
  alsoPhases: [],
  overlapNote: "",
  crossPhaseNote: "开局只看方向：出子、中心、王的安全。这里不背变化，也不堆开局套路。",
  levelNote: "约 1200：这步不算漏子。想法说得通，只是先易位更贴合开局里王的安全。",
  verdict: { kind: "affirm" },
  playedSan: "h3",
  playedGloss: "边兵走到 h3",
  playedIdea: "想给象留一个退路，这个想法说得通。",
  missed: "",
  supplement: "开局这里只补充：可以改记易位，王先离开中心，这步更稳。",
  beyondNote: "",
  watchSquares: ["e1"],
  coachComment: "先把王走安全，再去管别的。",
  candidates: [
    move({
      san: "O-O",
      gloss: "易位",
      character: "solid",
      engine: true,
      suitable: true,
      engineReason: "引擎把先易位和先跳后翼马看成几乎一样。这一栏放易位，因为它先安顿王，不去对攻。",
      suitableReason: "计算少，王离开中心，不对攻。你现在要练的是少漏子，易位让王先安全。",
      citationIds: [libraryCitationIds.capablanca],
      childLine: "王先离开中心，计算少，也不对攻。",
      note: "",
    }),
    move({
      san: "Nbd2",
      gloss: "后翼马跳出",
      character: "simple",
      engine: false,
      suitable: false,
      engineReason: "",
      suitableReason: "",
      childLine: "先出后翼的马，王还在中心。",
      note: "也是出子。王还要再留在中心一步，这节不作为主着。",
    }),
    move({
      san: "Bb3",
      gloss: "象退到 b3",
      character: "solid",
      engine: false,
      suitable: false,
      engineReason: "",
      suitableReason: "",
      childLine: "象先换个格子，王仍然在中心。",
      note: "象先换个格子。王仍然在中心，这节不拿它当主着。",
    }),
  ],
};

const linBishop: Position = {
  id: "lin-center-bishop",
  title: "象正被盯着",
  ply: 14,
  fen: "r1bq1rk1/ppp2ppp/3p1n2/n1b1p3/2B1P3/2PP1N1P/PP3PP1/RNBQ1RK1 w - - 3 8",
  phase: "opening",
  alsoPhases: [],
  overlapNote: "",
  crossPhaseNote: "安全性记在这个开局局面上。它是跨阶段技能，不因此另开一堂中局课。",
  levelNote:
    "约 1200：象被攻击是一步就能看到的威胁，这节按要改的着法来教。引擎更偏爱的踢马更激烈，不直接拿来当课堂答案。",
  verdict: { kind: "mistake", issue: "hang" },
  playedSan: "Re1",
  playedGloss: "车到 e1",
  playedIdea: "车占到中线，像是在准备后面的棋。",
  missed: "可是象正被马攻击，这步没有处理。按你现在的水平，走之前要先看自己的子有没有被攻击。",
  supplement: "象被攻击时要先处理。可以改走象退到 b3，这步更稳。",
  beyondNote: "",
  watchSquares: ["c4"],
  coachComment: "走之前用眼睛把自家的子扫一遍。",
  candidates: [
    move({
      san: "b4",
      gloss: "兵踢马",
      character: "sharp",
      engine: true,
      suitable: false,
      engineReason: "踢马之后可以换掉对方的象，并吃到 d6 的兵。要比退象多算好几步。",
      suitableReason: "",
      childLine: "用兵踢马，更激烈，计算负担更重。",
      note: "",
    }),
    move({
      san: "Bb3",
      gloss: "象退到 b3",
      character: "solid",
      engine: false,
      suitable: true,
      engineReason: "",
      suitableReason: "先把被攻击的象走到安全格。计算短，不对攻，符合这节先找对方威胁的目标。",
      childLine: "把被攻击的象走到安全的格子，计算短，也不对攻。",
      note: "",
    }),
    move({
      san: "Bb5",
      gloss: "象走到 b5",
      character: "simple",
      engine: false,
      suitable: false,
      engineReason: "",
      suitableReason: "",
      childLine: "象离开被攻击的格子，计算比退到 b3 多一点。",
      note: "象离开被攻击的格子，还看着对方后翼。计算介于退象和踢马之间。",
    }),
  ],
};

const linMate: Position = {
  id: "lin-mate-back",
  title: "底线可以一步将死",
  ply: 0,
  fen: "6k1/pp3ppp/q7/8/8/8/5PPP/R3R1K1 w - - 0 32",
  phase: "middlegame",
  alsoPhases: ["endgame"],
  overlapNote: "子已经不多，找杀的方法不变，这节不另讲残局。",
  crossPhaseNote: "这是安全性里的漏杀。战术不归中局独占，这里只标注证据。",
  levelNote: "约 1200：一步杀应该看到。吃后的观察可以认，但不能代替杀。",
  verdict: { kind: "mistake", issue: "mate" },
  playedSan: "Rxa6",
  playedGloss: "车吃后",
  playedIdea: "你看到了 a6 的后，这个观察是对的。",
  missed: "可是底线有一步杀。按你现在的水平，这一步要改。",
  supplement: "底线有一步杀。要改走车到底线将军，这步计算更短。",
  beyondNote: "",
  watchSquares: ["e8"],
  coachComment: "看到后很好。杀比吃子更要紧。",
  candidates: [
    move({
      san: "Re8#",
      gloss: "车到底线将军",
      character: "simple",
      engine: true,
      suitable: true,
      engineReason: "一步就把王将死，比先吃后短。",
      suitableReason: "按约 1200，一步杀应该看到。计算比吃后更短，也不是对攻。",
      childLine: "直接将军，计算比先吃后更短。",
      note: "",
    }),
    move({
      san: "Rec1",
      gloss: "车调去后翼",
      character: "heavy",
      engine: false,
      suitable: false,
      engineReason: "",
      suitableReason: "",
      childLine: "把车调去后翼，计算负担更重。",
      note: "去看后翼的兵。算得更长，而且漏掉杀。",
    }),
  ],
};

const twoMoveCandidates: Candidate[] = [
  move({
    san: "Re8+",
    gloss: "车先进底线",
    character: "sharp",
    engine: true,
    suitable: false,
    engineReason: "引擎列出的第一条是车先进底线，再用后吃，两步杀。",
    suitableReason: "",
    childLine: "车先到对方底线将军，更激烈。",
    note: "",
  }),
  move({
    san: "Qe8+",
    gloss: "后把车引开",
    character: "simple",
    engine: false,
    suitable: true,
    engineReason: "",
    suitableReason: "两步就能算完，是把守底线的车引开，不是无目的的对攻。",
    childLine: "把守底线的车引开，接着车进去将军。计算就是这两步，更简化。",
    note: "",
  }),
  move({
    san: "Qb5",
    gloss: "后走到 b5",
    character: "heavy",
    engine: false,
    suitable: false,
    engineReason: "",
    suitableReason: "",
    childLine: "后走到 b5，没有处理底线。",
    note: "后离开 a4，不解决底线。",
  }),
];

const linTwo: Position = {
  id: "lin-two-mate",
  title: "两步杀，这节不改",
  ply: 0,
  fen: "3r2k1/5ppp/8/8/Q7/8/5PPP/4R1K1 w - - 0 28",
  phase: "middlegame",
  alsoPhases: [],
  overlapNote: "",
  crossPhaseNote: "引入这种战术若要记，也是跨阶段的。这节按水平段先不记成要改的着法。",
  levelNote: "约 1200：两步杀先不作为要改的着法。同一局面在陈可（约 1600）的样例里会改。",
  verdict: { kind: "beyond" },
  playedSan: "h3",
  playedGloss: "兵走到 h3",
  playedIdea: "给王留一口气，以后常会用到。",
  missed: "",
  supplement: "这里有两步杀，这节只补充，不要求现在算。",
  beyondNote:
    "这里有一个两步杀。按你现在的水平，这节先不要求你算出来，也先不改你下过的这一步。一步的威胁和一步杀，仍然是现在要练的。",
  watchSquares: ["d8", "e8"],
  coachComment: "这一步先不动。两步以后的杀，等一步杀稳定了再练。",
  candidates: twoMoveCandidates,
};

const linPawn: Position = {
  id: "lin-pawn-king",
  title: "王要走到兵前面",
  ply: 0,
  fen: "8/8/4k3/8/8/4K3/4P3/8 w - - 0 41",
  phase: "endgame",
  alsoPhases: [],
  overlapNote: "",
  crossPhaseNote: "",
  levelNote: "约 1200：这是这盘里出现的王和兵，作为要练的技术。不把它说成漏杀或漏子。没出现的残局不评分。",
  verdict: { kind: "affirm" },
  playedSan: "Kf2",
  playedGloss: "王退到 f2",
  playedIdea: "想给兵让出前面的路，这个想法说得通。",
  missed: "",
  supplement: "王和兵只补充：王走到兵前面更稳。",
  beyondNote: "",
  watchSquares: ["e4"],
  coachComment: "王站到兵前面，兵才走得动。",
  candidates: [
    move({
      san: "Ke4",
      gloss: "王走到兵前面",
      character: "solid",
      engine: true,
      suitable: true,
      engineReason: "王走到兵的前面，才能继续挡住对方的王。",
      suitableReason: "想法就这一步，计算短，不是对攻。这盘里实际出现了王和兵，就教这个。",
      childLine: "王站到兵的前面，才能挡住对方的王。计算就这一步。",
      note: "",
    }),
    move({
      san: "Kf4",
      gloss: "王先走到旁边",
      character: "heavy",
      engine: false,
      suitable: false,
      engineReason: "",
      suitableReason: "",
      childLine: "王先偏到一边，计算负担更重。",
      note: "王先偏到一边，还要再回到兵前面，计算更多。",
    }),
  ],
};

const chenCastle: Position = {
  id: "chen-dev-castle",
  title: "先易位",
  ply: 10,
  fen: "r1bqkb1r/pp3ppp/2n1pn2/2pp4/3P4/2PBPN2/PP3PPP/RNBQK2R w KQkq - 1 6",
  phase: "opening",
  alsoPhases: [],
  overlapNote: "",
  crossPhaseNote: "这里只确认开局方向，不堆变化，不教开局套路。",
  levelNote: "约 1600：他选择先易位。引擎略偏爱先出马，差别很小，不作为要改的着法。",
  verdict: { kind: "showed" },
  playedSan: "O-O",
  playedGloss: "易位",
  playedIdea: "王离开了中心，这个判断适合现在的课。",
  missed: "",
  supplement: "开局只补充：易位让王离开中心，这步更稳。",
  beyondNote: "",
  watchSquares: [],
  coachComment: "易位这一步就按你下的来。",
  candidates: [
    move({
      san: "Nbd2",
      gloss: "后翼马跳出",
      character: "simple",
      engine: true,
      suitable: false,
      engineReason: "引擎略偏爱先跳后翼马，和易位只差很少。不把这点差别当成走错。",
      suitableReason: "",
      childLine: "先把后翼的马跳出来，计算不多。",
      note: "",
    }),
    move({
      san: "O-O",
      gloss: "易位",
      character: "solid",
      engine: false,
      suitable: true,
      engineReason: "",
      suitableReason: "王离开中心，计算少，不对攻。开局原则看的是出子、中心和王的安全，不是背谱。",
      citationIds: [libraryCitationIds.capablanca],
      childLine: "王先离开中心，更稳，计算少，也不对攻。",
      note: "",
    }),
    move({
      san: "dxc5",
      gloss: "兑掉中心兵",
      character: "heavy",
      engine: false,
      suitable: false,
      engineReason: "",
      suitableReason: "",
      childLine: "兑掉中心，局面更开放，计算负担更重。",
      note: "中心打开后要看的变化更多。这节不讲兑子计划。",
    }),
  ],
};

const chenContrast: Position = {
  id: "chen-dev-contrast",
  title: "对照：中心要不要打开",
  ply: 14,
  fen: "r1bq1rk1/pp3ppp/2nbpn2/2pp4/3P4/2PBPN2/PP1N1PPP/R1BQ1RK1 w - - 5 8",
  phase: "middlegame",
  alsoPhases: [],
  overlapNote: "",
  crossPhaseNote: "",
  levelNote:
    "对照，不讲成课：更高一段会从这里谈中心要不要打开。这期不做完整的高段课程，也不记入技能图。",
  verdict: { kind: "contrast" },
  playedSan: "dxc5",
  playedGloss: "兑掉中心兵",
  playedIdea: "",
  missed: "",
  supplement: "这一段不作为给孩子的课。",
  beyondNote: "",
  watchSquares: [],
  coachComment: "",
  candidates: [],
};

const chenTwo: Position = {
  id: "chen-two-mate",
  title: "两步杀，把车引开",
  ply: 0,
  fen: "3r2k1/5ppp/8/8/Q7/8/5PPP/4R1K1 w - - 0 28",
  phase: "middlegame",
  alsoPhases: [],
  overlapNote: "",
  crossPhaseNote: "引入写在中局局面上，只是证据在这里。战术由教练跨阶段跟踪，不归中局独占。",
  levelNote: "约 1600：两步杀应该看到，这节按要改的着法来教。同一局面在小林（约 1200）的样例里只补充、不改。",
  verdict: { kind: "mistake", issue: "mate" },
  playedSan: "h3",
  playedGloss: "兵走到 h3",
  playedIdea: "把兵走到 h3，常常是为了给王留一口气。",
  missed: "但这盘有两步杀。按你现在的水平，应该看到。",
  supplement: "有两步杀。这节若只补充，就记后把车引开，计算是两步。",
  beyondNote: "",
  watchSquares: ["d8", "e8"],
  coachComment: "先把两条短的杀棋都说出来，再走。",
  candidates: twoMoveCandidates.map((candidate) =>
    candidate.san === "Qe8+"
      ? {
          ...candidate,
          suitableReason:
            "两步就能算完，是把守底线的车引开，不是无目的的对攻。符合先把两条短变化算清的目标。",
          citationIds: [libraryCitationIds.kotov],
        }
      : candidate,
  ),
};

const chenRook: Position = {
  id: "chen-rook-cut",
  title: "兵被王看着",
  ply: 0,
  fen: "8/8/8/4k3/4P3/8/8/4K2R w - - 0 40",
  phase: "endgame",
  alsoPhases: [],
  overlapNote: "",
  crossPhaseNote: "安全性的证据出现在残局。不把安全性只留在中局。",
  levelNote: "约 1600：被看着的兵要看到。车把王切断是这盘里出现的车残局。没出现的残局不评分。",
  verdict: { kind: "mistake", issue: "hang" },
  playedSan: "Kd2",
  playedGloss: "王走到 d2",
  playedIdea: "把王往中间送，残局里常有这个想法。",
  missed: "e4 的兵正被对方的王看着，这步没有保护它。按你现在的水平，要先看见这个兵。",
  supplement: "兵被对方的王看着。车走到 h4 可以保住兵，这步更稳。",
  beyondNote: "",
  watchSquares: ["e4"],
  coachComment: "兵被看着的时候，先保兵。",
  candidates: [
    move({
      san: "Rh4",
      gloss: "车把王切断",
      character: "solid",
      engine: true,
      suitable: true,
      engineReason: "车到 h4 既保住兵，也把对方的王限制在一边。",
      suitableReason: "计算不长，不是对攻。先处理被看着的兵。这盘出现的车残局就是这一下。",
      childLine: "车走到第四行，兵不会被吃，对方的王也被隔开。计算不长，不是对攻。",
      note: "",
    }),
    move({
      san: "Rf1",
      gloss: "车走到 f1",
      character: "sharp",
      engine: false,
      suitable: false,
      engineReason: "",
      suitableReason: "",
      childLine: "只把车挪开，兵还是被看着。",
      note: "车离开 h 线，兵仍然被王看着。",
    }),
    move({
      san: "Ke2",
      gloss: "王走到 e2",
      character: "heavy",
      engine: false,
      suitable: false,
      engineReason: "",
      suitableReason: "",
      childLine: "王靠前一步，计算更多，兵仍然危险。",
      note: "王靠向兵，但兵被吃时王够不着保护。",
    }),
  ],
};

const emptyThinking = { on: false, note: "", stanceId: "uneven" };
const emptyTime = { on: false, note: "", stanceId: "uneven" };

export const seedStudents: Student[] = [
  {
    id: "lin",
    name: "小林",
    ratingLabel: "某线上平台 1220",
    ageBand: "upper-primary",
    goal: "走棋前先找对方的威胁，少漏子",
    goalCitationIds: [],
    timeControlId: "tc-10",
    tendency: "sharp",
    openings: "对局里实际走过中心兵对中心兵，象出到 c4。这里记方向，不记套路。",
  },
  {
    id: "chen",
    name: "陈可",
    ratingLabel: "某市青少年积分 1580",
    ageBand: "junior",
    goal: "先把两条主要变化算完，再决定要不要对攻",
    goalCitationIds: [libraryCitationIds.kotov, libraryCitationIds.gobet],
    timeControlId: "tc-15-10",
    tendency: "solid",
    openings: "对局里实际走过 d4、e3 这一路稳健布局。这里记方向，不记套路。",
  },
];

export const seedGames: Game[] = [
  {
    id: "lin-center",
    studentId: "lin",
    title: "中心开局，象被盯着",
    opponent: "对手甲",
    dateLabel: "11月18日",
    sortKey: "2026-11-18",
    resultLabel: "谱录到第 9 回合",
    timeControlNote: "谱上写的是 10 分钟、无加秒。这是这盘棋的记录，不是标准训练时限。",
    childColor: "w",
    sampleNote: "",
    pgn: `[Event "样例对局"]
[Site "某线上平台"]
[Date "2026.11.18"]
[White "小林"]
[Black "对手甲"]
[Result "*"]
[TimeControl "600"]

1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6 5. d3 d6 6. h3 O-O 7. O-O Na5 8. Re1 Nxc4 9. dxc4 *`,
    precomputed: true,
    positions: [linCastle, linBishop],
    marks: [
      {
        skillId: "opening",
        label: "开局原则",
        stanceId: "uneven",
        evidence: "先走了 h3，王还在中心。易位可以更早。",
        positionId: "lin-center-castle",
        citationIds: [libraryCitationIds.capablanca],
        core: true,
      },
      {
        skillId: "safety",
        label: "安全性",
        stanceId: "practice",
        evidence: "象在 c4 被马攻击时走了 Re1，没有先处理威胁。",
        positionId: "lin-center-bishop",
        core: true,
      },
    ],
    endgames: [],
    initialFocus: "opening",
    initialPositionId: "lin-center-bishop",
    thinking: emptyThinking,
    time: {
      on: true,
      note: "后半段走得很快，漏看象的时候可以记一笔。不是这节的主项。",
      stanceId: "uneven",
    },
  },
  {
    id: "lin-mate",
    studentId: "lin",
    title: "底线一步杀",
    opponent: "对手乙",
    dateLabel: "11月22日",
    sortKey: "2026-11-22",
    resultLabel: "谱从残局前的这一段录起",
    timeControlNote: "谱上写的是 10 分钟、无加秒。这是这盘棋的记录，不是标准训练时限。",
    childColor: "w",
    sampleNote: "",
    pgn: `[Event "样例对局"]
[Site "某线上平台"]
[Date "2026.11.22"]
[White "小林"]
[Black "对手乙"]
[Result "*"]
[SetUp "1"]
[FEN "6k1/pp3ppp/q7/8/8/8/5PPP/R3R1K1 w - - 0 32"]
[TimeControl "600"]

32. Rxa6 f6 *`,
    precomputed: true,
    positions: [linMate],
    marks: [
      {
        skillId: "safety",
        label: "安全性",
        stanceId: "practice",
        evidence: "吃后之前没有看底线的一步杀。",
        positionId: "lin-mate-back",
        core: true,
      },
    ],
    endgames: [],
    initialFocus: "middlegame",
    initialPositionId: "lin-mate-back",
    thinking: emptyThinking,
    time: emptyTime,
  },
  {
    id: "lin-two",
    studentId: "lin",
    title: "两步杀，这节不改",
    opponent: "对手丙",
    dateLabel: "11月25日",
    sortKey: "2026-11-25",
    resultLabel: "谱从这一段录起",
    timeControlNote: "谱上写的是 10 分钟、无加秒。这是这盘棋的记录，不是标准训练时限。",
    childColor: "w",
    sampleNote: "这个局面和陈可名下的一盘样例相同，用来对照水平段。不是两盘真实对局。",
    pgn: `[Event "样例对局"]
[Site "某线上平台"]
[Date "2026.11.25"]
[White "小林"]
[Black "对手丙"]
[Result "*"]
[SetUp "1"]
[FEN "3r2k1/5ppp/8/8/Q7/8/5PPP/4R1K1 w - - 0 28"]
[TimeControl "600"]

28. h3 Kf8 *`,
    precomputed: true,
    positions: [linTwo],
    marks: [],
    endgames: [],
    initialFocus: "middlegame",
    initialPositionId: "lin-two-mate",
    thinking: emptyThinking,
    time: emptyTime,
  },
  {
    id: "lin-pawn",
    studentId: "lin",
    title: "王和兵",
    opponent: "对手丁",
    dateLabel: "11月28日",
    sortKey: "2026-11-28",
    resultLabel: "谱从王兵这一段录起",
    timeControlNote: "谱上写的是 10 分钟、无加秒。这是这盘棋的记录，不是标准训练时限。",
    childColor: "w",
    sampleNote: "",
    pgn: `[Event "样例对局"]
[Site "某线上平台"]
[Date "2026.11.28"]
[White "小林"]
[Black "对手丁"]
[Result "*"]
[SetUp "1"]
[FEN "8/8/4k3/8/8/4K3/4P3/8 w - - 0 41"]
[TimeControl "600"]

41. Kf2 Kf6 *`,
    precomputed: true,
    positions: [linPawn],
    marks: [
      {
        skillId: "endgame:king-pawn",
        label: "残局 · 王和兵",
        stanceId: "practice",
        evidence: "王退到 f2，没有站到兵前面。这盘出现了王和兵。",
        positionId: "lin-pawn-king",
        core: true,
      },
    ],
    endgames: [{ id: "king-pawn", label: "王和兵" }],
    initialFocus: "endgame",
    initialPositionId: "lin-pawn-king",
    thinking: emptyThinking,
    time: emptyTime,
  },
  {
    id: "lin-raw",
    studentId: "lin",
    title: "未做预计算的谱",
    opponent: "对手戊",
    dateLabel: "11月30日",
    sortKey: "2026-11-30",
    resultLabel: "谱录到第 5 回合",
    timeControlNote: "谱上写的是 10 分钟、无加秒。这是这盘棋的记录，不是标准训练时限。",
    childColor: "w",
    sampleNote: "",
    pgn: `[Event "样例对局"]
[Site "某线上平台"]
[Date "2026.11.30"]
[White "小林"]
[Black "对手戊"]
[Result "*"]
[TimeControl "600"]

1. e4 c5 2. Nf3 Nc6 3. d4 cxd4 4. Nxd4 e5 5. Nb3 Nf6 *`,
    precomputed: false,
    positions: [],
    marks: [],
    endgames: [],
    initialFocus: "opening",
    initialPositionId: "",
    thinking: emptyThinking,
    time: emptyTime,
  },
  {
    id: "chen-develop",
    studentId: "chen",
    title: "先出子再易位",
    opponent: "对手乙",
    dateLabel: "11月12日",
    sortKey: "2026-11-12",
    resultLabel: "谱录到第 8 回合",
    timeControlNote: "谱上写的是 15 分钟、每步加 10 秒。这是这盘棋的记录，不是标准训练时限。",
    childColor: "w",
    sampleNote: "",
    pgn: `[Event "样例对局"]
[Site "某市青少年对局"]
[Date "2026.11.12"]
[White "陈可"]
[Black "对手乙"]
[Result "*"]
[TimeControl "900+10"]

1. d4 d5 2. Nf3 Nf6 3. e3 e6 4. Bd3 c5 5. c3 Nc6 6. O-O Bd6 7. Nbd2 O-O 8. dxc5 Bxc5 *`,
    precomputed: true,
    positions: [chenCastle, chenContrast],
    marks: [
      {
        skillId: "opening",
        label: "开局原则",
        stanceId: "met",
        evidence: "出子之后选择易位，王离开中心。",
        positionId: "chen-dev-castle",
        citationIds: [libraryCitationIds.capablanca],
        core: true,
      },
    ],
    endgames: [],
    initialFocus: "opening",
    initialPositionId: "chen-dev-castle",
    thinking: {
      on: true,
      note: "易位前他说得出王还在中心。样例里由教练标上，不是系统判断的。",
      stanceId: "met",
      citationIds: [libraryCitationIds.kotov],
    },
    time: emptyTime,
  },
  {
    id: "chen-two",
    studentId: "chen",
    title: "两步杀，把车引开",
    opponent: "对手己",
    dateLabel: "11月20日",
    sortKey: "2026-11-20",
    resultLabel: "谱从这一段录起",
    timeControlNote: "谱上写的是 15 分钟、每步加 10 秒。这是这盘棋的记录，不是标准训练时限。",
    childColor: "w",
    sampleNote: "这个局面和小林名下的一盘样例相同，用来对照水平段。不是两盘真实对局。",
    pgn: `[Event "样例对局"]
[Site "某市青少年对局"]
[Date "2026.11.20"]
[White "陈可"]
[Black "对手己"]
[Result "*"]
[SetUp "1"]
[FEN "3r2k1/5ppp/8/8/Q7/8/5PPP/4R1K1 w - - 0 28"]
[TimeControl "900+10"]

28. h3 Kf8 *`,
    precomputed: true,
    positions: [chenTwo],
    marks: [
      {
        skillId: "tactic:deflection",
        label: "引入",
        stanceId: "practice",
        evidence: "后到 e8 可以把 d8 的车引开，再让车进底线。这盘没有走。",
        positionId: "chen-two-mate",
        core: true,
      },
      {
        skillId: "safety",
        label: "安全性",
        stanceId: "practice",
        evidence: "走 h3 时没有先找杀。",
        positionId: "chen-two-mate",
        core: true,
      },
    ],
    endgames: [],
    initialFocus: "middlegame",
    initialPositionId: "chen-two-mate",
    thinking: emptyThinking,
    time: emptyTime,
  },
  {
    id: "chen-rook",
    studentId: "chen",
    title: "车和被看着的兵",
    opponent: "对手庚",
    dateLabel: "11月27日",
    sortKey: "2026-11-27",
    resultLabel: "谱从车残局这一段录起",
    timeControlNote: "谱上写的是 15 分钟、每步加 10 秒。这是这盘棋的记录，不是标准训练时限。",
    childColor: "w",
    sampleNote: "",
    pgn: `[Event "样例对局"]
[Site "某市青少年对局"]
[Date "2026.11.27"]
[White "陈可"]
[Black "对手庚"]
[Result "*"]
[SetUp "1"]
[FEN "8/8/8/4k3/4P3/8/8/4K2R w - - 0 40"]
[TimeControl "900+10"]

40. Kd2 Kxe4 *`,
    precomputed: true,
    positions: [chenRook],
    marks: [
      {
        skillId: "endgame:rook-cut",
        label: "残局 · 车把王切断",
        stanceId: "practice",
        evidence: "车到 h4 能保住兵，并把对方的王切断。这盘走了 Kd2。",
        positionId: "chen-rook-cut",
        core: true,
      },
      {
        skillId: "safety",
        label: "安全性",
        stanceId: "practice",
        evidence: "残局里 Kd2 没有处理被看着的 e4 兵。",
        positionId: "chen-rook-cut",
        core: true,
      },
    ],
    endgames: [{ id: "rook-cut", label: "车把王切断" }],
    initialFocus: "endgame",
    initialPositionId: "chen-rook-cut",
    thinking: emptyThinking,
    time: emptyTime,
  },
];

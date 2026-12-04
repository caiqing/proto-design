import { Chess, type Move } from "chess.js";
import type { MoveCharacter, Position, TaughtChoice } from "./types";

const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

export type ReadMove = {
  san: string;
  fen: string;
  from: string;
  to: string;
};

export type GameRead = {
  ok: true;
  headers: Record<string, string>;
  startFen: string;
  moves: ReadMove[];
};

export type GameReadResult = GameRead | { ok: false; error: string };

export function readPgn(pgn: string): GameReadResult {
  const chess = new Chess();
  try {
    chess.loadPgn(pgn);
  } catch {
    return { ok: false, error: "这盘谱读不下来。请检查是不是 PGN。" };
  }
  const headers = chess.getHeaders();
  const startFen = headers.SetUp === "1" && headers.FEN ? headers.FEN : START_FEN;
  const history = chess.history({ verbose: true }) as Move[];
  if (!history.length) {
    return { ok: false, error: "这盘谱里没有着法。" };
  }
  let replay: Chess;
  try {
    replay = new Chess(startFen);
  } catch {
    return { ok: false, error: "这盘谱的开局局面读不下来。" };
  }
  const moves: ReadMove[] = [];
  for (const move of history) {
    let played: Move | null = null;
    try {
      played = replay.move(move.san);
    } catch {
      played = null;
    }
    if (!played) {
      return { ok: false, error: "这盘谱里有一步走不通。" };
    }
    moves.push({
      san: played.san,
      fen: replay.fen(),
      from: played.from,
      to: played.to,
    });
  }
  return { ok: true, headers, startFen, moves };
}

export function fenAt(game: GameRead, ply: number): string {
  if (ply <= 0) return game.startFen;
  const move = game.moves[ply - 1];
  if (!move) return game.moves[game.moves.length - 1]?.fen ?? game.startFen;
  return move.fen;
}

export function legalSans(game: GameRead, ply: number): string[] {
  const chess = new Chess(fenAt(game, ply));
  return chess.moves();
}

export function movePlayedAt(game: GameRead, ply: number): ReadMove | null {
  return game.moves[ply] ?? null;
}

export function arrivalAt(game: GameRead, ply: number): ReadMove | null {
  if (ply <= 0) return null;
  return game.moves[ply - 1] ?? null;
}

export type ResolvedTeach = {
  san: string | null;
  legal: boolean;
  gloss: string;
  character: MoveCharacter;
  childLine: string;
  outside: boolean;
};

export function describeChoice(
  position: Position,
  choice: TaughtChoice,
  legal: string[],
): ResolvedTeach {
  if (choice.mode === "none") {
    return {
      san: null,
      legal: true,
      gloss: "",
      character: "solid",
      childLine: "",
      outside: true,
    };
  }
  if (choice.mode === "candidate") {
    const found = position.candidates.find((candidate) => candidate.san === choice.san);
    return {
      san: choice.san,
      legal: legal.includes(choice.san),
      gloss: found?.gloss ?? choice.san,
      character: found?.character ?? "solid",
      childLine: found?.childLine ?? "",
      outside: !found,
    };
  }
  const san = choice.san.trim();
  if (!san) {
    return {
      san: null,
      legal: true,
      gloss: "",
      character: choice.character,
      childLine: "",
      outside: true,
    };
  }
  const known = position.candidates.find((candidate) => candidate.san === san);
  return {
    san,
    legal: legal.includes(san),
    gloss: known?.gloss ?? san,
    character: known?.character ?? choice.character,
    childLine: known?.childLine ?? "",
    outside: !known,
  };
}

export function squareOf(sanMove: ReadMove | null): { from: string; to: string } | null {
  if (!sanMove) return null;
  return { from: sanMove.from, to: sanMove.to };
}

export function locateSan(fen: string, san: string): { from: string; to: string } | null {
  try {
    const chess = new Chess(fen);
    const move = chess.move(san);
    return move ? { from: move.from, to: move.to } : null;
  } catch {
    return null;
  }
}

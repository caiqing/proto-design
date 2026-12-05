import { Chess, type Move } from "chess.js";

const startFen = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

export type ParsedGame = {
  startFen: string;
  moves: { san: string; fen: string }[];
};

export function parsePgn(pgn: string): { ok: true; game: ParsedGame } | { ok: false; error: string } {
  if (pgn.length > 80_000) return { ok: false, error: "这盘谱太长。这次没有请模型写建议。" };
  const chess = new Chess();
  try {
    chess.loadPgn(pgn);
  } catch {
    return { ok: false, error: "这盘谱读不下来。这次没有请模型写建议。" };
  }
  const headers = chess.getHeaders();
  const setup = headers.SetUp === "1" && headers.FEN ? headers.FEN : startFen;
  const history = chess.history({ verbose: true }) as Move[];
  if (history.length === 0) return { ok: false, error: "这盘谱里没有着法。这次没有请模型写建议。" };
  let replay: Chess;
  try {
    replay = new Chess(setup);
  } catch {
    return { ok: false, error: "这盘谱的开局局面读不下来。这次没有请模型写建议。" };
  }
  const moves: { san: string; fen: string }[] = [];
  for (const move of history) {
    let played: Move | null = null;
    try {
      played = replay.move(move.san);
    } catch {
      played = null;
    }
    if (!played) return { ok: false, error: "这盘谱里有一步走不通。这次没有请模型写建议。" };
    moves.push({ san: played.san, fen: replay.fen() });
  }
  return { ok: true, game: { startFen: setup, moves } };
}

export function fenAt(game: ParsedGame, ply: number): string {
  if (ply <= 0) return game.startFen;
  return game.moves[ply - 1]?.fen ?? game.moves[game.moves.length - 1]?.fen ?? game.startFen;
}

export function legalSans(game: ParsedGame, ply: number): string[] {
  return new Chess(fenAt(game, ply)).moves();
}

export function playedSan(game: ParsedGame, ply: number): string {
  return game.moves[ply]?.san ?? "";
}

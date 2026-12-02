import { useId } from "react";
import { Chess } from "chess.js";
import { Piece } from "./Pieces";

export type BoardArrow = { from: string; to: string; tone: "taught" | "played" };

type Props = {
  fen: string;
  orientation: "w" | "b";
  last: { from: string; to: string } | null;
  arrows: BoardArrow[];
  watch: string[];
  label: string;
};

const files = ["a", "b", "c", "d", "e", "f", "g", "h"];

export function Board({ fen, orientation, last, arrows, watch, label }: Props) {
  const marker = useId().replace(/:/g, "");
  const chess = new Chess(fen);
  const grid = chess.board();
  const ranks = orientation === "w" ? grid : [...grid].reverse();
  const fileLabels = orientation === "w" ? files : [...files].reverse();
  const rankLabels =
    orientation === "w" ? ["8", "7", "6", "5", "4", "3", "2", "1"] : ["1", "2", "3", "4", "5", "6", "7", "8"];

  return (
    <div className="board-block">
      <div className="board-row">
        <div className="ranks" aria-hidden="true">
          {rankLabels.map((rank) => (
            <span key={rank}>{rank}</span>
          ))}
        </div>
        <div className="board" role="img" aria-label={label}>
          {ranks.map((rank, rankIndex) =>
            (orientation === "w" ? rank : [...rank].reverse()).map((piece, fileIndex) => {
              const file = fileLabels[fileIndex] ?? "a";
              const rankLabel = rankLabels[rankIndex] ?? "1";
              const square = `${file}${rankLabel}`;
              const dark = (square.charCodeAt(0) - 97 + Number(square[1])) % 2 === 1;
              const watched = watch.includes(square);
              const landed = last?.from === square || last?.to === square;
              return (
                <div
                  key={square}
                  className={`sq${dark ? " dark" : " light"}${watched ? " watch" : ""}${landed ? " last" : ""}`}
                >
                  {piece ? (
                    <span className={piece.color === "w" ? "man white" : "man black"}>
                      <Piece kind={piece.type} />
                    </span>
                  ) : null}
                </div>
              );
            }),
          )}
          <svg className="arrows" viewBox="0 0 8 8" aria-hidden="true">
            <defs>
              <marker
                id={`${marker}-taught`}
                markerUnits="userSpaceOnUse"
                markerWidth="0.58"
                markerHeight="0.42"
                refX="0.52"
                refY="0.21"
                orient="auto"
              >
                <path d="M0 0 L0.58 0.21 L0 0.42 z" className="head taught" />
              </marker>
              <marker
                id={`${marker}-played`}
                markerUnits="userSpaceOnUse"
                markerWidth="0.58"
                markerHeight="0.42"
                refX="0.52"
                refY="0.21"
                orient="auto"
              >
                <path d="M0 0 L0.58 0.21 L0 0.42 z" className="head played" />
              </marker>
            </defs>
            {arrows.map((arrow) => {
              const line = shorten(center(arrow.from, orientation), center(arrow.to, orientation));
              return (
                <line
                  key={`${arrow.tone}-${arrow.from}${arrow.to}`}
                  x1={line.x1}
                  y1={line.y1}
                  x2={line.x2}
                  y2={line.y2}
                  className={`shaft ${arrow.tone}`}
                  markerEnd={`url(#${marker}-${arrow.tone})`}
                />
              );
            })}
          </svg>
        </div>
      </div>
      <div className="files" aria-hidden="true">
        {fileLabels.map((file) => (
          <span key={file}>{file}</span>
        ))}
      </div>
    </div>
  );
}

function center(square: string, orientation: "w" | "b"): { x: number; y: number } {
  const file = square.charCodeAt(0) - 97;
  const rank = Number(square[1]) - 1;
  const x = orientation === "w" ? file : 7 - file;
  const y = orientation === "w" ? 7 - rank : rank;
  return { x: x + 0.5, y: y + 0.5 };
}

function shorten(from: { x: number; y: number }, to: { x: number; y: number }) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  return {
    x1: from.x + (dx / len) * 0.32,
    y1: from.y + (dy / len) * 0.32,
    x2: to.x - (dx / len) * 0.08,
    y2: to.y - (dy / len) * 0.08,
  };
}

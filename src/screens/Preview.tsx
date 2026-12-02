import { useMemo, useState } from "react";
import { Board, type BoardArrow } from "../components/Board";
import { Button } from "../components/ui";
import { buildChildPreview } from "../domain/childView";
import { describeChoice, fenAt, legalSans, locateSan, readPgn, arrivalAt } from "../domain/chess";
import { phaseLabel } from "../domain/labels";
import { updateLesson } from "../domain/state";
import type { Color } from "../domain/types";
import { useCoach } from "../state/store";

export function Preview({ studentId, gameId }: { studentId: string; gameId: string }) {
  const { state, setState } = useCoach();
  const student = state.students.find((item) => item.id === studentId);
  const game = state.games.find((item) => item.id === gameId && item.studentId === studentId);
  const lesson = game ? state.lessons[game.id] : undefined;
  const read = useMemo(() => (game ? readPgn(game.pgn) : null), [game]);
  const [flipped, setFlipped] = useState(false);
  if (!student || !game) return <p>没有这盘棋。</p>;
  if (!game.precomputed || !lesson || !read || !read.ok) {
    return (
      <section data-screen="preview">
        <p className="back">
          <a href={`#/students/${student.id}/games/${game.id}`}>返回复盘</a>
        </p>
        <h1>给孩子看的内容</h1>
        <p className="note">还没有教练确认的内容。这盘没有预计算，不能编一份给孩子的课。</p>
      </section>
    );
  }
  const position = game.positions.find((item) => item.id === lesson.positionId) ?? game.positions[0];
  if (!position) return <p>没有局面。</p>;
  const choice = lesson.taught[position.id] ?? { mode: "none" as const };
  const teach = describeChoice(position, choice, legalSans(read, position.ply));
  const preview = buildChildPreview(position, lesson.focus, teach, lesson.comments[position.id] ?? "");
  const orientation: Color = flipped ? (game.childColor === "w" ? "b" : "w") : game.childColor;
  const arrival = arrivalAt(read, position.ply);
  const taughtArrow: BoardArrow[] = [];
  if (teach.san && teach.legal) {
    const located = locateSan(fenAt(read, position.ply), teach.san);
    if (located) taughtArrow.push({ from: located.from, to: located.to, tone: "taught" });
  }

  return (
    <section data-screen="preview">
      <p className="back">
        <a href={`#/students/${student.id}/games/${game.id}`}>返回复盘</a>
      </p>
      <h1>给孩子看的内容</h1>
      <p className="lead">下面这张纸可以给孩子看。纸上只形容着法的性质：更稳、更激烈、更简化、计算负担更重。</p>
      {preview.warning ? <p className="warn">{preview.warning}</p> : null}
      <div className="tabs" role="tablist" aria-label="预览哪个局面">
        {game.positions.map((item) => (
          <button
            key={item.id}
            type="button"
            className={item.id === position.id ? "tab on" : "tab"}
            onClick={() => setState(updateLesson(state, game.id, { ...lesson, positionId: item.id }))}
          >
            {item.title}
          </button>
        ))}
      </div>
      <article className="sheet">
        <Board
          fen={fenAt(read, position.ply)}
          orientation={orientation}
          last={arrival ? { from: arrival.from, to: arrival.to } : null}
          arrows={taughtArrow}
          watch={[]}
          label={position.title}
        />
        <div className="actions">
          <Button kind="quiet" onClick={() => setFlipped((value) => !value)}>
            翻转棋盘
          </Button>
        </div>
        <p className="quiet">
          {phaseLabel(position.phase)}
          {position.phase === lesson.focus ? "，这节主讲" : "，这节只补充"}
        </p>
        {preview.paragraphs.map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
      </article>
    </section>
  );
}

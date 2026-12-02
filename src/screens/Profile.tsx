import { useState } from "react";
import { ageBandLabel, ageBands, tendencies, tendencyLabel } from "../domain/labels";
import type { AgeBand, Student, Tendency } from "../domain/types";
import { importPgn, updateStudent } from "../domain/state";
import { Button, Field } from "../components/ui";
import { useCoach } from "../state/store";

export function Profile({ studentId }: { studentId: string }) {
  const { state, setState } = useCoach();
  const student = state.students.find((item) => item.id === studentId);
  const [pgn, setPgn] = useState("");
  const [error, setError] = useState("");
  if (!student) return <p>没有这名学员。</p>;
  const current = student;
  const games = state.games.filter((game) => game.studentId === current.id);
  const timeLabel = state.conventions.timeControls.find((item) => item.id === student.timeControlId);

  function save(next: Student) {
    setState(updateStudent(state, next));
  }

  function onImport() {
    const result = importPgn(state, current.id, pgn);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setError("");
    setState(result.state);
    window.location.hash = `#/students/${current.id}/games/${result.gameId}`;
  }

  return (
    <section data-screen="profile">
      <h1>{student.name}的档案</h1>
      <p className="lead">薄档案，只留教练要改的几项。不生成性格画像。</p>
      <form
        className="form"
        onSubmit={(event) => {
          event.preventDefault();
        }}
      >
        <Field label="水平段和平台" hint="分数和平台写在一起。改的是记录，不是重新评级。">
          <input
            value={student.ratingLabel}
            onChange={(event) => save({ ...student, ratingLabel: event.target.value })}
          />
        </Field>
        <Field label="年龄段">
          <select
            value={student.ageBand}
            onChange={(event) => save({ ...student, ageBand: event.target.value as AgeBand })}
          >
            {ageBands.map((band) => (
              <option key={band} value={band}>
                {ageBandLabel(band)}
              </option>
            ))}
          </select>
        </Field>
        <Field label="当前训练目标">
          <textarea
            rows={3}
            value={student.goal}
            onChange={(event) => save({ ...student, goal: event.target.value })}
          />
        </Field>
        <Field label="常用时限" hint={timeLabel ? "" : "原来的时限已从约定里去掉，请重选。"}>
          <select
            value={student.timeControlId}
            onChange={(event) => save({ ...student, timeControlId: event.target.value })}
          >
            {state.conventions.timeControls.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="一句话倾向" hint="可以空着。">
          <select
            value={student.tendency}
            onChange={(event) => save({ ...student, tendency: event.target.value as Tendency })}
          >
            {tendencies.map((item) => (
              <option key={item || "empty"} value={item}>
                {tendencyLabel(item)}
              </option>
            ))}
          </select>
        </Field>
        <Field label="从对局里看到的实际开局" hint="只记已经下出来的方向，不排开局库。">
          <textarea
            rows={3}
            value={student.openings}
            onChange={(event) => save({ ...student, openings: event.target.value })}
          />
        </Field>
        <p className="quiet">改动写在这台浏览器里。样例可以在教学约定页恢复。</p>
      </form>
      <h2>已导入的对局</h2>
      <div className="rows">
        {games.map((game) => (
          <a key={game.id} className="student-row" href={`#/students/${student.id}/games/${game.id}`}>
            <span className="who">
              <span className="name">{game.title}</span>
              <span className="sample">{game.precomputed ? "样例" : "待补充"}</span>
            </span>
            <span className="meta">
              {game.dateLabel}，对 {game.opponent}
              <br />
              {game.resultLabel}
            </span>
          </a>
        ))}
      </div>
      <h2>导入一盘 PGN</h2>
      <p className="quiet">只读电子谱。没有预先准备的局面时，会标明样例限制，不编造引擎评分。</p>
      <textarea
        rows={6}
        value={pgn}
        placeholder="把 PGN 贴在这里"
        onChange={(event) => setPgn(event.target.value)}
      />
      <div className="actions">
        <Button onClick={onImport} disabled={!pgn.trim()}>
          导入这盘棋
        </Button>
      </div>
      {error ? <p className="warn">{error}</p> : null}
    </section>
  );
}

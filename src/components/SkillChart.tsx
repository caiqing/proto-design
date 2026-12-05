import { buildChart } from "../domain/chart";
import { updateLesson } from "../domain/state";
import { useCoach } from "../state/store";

export function SkillChart({
  studentId,
  onOpenCell,
}: {
  studentId: string;
  onOpenCell?: (gameId: string, positionId: string) => void;
}) {
  const { state, setState } = useCoach();
  const student = state.students.find((item) => item.id === studentId);
  if (!student) return <p>没有这名学员。</p>;
  const chart = buildChart(student.id, state);

  function openCell(gameId: string, positionId: string) {
    if (onOpenCell) {
      onOpenCell(gameId, positionId);
      return;
    }
    const lesson = state.lessons[gameId];
    if (lesson && positionId) {
      setState(updateLesson(state, gameId, { ...lesson, positionId }));
    }
    window.location.hash = `#/students/${studentId}/games/${gameId}`;
  }

  if (chart.rows.length === 0) return <p>还没有记过技能。</p>;

  return (
    <div className="chart-wrap">
      <table className="chart">
        <caption className="quiet">行是技能，列是对局。没有证据的格子写「这盘没记」，不打空分。</caption>
        <thead>
          <tr>
            <th scope="col">技能</th>
            {chart.games.map((game) => (
              <th key={game.id} scope="col">
                {game.dateLabel}
                <br />
                {game.title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {chart.rows.map((row) => (
            <tr key={row.skillId}>
              <th scope="row">
                {row.label}
                {row.core ? null : <span className="quiet side-note">不是核心</span>}
              </th>
              {row.cells.map((cell) => (
                <td key={cell.gameId}>
                  {cell.evidence ? (
                    <button type="button" className="cell" onClick={() => openCell(cell.gameId, cell.positionId)}>
                      {cell.text}
                      <span className="quiet">{cell.evidence}</span>
                    </button>
                  ) : (
                    <span className="quiet">{cell.text}</span>
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

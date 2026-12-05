import { SkillChart } from "../components/SkillChart";
import { useCoach } from "../state/store";

export function Skills({ studentId }: { studentId: string }) {
  const { state } = useCoach();
  const student = state.students.find((item) => item.id === studentId);
  if (!student) return <p>没有这名学员。</p>;

  return (
    <section data-screen="skills">
      <h1>{student.name}的技能跟踪</h1>
      <p className="lead">几盘样例棋上教练记下的标记。格子里是教学约定的说法，不是引擎评估。</p>
      <p>
        约定分：
        {state.conventions.stances.map((stance) => `${stance.label} ${String(stance.points)}`).join("，")}
        。这些数字只说明你自己的档，不能拿来算亏了几分。
      </p>
      <SkillChart studentId={student.id} />
    </section>
  );
}

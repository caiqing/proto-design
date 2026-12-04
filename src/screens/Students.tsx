import { ageBandLabel } from "../domain/labels";
import { useCoach } from "../state/store";

export function Students() {
  const { state } = useCoach();
  return (
    <section data-screen="students">
      <h1>学员</h1>
      <p className="lead">选一名学员，准备这节课的复盘草稿。</p>
      <p className="quiet">下面是样例。分数旁边写的是来源平台。</p>
      <div className="rows">
        {state.students.map((student) => (
          <a key={student.id} className="student-row" href={`#/students/${student.id}`}>
            <span className="who">
              <span className="name">{student.name}</span>
              <span className="sample">样例</span>
            </span>
            <span className="rating">{student.ratingLabel}</span>
            <span className="meta">
              {ageBandLabel(student.ageBand)}
              <br />
              训练目标：{student.goal}
            </span>
          </a>
        ))}
      </div>
    </section>
  );
}

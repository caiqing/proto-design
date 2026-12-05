import type { ReactNode } from "react";
import { coachTalkEnabled } from "../domain/flags";
import type { Route } from "../domain/types";
import { useAuthChrome } from "../state/auth";
import { useCoach } from "../state/store";

export function Shell({ route, children }: { route: Route; children: ReactNode }) {
  const { state } = useCoach();
  const auth = useAuthChrome();
  const studentId = "studentId" in route ? route.studentId : "";
  const student = state.students.find((item) => item.id === studentId);
  return (
    <div className="shell">
      <a className="skip" href="#main">
        跳到本屏内容
      </a>
      <nav aria-label="工作台">
        {auth.name ? <p className="quiet session-name">{auth.name}</p> : null}
        <a href="#/" className={route.name === "students" ? "on" : ""}>
          学员
        </a>
        {coachTalkEnabled ? (
          <a href="#/talk" className={route.name === "talk" ? "on" : ""}>
            课前对话
          </a>
        ) : null}
        {student ? (
          <>
            <p className="nav-name">{student.name}</p>
            <a href={`#/students/${student.id}`} className={route.name === "profile" ? "on" : ""}>
              档案
            </a>
            <a href={`#/students/${student.id}/skills`} className={route.name === "skills" ? "on" : ""}>
              技能
            </a>
          </>
        ) : null}
        <a href="#/settings" className={route.name === "settings" ? "nav-end on" : "nav-end"}>
          教学约定
        </a>
        {auth.showLogout ? <a href="/auth/logout">退出登录</a> : null}
      </nav>
      <main id="main">{children}</main>
    </div>
  );
}

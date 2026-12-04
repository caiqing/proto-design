import { useEffect, useState } from "react";
import { Shell } from "./components/Shell";
import type { Route } from "./domain/types";
import { Preview } from "./screens/Preview";
import { Profile } from "./screens/Profile";
import { Review } from "./screens/Review";
import { Settings } from "./screens/Settings";
import { Skills } from "./screens/Skills";
import { Students } from "./screens/Students";

export function App() {
  const [route, setRoute] = useState(() => parseRoute(window.location.hash));
  useEffect(() => {
    const onHash = () => setRoute(parseRoute(window.location.hash));
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  useEffect(() => {
    document.title = titleFor(route);
  }, [route]);

  return (
    <Shell route={route}>
      {render(route)}
    </Shell>
  );
}

function render(route: Route) {
  switch (route.name) {
    case "students":
      return <Students />;
    case "settings":
      return <Settings />;
    case "profile":
      return <Profile studentId={route.studentId} />;
    case "skills":
      return <Skills studentId={route.studentId} />;
    case "review":
      return <Review studentId={route.studentId} gameId={route.gameId} />;
    case "preview":
      return <Preview studentId={route.studentId} gameId={route.gameId} />;
    case "missing":
      return <p>这个地址没有页面。</p>;
    default: {
      const neverRoute: never = route;
      return neverRoute;
    }
  }
}

function titleFor(route: Route): string {
  switch (route.name) {
    case "students":
      return "学员 · 课前复盘";
    case "settings":
      return "教学约定 · 课前复盘";
    case "profile":
      return "档案 · 课前复盘";
    case "skills":
      return "技能跟踪 · 课前复盘";
    case "review":
      return "复盘草稿 · 课前复盘";
    case "preview":
      return "给孩子看的内容 · 课前复盘";
    case "missing":
      return "课前复盘";
    default: {
      const neverRoute: never = route;
      return neverRoute;
    }
  }
}

export function parseRoute(hash: string): Route {
  const parts = hash.replace(/^#/, "").split("/").filter((part) => part.length > 0);
  if (parts.length === 0) return { name: "students" };
  if (parts[0] === "settings" && parts.length === 1) return { name: "settings" };
  if (parts[0] === "students" && parts[1] && parts.length === 2) {
    return { name: "profile", studentId: parts[1] };
  }
  if (parts[0] === "students" && parts[1] && parts[2] === "skills" && parts.length === 3) {
    return { name: "skills", studentId: parts[1] };
  }
  if (parts[0] === "students" && parts[1] && parts[2] === "games" && parts[3] && parts.length === 4) {
    return { name: "review", studentId: parts[1], gameId: parts[3] };
  }
  if (
    parts[0] === "students" &&
    parts[1] &&
    parts[2] === "games" &&
    parts[3] &&
    parts[4] === "preview" &&
    parts.length === 5
  ) {
    return { name: "preview", studentId: parts[1], gameId: parts[3] };
  }
  return { name: "missing" };
}

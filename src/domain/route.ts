import type { Route } from "./types";

export function parseRoute(hash: string): Route {
  const parts = hash.replace(/^#/, "").split("/").filter((part) => part.length > 0);
  if (parts.length === 0) return { name: "students" };
  if (parts[0] === "settings" && parts.length === 1) return { name: "settings" };
  if (parts[0] === "talk" && parts.length === 1) return { name: "talk" };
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

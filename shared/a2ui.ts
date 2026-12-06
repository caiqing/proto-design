// A2UI Protocol v1.0 的消息子集：createSurface、updateComponents、updateDataModel、deleteSurface。
// 试过 @a2ui/react 与 @a2ui/web_core 0.17。官方 Basic catalog 是 Web Component，
// injectBasicCatalogStyles 含 `all: revert`，并自带按钮和分割线颜色，套不进本应用的六色和 Button。
// 传输仍用官方消息和 Basic 目录里的 Text、Column、TextField、ChoicePicker、Button。画的时候用现有控件。

export const BASIC_CATALOG_ID = "https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json";

export const ACTION_GAME = "submit-game";
export const ACTION_MOVE = "submit-move";
export const ACTION_SKILLS = "submit-skills";

export type DynamicString = string | { "@path": string };

export type A2uiNode =
  | { id: string; component: "Column"; children: string[] }
  | { id: string; component: "Text"; text: DynamicString }
  | {
      id: string;
      component: "TextField";
      label: DynamicString;
      value: DynamicString;
      placeholder?: DynamicString;
      variant?: "longText" | "shortText" | "number" | "obscured";
    }
  | {
      id: string;
      component: "ChoicePicker";
      label?: DynamicString;
      variant?: "multipleSelection" | "mutuallyExclusive";
      options: { label: DynamicString; value: string }[];
      value: { "@path": string };
      displayStyle?: "checkbox" | "chips";
    }
  | {
      id: string;
      component: "Button";
      child: string;
      variant?: "primary" | "default" | "borderless";
      action: { event: { name: string; context?: Record<string, string | { path: string }> } };
    };

export type A2uiMessage =
  | { version: "1.0"; createSurface: { surfaceId: string; catalogId: string; sendDataModel?: boolean } }
  | { version: "1.0"; updateComponents: { surfaceId: string; components: A2uiNode[] } }
  | { version: "1.0"; updateDataModel: { surfaceId: string; path: string; value: unknown } }
  | { version: "1.0"; deleteSurface: { surfaceId: string } };

export type SurfaceModel = {
  id: string;
  catalogId: string;
  components: Record<string, A2uiNode>;
  data: unknown;
};

export type SurfaceChoices = {
  studentId: string;
  students: { id: string; name: string }[];
  games: { id: string; title: string; sample: boolean }[];
  moves: { san: string; gloss: string; engine: boolean; suitable: boolean }[];
  comment: string;
  customSan: string;
  selectedMove: string;
  selectedCharacter: string;
  skills: { id: string; label: string }[];
  selectedSkills: string[];
};

export function deleteSurfaceMessage(surfaceId: string): A2uiMessage {
  return { version: "1.0", deleteSurface: { surfaceId } };
}

export function gameSurface(surfaceId: string, choices: SurfaceChoices): A2uiMessage[] {
  const children = ["lead", "games", "pgn", "submit"];
  const components: A2uiNode[] = [
    { id: "root", component: "Column", children },
    {
      id: "lead",
      component: "Text",
      text: "样例。选一盘已有电子谱，或把 PGN 贴在下面。填完这张表就收回，对话继续。",
    },
    {
      id: "games",
      component: "ChoicePicker",
      label: "已有电子谱",
      variant: "mutuallyExclusive",
      displayStyle: "checkbox",
      options: choices.games.map((game) => ({
        label: `${game.title}${game.sample ? "，样例" : "，待补充"}`,
        value: game.id,
      })),
      value: { "@path": "/gameId" },
    },
    {
      id: "pgn",
      component: "TextField",
      label: "或贴上 PGN",
      variant: "longText",
      placeholder: "把 PGN 贴在这里",
      value: { "@path": "/pgn" },
    },
    {
      id: "submit-label",
      component: "Text",
      text: "填好了，用这张表",
    },
    {
      id: "submit",
      component: "Button",
      child: "submit-label",
      variant: "primary",
      action: {
        event: {
          name: ACTION_GAME,
          context: {
            gameId: { path: "/gameId" },
            pgn: { path: "/pgn" },
            studentId: choices.studentId ? choices.studentId : { path: "/studentId" },
          },
        },
      },
    },
  ];
  if (!choices.studentId) {
    children.splice(1, 0, "student");
    components[0] = { id: "root", component: "Column", children: [...children] };
    components.splice(2, 0, {
      id: "student",
      component: "ChoicePicker",
      label: "贴 PGN 时记在哪名学员",
      variant: "mutuallyExclusive",
      displayStyle: "checkbox",
      options: choices.students.map((student) => ({ label: `${student.name}，样例`, value: student.id })),
      value: { "@path": "/studentId" },
    });
  }
  return envelope(surfaceId, components, {
    gameId: [],
    pgn: "",
    studentId: choices.studentId ? [choices.studentId] : [],
  });
}

export function moveSurface(surfaceId: string, choices: SurfaceChoices): A2uiMessage[] {
  const options = [
    ...choices.moves.map((move) => ({
      label: `${move.gloss}（${move.san}）${move.engine ? "，引擎更偏爱" : ""}${move.suitable ? "，更适合这个孩子" : ""}`,
      value: move.san,
    })),
    { label: "改写成建议之外的着法", value: "__custom__" },
    { label: "这节不指定着法", value: "__none__" },
  ];
  const selected = choices.selectedMove ? [choices.selectedMove] : [];
  const character = choices.selectedCharacter || "solid";
  return envelope(
    surfaceId,
    [
      { id: "root", component: "Column", children: ["lead", "choice", "custom", "character", "comment", "submit"] },
      {
        id: "lead",
        component: "Text",
        text: "样例。可以沿用建议，也可以改写成建议之外的合法着法，或这节不指定。不限于单选上面几步。填完就收回。",
      },
      {
        id: "choice",
        component: "ChoicePicker",
        label: "这节教的着法",
        variant: "mutuallyExclusive",
        displayStyle: "checkbox",
        options,
        value: { "@path": "/choice" },
      },
      {
        id: "custom",
        component: "TextField",
        label: "其他着法",
        placeholder: "不限于上面几步",
        value: { "@path": "/customSan" },
      },
      {
        id: "character",
        component: "ChoicePicker",
        label: "这步的性质",
        variant: "mutuallyExclusive",
        displayStyle: "checkbox",
        options: [
          { label: "更稳", value: "solid" },
          { label: "更激烈", value: "sharp" },
          { label: "更简化", value: "simple" },
          { label: "计算负担更重", value: "heavy" },
        ],
        value: { "@path": "/character" },
      },
      {
        id: "comment",
        component: "TextField",
        label: "评语，可改写",
        variant: "longText",
        value: { "@path": "/comment" },
      },
      { id: "submit-label", component: "Text", text: "写入草稿" },
      {
        id: "submit",
        component: "Button",
        child: "submit-label",
        variant: "primary",
        action: {
          event: {
            name: ACTION_MOVE,
            context: {
              choice: { path: "/choice" },
              customSan: { path: "/customSan" },
              character: { path: "/character" },
              comment: { path: "/comment" },
            },
          },
        },
      },
    ],
    { choice: selected, customSan: choices.customSan, character: [character], comment: choices.comment },
  );
}

export function skillsSurface(surfaceId: string, choices: SurfaceChoices): A2uiMessage[] {
  return envelope(
    surfaceId,
    [
      { id: "root", component: "Column", children: ["lead", "skills", "evidence", "submit"] },
      {
        id: "lead",
        component: "Text",
        text: "样例。给这节打标记，通常 2 到 3 项。约定分只属于技能标记，和引擎偏好无关。填完就收回。",
      },
      {
        id: "skills",
        component: "ChoicePicker",
        label: "技能标记",
        variant: "multipleSelection",
        displayStyle: "checkbox",
        options: choices.skills.map((skill) => ({ label: skill.label, value: skill.id })),
        value: { "@path": "/skillIds" },
      },
      {
        id: "evidence",
        component: "TextField",
        label: "证据",
        placeholder: "写上这盘里的证据，才会进跟踪图",
        variant: "longText",
        value: { "@path": "/evidence" },
      },
      { id: "submit-label", component: "Text", text: "记上这些标记" },
      {
        id: "submit",
        component: "Button",
        child: "submit-label",
        variant: "primary",
        action: {
          event: {
            name: ACTION_SKILLS,
            context: {
              skillIds: { path: "/skillIds" },
              evidence: { path: "/evidence" },
            },
          },
        },
      },
    ],
    { skillIds: [...choices.selectedSkills], evidence: "" },
  );
}

export function reduceSurfaces(
  current: Record<string, SurfaceModel>,
  messages: readonly A2uiMessage[],
): Record<string, SurfaceModel> {
  let next = current;
  for (const message of messages) {
    if ("createSurface" in message) {
      const created = message.createSurface;
      if (next[created.surfaceId]) continue;
      next = {
        ...next,
        [created.surfaceId]: { id: created.surfaceId, catalogId: created.catalogId, components: {}, data: {} },
      };
      continue;
    }
    if ("deleteSurface" in message) {
      if (!next[message.deleteSurface.surfaceId]) continue;
      const copy = { ...next };
      delete copy[message.deleteSurface.surfaceId];
      next = copy;
      continue;
    }
    if ("updateComponents" in message) {
      const surface = next[message.updateComponents.surfaceId];
      if (!surface) continue;
      const components = { ...surface.components };
      for (const node of message.updateComponents.components) components[node.id] = node;
      next = { ...next, [surface.id]: { ...surface, components } };
      continue;
    }
    const surface = next[message.updateDataModel.surfaceId];
    if (!surface) continue;
    next = {
      ...next,
      [surface.id]: { ...surface, data: writePath(surface.data, message.updateDataModel.path, message.updateDataModel.value) },
    };
  }
  return next;
}

export function readPath(data: unknown, path: string): unknown {
  if (path === "" || path === "/") return data;
  const parts = path.split("/").filter((part) => part.length > 0);
  let current = data;
  for (const part of parts) {
    if (!current || typeof current !== "object" || Array.isArray(current)) return undefined;
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}

export function writePath(data: unknown, path: string, value: unknown): unknown {
  if (path === "" || path === "/") return value;
  const parts = path.split("/").filter((part) => part.length > 0);
  const root =
    data && typeof data === "object" && !Array.isArray(data) ? { ...(data as Record<string, unknown>) } : {};
  let cursor: Record<string, unknown> = root;
  for (let index = 0; index < parts.length - 1; index += 1) {
    const part = parts[index] ?? "";
    const child = cursor[part];
    const nextChild =
      child && typeof child === "object" && !Array.isArray(child) ? { ...(child as Record<string, unknown>) } : {};
    cursor[part] = nextChild;
    cursor = nextChild;
  }
  cursor[parts[parts.length - 1] ?? ""] = value;
  return root;
}

export function resolveText(value: DynamicString | undefined, data: unknown): string {
  if (typeof value === "string") return value;
  if (!value) return "";
  const found = readPath(data, value["@path"]);
  return typeof found === "string" ? found : "";
}

export function resolveStringList(value: { "@path": string }, data: unknown): string[] {
  const found = readPath(data, value["@path"]);
  if (!Array.isArray(found)) return [];
  return found.filter((item): item is string => typeof item === "string");
}

export function resolveActionContext(
  context: Record<string, string | { path: string }> | undefined,
  data: unknown,
): Record<string, unknown> {
  const resolved: Record<string, unknown> = {};
  if (!context) return resolved;
  for (const [key, value] of Object.entries(context)) {
    resolved[key] = typeof value === "string" ? value : readPath(data, value.path);
  }
  return resolved;
}

export function firstString(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (!Array.isArray(value)) return "";
  const found = value.find((item) => typeof item === "string" && item.trim().length > 0);
  return typeof found === "string" ? found.trim() : "";
}

export function primaryActionName(surface: SurfaceModel): string {
  for (const node of Object.values(surface.components)) {
    if (node.component === "Button" && node.variant === "primary") return node.action.event.name;
  }
  return "";
}

function envelope(surfaceId: string, components: A2uiNode[], data: unknown): A2uiMessage[] {
  return [
    { version: "1.0", createSurface: { surfaceId, catalogId: BASIC_CATALOG_ID, sendDataModel: true } },
    { version: "1.0", updateComponents: { surfaceId, components } },
    { version: "1.0", updateDataModel: { surfaceId, path: "/", value: data } },
  ];
}

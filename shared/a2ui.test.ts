import { describe, expect, it } from "vitest";
import { deleteSurfaceMessage, gameSurface, reduceSurfaces, writePath } from "./a2ui.ts";
import { emptyChoices } from "./converse.ts";

describe("A2UI 一次性表单", () => {
  it("用 createSurface、updateComponents、updateDataModel 建表，deleteSurface 收回", () => {
    const choices = emptyChoices();
    choices.studentId = "lin";
    choices.games = [{ id: "lin-center", title: "中心开局，象被盯着", sample: true }];
    const messages = gameSurface("form-1", choices);
    expect(messages.map((message) => Object.keys(message).find((key) => key !== "version"))).toEqual([
      "createSurface",
      "updateComponents",
      "updateDataModel",
    ]);
    const open = reduceSurfaces({}, messages);
    expect(open["form-1"]?.components.root?.component).toBe("Column");
    const edited = {
      ...open,
      "form-1": { ...open["form-1"]!, data: writePath(open["form-1"]?.data, "/gameId", ["lin-center"]) },
    };
    expect(edited["form-1"]?.data).toMatchObject({ gameId: ["lin-center"] });
    const closed = reduceSurfaces(edited, [deleteSurfaceMessage("form-1")]);
    expect(closed["form-1"]).toBeUndefined();
  });
});

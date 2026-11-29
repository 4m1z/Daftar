import { afterEach, expect, it } from "vitest";
import { readEditorPosition } from "./editor-session";

afterEach(() => sessionStorage.clear());

it("clamps a restored caret after a remote edit and ignores malformed positions", () => {
    sessionStorage.setItem("notes-position:a", JSON.stringify({ head: 120, scrollTop: -4 }));
    expect(readEditorPosition("a", 12)).toEqual({ head: 12, scrollTop: 0 });
    sessionStorage.setItem("notes-position:a", JSON.stringify({ head: "wrong", scrollTop: 1 }));
    expect(readEditorPosition("a", 12)).toBeNull();
});

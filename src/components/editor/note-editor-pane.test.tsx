import { render } from "@solidjs/web";
import { expect, it, vi } from "vitest";
import type { NotesWorkspace } from "~/lib/hooks/use-notes-workspace";

import { NoteLayout } from "./note-editor-pane";

it("shows the competing version and lets the writer keep both", () => {
    const keepBothVersions = vi.fn();
    const workspace = {
        activeNote: () => ({ id: "a", title: "My title", content: "My text" }),
        noteIssue: () => ({ kind: "conflict", current: { title: "Server title", content: "Server text" } }),
        keepBothVersions, selectedProject: () => "p", selectedNote: () => "a", splitMode: () => "edit",
        vimMode: () => false, focusMode: () => false, registerEditorColumn: vi.fn(),
        saveStatus: () => "conflict", creationFailed: () => false,
    } as unknown as NotesWorkspace;
    const container = document.createElement("div");
    document.body.append(container);
    const dispose = render(() => <NoteLayout workspace={workspace} layout="desktop" />, container);
    try {
        expect(container.querySelector('[role="alert"]')).toHaveTextContent(/changed elsewhere/i);
        expect(container.querySelector('[aria-label="Note title"]')).toHaveValue("My title");
        expect(container.querySelector("details")).toHaveTextContent("Server title");
        expect(container.querySelector("details")).toHaveTextContent("Server text");
        [...container.querySelectorAll("button")].find((button) => button.textContent === "Keep both versions")!.click();
        expect(keepBothVersions).toHaveBeenCalledOnce();
    } finally {
        dispose();
        container.remove();
    }
});

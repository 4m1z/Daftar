import { render } from "@solidjs/web";
import { expect, it, vi } from "vitest";

import { NOTE_SAVE_DELAY } from "~/lib/constants/notes";
import { flushEffects } from "~/lib/test-utils";

vi.mock("@solidjs/router", async (importOriginal) => ({
    ...await importOriginal<typeof import("@solidjs/router")>(),
    useAction: () => async () => { throw new Error("offline"); },
}));
vi.mock("~/lib/actions/notes", () => ({
    getNotesData: () => ({ projects: ["a", "b"].map((id) => ({
        id, name: `Book ${id}`, color: "1", isArchived: false,
        notes: [{ id: `note-${id}`, title: `Note ${id}`, updatedAt: "2026-11-01T00:00:00.000Z" }],
    })) }),
    getNotebookNote: (book: string, id: string) => ({
        id, title: `Note ${book}`, content: "Saved body", updatedAt: "2026-11-01T00:00:00.000Z",
    }),
    notesAction: vi.fn(), searchNotebookNotes: async () => [],
}));
vi.mock("~/lib/actions/device", () => ({ getDeviceLayout: () => "desktop" }));
vi.mock("~/lib/actions/templates", () => ({ getTemplatesData: () => [], templatesAction: vi.fn() }));
vi.mock("~/components/editor/note-content-panels", () => ({
    NoteEditorPanel: () => null, NotePreviewPanel: () => null,
}));
import App from "~/App";

it("retains a failed draft when returning through the notebook list and another notebook", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const scroll = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    window.history.replaceState({}, "", "/notes/a/note/note-a/both");
    const container = document.createElement("div");
    document.body.append(container);
    const dispose = render(() => <App />, container);
    const title = () => container.querySelector<HTMLInputElement>('[aria-label="Note title"]');
    const click = (label: string) => {
        const button = [...container.querySelectorAll("button")].find((item) => item.getAttribute("aria-label") === label);
        expect(button).toBeDefined();
        button!.click();
    };
    try {
        await vi.waitFor(() => expect(title()).toHaveValue("Note a"));
        title()!.value = "My unsaved title";
        title()!.dispatchEvent(new Event("input", { bubbles: true }));
        await flushEffects();
        await vi.advanceTimersByTimeAsync(NOTE_SAVE_DELAY);
        await flushEffects();
        expect(container.querySelector('[role="alert"]')).toHaveTextContent(/couldn.t save/i);

        click("Open notebook: Book b, 1 note");
        await flushEffects();
        click("Open note: Note b");
        await vi.waitFor(() => expect(title()).toHaveValue("Note b"));
        click("Open notebook: Book a, 1 note");
        await flushEffects();
        expect([...container.querySelectorAll("button")].map((button) => button.getAttribute("aria-label")))
            .toContain("Open note: My unsaved title");
        click("Open note: My unsaved title");
        await vi.waitFor(() => expect(title()).toHaveValue("My unsaved title"));
        expect(container.querySelector('[role="alert"]')).toHaveTextContent(/couldn.t save/i);
    } finally {
        dispose();
        container.remove();
        window.history.replaceState({}, "", "/");
        scroll.mockRestore();
        error.mockRestore();
        vi.useRealTimers();
    }
});

import { createSignal } from "solid-js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { NOTE_SAVE_DELAY, PROJECT_SAVE_DELAY } from "~/lib/constants/notes";
import { flushEffects, renderReactive } from "~/lib/test-utils";
import type { NotebookEdit, NoteItem } from "~/lib/types/notes";
import type { NotesRoute } from "./use-notes-route";

const wire = vi.hoisted(() => ({ submit: vi.fn(), read: vi.fn() }));
vi.mock("@solidjs/router", () => ({ useAction: () => wire.submit }));
vi.mock("~/lib/actions/notes", () => ({
    getNotesData: () => ({ projects: [{ id: "p", name: "Book", color: "1", isArchived: false, notes:
        ["a", "b"].map((id) => ({ id, title: "Review", updatedAt: "2026-11-01T00:00:00.000Z" })) }] }),
    getNotebookNote: wire.read, notesAction: vi.fn(),
}));
import { useNotesStore } from "./use-notes-store";

const base = (id = "a"): NoteItem => ({ id, title: "Review", content: "Original", updatedAt: "2026-11-01T00:00:00.000Z" });
let dispose: (() => void) | undefined;
let server: NoteItem;
beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    server = base();
    wire.read.mockReset().mockImplementation((_book, id) => base(id));
    wire.submit.mockReset().mockImplementation(async (form: FormData) => {
        if (form.get("intent") !== "updateNote") return { ok: true };
        const edit: NotebookEdit = JSON.parse(String(form.get("edit")));
        for (const key of ["title", "content"] as const) {
            if (edit[key] && edit[key].before !== server[key]) return { ok: false, conflict: server };
        }
        server = { ...server, title: edit.title?.after ?? server.title, content: edit.content?.after ?? server.content };
        return { ok: true, note: server };
    });
});
afterEach(() => { dispose?.(); dispose = undefined; vi.useRealTimers(); });
const tick = async (ms = NOTE_SAVE_DELAY) => {
    await flushEffects();
    await vi.advanceTimersByTimeAsync(ms);
    await flushEffects();
};
function setup() {
    const [selectedNote, select] = createSignal("a");
    const route = { selectedNote, selectedProject: () => "p", pickProject: vi.fn() } as unknown as NotesRoute;
    const root = renderReactive(() => useNotesStore(route));
    dispose = root.dispose;
    return { store: root.result, select };
}
const edits = () => wire.submit.mock.calls.map(([form]) => JSON.parse(form.get("edit")));

it("reports unsaved during debounce and never reports a failed draft as saved", async () => {
    const { store } = setup();
    await tick();
    expect(store.saveStatus()).toBe("saved");
    wire.submit.mockResolvedValueOnce(null);
    store.patchNote({ content: "Keep this" });
    await tick(0);
    expect(store.saveStatus()).toBe("unsaved");
    await tick();
    expect(store.saveStatus()).toBe("error");
    store.retryNoteSave();
    await tick();
    expect(store.saveStatus()).toBe("saved");
});

it("debounces actual edits, sending only the changed title and accepting a newer remote body", async () => {
    const { store } = setup();
    await tick();
    expect(wire.submit).not.toHaveBeenCalled();
    server = { ...server, content: "New remote body" };
    store.patchNote({ title: "A" });
    await tick(100);
    store.patchNote({ title: "A new title" });
    expect(wire.submit).not.toHaveBeenCalled();
    await tick();
    expect(edits()).toEqual([{ title: { before: "Review", after: "A new title" } }]);
    expect(store.activeNote()).toMatchObject({ title: "A new title", content: "New remote body" });
    expect(server).toMatchObject({ title: "A new title", content: "New remote body" });
});

it("pauses on a body conflict, keeps the draft across navigation, and saves both only on request", async () => {
    const { store, select } = setup();
    await tick();
    server = { ...server, content: "New remote body" };
    store.patchNote({ title: "Local title", content: "My local draft" });
    select("b");
    await tick(0);
    expect(wire.submit).toHaveBeenCalledOnce();
    select("a");
    await tick(NOTE_SAVE_DELAY * 5);
    expect(wire.submit).toHaveBeenCalledOnce();
    expect(store.activeNote()?.content).toBe("My local draft");
    expect(store.noteIssue()).toMatchObject({ kind: "conflict", current: { content: "New remote body" } });
    store.keepBothVersions();
    await tick();
    expect(server.content).toBe("New remote body\n\n## Recovered draft: Local title\n\nMy local draft");
    expect(store.noteIssue()).toBeUndefined();
});

it("serializes edits to one note even if the user types and navigates during the first save", async () => {
    const { store, select } = setup();
    await tick();
    let finish!: (value: unknown) => void;
    wire.submit.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    store.patchNote({ content: "First edit" });
    await tick();
    store.patchNote({ content: "Latest edit" });
    select("b");
    await tick();
    expect(wire.submit).toHaveBeenCalledOnce();
    server = { ...server, content: "First edit" };
    finish({ ok: true, note: server });
    await tick();
    expect(edits()).toEqual([
        { content: { before: "Original", after: "First edit" } },
        { content: { before: "First edit", after: "Latest edit" } },
    ]);
    expect(store.activeNote()?.id).toBe("b");
    expect(server.content).toBe("Latest edit");
});

it("does not rebase a new local body edit over a remote body returned by an in-flight rename", async () => {
    const { store } = setup();
    await tick();
    let finish!: (value: unknown) => void;
    wire.submit.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    store.patchNote({ title: "Renamed" });
    await tick();
    store.patchNote({ content: "Based on Original" });
    finish({ ok: true, note: { ...server, title: "Renamed", content: "New remote body" } });
    await tick(NOTE_SAVE_DELAY * 4);
    expect(wire.submit).toHaveBeenCalledOnce();
    expect(store.activeNote()?.content).toBe("Based on Original");
    expect(store.noteIssue()).toMatchObject({ kind: "conflict", current: { content: "New remote body" } });
});

it("retains failed saves without retrying until requested", async () => {
    const { store } = setup();
    await tick();
    wire.submit.mockRejectedValueOnce(new Error("offline"));
    store.patchNote({ content: "Still here" });
    await tick(NOTE_SAVE_DELAY * 5);
    expect(wire.submit).toHaveBeenCalledOnce();
    expect(store.activeNote()?.content).toBe("Still here");
    expect(store.noteIssue()?.kind).toBe("error");
    store.retryNoteSave();
    await tick();
    expect(server.content).toBe("Still here");
    expect(store.noteIssue()).toBeUndefined();
});

it("does not repeatedly retry a rejected write if another writer restored the prior value before the conflict read", async () => {
    const { store } = setup();
    await tick();
    wire.submit.mockResolvedValueOnce({ ok: false, conflict: base() });
    store.patchNote({ content: "Local proposal" });
    await tick(NOTE_SAVE_DELAY * 3);
    expect(wire.submit).toHaveBeenCalledOnce();
    expect(store.activeNote()?.content).toBe("Local proposal");
    expect(store.noteIssue()?.kind).toBe("conflict");
});

it("saves a renamed notebook after its own debounce", async () => {
    const { store } = setup();
    await tick();
    store.renameProject("p", "New name");
    expect(wire.submit).not.toHaveBeenCalled();
    await tick(PROJECT_SAVE_DELAY);
    expect(Object.fromEntries(wire.submit.mock.calls[0][0])).toEqual({ intent: "renameProject", projectId: "p", name: "New name" });
});

it("protects an unsaved draft on reload until it is saved or explicitly discarded", async () => {
    const { store } = setup();
    await tick();
    const canUnload = () => window.dispatchEvent(new Event("beforeunload", { cancelable: true }));
    expect(canUnload()).toBe(true);
    wire.submit.mockRejectedValueOnce(new Error("offline"));
    store.patchNote({ content: "Do not lose this" });
    expect(canUnload()).toBe(false);
    await tick();
    expect(canUnload()).toBe(false);
    store.useSavedVersion();
    await tick();
    expect(store.activeNote()?.content).toBe("Original");
    expect(canUnload()).toBe(true);
});

it("does not save identical edits or a draft belonging to a deleted note", async () => {
    const { store } = setup();
    await tick();
    store.patchNote({ content: "Original" });
    await tick();
    expect(wire.submit).not.toHaveBeenCalled();
    store.patchNote({ content: "Deleted draft" });
    store.deleteNote("a");
    await tick();
    expect(wire.submit.mock.calls.map(([form]) => form.get("intent"))).toEqual(["deleteNote"]);
    expect(store.projects()[0].notes.some((note) => note.id === "a")).toBe(false);
});

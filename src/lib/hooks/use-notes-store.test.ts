import { createSignal } from "solid-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { flushEffects, renderReactive } from "~/lib/test-utils";
import type { NotesRoute } from "./use-notes-route";

const mocks = vi.hoisted(() => ({
    runAction: vi.fn().mockResolvedValue({ ok: true }),
    getNote: vi.fn((_book: string, id: string) => ({
        id, title: "Selected note", content: "Body", updatedAt: "2026-08-23T00:00:00.000Z",
    })),
    data: {
        projects: [{
            id: "p1",
            name: "Notebook",
            color: "1",
            isArchived: false,
            notes: [{ id: "n1", title: "Selected note", updatedAt: "2026-08-23T00:00:00.000Z" }],
        }],
        selectedProjectId: "p1",
        selectedNoteId: "n1",
        updatedAt: null,
    },
}));

vi.mock("@solidjs/router", () => ({
    useAction: () => mocks.runAction,
}));

vi.mock("~/lib/actions/notes", () => ({
    getNotesData: () => mocks.data,
    getNotebookNote: mocks.getNote,
    notesAction: vi.fn(),
}));

import { useNotesStore } from "./use-notes-store";

function setup(noteId = "n1") {
    const [selectedProject, setSelectedProject] = createSignal("p1");
    const [selectedNote, setSelectedNote] = createSignal(noteId);
    const route = {
        selectedProject,
        selectedNote,
        splitMode: () => "edit",
        pickProject: vi.fn(),
        pickNote: vi.fn(),
        selectNote: vi.fn(),
        showRoot: vi.fn(),
        setSplitMode: vi.fn(),
    } as unknown as NotesRoute;
    const { result, dispose } = renderReactive(() => useNotesStore(route));
    return { store: result, route, setSelectedNote, setSelectedProject, dispose };
}

beforeEach(() => {
    mocks.runAction.mockClear();
    mocks.getNote.mockClear();
});

afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });

describe("useNotesStore creation", () => {
    it.each([
        ["# Monthly Review - 2027-01", "Monthly Review - 2027-01"],
        ["# Quarterly Review - 2027 Q1", "Quarterly Review - 2027 Q1"],
        ["# Yearly Review - 2027", "Yearly Review - 2027"],
        ["# Monthly Review - 2027-13", "My goals"],
    ])("uses a valid review heading as the template note title: %s", async (heading, title) => {
        const { store, dispose } = setup();
        await flushEffects();
        store.addNoteFromTemplate({ name: "My goals", content: `${heading}\r\n\r\nGoals` });
        await flushEffects();
        expect(store.activeProject()?.notes[0]).toMatchObject({ title, content: `${heading}\n\nGoals` });
        expect(mocks.runAction.mock.calls[0][0].get("title")).toBe(title);
        dispose();
    });

    it("dates a renamed weekly template by local Sunday while ordinary dates stay UTC", async () => {
        vi.stubEnv("TZ", "America/Los_Angeles");
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(new Date("2026-06-07T02:00:00Z"));
        const { store, dispose } = setup();
        await flushEffects();
        store.addNoteFromTemplate({ name: "Reading", content: "# Weekly Review - Week of {{date}}\r\n\r\nCreated {{date}}" });
        await flushEffects();
        expect(store.activeProject()?.notes[0]).toMatchObject({
            title: "Weekly Review - 2026-05-31",
            content: "# Weekly Review - Week of 2026-05-31\n\nCreated 2026-06-07",
        });
        dispose();
    });

    it("retries the created note's draft even after navigating during creation retry", async () => {
        vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
        const { store, setSelectedNote, dispose } = setup();
        try {
            mocks.runAction.mockResolvedValueOnce(null);
            store.addNote();
            await flushEffects();
            const id = store.activeProject()!.notes[0].id;
            setSelectedNote(id);
            await flushEffects();
            mocks.runAction.mockResolvedValueOnce(null);
            store.patchNote({ content: "Keep A's draft" });
            await vi.advanceTimersByTimeAsync(1000);
            await flushEffects();
            expect(store.noteIssue()?.kind).toBe("error");
            let finish!: (value: unknown) => void;
            mocks.runAction.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
            const retry = store.retryCreation();
            await flushEffects();
            setSelectedNote("n1");
            await flushEffects();
            mocks.runAction.mockResolvedValueOnce({ ok: true, note: {
                id, title: "Untitled", content: "Keep A's draft", updatedAt: new Date().toISOString(),
            } });
            finish({ ok: true });
            await retry;
            await flushEffects();
            const updates = mocks.runAction.mock.calls.map(([form]) => form as FormData)
                .filter(form => form.get("intent") === "updateNote");
            expect(updates).toHaveLength(2);
            expect(updates[1].get("noteId")).toBe(id);
            setSelectedNote(id);
            await flushEffects();
            await vi.advanceTimersByTimeAsync(0);
            await flushEffects();
            expect(store.saveStatus()).toBe("saved");
            expect(store.activeNote()?.content).toBe("Keep A's draft");
        } finally {
            dispose();
            mocks.runAction.mockReset().mockResolvedValue({ ok: true });
            vi.useRealTimers();
        }
    });
    it("exposes a failed optimistic creation and retries the same note", async () => {
        const { store, setSelectedNote, dispose } = setup();
        mocks.runAction.mockResolvedValueOnce(null);
        store.addNote();
        await flushEffects();
        const id = store.activeProject()!.notes[0].id;
        setSelectedNote(id);
        await flushEffects();
        await vi.waitFor(() => expect(store.creationFailed()).toBe(true));
        expect(store.saveStatus()).toBe("error");
        await store.retryCreation();
        await flushEffects();
        expect(store.creationFailed()).toBe(false);
        expect(mocks.runAction.mock.calls.map(([form]) => form.get("noteId"))).toEqual([id, id]);
        dispose();
    });
    it("loads bodies only on selection without autosaving hydration", async () => {
        const { store, setSelectedNote, dispose } = setup("");
        await flushEffects();
        expect(store.activeProject()?.notes[0]).not.toHaveProperty("content");
        expect(mocks.getNote).not.toHaveBeenCalled();
        setSelectedNote("n1");
        await flushEffects();
        expect(store.activeNote()?.content).toBe("Body");
        expect(mocks.getNote).toHaveBeenCalledWith("p1", "n1");
        setSelectedNote("missing");
        await flushEffects();
        expect(store.activeNote()).toBeNull();
        expect(mocks.getNote).toHaveBeenCalledTimes(1);
        expect(mocks.runAction).not.toHaveBeenCalled();
        dispose();
    });

    it("orders optimistic note creation and deletion behind their notebook creation", async () => {
        const { store, setSelectedProject, dispose } = setup("");
        let finish!: (value: unknown) => void;
        mocks.runAction.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
        store.addProject();
        await flushEffects();
        const book = store.projects().find((project) => project.id !== "p1")!;
        setSelectedProject(book.id);
        await flushEffects();
        store.addNote();
        await flushEffects();
        const created = store.activeProject()!.notes.find((note) => note.title === "Untitled")!;
        store.deleteNote(created.id);
        await flushEffects();
        expect(store.activeProject()!.notes.map((note) => note.id)).not.toContain(created.id);
        expect(mocks.runAction).toHaveBeenCalledOnce();
        finish({ ok: true });
        await vi.waitFor(() => expect(mocks.runAction.mock.calls.map(([form]) => form.get("intent")))
            .toEqual(["createProject", "createNote", "deleteNote"]));
        dispose();
    });

    it("creates a notebook without changing the current selection", async () => {
        const { store, route, dispose } = setup();
        await flushEffects();

        store.addProject();
        await flushEffects();

        expect(store.projects()).toHaveLength(2);
        expect(route.selectNote).not.toHaveBeenCalled();
        expect(store.selectedProject()).toBe("p1");
        expect(store.selectedNote()).toBe("n1");
        expect(mocks.runAction).toHaveBeenCalledOnce();
        expect((mocks.runAction.mock.calls[0][0] as FormData).get("intent")).toBe("createProject");
        dispose();
    });

    it("opens a new note in Write and requests body focus once", async () => {
        const { store, route, setSelectedNote, dispose } = setup();
        await flushEffects();

        store.addNote();
        await flushEffects();

        expect(store.activeProject()?.notes).toHaveLength(2);
        const created = store.activeProject()!.notes[0];
        expect(route.selectNote).toHaveBeenCalledWith("p1", created.id, "edit-mode");
        expect(store.takeEditorFocus()).toBe(false);
        setSelectedNote(created.id);
        await flushEffects();
        expect(store.takeEditorFocus()).toBe(true);
        expect(store.takeEditorFocus()).toBe(false);
        expect(mocks.runAction).toHaveBeenCalledOnce();
        expect((mocks.runAction.mock.calls[0][0] as FormData).get("intent")).toBe("createNote");
        dispose();
    });

    it("creates a note from a template with placeholders filled", async () => {
        const { store, route, dispose } = setup();
        await flushEffects();

        const id = store.addNoteFromTemplate({ name: "Daily", content: "# {{date}}" });
        await flushEffects();

        expect(store.activeProject()?.notes[0]).toMatchObject({ title: "Daily", content: expect.stringMatching(/^# \d{4}-\d{2}-\d{2}$/) });
        await vi.waitFor(() => expect(route.selectNote).toHaveBeenCalledWith("p1", id, "edit-mode"));
        const form = mocks.runAction.mock.calls[0][0] as FormData;
        expect(form.get("title")).toBe("Daily");
        expect(form.get("content")).toBe(store.activeProject()?.notes[0].content);
        dispose();
    });

    it("waits for a template note to be saved before navigating to it", async () => {
        const { store, route, dispose } = setup();
        await flushEffects();
        let resolveCreate!: (value: unknown) => void;
        mocks.runAction.mockImplementationOnce(() => new Promise((resolve) => (resolveCreate = resolve)));

        const id = store.addNoteFromTemplate({ name: "Meeting", content: "Agenda" });
        await flushEffects();
        expect(store.activeProject()?.notes[0].id).toBe(id);
        expect(route.selectNote).not.toHaveBeenCalled();

        resolveCreate({ ok: true });
        await vi.waitFor(() => expect(route.selectNote).toHaveBeenCalledWith("p1", id, "edit-mode"));
        dispose();
    });

    it("keeps the user's new selection while a template note finishes saving", async () => {
        const { store, route, setSelectedNote, dispose } = setup();
        await flushEffects();
        let resolveCreate!: (value: unknown) => void;
        mocks.runAction.mockImplementationOnce(() => new Promise((resolve) => (resolveCreate = resolve)));

        store.addNoteFromTemplate({ name: "Meeting", content: "Agenda" });
        setSelectedNote("");
        resolveCreate({ ok: true });
        await vi.waitFor(() => expect(store.isSaving()).toBe(false));
        await flushEffects();
        expect(route.selectNote).not.toHaveBeenCalled();
        dispose();
    });

    it("does not open a template note deleted while creation is pending", async () => {
        const { store, route, dispose } = setup();
        await flushEffects();
        let resolveCreate!: (value: unknown) => void;
        mocks.runAction.mockImplementationOnce(() => new Promise((resolve) => (resolveCreate = resolve)));

        const id = store.addNoteFromTemplate({ name: "Meeting", content: "Agenda" });
        await flushEffects();
        store.deleteNote(id!);
        await flushEffects();
        expect(store.activeProject()?.notes.some((note) => note.id === id)).toBe(false);

        resolveCreate({ ok: true });
        await vi.waitFor(() => expect(store.isSaving()).toBe(false));
        await flushEffects();
        expect(route.selectNote).not.toHaveBeenCalled();
        dispose();
    });
});

describe("useNotesStore archiving", () => {
    it("creates notebooks as active", async () => {
        const { store, dispose } = setup();
        await flushEffects();

        store.addProject();
        await flushEffects();

        const created = store.projects().find((project) => project.id !== "p1");
        expect(created?.isArchived).toBe(false);
        dispose();
    });

    it("archives a notebook and preserves its notes", async () => {
        const { store, dispose } = setup();
        await flushEffects();

        const archived = await store.setProjectArchived("p1", true);

        expect(archived).toBe(true);
        expect(mocks.runAction).toHaveBeenCalledOnce();
        const form = mocks.runAction.mock.calls[0][0] as FormData;
        expect(form.get("intent")).toBe("archiveProject");
        expect(form.get("projectId")).toBe("p1");
        expect(store.projects()[0].isArchived).toBe(true);
        expect(store.projects()[0].notes).toHaveLength(1);
        expect(store.projects()[0].notes[0].id).toBe("n1");
        expect(store.archiveError()).toBeNull();
        dispose();
    });

    it("restores an archived notebook", async () => {
        const { store, dispose } = setup();
        await flushEffects();

        expect(await store.setProjectArchived("p1", true)).toBe(true);
        expect(await store.setProjectArchived("p1", false)).toBe(true);

        expect(mocks.runAction).toHaveBeenCalledTimes(2);
        expect((mocks.runAction.mock.calls[1][0] as FormData).get("intent")).toBe("restoreProject");
        expect(store.projects()[0].isArchived).toBe(false);
        dispose();
    });

    it("does nothing when already in the requested state", async () => {
        const { store, dispose } = setup();
        await flushEffects();

        expect(await store.setProjectArchived("p1", false)).toBe(false);
        expect(mocks.runAction).not.toHaveBeenCalled();
        dispose();
    });

    it("does nothing for unknown notebooks", async () => {
        const { store, dispose } = setup();
        await flushEffects();

        expect(await store.setProjectArchived("missing", true)).toBe(false);
        expect(mocks.runAction).not.toHaveBeenCalled();
        dispose();
    });

    it("surfaces an error and keeps local state on failure", async () => {
        const { store, dispose } = setup();
        await flushEffects();
        mocks.runAction.mockRejectedValueOnce(new Error("offline"));

        const archived = await store.setProjectArchived("p1", true);

        expect(archived).toBe(false);
        expect(store.projects()[0].isArchived).toBe(false);
        expect(store.archiveError()).toMatch(/archive/i);
        expect(store.isProjectBusy("p1")).toBe(false);
        dispose();
    });

    it("ignores duplicate archive requests while one is pending", async () => {
        const { store, dispose } = setup();
        await flushEffects();
        let resolveAction!: (value: unknown) => void;
        mocks.runAction.mockImplementationOnce(() => new Promise((resolve) => (resolveAction = resolve)));

        const first = store.setProjectArchived("p1", true);
        await flushEffects();
        expect(store.isProjectBusy("p1")).toBe(true);
        expect(await store.setProjectArchived("p1", true)).toBe(false);

        resolveAction({ ok: true });
        await expect(first).resolves.toBe(true);
        await flushEffects();
        expect(mocks.runAction).toHaveBeenCalledTimes(1);
        expect(store.projects()[0].isArchived).toBe(true);
        expect(store.isProjectBusy("p1")).toBe(false);
        dispose();
    });

    it("refuses to archive a notebook that is still being created", async () => {
        const { store, dispose } = setup();
        await flushEffects();
        let resolveCreate!: (value: unknown) => void;
        mocks.runAction.mockImplementationOnce(() => new Promise((resolve) => (resolveCreate = resolve)));

        store.addProject();
        await flushEffects();
        const created = store.projects().find((project) => project.id !== "p1");
        expect(created).toBeDefined();
        expect(store.isProjectBusy(created!.id)).toBe(true);
        expect(await store.setProjectArchived(created!.id, true)).toBe(false);

        resolveCreate({ ok: true });
        await flushEffects();
        expect(store.projects().find((project) => project.id === created!.id)?.isArchived).toBe(false);
        dispose();
    });
});

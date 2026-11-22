import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
    updateNote: vi.fn(), recoverLegacyNote: vi.fn(), createNote: vi.fn(),
}));
vi.mock("@solidjs/router", () => ({ action: (fn: unknown) => fn, query: (fn: unknown) => fn }));
vi.mock("~/models/notes-workspace.server", async (importOriginal) => ({
    ...await importOriginal<typeof import("~/models/notes-workspace.server")>(), ...mocks,
}));
vi.mock("~/db.server", () => ({ prisma: {} }));
import { notesAction } from "./notes";
import { NotebookConflictError } from "~/models/notes-workspace.server";

beforeEach(() => { vi.clearAllMocks(); });
const form = (values: Record<string, string>) => {
    const data = new FormData();
    for (const [key, value] of Object.entries({ intent: "updateNote", noteId: "n", ...values })) data.set(key, value);
    return data;
};

it("rejects incomplete legacy saves before writing", async () => {
    await expect(notesAction(form({ title: "Old tab" }))).rejects.toMatchObject({ status: 400 });
    expect(mocks.updateNote).not.toHaveBeenCalled();
    expect(mocks.recoverLegacyNote).not.toHaveBeenCalled();
});

it("routes old-client forms to recovery without falling back from invalid versioned edits", async () => {
    const data = form({ title: "Old title", content: "Old body" });
    mocks.recoverLegacyNote.mockResolvedValueOnce({ recoveredNoteId: "copy", updatedAt: new Date() });
    expect(await notesAction(data)).toMatchObject({ ok: true, recoveredNoteId: "copy" });
    expect(mocks.recoverLegacyNote).toHaveBeenCalledWith("n", { title: "Old title", content: "Old body" });
    data.set("edit", '{"content":{"after":"Only my new value"}}');
    await expect(notesAction(data)).rejects.toMatchObject({ status: 400 });
    expect(mocks.recoverLegacyNote).toHaveBeenCalledOnce();
    expect(mocks.updateNote).not.toHaveBeenCalled();
});

it.each(["null", "[]", "{}", "no json", '{"content":null}', '{"title":{"before":3,"after":"x"}}'])(
    "rejects malformed edit %s", async (edit) => {
        await expect(notesAction(form({ edit }))).rejects.toMatchObject({ status: 400 });
        expect(mocks.updateNote).not.toHaveBeenCalled();
    },
);

it("normalizes multipart template content to match the optimistic editor", async () => {
    const received = await new Request("http://test.local", {
        method: "POST", body: form({ intent: "createNote", projectId: "p", content: "First\nSecond" }),
    }).formData();
    mocks.createNote.mockResolvedValueOnce({ updatedAt: new Date() });
    await notesAction(received);
    expect(mocks.createNote).toHaveBeenCalledWith(expect.objectContaining({ content: "First\nSecond" }));
});

it("preserves exact line endings in versioned edits and returns competing versions", async () => {
    const data = form({ edit: JSON.stringify({ content: { before: "Original\nbody", after: "New\nbody" } }) });
    const received = await new Request("http://test.local", { method: "POST", body: data }).formData();
    const note = { id: "n", title: "Title", content: "New\nbody", updatedAt: "2026-11-19T00:00:00.000Z" };
    mocks.updateNote.mockResolvedValueOnce(note);
    expect(await notesAction(received)).toMatchObject({ ok: true, note });
    expect(mocks.updateNote).toHaveBeenCalledWith("n", { content: "New\nbody" }, { content: "Original\nbody" });
    mocks.updateNote.mockRejectedValueOnce(new NotebookConflictError(note));
    expect(await notesAction(received)).toEqual({ ok: false, conflict: note });
});

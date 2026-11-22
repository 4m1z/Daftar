import { action, query } from "@solidjs/router";

import {
    createNotebook,
    createNote,
    deleteNotebook,
    deleteNote as deleteNoteRecord,
    getNotebookNote as readNotebookNote,
    listNotesProjects,
    NotebookConflictError,
    recoverLegacyNote,
    renameNotebook,
    searchNotebookNotes as searchNotes,
    setNotebookArchived,
    updateNote,
} from "~/models/notes-workspace.server";
import { DEFAULT_NOTEBOOK_COLOR } from "~/lib/constants/notes";
import type { NotebookEdit, NotesLoaderData } from "~/lib/types/notes";

function parseNotebookEdit(raw: FormDataEntryValue | null): NotebookEdit {
    try {
        if (typeof raw !== "string") throw new Error();
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error();
        const edit: NotebookEdit = {};
        for (const key of ["title", "content"] as const) {
            const change = parsed[key];
            if (change === undefined) continue;
            if (!change || typeof change.before !== "string" || typeof change.after !== "string") throw new Error();
            edit[key] = { before: change.before, after: change.after };
        }
        if (!edit.title && !edit.content) throw new Error();
        return edit;
    } catch {
        throw new Response("A versioned title or body edit is required", { status: 400 });
    }
}

export const getNotesData = query(async () => {
    "use server";
    const projects = await listNotesProjects();
    const initialProject = projects.find((project) => !project.isArchived) ?? projects[0];
    const selectedProjectId = initialProject?.id ?? "";
    const selectedNoteId = initialProject?.notes[0]?.id ?? "";
    return {
        projects,
        selectedProjectId,
        selectedNoteId,
        updatedAt: null,
    } satisfies NotesLoaderData;
}, "notes-workspace");

export const notesAction = action(async (formData: FormData) => {
    "use server";
    const intent = String(formData.get("intent") ?? "");
    let result: { updatedAt: Date };

    switch (intent) {
        case "createProject":
            result = await createNotebook({
                id: String(formData.get("projectId") ?? ""),
                name: String(formData.get("name") ?? "New notebook"),
                color: String(formData.get("color") ?? DEFAULT_NOTEBOOK_COLOR),
                firstNoteId: String(formData.get("noteId") ?? ""),
            });
            break;
        case "renameProject":
            result = await renameNotebook(
                String(formData.get("projectId") ?? ""),
                String(formData.get("name") ?? "Untitled"),
            );
            break;
        case "deleteProject":
            result = await deleteNotebook(String(formData.get("projectId") ?? ""));
            break;
        case "archiveProject":
        case "restoreProject": {
            const projectId = String(formData.get("projectId") ?? "");
            if (!projectId) throw new Response("Notebook id is required", { status: 400 });
            result = await setNotebookArchived(projectId, intent === "archiveProject");
            break;
        }
        case "createNote":
            result = await createNote({
                notebookId: String(formData.get("projectId") ?? ""),
                noteId: String(formData.get("noteId") ?? ""),
                title: String(formData.get("title") ?? "Untitled"),
                content: String(formData.get("content") ?? "").replace(/\r\n?/g, "\n"),
            });
            break;
        case "updateNote": {
            const noteId = formData.get("noteId");
            if (typeof noteId !== "string" || !noteId) throw new Response("Note id is required", { status: 400 });
            if (!formData.has("edit")) {
                const title = formData.get("title");
                const content = formData.get("content");
                if (typeof title !== "string" || typeof content !== "string") {
                    throw new Response("Incomplete note", { status: 400 });
                }
                const recovered = await recoverLegacyNote(noteId, { title, content });
                return { ok: true as const, ...recovered, updatedAt: recovered.updatedAt.toISOString() };
            }
            const { title, content } = parseNotebookEdit(formData.get("edit"));
            try {
                const note = await updateNote(noteId,
                    { title: title?.after, content: content?.after }, { title: title?.before, content: content?.before });
                return { ok: true as const, updatedAt: note.updatedAt, note };
            } catch (error) {
                if (error instanceof NotebookConflictError) return { ok: false as const, conflict: error.current };
                throw error;
            }
        }
        case "deleteNote":
            result = await deleteNoteRecord(String(formData.get("noteId") ?? ""));
            break;
        default:
            throw new Response("Unknown notes action", { status: 400 });
    }

    return { ok: true as const, updatedAt: result.updatedAt.toISOString() };
}, "notes-workspace-action");

export const getNotebookNote = query(async (notebookId: string, noteId: string) => {
    "use server";
    if (typeof notebookId !== "string" || typeof noteId !== "string" || !notebookId || !noteId) return null;
    return readNotebookNote(notebookId, noteId);
}, "notebook-note");

export const searchNotebookNotes = query(async (term: string) => {
    "use server";
    if (typeof term !== "string") return [];
    return searchNotes(term);
}, "notebook-search");

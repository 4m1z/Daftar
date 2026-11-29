import { useAction } from "@solidjs/router";
import { createEffect, createMemo, createSignal, untrack } from "solid-js";

import { getNotebookNote, getNotesData, notesAction } from "~/lib/actions/notes";
import type { NoteFields, NoteItem, Project } from "~/lib/types/notes";
import { nextColor, orderNotes, sortNotesByUpdated, uid } from "~/lib/utils/notes";
import { fillTemplatePlaceholders } from "~/lib/utils/templates";
import { useNotesAutosave } from "./use-notes-autosave";
import type { NotesRoute } from "./use-notes-route";

export function useNotesStore(route: NotesRoute) {
    const data = createMemo(() => getNotesData());
    const runNotesAction = useAction(notesAction);
    // Router 2 useSubmissions only retains SETTLED results, so the pending
    // "is saving" state is tracked around direct useAction invocations.
    const [inFlight, setInFlight] = createSignal(0);

    // Read the index during SSR and hydration; later mutations own this instance's copy.
    const [projects, setProjects] = createSignal<Project[]>((current) => current ?? data().projects);
    const [noteOrderByProject, setNoteOrderByProject] = createSignal<Record<string, string[]>>({});
    const [pendingArchive, setPendingArchive] = createSignal<Record<string, true>>({});
    const [pendingCreate, setPendingCreate] = createSignal<Record<string, true>>({});
    const [archiveError, setArchiveError] = createSignal<string | null>(null);
    const [failedCreates, setFailedCreates] = createSignal<Record<string, Record<string, string>>>({});
    const selectedProject = route.selectedProject;
    const selectedNote = route.selectedNote;
    let captureNoteId: string | undefined;
    const takeEditorFocus = () => {
        if (!captureNoteId || captureNoteId !== selectedNote()) return false;
        captureNoteId = undefined;
        return true;
    };

    const activeProject = createMemo(() => projects().find((project) => project.id === selectedProject()) ?? null);
    const opened = createMemo<NoteItem | null>(() => {
        const project = activeProject();
        const note = project?.notes.find((item) => item.id === selectedNote());
        if (!project || !note) return null;
        return note.content !== undefined ? { ...note, content: note.content } : getNotebookNote(project.id, note.id);
    });
    const activeNote = () => {
        const note = opened();
        return note?.id === selectedNote() ? note : null;
    };
    const isSaving = createMemo(() => inFlight() > 0);

    const orderedActiveNotes = createMemo(() => {
        const project = activeProject();
        if (!project) return [];
        return orderNotes(project.notes, noteOrderByProject()[project.id]);
    });

    const submit = (values: Record<string, string>) => {
        const formData = new FormData();
        for (const [key, value] of Object.entries(values)) formData.set(key, value);
        setInFlight((count) => count + 1);
        return runNotesAction(formData)
            .catch((error) => {
                console.error("[notes] mutation failed", error);
                return null;
            })
            .finally(() => setInFlight((count) => Math.max(0, count - 1)));
    };

    const creating = new Map<string, ReturnType<typeof submit>>();
    const submitAfterCreate = (key: string, form: Record<string, string>) => {
        const pending = creating.get(key);
        return pending ? pending.then((created) => created?.ok ? submit(form) : null) : submit(form);
    };
    const create = (noteId: string, form: Record<string, string>) => {
        const notebook = `project:${form.projectId}`;
        const note = `note:${noteId}`;
        const first = form.intent === "createProject";
        const promise = submitAfterCreate(notebook, form).then(result => {
            setFailedCreates(current => {
                const next = { ...current };
                if (result?.ok) delete next[noteId]; else next[noteId] = form;
                return next;
            });
            return result;
        }).finally(() => {
            creating.delete(note);
            if (first) creating.delete(notebook);
        });
        creating.set(note, promise);
        if (first) creating.set(notebook, promise);
        return promise;
    };
    const autosave = useNotesAutosave({
        selectedNote, selectedProject,
        display: (note) => setProjects((current) => current.map((project) =>
            project.notes.some((item) => item.id === note.id)
                ? { ...project, notes: project.notes.map((item) => item.id === note.id ? note : item) }
                : project)),
        save: async (noteId, edit) => {
            const result = await submitAfterCreate(`note:${noteId}`, { intent: "updateNote", noteId, edit: JSON.stringify(edit) });
            if (result?.ok && result.note) return { ok: true, note: result.note };
            if (result?.conflict) return { ok: false, conflict: result.conflict };
            return null;
        },
        rename: (projectId, name) => submitAfterCreate(`project:${projectId}`, { intent: "renameProject", projectId, name }),
    });
    const retryCreation = async () => {
        const id = selectedNote();
        const form = failedCreates()[id];
        if (!form || creating.has(`note:${id}`)) return;
        const result = await create(id, form);
        if (result?.ok) autosave.retryNoteSave(id);
    };
    const saveStatus = () => {
        if (failedCreates()[selectedNote()]) return "error";
        if (isSaving() && creating.has(`note:${selectedNote()}`)) return "saving";
        return autosave.saveStatus();
    };

    // Freeze a stable note order per notebook when it becomes active.
    createEffect(
        () => selectedProject(),
        (projectId) => {
            const project = untrack(projects).find((item) => item.id === projectId);
            if (!project) return;
            const sortedIds = sortNotesByUpdated(project.notes).map((note) => note.id);
            setNoteOrderByProject((current) => ({ ...current, [project.id]: sortedIds }));
        },
        { defer: true },
    );

    const pickProject = (id: string) => route.pickProject(id);

    const addProject = () => {
        const id = uid();
        const noteId = uid();
        const project: Project = {
            id,
            name: "New notebook",
            color: nextColor(projects()),
            isArchived: false,
            notes: [{ id: noteId, title: "First note", content: "", updatedAt: new Date().toISOString() }],
        };
        setProjects((current) => [...current, project]);
        setPendingCreate((current) => ({ ...current, [id]: true }));
        void create(noteId, {
            intent: "createProject",
            projectId: id,
            noteId,
            name: project.name,
            color: project.color,
        }).finally(() =>
            setPendingCreate((current) => {
                if (!(id in current)) return current;
                const next = { ...current };
                delete next[id];
                return next;
            }),
        );
    };

    const deleteProject = (id: string) => {
        if (isProjectBusy(id)) return;
        for (const note of projects().find((project) => project.id === id)?.notes ?? []) autosave.forget(note.id);
        const next = projects().filter((project) => project.id !== id);
        const deletingActive = selectedProject() === id;
        setProjects(next);
        if (deletingActive) route.showRoot();
        submit({ intent: "deleteProject", projectId: id });
    };

    const isProjectBusy = (id: string) => Boolean(pendingArchive()[id] ?? pendingCreate()[id]);

    /**
     * Archives or restores a notebook. Local status is patched only after the
     * server confirms, using a map over the latest state so concurrent note
     * edits are never overwritten. Selection and filtering are owned by the
     * workspace hook, which reacts to the updated status.
     */
    const setProjectArchived = async (id: string, archived: boolean): Promise<boolean> => {
        const current = projects().find((project) => project.id === id);
        if (!current || current.isArchived === archived || pendingArchive()[id] || pendingCreate()[id]) return false;
        setArchiveError(null);
        setPendingArchive((pending) => ({ ...pending, [id]: true }));
        const result = await submit({
            intent: archived ? "archiveProject" : "restoreProject",
            projectId: id,
        });
        setPendingArchive((pending) => {
            if (!(id in pending)) return pending;
            const next = { ...pending };
            delete next[id];
            return next;
        });
        if (!result?.ok) {
            setArchiveError(
                archived ? "Couldn’t archive this notebook. Try again." : "Couldn’t restore this notebook. Try again.",
            );
            return false;
        }
        setProjects((projects) =>
            projects.map((project) => (project.id === id ? { ...project, isArchived: archived } : project)),
        );
        return true;
    };

    const renameProject = (id: string, name: string) => {
        setProjects((current) => current.map((project) => (project.id === id ? { ...project, name } : project)));
        autosave.rename(id, name);
    };

    const addNote = () => {
        const project = activeProject() ?? projects().find(project => !project.isArchived);
        if (!project) return;
        const noteId = uid();
        const note: NoteItem = { id: noteId, title: "Untitled", content: "", updatedAt: new Date().toISOString() };
        setProjects((current) =>
            current.map((item) => (item.id === project.id ? { ...item, notes: [note, ...item.notes] } : item)),
        );
        void create(noteId, { intent: "createNote", projectId: project.id, noteId });
        captureNoteId = noteId;
        route.selectNote(project.id, noteId, "edit-mode");
    };

    const addNoteFromTemplate = (template: { name: string; content: string }) => {
        const project = activeProject();
        if (!project) return null;
        const previousNoteId = selectedNote();
        const noteId = uid();
        const note: NoteItem = {
            id: noteId,
            title: template.name,
            content: fillTemplatePlaceholders(template.content).replace(/\r\n?/g, "\n"),
            updatedAt: new Date().toISOString(),
        };
        setProjects((current) =>
            current.map((project) =>
                project.id === selectedProject() ? { ...project, notes: [note, ...project.notes] } : project,
            ),
        );
        // Open template notes only after creation succeeds and the selection is still current.
        void create(noteId, { intent: "createNote", projectId: project.id, noteId, title: note.title, content: note.content })
            .then((saved) => {
                if (
                    saved?.ok && selectedProject() === project.id && selectedNote() === previousNoteId
                    && activeProject()?.notes.some((note) => note.id === noteId)
                ) {
                    captureNoteId = noteId;
                    route.selectNote(project.id, noteId, "edit-mode");
                }
            });
        return noteId;
    };

    const deleteNote = (noteId: string) => {
        autosave.forget(noteId);
        const next = projects().map((project) =>
            project.id === selectedProject()
                ? { ...project, notes: project.notes.filter((note) => note.id !== noteId) }
                : project,
        );
        const project = next.find((item) => item.id === selectedProject());
        setProjects(next);
        if (selectedNote() === noteId && project) route.pickProject(project.id);
        void submitAfterCreate(`note:${noteId}`, { intent: "deleteNote", noteId });
    };

    const patchNote = (patch: Partial<NoteFields>) => {
        const note = activeNote();
        if (note) autosave.patch(note, patch);
    };

    return {
        data,
        // collections + selection
        projects,
        selectedProject,
        selectedNote,
        showRoot: route.showRoot,
        setSelectedNote: route.pickNote,
        activeProject,
        activeNote,
        orderedActiveNotes,
        preview: () => route.splitMode() === "preview",
        setPreview: (preview: boolean) => route.setSplitMode(preview ? "preview" : "edit"),
        // save status and recovery
        isSaving,
        saveStatus,
        creationFailed: () => Boolean(failedCreates()[selectedNote()]),
        retryCreation,
        noteIssue: autosave.noteIssue,
        keepBothVersions: autosave.keepBothVersions,
        useSavedVersion: autosave.useSavedVersion,
        retryNoteSave: () => autosave.retryNoteSave(),
        // mutations
        pickProject,
        addProject,
        deleteProject,
        renameProject,
        setProjectArchived,
        isProjectBusy,
        archiveError,
        clearArchiveError: () => setArchiveError(null),
        addNote,
        takeEditorFocus,
        addNoteFromTemplate,
        deleteNote,
        patchNote,
    };
}

export type NotesStore = ReturnType<typeof useNotesStore>;

import { createEffect, createSignal, onCleanup, type Accessor } from "solid-js";

import { NOTE_SAVE_DELAY, PROJECT_SAVE_DELAY } from "~/lib/constants/notes";
import type { NotebookEdit, NoteFields, NoteItem } from "~/lib/types/notes";

type Issue = { kind: "error" } | { kind: "conflict"; current: NoteItem };
type SaveResult = { ok: true; note: NoteItem } | { ok: false; conflict: NoteItem };
type Draft = { base: NoteItem; note: NoteItem; issue?: Issue; timer?: number; flight?: Promise<boolean> };
const fields = ["title", "content"] as const;

export function useNotesAutosave(deps: {
    selectedNote: Accessor<string>;
    selectedProject: Accessor<string>;
    display: (note: NoteItem) => void;
    save: (id: string, edit: NotebookEdit) => Promise<SaveResult | null>;
    rename: (id: string, name: string) => Promise<unknown>;
}) {
    const drafts = new Map<string, Draft>();
    const [revision, setRevision] = createSignal(0);
    const changed = () => setRevision(value => value + 1);
    const saveStatus = () => {
        revision();
        const draft = drafts.get(deps.selectedNote());
        if (draft?.issue) return draft.issue.kind;
        if (draft?.flight) return "saving";
        return draft ? "unsaved" : "saved";
    };
    const beforeUnload = (event: BeforeUnloadEvent) => {
        event.preventDefault();
        event.returnValue = true;
    };
    const [issues, setIssues] = createSignal(new Map<string, Issue>());
    const report = (id: string, issue?: Issue) => {
        const draft = drafts.get(id);
        if (draft) draft.issue = issue;
        changed();
        setIssues((current) => {
            if (!issue && !current.has(id)) return current;
            const next = new Map(current);
            if (issue) next.set(id, issue); else next.delete(id);
            return next;
        });
    };
    const forget = (id: string) => {
        window.clearTimeout(drafts.get(id)?.timer);
        drafts.delete(id);
        if (!drafts.size) window.removeEventListener("beforeunload", beforeUnload);
        report(id);
    };

    // A later keystroke must not acquire a remote body as its baseline unless it was based on that body.
    const reconcile = (draft: Draft, from: NoteItem, current: NoteItem, rejected = false) => {
        const note = { ...current };
        let conflict = rejected || draft.issue?.kind === "conflict";
        for (const field of fields) {
            const local = draft.note[field];
            if (local === from[field]) continue;
            if (current[field] !== from[field] && current[field] !== local) conflict = true;
            note[field] = local;
        }
        draft.base = current;
        draft.note = note;
        if (fields.every((key) => note[key] === current[key])) forget(note.id);
        else report(note.id, conflict ? { kind: "conflict", current } : undefined);
        deps.display(note);
    };

    const flush = (id: string): Promise<boolean> => {
        const draft = drafts.get(id);
        if (!draft) return Promise.resolve(true);
        window.clearTimeout(draft.timer);
        if (draft.flight) return draft.flight;
        const persist = async () => {
            while (drafts.get(id) === draft && !draft.issue) {
                const { base, note } = draft;
                const edit: NotebookEdit = {};
                for (const key of fields) {
                    if (note[key] !== base[key]) edit[key] = { before: base[key], after: note[key] };
                }
                if (!edit.title && !edit.content) { forget(id); break; }
                const result = await deps.save(id, edit);
                if (drafts.get(id) !== draft) continue;
                if (!result) { report(id, { kind: "error" }); break; }
                if (result.ok) reconcile(draft, note, result.note);
                else reconcile(draft, base, result.conflict, true);
            }
            return !drafts.has(id);
        };
        draft.flight = persist().finally(() => { draft.flight = undefined; changed(); });
        changed();
        return draft.flight;
    };

    const patch = (opened: NoteItem, values: Partial<NoteFields>) => {
        const draft = drafts.get(opened.id) ?? { base: opened, note: opened };
        draft.note = { ...draft.note, ...values, updatedAt: new Date().toISOString() };
        drafts.set(opened.id, draft);
        changed();
        window.addEventListener("beforeunload", beforeUnload);
        deps.display(draft.note);
        window.clearTimeout(draft.timer);
        if (!draft.flight && !draft.issue) {
            draft.timer = window.setTimeout(() => void flush(draft.note.id), NOTE_SAVE_DELAY);
        }
    };
    const retryNoteSave = () => {
        const id = deps.selectedNote();
        if (drafts.get(id)?.issue?.kind !== "error") return;
        report(id);
        void flush(id);
    };
    const keepBothVersions = () => {
        const id = deps.selectedNote();
        const draft = drafts.get(id);
        if (!draft || draft.issue?.kind !== "conflict") return;
        const { base, note } = draft;
        draft.note = { ...base, content: `${base.content}\n\n## Recovered draft: ${note.title || "Untitled"}\n\n${note.content}` };
        report(id);
        deps.display(draft.note);
        void flush(id);
    };
    const useSavedVersion = () => {
        const id = deps.selectedNote();
        const draft = drafts.get(id);
        if (!draft?.issue) return;
        forget(id);
        deps.display(draft.base);
    };

    let pendingRename: { id: string; name: string } | undefined;
    let renameTimer: number | undefined;
    let renameFlight: Promise<unknown> = Promise.resolve();
    const flushRename = () => {
        window.clearTimeout(renameTimer);
        const pending = pendingRename;
        pendingRename = undefined;
        if (pending) renameFlight = renameFlight.then(() => deps.rename(pending.id, pending.name));
    };
    const rename = (id: string, name: string) => {
        if (pendingRename && pendingRename.id !== id) flushRename();
        pendingRename = { id, name };
        window.clearTimeout(renameTimer);
        renameTimer = window.setTimeout(flushRename, PROJECT_SAVE_DELAY);
    };

    createEffect(deps.selectedNote, (id, previous) => {
        if (previous && previous !== id) void flush(previous);
    });
    createEffect(deps.selectedProject, (id) => {
        if (pendingRename && id !== pendingRename.id) flushRename();
    });
    onCleanup(() => {
        if (typeof window === "undefined") return;
        for (const id of drafts.keys()) void flush(id);
        window.removeEventListener("beforeunload", beforeUnload);
        flushRename();
    });

    return { patch, forget, rename, saveStatus, noteIssue: () => issues().get(deps.selectedNote()),
        keepBothVersions, useSavedVersion, retryNoteSave };
}

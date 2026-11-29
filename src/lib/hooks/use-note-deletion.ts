import { createSignal } from "solid-js";

import type { PendingDelete } from "~/lib/types/notes";

type DeletionDeps = {
    deleteProject: (id: string) => void;
    deleteNote: (id: string) => void;
};

/** Tracks the pending target; the native dialog owns keyboard handling. */
export function useNoteDeletion(deps: DeletionDeps) {
    const [pendingDelete, setPendingDelete] = createSignal<PendingDelete | null>(null);

    const confirmPendingDelete = () => {
        const pending = pendingDelete();
        if (!pending) return;
        if (pending.kind === "project") deps.deleteProject(pending.id);
        else deps.deleteNote(pending.id);
        setPendingDelete(null);
    };

    return { pendingDelete, setPendingDelete, confirmPendingDelete };
}

export type NoteDeletion = ReturnType<typeof useNoteDeletion>;

import { createContext } from "solid-js";
import type { EditorState } from "@codemirror/state";

export type EditorSnapshot = {
    json: ReturnType<EditorState["toJSON"]>;
    scrollTop: number;
    focused: boolean;
};

// Scoped to one workspace, never shared between server requests.
export const EditorSessions = createContext<Map<string, EditorSnapshot> | null>(null);

export function readEditorPosition(key: string, length: number) {
    try {
        const saved = JSON.parse(sessionStorage.getItem(`notes-position:${key}`) ?? "null");
        if (!saved || !Number.isFinite(saved.head) || !Number.isFinite(saved.scrollTop)) return null;
        return { head: Math.max(0, Math.min(length, saved.head)), scrollTop: Math.max(0, saved.scrollTop) };
    } catch {
        return null;
    }
}

import { createEffect, createMemo, createSignal, onSettled, type Accessor } from "solid-js";

import { searchNotebookNotes } from "~/lib/actions/notes";
import { MAX_SEARCH_RESULTS } from "~/lib/constants/notes";
import type { Project, SearchResult, WorkspaceSearchResult } from "~/lib/types/notes";
import { searchNotes, noteSnippet, fuzzyMatch } from "~/lib/utils/notes";

type SearchDeps = {
    projects: Accessor<Project[]>;
    selectNote: (projectId: string, noteId: string) => void;
    selectProject: (projectId: string) => void;
    query: Accessor<string>;
    setQuery: (query: string) => void;
    createNote?: () => void;
};

/**
 * Command-palette style fuzzy search across every notebook and note. Owns the
 * dialog open/highlight state, the URL-backed query, the global Cmd/Ctrl+K shortcut, autofocus,
 * and result selection (which drives the store's selection setters).
 */
export function useNotesSearch(deps: SearchDeps) {
    const [searchOpen, setSearchOpen] = createSignal(false);
    const [searchIndex, setSearchIndex] = createSignal(0);
    const searchQuery = deps.query;
    const setSearchQuery = deps.setQuery;
    const [remote, setRemote] = createSignal<{ term: string; results: SearchResult[]; error?: boolean }>();

    createEffect(
        () => searchOpen() ? searchQuery().trim() : "",
        (term) => {
            setRemote(undefined);
            if (!term) return;
            let current = true;
            const timer = window.setTimeout(() => {
                void searchNotebookNotes(term).then(
                    (results) => { if (current) setRemote({ term, results }); },
                    () => { if (current) setRemote({ term, results: [], error: true }); },
                );
            }, 180);
            return () => { current = false; window.clearTimeout(timer); };
        },
    );

    let searchInputRef: HTMLInputElement | undefined;
    const registerSearchInput = (element: HTMLInputElement) => (searchInputRef = element);

    const searchResults = createMemo<WorkspaceSearchResult[]>(() => {
        const query = searchQuery().trim();
        const projects = deps.projects();
        if (!query) {
            const recent = projects.flatMap(project => project.notes.map(note => ({
                projectId: project.id, projectName: project.name, projectColor: project.color,
                noteId: note.id, noteTitle: note.title || "Untitled", snippet: note.content ? noteSnippet(note.content) : "",
                score: -new Date(note.updatedAt).getTime(),
            }))).sort((a, b) => a.score - b.score).slice(0, 10);
            return [...recent, ...(deps.createNote ? [{ kind: "new" as const }] : [])];
        }
        const local = searchNotes(projects, query);
        const byId = new Map(local.map((result) => [result.noteId, result]));
        const hits = remote();
        if (hits?.term === query) {
            for (const result of hits.results) {
                const project = projects.find((item) => item.id === result.projectId);
                const note = project?.notes.find((item) => item.id === result.noteId);
                // Local edits and optimistic deletions take precedence over an older search response.
                if (project && note && note.content === undefined) byId.set(note.id, {
                    ...result, noteTitle: note.title || "Untitled", projectName: project.name, projectColor: project.color,
                });
            }
        }
        const notes = [...byId.values()].sort((a, b) => a.score - b.score);
        const notebooks = projects
            .map(project => ({ project, score: fuzzyMatch(project.name, query) }))
            .filter(hit => hit.score >= 0)
            .sort((a, b) => a.score - b.score)
            .map(({ project }) => ({ kind: "notebook" as const, projectId: project.id, projectName: project.name }));
        return [...notebooks, ...notes].slice(0, MAX_SEARCH_RESULTS);
    });

    // Keep the highlighted result within bounds as results change.
    createEffect(
        () => searchResults().length,
        (count) => {
            setSearchIndex((index) => (count === 0 ? 0 : Math.min(index, count - 1)));
        },
    );

    const openSearch = () => {
        setSearchIndex(0);
        setSearchOpen(true);
    };

    const moveSearchIndex = (delta: number) => {
        setSearchIndex((index) => Math.min(Math.max(index + delta, 0), Math.max(0, searchResults().length - 1)));
    };

    const selectSearchResult = (result: WorkspaceSearchResult) => {
        if ("kind" in result) {
            if (result.kind === "new") deps.createNote?.();
            else deps.selectProject(result.projectId);
        }
        else deps.selectNote(result.projectId, result.noteId);
        setSearchQuery("");
        setSearchOpen(false);
    };

    // Document find belongs to CodeMirror; the workspace switcher uses Mod-K.
    onSettled(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            const isFind = event.key.toLowerCase() === "k";
            if ((event.ctrlKey || event.metaKey) && isFind && !event.shiftKey && !event.altKey) {
                if (!searchOpen() && document.querySelector("dialog[open]")) return;
                event.preventDefault();
                event.stopPropagation();
                openSearch();
                return;
            }
            if (event.key === "Escape" && searchOpen()) {
                event.preventDefault();
                event.stopPropagation();
                setSearchOpen(false);
            }
        };
        window.addEventListener("keydown", handleKeyDown, { capture: true });
        return () => window.removeEventListener("keydown", handleKeyDown, { capture: true });
    });

    // Autofocus the search field when the dialog opens.
    createEffect(
        () => searchOpen(),
        (open) => {
            if (!open) return;
            const timeout = window.setTimeout(() => searchInputRef?.focus(), 0);
            return () => window.clearTimeout(timeout);
        },
    );

    return {
        searchOpen,
        setSearchOpen,
        searchQuery,
        setSearchQuery,
        searchIndex,
        setSearchIndex,
        searchResults,
        searchStatus: () => !searchQuery().trim() ? "" : remote()?.error
            ? "Couldn’t search note bodies. Close and reopen search to retry."
            : !remote() ? "Searching note bodies…" : "",
        selectSearchResult,
        openSearch,
        moveSearchIndex,
        registerSearchInput,
    };
}

export type NotesSearch = ReturnType<typeof useNotesSearch>;

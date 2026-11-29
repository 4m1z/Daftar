import { createSignal } from "solid-js";
import { afterEach, describe, expect, it, vi } from "vitest";

import { flushEffects, renderReactive } from "~/lib/test-utils";
import type { Project, SearchResult } from "~/lib/types/notes";
import { useNotesSearch } from "./use-notes-search";

const remote = vi.hoisted(() => vi.fn<() => Promise<SearchResult[]>>().mockResolvedValue([]));
vi.mock("~/lib/actions/notes", () => ({ searchNotebookNotes: remote }));

let cleanup: (() => void) | undefined;

afterEach(() => {
    cleanup?.();
    cleanup = undefined;
    vi.useRealTimers();
    remote.mockReset().mockResolvedValue([]);
});

const projectsFixture: Project[] = [
    {
        id: "p1",
        name: "Web Tech",
        color: "#111",
        isArchived: false,
        notes: [
            { id: "n1", title: "Solid JS", content: "signals", updatedAt: "2024-01-01T00:00:00.000Z" },
            { id: "n2", title: "Routing", updatedAt: "2024-01-02T00:00:00.000Z" },
        ],
    },
    {
        id: "p2",
        name: "Cooking",
        color: "#222",
        isArchived: false,
        notes: [{ id: "n3", title: "Pasta", content: "boil", updatedAt: "2024-01-03T00:00:00.000Z" }],
    },
];

function setup(initialQuery = "") {
    const [projects, setProjects] = createSignal<Project[]>(projectsFixture);
    const [query, setQuery] = createSignal(initialQuery);
    const selectNote = vi.fn();
    const selectProject = vi.fn();

    const { result, dispose } = renderReactive(() => useNotesSearch({ projects, selectNote, selectProject, query, setQuery }));
    cleanup = dispose;
    return { search: result, selectNote, selectProject, setProjects };
}

describe("useNotesSearch", () => {
    it("opens a matching notebook even when it has no notes", async () => {
        const { search, selectProject, selectNote, setProjects } = setup("empty");
        setProjects([{ id: "empty-book", name: "Empty notebook", color: "1", isArchived: true, notes: [] }]);
        await flushEffects();
        expect(search.searchResults()).toHaveLength(1);
        search.selectSearchResult(search.searchResults()[0]);
        expect(selectProject).toHaveBeenCalledWith("empty-book");
        expect(selectNote).not.toHaveBeenCalled();
    });
    it("searches unopened bodies only while explicitly searching and ignores late replies", async () => {
        vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
        const { search } = setup("old query");
        await vi.advanceTimersByTimeAsync(500);
        expect(remote).not.toHaveBeenCalled();
        let finish!: (results: SearchResult[]) => void;
        remote.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
        const hit = { projectId: "p1", noteId: "n2", projectName: "Web Tech", projectColor: "#111", noteTitle: "Routing", snippet: "Found in body", score: 3 };
        remote.mockResolvedValueOnce([hit]);
        search.openSearch();
        await flushEffects();
        await vi.advanceTimersByTimeAsync(500);
        expect(remote).toHaveBeenCalledWith("old query");
        search.setSearchQuery("new query");
        await flushEffects();
        await vi.advanceTimersByTimeAsync(500);
        await flushEffects();
        expect(search.searchResults()).toEqual([hit]);
        finish([]);
        await flushEffects();
        expect(search.searchResults()).toEqual([hit]);
    });

    it("keeps local edits and deletions ahead of stale body search results", async () => {
        vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
        const { search, setProjects } = setup("needle");
        const hit = { projectId: "p1", noteId: "n2", projectName: "Web Tech", projectColor: "#111", noteTitle: "Routing", snippet: "needle", score: 3 };
        remote.mockResolvedValueOnce([hit]);
        search.openSearch();
        await flushEffects();
        await vi.advanceTimersByTimeAsync(500);
        await flushEffects();
        expect(search.searchResults()).toEqual([hit]);
        setProjects([{ ...projectsFixture[0], notes: [{ ...projectsFixture[0].notes[1], content: "Replaced body" }] }]);
        await flushEffects();
        expect(search.searchResults()).toEqual([]);
        setProjects([]);
        await flushEffects();
        expect(search.searchResults()).toEqual([]);
    });

    it("reports remote search failures and retries on reopening", async () => {
        vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
        const { search } = setup("needle");
        remote.mockRejectedValueOnce(new Error("offline"));
        search.openSearch();
        await flushEffects();
        await vi.advanceTimersByTimeAsync(500);
        await flushEffects();
        expect(search.searchStatus()).toMatch(/couldn.t search/i);
        search.setSearchOpen(false);
        await flushEffects();
        search.openSearch();
        await flushEffects();
        await vi.advanceTimersByTimeAsync(500);
        await flushEffects();
        expect(search.searchStatus()).toBe("");
    });

    it("starts closed with an empty query", () => {
        const { search } = setup();
        expect(search.searchOpen()).toBe(false);
        expect(search.searchQuery()).toBe("");
        expect(search.searchResults()[0]).toMatchObject({ noteId: "n3" });
    });

    it("produces results reactively as the query changes", async () => {
        const { search } = setup();
        search.setSearchQuery("pasta");
        await flushEffects();
        const results = search.searchResults();
        expect(results).toHaveLength(1);
        expect(results[0]).toMatchObject({ noteId: "n3" });
    });

    it("openSearch preserves the URL query and resets the highlighted result", async () => {
        const { search } = setup("routing");
        search.setSearchIndex(5);

        search.openSearch();
        await flushEffects();

        expect(search.searchOpen()).toBe(true);
        expect(search.searchQuery()).toBe("routing");
        expect(search.searchIndex()).toBe(0);
    });

    it("moveSearchIndex clamps within the available results", async () => {
        const { search } = setup();
        search.setSearchQuery("routing");
        await flushEffects();
        expect(search.searchResults().length).toBe(1);

        search.moveSearchIndex(1);
        await flushEffects();
        expect(search.searchIndex()).toBe(0); // cannot exceed last index

        search.moveSearchIndex(-1);
        await flushEffects();
        expect(search.searchIndex()).toBe(0); // cannot go below zero
    });

    it("keeps the highlighted index in bounds when results shrink", async () => {
        const { search } = setup();
        search.setSearchQuery("s"); // matches multiple notes
        await flushEffects();
        search.setSearchIndex(search.searchResults().length - 1);

        search.setSearchQuery("pasta"); // now a single result
        await flushEffects();

        expect(search.searchIndex()).toBeLessThanOrEqual(search.searchResults().length - 1);
    });

    it("selecting a note clears the query for the next search", async () => {
        const { search, selectNote } = setup("routing");
        search.setSearchOpen(true);
        await flushEffects();

        search.selectSearchResult({
            projectId: "p1",
            noteId: "n2",
            projectName: "Web Tech",
            projectColor: "#111",
            noteTitle: "Routing",
            snippet: "routes",
            score: 0,
        });
        await flushEffects();

        expect(selectNote).toHaveBeenCalledWith("p1", "n2");
        expect(search.searchOpen()).toBe(false);

        window.dispatchEvent(new KeyboardEvent("keydown", { key: "k", ctrlKey: true }));
        await flushEffects();
        expect(search.searchOpen()).toBe(true);
        expect(search.searchQuery()).toBe("");
        expect(search.searchResults()[0]).toMatchObject({ noteId: "n3" });
    });

    it("leaves Ctrl+F to the document and opens on Ctrl+K", async () => {
        const { search } = setup();
        await flushEffects();

        window.dispatchEvent(new KeyboardEvent("keydown", { key: "f", ctrlKey: true }));
        await flushEffects();
        expect(search.searchOpen()).toBe(false);
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "k", ctrlKey: true }));
        await flushEffects();
        expect(search.searchOpen()).toBe(true);

        window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
        await flushEffects();
        expect(search.searchOpen()).toBe(false);
    });
});

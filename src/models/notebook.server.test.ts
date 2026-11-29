import { execFileSync } from "node:child_process";
import { rmSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";

const fixture = await vi.hoisted(async () => {
    const { mkdtempSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const { join } = await import("node:path");
    const directory = mkdtempSync(join(tmpdir(), "daftar-notebook-"));
    return { directory, url: `file:${join(directory, "test.db")}` };
});
vi.mock("~/db.server", async () => {
    const { PrismaClient } = await import("@prisma/client");
    return { prisma: new PrismaClient({ datasourceUrl: fixture.url }) };
});
import { prisma as db } from "~/db.server";
import { MAX_SEARCH_RESULTS } from "~/lib/constants/notes";
import * as notes from "./notes-workspace.server";

beforeAll(() => {
    execFileSync("bunx", ["--no-install", "prisma", "migrate", "deploy"], {
        env: { ...process.env, DATABASE_URL: fixture.url }, stdio: "pipe",
    });
});
beforeEach(async () => {
    await db.notebook.deleteMany();
    await notes.createNotebook({ id: "book", firstNoteId: "note", name: "Book", color: "1" });
    await db.note.update({ where: { id: "note" }, data: { title: "Review", content: "Original" } });
});
afterAll(async () => {
    await db.$disconnect();
    rmSync(fixture.directory, { recursive: true, force: true });
});

it("lists metadata and loads only a note belonging to the requested notebook", async () => {
    const index = await notes.listNotesProjects();
    expect(index[0].notes).toEqual([{ id: "note", title: "Review", updatedAt: expect.any(String) }]);
    expect(await notes.getNotebookNote("book", "note")).toMatchObject({ content: "Original" });
    expect(await notes.getNotebookNote("other-book", "note")).toBeNull();
    expect(await notes.getNotebookNote("book", "missing")).toBeNull();
});

it("retries creations without overwriting subsequent edits", async () => {
    await notes.createNotebook({ id: "book", firstNoteId: "note", name: "Retry", color: "2" });
    await notes.createNote({ notebookId: "book", noteId: "note", content: "Stale creation" });
    expect(await notes.getNotebookNote("book", "note")).toMatchObject({ content: "Original" });
});

it("searches unopened bodies with bounded snippets and literal wildcard characters", async () => {
    await db.note.update({ where: { id: "note" }, data: { content: "First line\nneedle 50%_\\\nprivate tail" } });
    const matches = await notes.searchNotebookNotes("nEdLe");
    expect(matches).toEqual([expect.objectContaining({ noteId: "note", projectId: "book", snippet: "First line" })]);
    expect(JSON.stringify(matches)).not.toContain("private tail");
    expect(await notes.searchNotebookNotes("50%_\\")).toHaveLength(1);
    expect(await notes.searchNotebookNotes("100%")).toEqual([]);
    expect(await notes.searchNotebookNotes("   ")).toEqual([]);
    expect(await notes.searchNotebookNotes("x".repeat(257))).toEqual([]);
});

it("matches Unicode case-insensitively in unopened bodies", async () => {
    await db.note.update({ where: { id: "note" }, data: { content: "Überblick" } });
    expect((await notes.searchNotebookNotes("überblick")).map((note) => note.noteId)).toEqual(["note"]);
});

it("returns the matching passage deep inside an unopened body", async () => {
    await db.note.update({ where: { id: "note" }, data: {
        content: "Introduction. ".repeat(100) + "A needle in the middle. " + "Later text. ".repeat(100),
    } });
    const [match] = await notes.searchNotebookNotes("needle");
    expect(match.snippet).toContain("needle in the middle");
    expect(match.snippet.length).toBeLessThanOrEqual(82);
    expect(match).not.toHaveProperty("content");
});

it("ranks full bodies before limiting results so an older exact match stays visible", async () => {
    await db.note.update({
        where: { id: "note" }, data: { content: "needle", updatedAt: new Date("2026-01-01") },
    });
    await db.notebook.update({
        where: { id: "book" },
        data: { notes: { create: Array.from({ length: MAX_SEARCH_RESULTS }, (_, index) => ({
            id: `weak-${index}`, title: "Entry", content: Array.from("needle").join("x".repeat(100)),
            updatedAt: new Date("2026-02-01"),
        })) } },
    });
    const results = await notes.searchNotebookNotes("needle");
    expect(results).toHaveLength(MAX_SEARCH_RESULTS);
    expect(results[0].noteId).toBe("note");
});

it("merges disjoint edits but rejects competing titles and stale bodies atomically", async () => {
    await db.note.update({ where: { id: "note" }, data: { content: "New remote body" } });
    expect(await notes.updateNote("note", { title: "My title" }, { title: "Review" }))
        .toMatchObject({ title: "My title", content: "New remote body" });
    await expect(notes.updateNote("note", { title: "Other title" }, { title: "Review" }))
        .rejects.toMatchObject({ current: { title: "My title", content: "New remote body" } });
    await expect(notes.updateNote("note", { title: "Stale", content: "My stale edit" }, { title: "My title", content: "Original" }))
        .rejects.toMatchObject({ current: { title: "My title", content: "New remote body" } });
    expect(await db.note.findUnique({ where: { id: "note" } })).toMatchObject({ title: "My title", content: "New remote body" });
    await expect(notes.updateNote("missing", { title: "Title" }, { title: "Old" })).rejects.toMatchObject({ status: 404 });
    await expect(notes.updateNote("note", { content: "Unversioned" }, {})).rejects.toMatchObject({ status: 400 });
});

it("allows exactly one writer to change the same base body", async () => {
    const results = await Promise.allSettled(["Draft A", "Draft B"].map((content) =>
        notes.updateNote("note", { content }, { content: "Original" })));
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    const stored = await db.note.findUniqueOrThrow({ where: { id: "note" } });
    expect(results.find((result) => result.status === "rejected"))
        .toMatchObject({ reason: { current: { content: stored.content } } });
});

it("recovers retried old-client drafts once without changing the original", async () => {
    const legacy = { title: "Old tab", content: "Typed there" };
    await expect(notes.recoverLegacyNote("missing", legacy)).rejects.toMatchObject({ status: 404 });
    await notes.recoverLegacyNote("note", { title: "Review", content: "Original" });
    expect(await db.note.count()).toBe(1);
    await Promise.all([notes.recoverLegacyNote("note", legacy), notes.recoverLegacyNote("note", legacy)]);
    const index = await notes.listNotesProjects();
    expect(index[0].notes).toHaveLength(2);
    const copy = index[0].notes.find((note) => note.id !== "note")!;
    expect(copy.title).toMatch(/recovered.*Old tab/i);
    expect(await notes.getNotebookNote("book", copy.id)).toMatchObject({ content: "Typed there" });
    expect(await notes.getNotebookNote("book", "note")).toMatchObject({ title: "Review", content: "Original" });
});

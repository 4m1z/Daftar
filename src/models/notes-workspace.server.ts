import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";

import { prisma } from "~/db.server";
import { MAX_SEARCH_RESULTS } from "~/lib/constants/notes";
import type { NoteFields, NoteItem, Project, SearchResult } from "~/lib/types/notes";
import { fuzzyMatch, noteSnippet } from "~/lib/utils/notes";

const noteFields = { id: true, title: true, content: true, updatedAt: true } as const;
const noteItem = (row: NoteFields & { id: string; updatedAt: Date }): NoteItem => ({
    ...row, updatedAt: row.updatedAt.toISOString(),
});

export class NotebookConflictError extends Error {
    constructor(readonly current: NoteItem) {
        super("This note changed elsewhere.");
    }
}

export async function listNotesProjects(): Promise<Project[]> {
    const notebooks = await prisma.notebook.findMany({
        orderBy: [{ sortOrder: "asc" }, { updatedAt: "asc" }],
        select: {
            id: true,
            name: true,
            color: true,
            isArchived: true,
            notes: {
                orderBy: [{ sortOrder: "asc" }, { updatedAt: "asc" }],
                select: { id: true, title: true, updatedAt: true },
            },
        },
    });

    return notebooks.map((notebook) => ({
        id: notebook.id,
        name: notebook.name,
        color: notebook.color,
        isArchived: notebook.isArchived,
        notes: notebook.notes.map((note) => ({ ...note, updatedAt: note.updatedAt.toISOString() })),
    }));
}

export async function getNotebookNote(notebookId: string, id: string): Promise<NoteItem | null> {
    const row = await prisma.note.findFirst({ where: { id, notebookId }, select: noteFields });
    return row && noteItem(row);
}

export async function searchNotebookNotes(term: string): Promise<SearchResult[]> {
    const query = term.trim();
    if (!query || query.length > 256) return [];
    // shortcut: scans the local workspace; add a Unicode-aware search index if the corpus outgrows this.
    const notes = await prisma.note.findMany({
        orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
        select: { id: true, title: true, content: true, notebook: { select: { id: true, name: true, color: true } } },
    });
    // Use the same Unicode matching and full-body ranking as local drafts before limiting results.
    const results: SearchResult[] = [];
    for (const note of notes) {
        const score = fuzzyMatch(`${note.notebook.name} ${note.title} ${note.content}`, query);
        if (score < 0) continue;
        results.push({
            projectId: note.notebook.id, projectName: note.notebook.name, projectColor: note.notebook.color,
            noteId: note.id, noteTitle: note.title || "Untitled", snippet: noteSnippet(note.content, query), score,
        });
    }
    return results.sort((a, b) => a.score - b.score).slice(0, MAX_SEARCH_RESULTS);
}

export async function createNotebook({
    id,
    name,
    color,
    firstNoteId,
}: {
    id: string;
    name: string;
    color: string;
    firstNoteId: string;
}) {
    return prisma.$transaction(async (tx) => {
        const existing = await tx.notebook.findFirst({
            where: { id, notes: { some: { id: firstNoteId } } }, select: { updatedAt: true },
        });
        if (existing) return existing;
        await tx.notebook.create({
            data: {
                id,
                name,
                color,
                sortOrder: await nextNotebookSortOrder(tx),
                notes: {
                    create: { id: firstNoteId, title: "First note", content: "", sortOrder: 0 },
                },
            },
        });
        return { updatedAt: new Date() };
    });
}

export async function renameNotebook(id: string, name: string) {
    const result = await prisma.notebook.updateMany({ where: { id }, data: { name } });
    if (result.count === 0) throw new Response("Notebook not found", { status: 404 });
    return { updatedAt: new Date() };
}

export async function setNotebookArchived(id: string, isArchived: boolean) {
    const result = await prisma.notebook.updateMany({ where: { id }, data: { isArchived } });
    if (result.count === 0) throw new Response("Notebook not found", { status: 404 });
    return { updatedAt: new Date() };
}

export async function deleteNotebook(id: string) {
    await prisma.notebook.deleteMany({ where: { id } });
    return { updatedAt: new Date() };
}

export async function createNote({
    notebookId,
    noteId,
    title = "Untitled",
    content = "",
}: {
    notebookId: string;
    noteId: string;
    title?: string;
    content?: string;
}) {
    const notebook = await prisma.notebook.findUnique({ where: { id: notebookId }, select: { id: true } });
    if (!notebook) throw new Response("Notebook not found", { status: 404 });

    // Retrying a creation after a lost reply must not overwrite subsequent edits.
    const existing = await prisma.note.findFirst({
        where: { id: noteId, notebookId }, select: { updatedAt: true },
    });
    if (existing) return existing;

    return prisma.note.create({
        data: {
            id: noteId,
            notebookId,
            title,
            content,
            sortOrder: await nextNoteSortOrder(prisma, notebookId),
        },
        select: { updatedAt: true },
    });
}

export async function updateNote(id: string, data: Partial<NoteFields>, expected: Partial<NoteFields>): Promise<NoteItem> {
    if ((data.title !== undefined && expected.title === undefined) ||
        (data.content !== undefined && expected.content === undefined)) {
        throw new Response("Missing note revision", { status: 400 });
    }
    try {
        return noteItem(await prisma.note.update({ where: { id, ...expected }, data, select: noteFields }));
    } catch (error) {
        if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2025") throw error;
        const current = await prisma.note.findUnique({ where: { id }, select: noteFields });
        if (!current) throw new Response("Note not found", { status: 404 });
        throw new NotebookConflictError(noteItem(current));
    }
}

export async function recoverLegacyNote(noteId: string, { title, content }: NoteFields) {
    const original = await prisma.note.findUnique({
        where: { id: noteId },
        select: { notebookId: true, title: true, content: true, updatedAt: true },
    });
    if (!original) throw new Response("Note not found", { status: 404 });
    const normalize = (value: string) => value.replace(/\r\n?/g, "\n");
    if (original.title === title && normalize(original.content) === normalize(content)) {
        return { updatedAt: original.updatedAt };
    }
    // Old tabs send an unversioned snapshot; preserve it separately instead of overwriting the live note.
    const digest = createHash("sha256").update(JSON.stringify([original.notebookId, noteId, title, content])).digest("hex");
    const id = `recovered-${digest}`;
    const saved = await prisma.note.upsert({
        where: { id, notebookId: original.notebookId },
        create: { id, notebookId: original.notebookId, title: `Recovered draft: ${title || "Untitled"}`, content },
        update: {},
        select: { updatedAt: true },
    });
    return { updatedAt: saved.updatedAt, recoveredNoteId: id };
}

export async function deleteNote(noteId: string) {
    await prisma.note.deleteMany({ where: { id: noteId } });
    return { updatedAt: new Date() };
}

async function nextNotebookSortOrder(client: Prisma.TransactionClient | typeof prisma) {
    const notebook = await client.notebook.findFirst({
        orderBy: { sortOrder: "desc" },
        select: { sortOrder: true },
    });
    return (notebook?.sortOrder ?? -1) + 1;
}

async function nextNoteSortOrder(client: Prisma.TransactionClient | typeof prisma, notebookId: string) {
    const note = await client.note.findFirst({
        where: { notebookId },
        orderBy: { sortOrder: "desc" },
        select: { sortOrder: true },
    });
    return (note?.sortOrder ?? -1) + 1;
}

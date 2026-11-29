export type NoteItem = {
    id: string;
    title: string;
    content: string;
    updatedAt: string;
};

export type NoteListItem = Omit<NoteItem, "content"> & { content?: string };
export type NoteFields = Pick<NoteItem, "title" | "content">;
export type NotebookEdit = Partial<Record<keyof NoteFields, { before: string; after: string }>>;

export type Project = {
    id: string;
    name: string;
    color: string;
    isArchived: boolean;
    notes: NoteListItem[];
};

export type NotesLoaderData = {
    projects: Project[];
    selectedProjectId: string;
    selectedNoteId: string;
    updatedAt: string | null;
};

export type PendingDelete = { kind: "project"; id: string; name: string } | { kind: "note"; id: string; title: string };

export type SearchResult = {
    projectId: string;
    noteId: string;
    projectName: string;
    projectColor: string;
    noteTitle: string;
    snippet: string;
    score: number;
};

export type WorkspaceSearchResult = SearchResult | { kind: "new" }
    | { kind: "notebook"; projectId: string; projectName: string };

export type SplitMode = "edit" | "preview" | "split";

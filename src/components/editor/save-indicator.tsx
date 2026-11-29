export type SaveState = "saved" | "unsaved" | "saving" | "error" | "conflict";
const labels: Record<SaveState, string> = {
    saved: "Saved", unsaved: "Unsaved", saving: "Saving…", error: "Save failed", conflict: "Conflict",
};

export function SaveIndicator(props: { status: SaveState }) {
    return <span role="status" aria-live="polite" class="shrink-0 text-[10px]"
        style={{ color: props.status === "error" || props.status === "conflict" ? "var(--db-danger)" : "var(--db-text3)" }}>
        {labels[props.status]}
    </span>;
}

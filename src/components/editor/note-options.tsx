import { For } from "solid-js";
import { EditorModeToggle } from "./editor-mode-toggle";
import type { NotesWorkspace } from "~/lib/hooks/use-notes-workspace";
import { wordCount } from "~/lib/utils/notes";
import type { SplitMode } from "~/lib/types/notes";

const modes: { mode: SplitMode; label: string }[] = [
    { mode: "edit", label: "Edit only" },
    { mode: "split", label: "Edit & preview" },
    { mode: "preview", label: "Preview only" },
];

export function NoteOptions(props: { workspace: NotesWorkspace }) {
    const ws = props.workspace;
    let menu: HTMLDivElement | undefined;
    const close = () => menu?.hidePopover();
    return (
        <>
            <button type="button" popovertarget="note-options" aria-label="Note options" title="Note options"
                class="db-text2 h-8 w-8 shrink-0 rounded hover:bg-[var(--db-surface)]">⋯</button>
            <div ref={menu} id="note-options" popover="auto"
                class="db-border db-surface db-text fixed bottom-auto left-auto right-2 top-12 m-0 w-56 rounded-lg border p-2 shadow-xl">
                <div class="flex flex-col gap-1" role="group" aria-label="Editor layout">
                    <For each={modes}>{({ mode, label }) => (
                        <button type="button" aria-pressed={ws.splitMode() === mode ? "true" : "false"}
                            class="rounded px-3 py-2 text-left text-sm hover:bg-[var(--db-surface2)]"
                            onClick={() => { ws.setSplitMode(mode); close(); }}>{label}</button>
                    )}</For>
                </div>
                <div class="db-border my-1 flex items-center justify-between border-t px-3 pt-2">
                    <span class="db-text3 text-xs">{wordCount(ws.activeNote()?.content)} words</span>
                    <EditorModeToggle enabled={ws.vimMode()} onChange={ws.setVimMode} />
                </div>
                <button type="button" class="w-full rounded px-3 py-2 text-left text-sm hover:bg-[var(--db-surface2)]"
                    onClick={() => {
                        close();
                        document.querySelector(".notes-pane-editor .cm-editor")?.dispatchEvent(new Event("notes-insert-drawing"));
                    }}>Insert drawing</button>
                <button type="button" aria-pressed={ws.focusMode() ? "true" : "false"}
                    class="w-full rounded px-3 py-2 text-left text-sm hover:bg-[var(--db-surface2)]"
                    onClick={() => { ws.setFocusMode(value => !value); close(); }}>
                    {ws.focusMode() ? "Exit focus mode" : "Focus mode"}
                </button>
            </div>
        </>
    );
}

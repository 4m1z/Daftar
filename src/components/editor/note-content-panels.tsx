import { createSignal, lazy, onSettled, Show, type Accessor } from "solid-js";

import { useDebouncedValue } from "~/lib/hooks/use-debounced-value";
import type { NoteItem } from "~/lib/types/notes";
import type { Theme } from "~/utils/theme";

const Markdown = lazy(() => import("~/components/editor/markdown").then((module) => ({ default: module.Markdown })));
const NoteEditor = lazy(() => import("~/components/editor/note-editor").then((module) => ({ default: module.NoteEditor })));

export function NoteEditorPanel(props: {
    note: Accessor<NoteItem | null>;
    onChange: (value: string) => void;
    theme: Accessor<Theme>;
    vimMode: Accessor<boolean>;
    takeFocus?: () => boolean;
}) {
    return (
        <Show when={props.note()?.id} keyed>
            {(_noteId) => (
                <NoteEditor
                    initialValue={props.note()?.content ?? ""}
                    onChange={props.onChange}
                    theme={props.theme()}
                    vimMode={props.vimMode()}
                    takeFocus={props.takeFocus}
                />
            )}
        </Show>
    );
}

type NotePreviewPanelProps = {
    note: Accessor<NoteItem | null>;
    onChange: (value: string) => void;
    mobile?: boolean;
};

function setup(props: NotePreviewPanelProps) {
    const source = useDebouncedValue(
        () => props.note()?.content ?? "",
        250,
        { key: () => props.note()?.id },
    );
    const [interactive, setInteractive] = createSignal(false);
    onSettled(() => { setInteractive(true); });
    return { source, interactive };
}

export function NotePreviewPanel(props: NotePreviewPanelProps) {
    const { source, interactive } = setup(props);
    const panelClass = () => props.mobile
        ? "notes-preview min-h-full px-5 py-5 sm:px-8 sm:py-6"
        : "notes-preview min-h-full px-5 py-6 md:px-8 md:py-8";

    return (
        <Show
            when={props.mobile || source().trim()}
            fallback={
                <div class={panelClass()}>
                    <p class="text-[13px]" style={{ color: "var(--md-text-dim)" }}>Nothing to preview yet.</p>
                </div>
            }
        >
            {/* Keep raw preview HTML out of the initial document parser. */}
            <Show when={interactive()} fallback={<pre class={`${panelClass()} whitespace-pre-wrap`}>{source()}</pre>}>
                <Markdown source={source()} class={panelClass()} onChange={props.onChange} />
            </Show>
        </Show>
    );
}

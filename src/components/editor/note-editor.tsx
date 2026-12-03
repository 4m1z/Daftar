import { defaultKeymap, history, historyField, historyKeymap } from "@codemirror/commands";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { bidiIsolates, HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { languages } from "@codemirror/language-data";
import { openSearchPanel, searchKeymap } from "@codemirror/search";
import { Compartment, EditorSelection, EditorState, Prec, type Extension } from "@codemirror/state";
import { Decoration, drawSelection, EditorView, keymap, placeholder as cmPlaceholder } from "@codemirror/view";
import { NodeProp } from "@lezer/common";
import { tags } from "@lezer/highlight";
import { vim } from "@replit/codemirror-vim";
import { createEffect, createSignal, Show, onSettled, useContext } from "solid-js";
import { EditorSessions, readEditorPosition } from "./editor-session";

import { ExcalidrawEditorModal, type ExcalidrawScene } from "~/components/editor/excalidraw-editor-modal";
import { getFilteredCommands, parseSlashQuery, type SlashCommand } from "~/components/editor/slash-commands";
import { SlashCommandMenu } from "~/components/editor/slash-command-menu";
import type { Theme } from "~/utils/theme";

function findExcalidrawFenceAt(state: EditorState, position: number) {
    let fenceStartLine: number | null = null;
    let fenceLanguage = "";
    for (let lineNumber = 1; lineNumber <= state.doc.lines; lineNumber += 1) {
        const line = state.doc.line(lineNumber);
        const trimmed = line.text.trim();
        if (!trimmed.startsWith("```")) continue;
        if (fenceStartLine === null) {
            fenceStartLine = lineNumber;
            fenceLanguage = trimmed.slice(3).trim().toLowerCase();
            continue;
        }
        const startLine = state.doc.line(fenceStartLine);
        if (fenceLanguage === "excalidraw" && position >= startLine.from && position <= line.to) {
            try {
                const scene = JSON.parse(state.sliceDoc(startLine.to + 1, line.from)) as ExcalidrawScene;
                if (scene && Array.isArray(scene.elements)) {
                    return { scene, from: startLine.from, to: line.to };
                }
            } catch {
                return null;
            }
        }
        fenceStartLine = null;
        fenceLanguage = "";
    }
    return null;
}

const editorHighlightStyle = HighlightStyle.define([
    { tag: tags.comment, color: "var(--editor-comment)", fontStyle: "italic" },
    { tag: [tags.keyword, tags.modifier, tags.operator], color: "var(--editor-keyword)" },
    { tag: [tags.atom, tags.bool, tags.number], color: "var(--editor-number)" },
    { tag: [tags.string, tags.character, tags.regexp], color: "var(--editor-string)" },
    { tag: [tags.typeName, tags.className, tags.tagName], color: "var(--editor-type)" },
    { tag: [tags.definition(tags.variableName), tags.function(tags.variableName)], color: "var(--editor-function)" },
    { tag: [tags.propertyName, tags.attributeName], color: "var(--editor-function)" },
    { tag: tags.punctuation, color: "var(--editor-number)" },
    { tag: tags.heading, color: "var(--editor-type)", fontWeight: "600" },
    { tag: tags.emphasis, color: "var(--editor-fg)", fontStyle: "italic" },
    { tag: tags.strong, color: "var(--editor-fg)", fontWeight: "600" },
    { tag: [tags.link, tags.url], color: "var(--editor-link)", textDecoration: "underline" },
    { tag: tags.monospace, color: "var(--editor-fg)" },
]);

const autoDirection = Decoration.line({ attributes: { dir: "auto" } });
const lineDirections = EditorView.decorations.of(({ state, viewport }) => {
    const lines = [];
    for (let pos = viewport.from; pos <= viewport.to;) {
        const line = state.doc.lineAt(pos);
        lines.push(autoDirection.range(line.from));
        pos = line.to + 1;
    }
    return Decoration.set(lines);
});

const darkTheme = EditorView.theme(
    {
        "&": { height: "100%", background: "transparent", color: "var(--editor-fg)", fontSize: "14px" },
        ".cm-scroller": {
            overflow: "auto",
            fontFamily: "var(--font-mono, monospace)",
            lineHeight: "1.75",
            padding: "1rem",
        },
        ".cm-content": { caretColor: "var(--db-accent, #a8bb9d)" },
        ".cm-cursor, .cm-dropCursor": { borderLeftColor: "var(--db-accent, #a8bb9d)", borderLeftWidth: "2px" },
        ".cm-fat-cursor": { background: "var(--db-accent, #a8bb9d) !important", outline: "none !important" },
        ".cm-focused": { outline: "none" },
        ".cm-line": { padding: "0" },
        ".cm-vim-panel, .cm-vim-panel input": {
            fontFamily: "var(--font-mono, monospace)",
            fontSize: "12px",
            color: "var(--db-text2, #a8ad9f)",
            background: "var(--db-surface, #272a24)",
            borderTop: "1px solid var(--db-border, #3b3e36)",
            padding: "2px 8px",
        },
        "&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, ::selection": {
            background: "var(--db-accent-soft, #343d31) !important",
        },
        ".cm-selectionBackground": { background: "var(--db-accent-soft, #343d31) !important" },
        ".cm-focused .cm-selectionBackground": {
            background: "color-mix(in srgb, var(--db-accent, #a8bb9d) 32%, transparent) !important",
        },
        ".cm-activeLine": { background: "color-mix(in srgb, var(--db-accent, #a8bb9d) 7%, transparent)" },
        ".cm-line .tok-heading, .cm-line .tok-heading1, .cm-line .tok-heading2, .cm-line .tok-heading3": {
            color: "var(--editor-type)",
            fontWeight: "600",
        },
        ".cm-line .tok-emphasis": { color: "var(--editor-fg)", fontStyle: "italic" },
        ".cm-line .tok-strong": { color: "var(--editor-fg)", fontWeight: "600" },
        ".cm-line .tok-url, .cm-line .tok-link": { color: "var(--editor-link)" },
        ".cm-line .tok-monospace": { color: "var(--editor-fg)" },
        ".cm-line .tok-string": { color: "var(--editor-string)" },
        ".cm-line .tok-comment": { color: "var(--editor-comment)", fontStyle: "italic" },
        ".cm-line .tok-meta, .cm-line .tok-atom": { color: "var(--editor-number)" },
    },
    { dark: true },
);

const lightTheme = EditorView.theme(
    {
        "&": { height: "100%", background: "transparent", color: "var(--editor-fg)", fontSize: "14px" },
        ".cm-scroller": {
            overflow: "auto",
            fontFamily: "var(--font-mono, monospace)",
            lineHeight: "1.75",
            padding: "1rem",
        },
        ".cm-content": { caretColor: "var(--db-accent, #5f755d)" },
        ".cm-cursor, .cm-dropCursor": { borderLeftColor: "var(--db-accent, #5f755d)", borderLeftWidth: "2px" },
        ".cm-fat-cursor": { background: "var(--db-accent, #5f755d) !important", outline: "none !important" },
        ".cm-focused": { outline: "none" },
        ".cm-line": { padding: "0" },
        ".cm-vim-panel, .cm-vim-panel input": {
            fontFamily: "var(--font-mono, monospace)",
            fontSize: "12px",
            color: "var(--db-text2, #62675c)",
            background: "var(--db-surface, #f8f6f0)",
            borderTop: "1px solid var(--db-border, #d8d2c5)",
            padding: "2px 8px",
        },
        "&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, ::selection": {
            background: "var(--db-accent-soft, #dfe6da) !important",
        },
        ".cm-selectionBackground": { background: "var(--db-accent-soft, #dfe6da) !important" },
        ".cm-focused .cm-selectionBackground": {
            background: "color-mix(in srgb, var(--db-accent, #5f755d) 24%, transparent) !important",
        },
        ".cm-activeLine": { background: "color-mix(in srgb, var(--db-accent, #5f755d) 6%, transparent)" },
        ".cm-line .tok-heading, .cm-line .tok-heading1, .cm-line .tok-heading2, .cm-line .tok-heading3": {
            color: "var(--editor-type)",
            fontWeight: "700",
        },
        ".cm-line .tok-emphasis": { color: "var(--editor-fg)", fontStyle: "italic" },
        ".cm-line .tok-strong": { color: "var(--editor-fg)", fontWeight: "700" },
        ".cm-line .tok-url, .cm-line .tok-link": { color: "var(--editor-link)" },
        ".cm-line .tok-monospace": { color: "var(--editor-fg)" },
        ".cm-line .tok-string": { color: "var(--editor-string)" },
        ".cm-line .tok-comment": { color: "var(--editor-comment)", fontStyle: "italic" },
        ".cm-line .tok-meta, .cm-line .tok-atom": { color: "var(--editor-number)" },
    },
    { dark: false },
);

function getThemeExtensions(theme: Theme) {
    const highlighting = syntaxHighlighting(editorHighlightStyle);
    return theme !== "light" ? [highlighting, darkTheme] : [highlighting, lightTheme];
}

type NoteEditorProps = {
    initialValue: string;
    onChange: (value: string) => void;
    placeholder?: string;
    theme: Theme;
    vimMode: boolean;
    takeFocus?: () => boolean;
    sessionKey?: string;
};

function setup(props: NoteEditorProps, ui: {
    slashKeymap: Extension;
    slashMenuOpen: () => boolean;
    syncSlashMenu: (state: EditorState, alreadyOpen: boolean) => void;
    updateSlashPosition: (editor: EditorView) => void;
}) {
    let container: HTMLDivElement | undefined;
    let view: EditorView | undefined;
    let syncingValue = false;
    const themeCompartment = new Compartment();
    const vimCompartment = new Compartment();
    const sessions = useContext(EditorSessions);

    onSettled(() => {
        if (!container) return;
        const config = {
            doc: props.initialValue,
            extensions: [
                vimCompartment.of(props.vimMode ? vim() : []),
                drawSelection(),
                history(),
                markdown({
                    base: markdownLanguage,
                    codeLanguages: languages,
                    extensions: { props: [NodeProp.isolate.add({
                        "InlineCode FencedCode CodeBlock URL Autolink TaskMarker": "ltr",
                    })] },
                }),
                lineDirections,
                EditorView.perLineTextDirection.of(true),
                bidiIsolates(),
                themeCompartment.of(getThemeExtensions(props.theme)),
                cmPlaceholder(props.placeholder ?? "# Start writing…"),
                ui.slashKeymap,
                keymap.of([...defaultKeymap, ...historyKeymap, ...searchKeymap]),
                EditorView.lineWrapping,
                EditorView.updateListener.of((update) => {
                    if (syncingValue) return;
                    if (props.sessionKey && sessions && (update.docChanged || update.selectionSet)) {
                        sessions.set(props.sessionKey, {
                            json: update.state.toJSON({ history: historyField }),
                            scrollTop: update.view.scrollDOM.scrollTop, focused: update.view.hasFocus,
                        });
                    }
                    if (update.docChanged) props.onChange(update.state.doc.toString());
                    if (!update.docChanged && !update.selectionSet) return;
                    if (ui.slashMenuOpen()) {
                        ui.syncSlashMenu(update.state, true);
                        return;
                    }
                    if (!update.docChanged) return;
                    const head = update.state.selection.main.head;
                    if (update.state.doc.length !== update.startState.doc.length + 1) return;
                    if (update.state.doc.sliceString(head - 1, head) === "/") ui.syncSlashMenu(update.state, false);
                }),
            ],
        };
        const key = props.sessionKey;
        const snapshot = key ? sessions?.get(key) : undefined;
        const position = key ? readEditorPosition(key, props.initialValue.length) : null;
        const state = snapshot?.json.doc === props.initialValue
            ? EditorState.fromJSON(snapshot.json, config, { history: historyField })
            : EditorState.create({ ...config, selection: position ? { anchor: position.head } : undefined });
        view = new EditorView({ state, parent: container });
        if (props.takeFocus?.() || snapshot?.focused) view.focus();
        const editor = view;
        const restoredScroll = snapshot?.scrollTop ?? position?.scrollTop;
        if (restoredScroll !== undefined) editor.requestMeasure({
            read: () => restoredScroll,
            write: (top) => { editor.scrollDOM.scrollTop = top; },
        });
        const rememberPosition = () => {
            if (!key) return;
            try {
                sessionStorage.setItem(`notes-position:${key}`, JSON.stringify({
                    head: editor.state.selection.main.head, scrollTop: editor.scrollDOM.scrollTop,
                }));
            } catch { /* Position restoration is optional. */ }
        };
        window.addEventListener("pagehide", rememberPosition);
        // Vim handles Ctrl-F before normal keymaps; document find is an app shortcut.
        const find = (event: KeyboardEvent) => {
            if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "f" || event.altKey || event.shiftKey) return;
            event.preventDefault();
            event.stopImmediatePropagation();
            openSearchPanel(editor);
        };
        editor.dom.addEventListener("keydown", find, true);
        const handleViewportChange = () => {
            if (ui.slashMenuOpen()) ui.updateSlashPosition(editor);
        };
        editor.scrollDOM.addEventListener("scroll", handleViewportChange, { passive: true });
        window.addEventListener("resize", handleViewportChange);
        return () => {
            rememberPosition();
            window.removeEventListener("pagehide", rememberPosition);
            if (key && sessions) {
                const focused = editor.hasFocus || sessions.get(key)?.focused === true;
                sessions.delete(key);
                sessions.set(key, {
                    json: editor.state.toJSON({ history: historyField }),
                    scrollTop: editor.scrollDOM.scrollTop, focused,
                });
                if (sessions.size > 20) sessions.delete(sessions.keys().next().value!);
            }
            editor.dom.removeEventListener("keydown", find, true);
            editor.scrollDOM.removeEventListener("scroll", handleViewportChange);
            window.removeEventListener("resize", handleViewportChange);
            editor.destroy();
        };
    });

    createEffect(
        () => props.theme,
        (theme) => {
            view?.dispatch({ effects: themeCompartment.reconfigure(getThemeExtensions(theme)) });
        },
    );

    createEffect(
        () => props.vimMode,
        (enabled) => {
            view?.dispatch({ effects: vimCompartment.reconfigure(enabled ? vim() : []) });
        },
    );

    createEffect(
        () => props.initialValue,
        (value) => {
            if (!view || view.state.doc.toString() === value) return;
            const cursor = Math.min(view.state.selection.main.head, value.length);
            syncingValue = true;
            try {
                view.dispatch({
                    changes: { from: 0, to: view.state.doc.length, insert: value },
                    selection: EditorSelection.cursor(cursor),
                });
            } finally {
                syncingValue = false;
            }
        },
    );

    return {
        getView: () => view,
        registerContainer: (element: HTMLDivElement) => { container = element; },
    };
}

export function NoteEditor(props: NoteEditorProps) {
    const [drawing, setDrawing] = createSignal<{
        initialScene: ExcalidrawScene | null;
        replaceRange: { from: number; to: number } | null;
    } | null>(null);

    const openDrawing = (editor = getView()) => {
        if (!editor) return false;
        const selection = editor.state.selection.main;
        const line = editor.state.doc.lineAt(selection.from);
        if (line.text.trim().toLowerCase() === "/draw") {
            editor.dispatch({
                changes: { from: line.from, to: line.to, insert: "" },
                selection: EditorSelection.cursor(line.from),
            });
        }
        const existing = findExcalidrawFenceAt(editor.state, editor.state.selection.main.from);
        setDrawing({
            initialScene: existing?.scene ?? null,
            replaceRange: existing ? { from: existing.from, to: existing.to } : null,
        });
        return true;
    };

    const [slashMenuOpen, setSlashMenuOpen] = createSignal(false);
    const [slashQuery, setSlashQuery] = createSignal("");
    const [slashPosition, setSlashPosition] = createSignal<{ top: number; left: number } | null>(null);
    const [slashIndex, setSlashIndex] = createSignal(0);
    let slashFrom = 0;
    const filteredSlashCommands = () => getFilteredCommands(slashQuery());

    const closeSlashMenu = () => {
        setSlashMenuOpen(false);
        setSlashQuery("");
        setSlashPosition(null);
        setSlashIndex(0);
    };

    const updateSlashPosition = (editor = getView()) => {
        if (!editor) return;
        const coords = editor.coordsAtPos(slashFrom);
        if (!coords) return closeSlashMenu();
        setSlashPosition({
            top: Math.max(8, Math.min(coords.bottom + 4, window.innerHeight - 340)),
            left: Math.max(8, Math.min(coords.left - 8, window.innerWidth - 296)),
        });
    };

    const syncSlashMenu = (state: EditorState, alreadyOpen: boolean) => {
        const selection = state.selection.main;
        const line = state.doc.lineAt(selection.from);
        const parsed = selection.empty && selection.from === line.to
            ? parseSlashQuery(line.text, selection.from - line.from)
            : null;
        if (!parsed || (!alreadyOpen && parsed.query !== "")) return closeSlashMenu();
        slashFrom = line.from + parsed.from;
        setSlashQuery(parsed.query);
        setSlashMenuOpen(true);
        updateSlashPosition();
    };

    const applySlashCommand = (editor: EditorView, command: SlashCommand) => {
        const selection = editor.state.selection.main;
        const from = Math.min(slashFrom, selection.from);
        closeSlashMenu();
        if (command.action === "drawing") {
            editor.dispatch({ changes: { from, to: selection.from, insert: "" }, selection: EditorSelection.cursor(from) });
            openDrawing(editor);
        } else {
            editor.dispatch({
                changes: { from, to: selection.from, insert: command.insert },
                selection: EditorSelection.cursor(from + (command.cursor ?? command.insert.length)),
            });
        }
        editor.focus();
    };

    const moveSlashSelection = (delta: number) => {
        const count = filteredSlashCommands().length;
        if (!slashMenuOpen()) return false;
        if (count) setSlashIndex((index) => (index + delta + count) % count);
        return true;
    };

    const runSlashCommand = (editor: EditorView) => {
        if (!slashMenuOpen()) return false;
        const command = filteredSlashCommands()[slashIndex()];
        if (!command) {
            closeSlashMenu();
            return false;
        }
        applySlashCommand(editor, command);
        return true;
    };

    const closeSlashMenuIfOpen = () => {
        if (!slashMenuOpen()) return false;
        closeSlashMenu();
        return true;
    };

    const slashKeymap = Prec.highest(keymap.of([
        { key: "ArrowDown", run: () => moveSlashSelection(1) },
        { key: "ArrowUp", run: () => moveSlashSelection(-1) },
        { key: "Enter", run: runSlashCommand },
        { key: "Tab", run: runSlashCommand },
        { key: "Escape", run: closeSlashMenuIfOpen },
    ]));

    createEffect(
        () => slashQuery(),
        () => {
            setSlashIndex(0);
        },
    );

    const saveDrawing = (fencedBlock: string) => {
        const editor = getView();
        const current = drawing();
        if (!editor || !current) return;
        if (current.replaceRange) {
            const { from, to } = current.replaceRange;
            editor.dispatch({
                changes: { from, to, insert: fencedBlock },
                selection: EditorSelection.cursor(from + fencedBlock.length),
            });
        } else {
            const position = editor.state.selection.main.from;
            const line = editor.state.doc.lineAt(position);
            const needsLeadingNewline = line.from !== position || line.text.trim().length > 0;
            const insertion = `${needsLeadingNewline ? "\n" : ""}${fencedBlock}\n`;
            editor.dispatch({
                changes: { from: position, to: position, insert: insertion },
                selection: EditorSelection.cursor(position + insertion.length),
            });
        }
        setDrawing(null);
        editor.focus();
    };

    const { getView, registerContainer } = setup(props, {
        slashKeymap,
        slashMenuOpen,
        syncSlashMenu,
        updateSlashPosition,
    });
    onSettled(() => {
        const editor = getView();
        if (!editor) return;
        const insert = () => openDrawing(editor);
        editor.dom.addEventListener("notes-insert-drawing", insert);
        return () => editor.dom.removeEventListener("notes-insert-drawing", insert);
    });

    return (
        <div class="relative h-full min-h-0 overflow-hidden" style={{ background: "var(--db-bg)" }}>
            <div
                ref={registerContainer}
                class={
                    props.theme === "light"
                        ? "h-full min-h-0 overflow-hidden"
                        : "notes-editor h-full min-h-0 overflow-hidden"
                }
            />
            <Show when={drawing()} keyed>
                {(state) => (
                    <ExcalidrawEditorModal
                        initialScene={state.initialScene}
                        theme={props.theme}
                        onSave={saveDrawing}
                        onClose={() => {
                            setDrawing(null);
                            getView()?.focus();
                        }}
                    />
                )}
            </Show>
            <Show when={slashMenuOpen()}>
                <SlashCommandMenu
                    query={slashQuery()}
                    position={slashPosition()}
                    selectedIndex={slashIndex()}
                    onHover={setSlashIndex}
                    onSelect={(command) => {
                        const view = getView();
                        if (view) applySlashCommand(view, command);
                    }}
                    onClose={closeSlashMenu}
                />
            </Show>
        </div>
    );
}

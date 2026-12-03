import { EditorView } from "@codemirror/view";
import { render } from "@solidjs/web";
import { expect, it, vi } from "vitest";

import { flushEffects } from "~/lib/test-utils";
import { NoteEditor } from "./note-editor";

it("keeps line direction automatic after editing mixed-direction Markdown", async () => {
    const container = document.createElement("div");
    document.body.append(container);
    const dispose = render(() => <NoteEditor initialValue={"سلام `code()`\nEnglish"} onChange={() => {}} theme="light" vimMode={false} />, container);
    try {
        await flushEffects();
        const editor = EditorView.findFromDOM(container.querySelector(".cm-editor")!)!;
        expect([...container.querySelectorAll(".cm-line")].map(line => line.getAttribute("dir"))).toEqual(["auto", "auto"]);
        editor.dispatch({ changes: { from: editor.state.doc.length, insert: "\nفارسی" } });
        await flushEffects();
        expect([...container.querySelectorAll(".cm-line")].map(line => line.getAttribute("dir"))).toEqual(["auto", "auto", "auto"]);
        expect(editor.state.facet(EditorView.perLineTextDirection)).toBe(true);
    } finally {
        dispose();
        container.remove();
    }
});

it("opens the command menu on the first slash and closes it with Escape", async () => {
    // jsdom has no layout; keep the real editor and reactive menu.
    const coords = vi.spyOn(EditorView.prototype, "coordsAtPos")
        .mockReturnValue({ top: 10, bottom: 30, left: 20, right: 30 });
    const scrollIntoView = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "scrollIntoView");
    Object.defineProperty(HTMLElement.prototype, "scrollIntoView", { configurable: true, value: () => {} });
    const container = document.createElement("div");
    document.body.append(container);
    const dispose = render(() => <NoteEditor initialValue="" onChange={() => {}} theme="light" vimMode={false} />, container);
    try {
        await flushEffects();
        const editor = EditorView.findFromDOM(container.querySelector(".cm-editor")!)!;
        editor.dispatch({ changes: { from: 0, insert: "/" }, selection: { anchor: 1 } });
        await flushEffects();
        const menu = () => container.querySelector('[role="dialog"][aria-label="Command menu"]');
        expect(menu()).toBeInTheDocument();
        expect(menu()).toHaveTextContent("Heading 1");

        editor.contentDOM.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        await flushEffects();
        expect(menu()).not.toBeInTheDocument();
        expect(editor.state.doc.toString()).toBe("/");
    } finally {
        dispose();
        container.remove();
        coords.mockRestore();
        if (scrollIntoView) Object.defineProperty(HTMLElement.prototype, "scrollIntoView", scrollIntoView);
        else delete (HTMLElement.prototype as Partial<HTMLElement>).scrollIntoView;
    }
});

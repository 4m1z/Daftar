import { renderToStream } from "@solidjs/web";
import { createComponent, Loading } from "solid-js";
import { expect, it } from "vitest";

import { NotePreviewPanel } from "./note-content-panels";

it("shows selected source without inserting raw notebook HTML into the initial document", async () => {
    const content = "Selected source: <mark data-notebook-raw>text</mark>";
    const html = await renderToStream(() => createComponent(Loading, {
        get children() {
            return createComponent(NotePreviewPanel, {
                note: () => ({ id: "opened", title: "Title", content, updatedAt: "2026-11-01T00:00:00.000Z" }),
                onChange: () => {},
            });
        },
    }), { noScripts: true, manifest: {} });
    expect(html).toContain("Selected source:");
    expect(html).not.toContain("<mark data-notebook-raw>");
});

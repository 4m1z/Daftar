import { Show } from "solid-js";
import type { NotesWorkspace } from "~/lib/hooks/use-notes-workspace";

export function NoteSaveIssues(props: { workspace: NotesWorkspace }) {
    const ws = props.workspace;
    return (
        <>
            <Show when={ws.creationFailed()}>
                <p role="alert" class="db-text shrink-0 px-3 py-2 text-xs">
                    Couldn’t create this note. Your draft is still here.{" "}
                    <button type="button" class="underline" onClick={ws.retryCreation}>Retry creation</button>
                </p>
            </Show>
            <Show when={ws.noteIssue()} keyed>
                {(issue) => (
                    <div class="db-surface db-text shrink-0 border-b px-3 py-2 text-xs" role="alert">
                        {issue.kind === "conflict" ? (
                            <>
                                <p>This note changed elsewhere. Your draft is still in the editor.</p>
                                <details class="my-1">
                                    <summary class="cursor-pointer">View saved version</summary>
                                    <p class="mt-1 font-semibold">{issue.current.title || "Untitled"}</p>
                                    <pre class="max-h-32 overflow-auto whitespace-pre-wrap">{issue.current.content}</pre>
                                </details>
                                <p>Keep both appends your draft, including its title, to the saved version.</p>
                                <button type="button" class="mr-4 py-1 font-semibold underline" onClick={ws.keepBothVersions}>
                                    Keep both versions
                                </button>
                                <button type="button" class="py-1 underline" onClick={ws.useSavedVersion}>
                                    Discard my draft and use saved version
                                </button>
                            </>
                        ) : (
                            <>
                                Couldn’t save this note. Your draft is still in the editor.{" "}
                                <button type="button" class="mr-4 font-semibold underline" onClick={ws.retryNoteSave}>Retry save</button>
                                <button type="button" class="underline" onClick={ws.useSavedVersion}>Discard my unsaved draft</button>
                            </>
                        )}
                    </div>
                )}
            </Show>
        </>
    );
}

import { NoteSplitMode } from "~/components/editor/note-editor-pane";
import { useNotesWorkspaceContext } from "~/lib/context/notes-workspace";

export default function NoteModeRoute() {
    const { workspace, deviceLayout } = useNotesWorkspaceContext();

    return <NoteSplitMode workspace={workspace} layout={deviceLayout()} />;
}

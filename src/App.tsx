import { Title } from "@solidjs/meta";
import { Loading } from "solid-js";

import { NotesLoadingSkeleton } from "~/components/feedback/notes-loading-skeleton";
import { NotesRouteBoundary } from "~/components/feedback/notes-route-error";
import { ThemeProvider } from "~/components/ui/theme";
import { NotesWorkspaceProvider } from "~/lib/context/notes-workspace";

import { Router } from "./router";
import "./tailwind.css";

export default function App() {
    return (
        <ThemeProvider>
            <Router>
                {(props) => (
                    <>
                        <Title>Daftar</Title>
                        <Loading fallback={<NotesLoadingSkeleton />}>
                            <NotesRouteBoundary>
                                <NotesWorkspaceProvider>{props.children}</NotesWorkspaceProvider>
                            </NotesRouteBoundary>
                        </Loading>
                    </>
                )}
            </Router>
        </ThemeProvider>
    );
}

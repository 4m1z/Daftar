import { composeMiddleware, createRequestEvent, getRequestEvent } from "@solidjs/web";
import { provideRequestEvent } from "@solidjs/web/storage";
import { expect, it } from "vitest";

import middleware from "./middleware";

it.each(["/", "/notes/book/note/n/both", "/_server?id=read"])(
    "sets private no-store before dispatching %s", async (path) => {
        const request = new Request(`http://localhost${path}`);
        await provideRequestEvent(createRequestEvent(request), () => composeMiddleware(middleware)(request, () => {
            expect(getRequestEvent()?.response.headers.get("Cache-Control")).toBe("private, no-store");
            return new Response("stream starts here");
        }));
    },
);

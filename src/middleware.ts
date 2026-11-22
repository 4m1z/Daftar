import { getRequestEvent, type FetchMiddleware } from "@solidjs/web";

const privateResponses: FetchMiddleware = (_request, next) => {
    getRequestEvent()!.response.headers.set("Cache-Control", "private, no-store");
    return next();
};

export default [privateResponses];

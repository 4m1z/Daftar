import { createRoot } from "solid-js";
import { expect, it } from "vitest";

import { useDebouncedValue } from "./use-debounced-value";

it("cleans up during SSR without a browser window", () => {
    expect(() => createRoot((dispose) => {
        expect(useDebouncedValue(() => "body", 250)()).toBe("body");
        dispose();
    })).not.toThrow();
});

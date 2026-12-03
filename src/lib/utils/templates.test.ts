import { describe, expect, it } from "vitest";

import { fillTemplatePlaceholders, templatePreview } from "./templates";

describe("fillTemplatePlaceholders", () => {
    it("uses local calendar periods and the local Sunday for review headings", () => {
        const date = new Date(2028, 0, 1, 0, 15);
        expect(fillTemplatePlaceholders("{{month}} / {{quarter}} / {{year}} / {{unknown}}", date))
            .toBe("2028-01 / 2028 Q1 / 2028 / {{unknown}}");
        expect(fillTemplatePlaceholders("{{quarter}}", new Date(2026, 11, 31))).toBe("2026 Q4");
        expect(fillTemplatePlaceholders("# Weekly Review - Week of {{date}}\n\nCreated {{date}}", new Date(2026, 11, 2, 12)))
            .toBe("# Weekly Review - Week of 2026-11-29\n\nCreated 2026-12-02");
    });

    it("replaces every date placeholder using an ISO date", () => {
        const filled = fillTemplatePlaceholders(
            "# {{date}}\n\nWeek of {{date}}",
            new Date("2026-10-23T15:30:00.000Z"),
        );
        expect(filled).toBe("# 2026-10-23\n\nWeek of 2026-10-23");
    });

    it("leaves content without placeholders untouched", () => {
        expect(fillTemplatePlaceholders("# Notes", new Date())).toBe("# Notes");
    });
});

describe("templatePreview", () => {
    it("uses the first non-empty line without markdown decoration", () => {
        expect(templatePreview("\n\n## Weekly review {{date}}\nBody")).toBe("Weekly review {{date}}");
    });

    it("returns an empty string for empty content", () => {
        expect(templatePreview("\n\n")).toBe("");
    });
});

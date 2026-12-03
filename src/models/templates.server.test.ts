import { execFileSync } from "node:child_process";
import { rmSync } from "node:fs";
import { afterAll, beforeAll, expect, it, vi } from "vitest";

const fixture = await vi.hoisted(async () => {
    const { mkdtempSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const { join } = await import("node:path");
    const directory = mkdtempSync(join(tmpdir(), "daftar-templates-"));
    return { directory, url: `file:${directory}/test.db` };
});
vi.mock("~/db.server", async () => {
    const { PrismaClient } = await import("@prisma/client");
    return { prisma: new PrismaClient({ datasourceUrl: fixture.url }) };
});
import { prisma as db } from "~/db.server";
import { ensurePredefinedTemplates, listTemplates } from "./templates.server";
import { noteFromTemplate } from "~/lib/utils/templates";

beforeAll(() => {
    execFileSync("bunx", ["--no-install", "prisma", "migrate", "deploy"], {
        env: { ...process.env, DATABASE_URL: fixture.url }, stdio: "pipe",
    });
});
afterAll(async () => {
    await db.$disconnect();
    rmSync(fixture.directory, { recursive: true, force: true });
});

it("fills missing predefined templates without replacing existing edits and remains idempotent", async () => {
    await db.template.create({ data: {
        id: "weekly-review", name: "My weekly review", category: "Journaling",
        content: "Handwritten template", isPredefined: true,
    } });
    await ensurePredefinedTemplates();
    const templates = await listTemplates();
    expect(templates.find(t => t.id === "weekly-review")?.content).toBe("Handwritten template");
    for (const [id, title] of [
        ["monthly-review", "Monthly Review - 2027-01"],
        ["quarterly-review", "Quarterly Review - 2027 Q1"],
        ["yearly-review", "Yearly Review - 2027"],
    ]) {
        const template = templates.find(t => t.id === id);
        expect(template).toBeDefined();
        const note = noteFromTemplate(template!, new Date(2027, 0, 10));
        expect(note.title).toBe(title);
        expect(note.content).toContain("| Goal | Target | Actual | Status |");
    }
    await ensurePredefinedTemplates();
    expect(await listTemplates()).toEqual(templates);
});

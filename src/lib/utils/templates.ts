/** Replaces template placeholders without touching the stored template. */
export function fillTemplatePlaceholders(content: string, date = new Date()): string {
    const sunday = new Date(date);
    sunday.setDate(sunday.getDate() - sunday.getDay());
    const year = String(date.getFullYear()).padStart(4, "0");
    const month = `${year}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    const week = `${String(sunday.getFullYear()).padStart(4, "0")}-${String(sunday.getMonth() + 1).padStart(2, "0")}-${String(sunday.getDate()).padStart(2, "0")}`;
    const source = content.replace(/^(# Weekly Review - (?:Week of )?){{date}}(?=[ \t]*(?:[\r\n]|$))/i,
        (_, prefix: string) => prefix + week);
    const values: Record<string, string> = {
        date: date.toISOString().slice(0, 10), month, quarter: `${year} Q${Math.floor(date.getMonth() / 3) + 1}`, year,
    };
    return source.replace(/{{(date|month|quarter|year)}}/g, (_, key: string) => values[key]);
}

export function noteFromTemplate(template: { name: string; content: string }, date = new Date()) {
    const content = fillTemplatePlaceholders(template.content, date).replace(/\r\n?/g, "\n");
    const heading = content.split("\n", 1)[0].trimEnd();
    const week = /^# Weekly Review - (?:Week of )?(\d{4}-\d{2}-\d{2})$/i.exec(heading);
    if (week) return { title: `Weekly Review - ${week[1]}`, content };
    const period = /^# (Monthly Review - \d{4}-(?:0[1-9]|1[0-2])|Quarterly Review - \d{4} Q[1-4]|Yearly Review - \d{4})$/.exec(heading);
    return { title: period?.[1] ?? template.name, content };
}

/** One-line plain-text preview of a template's markdown content. */
export function templatePreview(content: string): string {
    const line = content
        .split("\n")
        .map((item) => item.trim())
        .find((item) => item.length > 0);
    if (!line) return "";
    return line
        .replace(/^#{1,6}\s*/, "")
        .replace(/[*_`~>[\]]/g, "")
        .trim();
}

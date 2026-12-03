export const periodKinds = ["monthly", "quarterly", "yearly"] as const;
type PeriodKind = (typeof periodKinds)[number];
export const reviewNames = { monthly: "Monthly", quarterly: "Quarterly", yearly: "Yearly" } as const;

const goals = "| Goal | Target | Actual | Status |\n|------|--------|--------|--------|\n| | | | |";
const metrics = "| Metric | Target | Actual |\n|--------|--------|--------|\n| | | |";
const three = "-\n-\n-", two = "-\n-", focus = "- [ ]\n- [ ]\n- [ ]";
const adjustments = "- Start:\n- Stop:\n- Continue:";
const metricHeading = "📊 Metrics & Progress";
const reflectionHeading = "💭 Personal Reflection";

const layouts: Record<PeriodKind, Record<string, string>> = {
    monthly: {
        "🎯 This Month's Goals": goals,
        "✅ Major Accomplishments": three,
        [metricHeading]: metrics,
        "🤔 What Went Well": two,
        "📈 What Could Be Improved": two,
        "🚧 Challenges & Lessons Learned": two,
        "🎯 Next Month's Focus": focus,
        [reflectionHeading]: "<!-- Energy, mood, consistency, personal growth and gratitude. -->",
    },
    quarterly: {
        "🧭 Quarter Overview": "<!-- Summarize the quarter in a few sentences. -->",
        "🎯 Quarterly Goals & Outcomes": goals,
        "🏆 Biggest Achievements": three,
        [metricHeading]: metrics,
        "🤔 What Worked & What Didn't": two,
        "💡 Key Lessons Learned": two,
        "🔄 Strategic Adjustments": adjustments,
        "🎯 Next Quarter's Focus": focus,
        [reflectionHeading]: "<!-- Growth, direction, priorities and alignment with yearly goals. -->",
    },
    yearly: {
        "🌍 Year in Retrospect": "<!-- Summarize the year in a few sentences. -->",
        "🎯 Annual Goals & Outcomes": goals,
        "🏆 Biggest Achievements": three,
        [metricHeading]: metrics,
        "🌱 Growth & Development": "- Technical:\n- Career:\n- Hobbies:\n- Health & fitness:\n- Financial:\n- Personal:",
        "❌ Failures & Missed Opportunities": two,
        "💡 Key Lessons Learned": two,
        "🔄 Start, Stop, Continue": adjustments,
        "🎯 Next Year's Focus": focus,
        [reflectionHeading]: "<!-- How have I changed? Am I moving in the right direction? What am I grateful for? -->",
    },
};

const periodTokens = { monthly: "{{month}}", quarterly: "{{quarter}}", yearly: "{{year}}" };
export function reviewTemplate(kind: PeriodKind) {
    const header = [`# ${reviewNames[kind]} Review - ${periodTokens[kind]}`];
    if (kind === "quarterly") header.push("**Period:**\n**Quarterly Theme:**\n**Overall Rating:** /10");
    if (kind === "yearly") header.push("**Yearly Theme:**\n**Overall Rating:** /10");
    return [...header, ...Object.entries(layouts[kind]).map(([name, body]) => `## ${name}\n${body}`)].join("\n\n");
}

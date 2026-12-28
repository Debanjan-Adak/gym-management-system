// Every sentence markr. says about the records is written here from the fetched rows. No model writes text.

import { KNOWLEDGE, PAGES } from "./knowledge.ts";
import { periodPhrase } from "./route.ts";
import { TOPICS } from "./topics.ts";

export type Cell = string | number | null;
/** `sum` is the money behind the rows; `capped` means the query hit its limit, so no total can be trusted. */
export type Table = { id: string; title: string; columns: string[]; rows: Cell[][]; total: number; sum?: number; capped?: boolean };
export type Page = { to: string; label: string };
export type Reply = { text: string; tables: Table[]; id?: string; page?: Page; more?: boolean; guide?: string };

export const NO_DATA = "I don't have that data.";
/** For figures that only run up to today. */
export const UP_TO_TODAY = "I can only count that up to today. Ask for today, or for the last 7 or 30 days.";
export const UNREADABLE = "I could not read the records just now. Try again.";

export const page = (to: string): Page => ({ to, label: `Open ${PAGES[to]}` });
export const rupees = (n: unknown) => `₹${Math.round(Number(n ?? 0)).toLocaleString("en-IN")}`;
const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-IN")} ${n === 1 ? one : many}`;
const has = (n: number) => (n === 1 ? "has" : "have");
/** "in the last 30 days", but "today". */
const during = (label: string) => (/^(today|yesterday|this |last month)/.test(label) ? label : `in ${label}`);
const column = (t: Table, name: string) => t.rows.map((r) => r[t.columns.indexOf(name)]);
const added = (t: Table, name: string) => column(t, name).reduce<number>((s, v) => s + Number(v ?? 0), 0);

/** The records were read and there are none: that is an answer, not a gap. */
function nothing(topic: string, label: string): string {
  switch (topic) {
    case "members": return "There are no members yet.";
    case "members-active": return "No member has an active plan.";
    case "members-expired": return "No member has an expired plan.";
    case "members-frozen": return "No membership is frozen.";
    case "expiring": return "No plan ends in the next 30 days.";
    case "payments": return `No payments ${during(label)}.`;
    case "dues": return "Nobody owes anything.";
    case "visits": return `Nobody visited ${during(label)}.`;
    case "inactive": return `Every active member has visited ${during(label)}.`;
    case "hours": return `No visits ${during(label)}.`;
    case "complaints": return "No complaints are open.";
    case "equipment": return "No equipment problems are open.";
    case "expenses": return `No expenses recorded ${during(label)}.`;
    case "registrations": return `No registrations ${during(label)}.`;
    case "birthdays": return "No birthdays this month.";
    case "health": return "No member has health notes.";
    default: return NO_DATA;
  }
}

export function sentence(topic: string, t: Table, label: string): string {
  if (t.capped) return "There are too many records to total here. Open the page for the full list.";
  if (!t.total) return nothing(topic, label);
  const n = t.total;
  switch (topic) {
    case "overview": {
      const of = (name: string) => t.rows.find((r) => r[0] === name)?.[1] ?? "–";
      return `${of("Money collected")} collected, ${of("Net")} net and ${of("Visits")} visits ${during(label)}.`;
    }
    case "members": return `${count(n, "member")}.`;
    case "members-active": return `${count(n, "active member")}.`;
    case "members-expired": return `${count(n, "member")} with an expired plan.`;
    case "members-frozen": return `${count(n, "frozen member")}.`;
    case "expiring": return `${count(n, "plan ends", "plans end")} in the next 30 days.`;
    case "payments": {
      const paid = column(t, "Status").filter((s) => s === "Success").length;
      return `${rupees(t.sum)} collected from ${count(paid, "payment")} ${during(label)}.`;
    }
    case "dues": {
      const people = new Set(column(t, "Phone").map((p, i) => `${t.rows[i][0]}|${p}`)).size;
      return `${count(people, "member owes", "members owe")} ${rupees(t.sum)} in all.`;
    }
    case "visits": return `${count(n, "member")} visited ${during(label)}, ${count(added(t, "Visits"), "visit")} in all.`;
    case "inactive": return `${count(n, "active member")} ${has(n)} not visited ${during(label)}.`;
    case "hours": return `The busiest hour ${during(label)} is ${t.rows[0][0]}, with ${t.rows[0][1]} people on average.`;
    case "trainers": return `${count(n, "trainer")} with ${count(added(t, "Active clients"), "active client")} in all.`;
    case "staff": return `${rupees(t.sum)} to pay across ${count(n, "staff member")} this month.`;
    case "complaints": return `${count(n, "complaint is", "complaints are")} open.`;
    case "equipment": return `${count(n, "equipment problem is", "equipment problems are")} open.`;
    case "expenses": return `${rupees(t.sum)} spent ${during(label)}.`;
    case "registrations": return `${count(n, "registration")} ${during(label)}.`;
    case "birthdays": return `${count(n, "birthday")} this month.`;
    case "health": return `${count(n, "member")} ${has(n)} health notes.`;
    case "member": return n === 1 ? `Here is ${t.rows[0][0]}.` : `${count(n, "member")} match that name.`;
    default: return NO_DATA;
  }
}

/** "How much" and "how many" get the sentence only; anything else gets the list too. */
export const wantsList = (question: string) => !/\b(how much|how many|total|count|kitna|kitne|kitni)\b/i.test(question);

// ---- The last answer ---------------------------------------------------------------------------------------------

export type Last = { kind: "topic"; id: string; period: string } | { kind: "member" } | { kind: "knowledge"; id: string };

export const topicId = (id: string, period: string) => `t:${id}${period ? `~${period}` : ""}`;
export const knowledgeId = (id: string) => `k:${id}`;

/** The id the screen sends back, if it names something that exists. */
export function parseId(raw: unknown): Last | null {
  if (typeof raw !== "string" || raw.length > 80) return null;
  if (raw === "m:") return { kind: "member" };
  const [head, period = ""] = raw.split("~");
  const id = head.slice(2);
  if (head.startsWith("k:") && KNOWLEDGE.some((e) => e.id === id)) return { kind: "knowledge", id };
  if (head.startsWith("t:") && TOPICS.some((t) => t.id === id) && (!period || periodPhrase(period) === period)) return { kind: "topic", id, period };
  return null;
}

export function knowledgeReply(id: string, ask: "first" | "more" | "source"): Reply {
  const e = KNOWLEDGE.find((x) => x.id === id)!;
  const base = { tables: [], id: knowledgeId(id) };
  if (ask === "first") return { ...base, text: e.answer, more: !!e.more, guide: e.guide };
  if (ask === "more") return { ...base, text: e.more ?? "That is all I have on this.", page: page(e.page) };
  return { ...base, text: `From my notes on this app: ${e.title}. It is on the ${PAGES[e.page]} page.`, page: page(e.page) };
}

export function topicSource(id: string, period: string): Reply {
  const t = TOPICS.find((x) => x.id === id)!;
  return { text: `From your live gym records: ${t.source}. The same is on the ${PAGES[t.page]} page.`, tables: [], id: topicId(id, period), page: page(t.page) };
}

export function memberFollow(ask: "more" | "source"): Reply {
  return ask === "source"
    ? { text: "From your live gym records: the member list, attendance and unpaid bills.", tables: [], id: "m:", page: page("/owner/members") }
    : { text: "That is all I have. Open Members for the full page.", tables: [], id: "m:", page: page("/owner/members") };
}

const ROWS_SHOWN = 50;
/** What the screen gets: the first rows. Sentences are written from all of them. */
export const shown = (t: Table): Table => ({ ...t, rows: t.rows.slice(0, ROWS_SHOWN) });

/** The reply for a topic's rows. A list is sent only when one was asked for, so "more" has something left to give. */
export function topicReply(id: string, t: Table, label: string, period: string, list: boolean): Reply {
  const full = list || id === "overview" || t.capped;
  return { text: sentence(id, t, label), tables: full && t.total ? [shown(t)] : [], id: topicId(id, period), more: !full && t.total > 0 };
}

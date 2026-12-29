// The sentences markr. writes about the records from the fetched rows. They are shown when the model may not write a
// reply (health notes, nothing found) or its reply fails the check.

import { KNOWLEDGE, PAGES } from "./knowledge.ts";
// lookups.ts imports this file too; both only use each other inside functions.
import { LOOKUPS } from "./lookups.ts";
import { periodPhrase } from "./route.ts";

export type Cell = string | number | null;
/** `sum` is the money behind the rows; `capped` means the query hit its limit, so no total can be trusted. `filtered` means
 * the owner narrowed the list, so an empty one does not mean there are none at all. `note` is said instead of a count. */
export type Table = { id: string; title: string; columns: string[]; rows: Cell[][]; total: number; sum?: number; capped?: boolean; filtered?: boolean; note?: string };
export type Page = { to: string; label: string };
export type Choice = { id: string; label: string };
export type Reply = { text: string; tables: Table[]; id?: string; page?: Page; more?: boolean; guide?: string; choices?: Choice[] };

export const NO_DATA = "I don't have that data.";
/** For figures that only run up to today. */
export const UP_TO_TODAY = "I can only count that up to today. Ask for today, or for the last 7 or 30 days.";
export const UNREADABLE = "I could not read the records just now. Try again.";

export const page = (to: string): Page => ({ to, label: `Open ${PAGES[to]}` });
export const rupees = (n: unknown) => `₹${Math.round(Number(n ?? 0)).toLocaleString("en-IN")}`;
const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-IN")} ${n === 1 ? one : many}`;
const has = (n: number) => (n === 1 ? "has" : "have");
/** "in the last 30 days", but "today". */
export const during = (label: string) => (/^(today|yesterday|this |last month)/.test(label) ? label : /^\d/.test(label) ? `${label.includes(" to ") ? "from" : "on"} ${label}` : `in ${label}`);
const column = (t: Table, name: string) => t.rows.map((r) => r[t.columns.indexOf(name)]);
const added = (t: Table, name: string) => column(t, name).reduce<number>((s, v) => s + Number(v ?? 0), 0);

/** A figure the lookup counted over all its rows. */
const fact = (t: Table & { facts?: Record<string, string | number> }, name: string) => t.facts?.[name] ?? 0;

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
    case "trainers": return "There are no trainers yet.";
    case "staff": return "No staff pay is set up.";
    case "person": case "member": return "I found no such person.";
    case "person-plans": return "They have never had a plan.";
    case "person-payments": return "They have made no payments.";
    case "person-bills": return "They have no bills.";
    case "person-visits": return `They did not visit ${during(label)}.`;
    case "person-complaints": return "They have raised no complaints.";
    case "person-appointments": return "They have no appointments for that time.";
    case "person-freezes": return "Their plan has never been frozen.";
    case "person-yoga": return "Their yoga class count has no changes.";
    case "person-health": return "They have no health form.";
    case "money-monthly": case "membership-movement": case "retention": case "admissions": return "There are no monthly figures for that time.";
    case "payment-methods": return `No payments ${during(label)}.`;
    case "refunds": return `No refunds ${during(label)}.`;
    case "plans": return "No plans are set up.";
    case "groups": return "There are no member groups.";
    case "usual-times": return `No member visited ${during(label)}.`;
    case "inside-now": return "Nobody is inside right now.";
    case "expected-arrivals": return "Nobody has said they will come today.";
    case "daily-visits": return `No visits ${during(label)}.`;
    case "closures": return "No holidays are listed for that time.";
    case "yoga-weekend": return "There is no yoga class this weekend.";
    case "appointments": return "No appointments for that time.";
    case "team": return "No staff are set up.";
    case "staff-days": return `No staff working days ${during(label)}.`;
    case "staff-shifts": return "No staff shifts are set.";
    case "salary-paid": return `No salary paid ${during(label)}.`;
    case "equipment-list": return "No equipment is listed.";
    case "equipment-costs": return `No equipment costs ${during(label)}.`;
    case "complaints-all": return "There are no complaints.";
    case "posts": return "There are no posts.";
    case "devices": return "No fingerprint reader is set up.";
    case "activity-log": return `No changes recorded ${during(label)}.`;
    default: return NO_DATA;
  }
}

export function sentence(topic: string, t: Table, label: string): string {
  if (t.capped) return "There are too many records to total here. Open the page for the full list.";
  if (t.note) return t.note;
  if (!t.total && t.filtered) return "Nothing matches that.";
  // Plans ending between dates that were asked for, not the usual 30 days.
  const window = topic === "expiring" ? (t as Table & { facts?: Record<string, string> }).facts?.Window : undefined;
  if (window) return t.total ? `${count(t.total, "plan ends", "plans end")} ${window}.` : `No plan ends ${window}.`;
  if (!t.total) return nothing(topic, label);
  const n = t.total;
  // Some sentences add up the rows, so a list cut to a limit or narrowed by the owner only says how many.
  if (t.rows.length < n) return `Showing ${t.rows.length.toLocaleString("en-IN")} of ${count(n, "matching record")}.`;
  if (t.filtered) return `${count(n, "matching record")}.`;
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
    case "hours": return `Most members arrive at ${t.rows[0][0]}: ${t.rows[0][1]} ${during(label)}.`;
    case "trainers": return `${count(n, "trainer")} with ${count(added(t, "Active clients"), "active client")} in all.`;
    case "staff": return `${rupees(t.sum)} to pay across ${count(n, "staff member")} this month.`;
    case "complaints": return `${count(n, "complaint is", "complaints are")} open.`;
    case "equipment": return `${count(n, "equipment problem is", "equipment problems are")} open.`;
    case "expenses": return `${rupees(t.sum)} spent ${during(label)}.`;
    case "registrations": return `${count(n, "registration")} ${during(label)}.`;
    case "birthdays": return `${count(n, "birthday")} this month.`;
    case "health": return `${count(n, "member")} ${has(n)} health notes.`;
    case "member": return n === 1 ? `Here is ${t.rows[0][0]}.` : `${count(n, "member")} match that name.`;
    case "person": return `Here is ${t.rows[0][0]}.`;
    case "person-plans": return `${count(n, "plan")} on record.`;
    case "person-payments": return `${rupees(t.sum)} paid in all, ${count(n, "payment entry", "payment entries")} on record.`;
    case "person-bills": return `${count(n, "bill")} on record, ${rupees(t.sum)} unpaid.`;
    case "person-visits": return `${count(n, "visit")} ${during(label)}.`;
    case "person-complaints": return `${count(n, "complaint")} raised.`;
    case "person-appointments": return `${count(n, "appointment")} on record.`;
    case "person-freezes": return `${count(n, "freeze")} on record.`;
    case "person-yoga": return `${fact(t, "Classes left")} yoga classes left.`;
    case "person-health": return "Here are their health notes.";
    case "money-monthly": return `${rupees(t.sum)} collected over ${count(n, "month")}.`;
    case "payment-methods": return `${rupees(t.sum)} collected ${during(label)}, across ${count(n, "payment method")}.`;
    case "refunds": return `${count(n, "refund")} ${during(label)}, ${rupees(t.sum)} in all.`;
    case "plans": return `${count(n, "plan")} on the price list.`;
    case "membership-movement": return `New members: ${fact(t, "New members")}. Renewals: ${fact(t, "Renewals")}. Counted over ${count(n, "month")}.`;
    case "retention": return `Members kept, for ${count(n, "month")}.`;
    case "admissions": return `Registrations: ${fact(t, "Registrations")}. First memberships: ${fact(t, "First memberships")}. Counted over ${count(n, "month")}.`;
    case "groups": return `${count(n, "member group")}.`;
    case "usual-times": return `Usual times of ${count(n, "member")}.`;
    case "inside-now": return `${count(n, "person is", "people are")} inside now.`;
    case "expected-arrivals": return `${fact(t, "Planning to come")} planning to come today.`;
    case "daily-visits": return `${count(Number(fact(t, "Visits")), "visit")} ${during(label)}.`;
    case "closures": return `${count(n, "holiday")} listed. Closed every week: ${fact(t, "Closed every week")}.`;
    case "yoga-weekend": return `${count(n, "yoga class day")} this weekend.`;
    case "appointments": return `${count(n, "appointment")}.`;
    case "team": return `${count(n, "person", "people")} on the team.`;
    case "staff-days": return `Late days: ${fact(t, "Late")}. Absent days: ${fact(t, "Absent")}. Excused days: ${fact(t, "Excused")}. Counted ${during(label)}.`;
    case "staff-shifts": return `Shifts are set for ${count(Number(fact(t, "Staff with shifts")), "staff member")}.`;
    case "salary-paid": return `${rupees(t.sum)} of salary paid ${during(label)}.`;
    case "equipment-list": return `${count(n, "piece")} of equipment listed.`;
    case "equipment-costs": return `${rupees(t.sum)} spent on equipment ${during(label)}.`;
    case "complaints-all": return `${count(n, "complaint")} in all.`;
    case "posts": return `${count(n, "post")}.`;
    case "devices": return `${count(n, "fingerprint reader")}.`;
    case "activity-log": return `${count(n, "change")} ${during(label)}.`;
    default: return NO_DATA;
  }
}

/** "How much" and "how many" get the sentence only; anything else gets the list too. */
export const wantsList = (question: string) => !/\b(how much|how many|total|count|kitna|kitne|kitni)\b/i.test(question);

// ---- The last answer ---------------------------------------------------------------------------------------------

export type Last = { kind: "topic"; id: string; period: string } | { kind: "member"; person?: string } | { kind: "knowledge"; id: string };

export const topicId = (id: string, period: string) => `t:${id}${period ? `~${period}` : ""}`;
export const knowledgeId = (id: string) => `k:${id}`;
export const memberId = (person?: string) => `m:${person ?? ""}`;
const PERSON_ID = /^m:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

/** The id the screen sends back, if it names something that exists. */
export function parseId(raw: unknown): Last | null {
  if (typeof raw !== "string" || raw.length > 80) return null;
  if (raw === "m:") return { kind: "member" };
  const person = PERSON_ID.exec(raw)?.[1];
  if (person) return { kind: "member", person };
  const [head, period = ""] = raw.split("~");
  const id = head.slice(2);
  if (head.startsWith("k:") && KNOWLEDGE.some((e) => e.id === id)) return { kind: "knowledge", id };
  if (head.startsWith("t:") && LOOKUPS.some((l) => l.id === id) && (!period || periodPhrase(period) === period)) return { kind: "topic", id, period };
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
  const t = LOOKUPS.find((x) => x.id === id)!;
  return { text: `From your live gym records: ${t.source}. The same is on the ${PAGES[t.page]} page.`, tables: [], id: topicId(id, period), page: page(t.page) };
}

export function memberFollow(ask: "more" | "source", person?: string): Reply {
  return ask === "source"
    ? { text: "From your live gym records: the member list, attendance and unpaid bills.", tables: [], id: memberId(person), page: page("/owner/members") }
    : { text: "That is all I have. Open Members for the full page.", tables: [], id: memberId(person), page: page("/owner/members") };
}

const ROWS_SHOWN = 50;
/** What the screen gets: the first rows. Sentences are written from all of them. */
export const shown = (t: Table): Table => ({ ...t, rows: t.rows.slice(0, ROWS_SHOWN) });

/** The reply for a topic's rows. A list is sent only when one was asked for, so "more" has something left to give. */
export function topicReply(id: string, t: Table, label: string, period: string, list: boolean): Reply {
  const full = list || id === "overview" || t.capped;
  return { text: sentence(id, t, label), tables: full && t.total ? [shown(t)] : [], id: topicId(id, period), more: !full && t.total > 0 };
}

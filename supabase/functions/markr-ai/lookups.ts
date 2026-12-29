// Every record the owner can ask about has one fixed, read-only query here. A planner may only pick a lookup by id and
// give it filters; it never writes a query. All reads use the owner's own session, so row-level security applies.
// No Deno in this file, so the tests can load it.

import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.119.0";
import { rupees as inr, UP_TO_TODAY, type Cell, type Table } from "./summaries.ts";

// ---- Dates ---------------------------------------------------------------------------------------------------------

const istDate = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(d);
export const today = () => istDate(new Date());
const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const span = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;
const day = (d: unknown) => (d ? new Date(`${String(d).slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "–");
const dayMonth = (d: unknown) => (d ? new Date(`${String(d).slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }) : "–");
const monthName = (d: unknown) => new Date(`${String(d).slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });
const when = (ts: unknown) => (ts ? new Date(String(ts)).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }) : "–");
/** Minutes after midnight as a clock time. */
const clock = (m: number | null | undefined) => (m == null ? "–" : `${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, "0")} ${m < 720 ? "am" : "pm"}`);
const hm = (t: unknown) => (t ? clock(Number(String(t).slice(0, 2)) * 60 + Number(String(t).slice(3, 5))) : "–");
const title = (s: unknown) => String(s ?? "–").replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
const dash = (v: unknown) => (v === null || v === undefined || v === "" ? "–" : String(v));
const startOf = (d: string) => `${d}T00:00:00+05:30`;
const endOf = (d: string) => `${d}T23:59:59.999+05:30`;

/** `asked` says whether dates were asked for; left out, the dates themselves tell. */
export type Period = { from: string; to: string; days: number; label: string; asked?: boolean };

/** The period named in the question wins; otherwise the chip the owner picked; otherwise the last 30 days. */
export function periodOf(text: string, chip: string): Period {
  const t = today();
  const back = (days: number, label: string): Period => ({ from: addDays(t, -(days - 1)), to: t, days, label });
  const q = text.toLowerCase();
  if (/\btoday\b/.test(q)) return back(1, "today");
  if (/\byesterday\b/.test(q)) return { from: addDays(t, -1), to: addDays(t, -1), days: 1, label: "yesterday" };
  if (/\bthis week\b/.test(q)) return back(7, "the last 7 days");
  if (/\bthis month\b/.test(q)) { const f = `${t.slice(0, 8)}01`; return { from: f, to: t, days: span(f, t), label: "this month" }; }
  if (/\blast month\b/.test(q)) {
    const first = new Date(`${t.slice(0, 8)}01T00:00:00Z`); first.setUTCMonth(first.getUTCMonth() - 1);
    const f = first.toISOString().slice(0, 10); const l = addDays(`${t.slice(0, 8)}01`, -1);
    return { from: f, to: l, days: span(f, l), label: "last month" };
  }
  const n = q.match(/\b(\d{1,3})\s*(day|days|week|weeks|month|months)\b/);
  if (n) { const k = Number(n[1]) * (n[2].startsWith("week") ? 7 : n[2].startsWith("month") ? 30 : 1); if (k > 0 && k <= 730) return back(k, `the last ${n[1]} ${n[2]}`); }
  if (/\b(year|12 months|annual)\b/.test(q)) return back(365, "the last 12 months");
  return { "90d": back(90, "the last 90 days"), "6m": back(182, "the last 6 months"), "1y": back(365, "the last 12 months") }[chip] ?? back(30, "the last 30 days");
}

/** The stretch between dates that were asked for. With one end only: 30 days up to `to`, or from `from` up to today
 * (30 days ahead where the lookup looks forward). */
export function periodBetween(from: string | undefined, to: string | undefined, forward: boolean): Period {
  const t = today();
  const until = to ?? (forward ? addDays(from! > t ? from! : t, 30) : t);
  const since = from ?? addDays(until, -29);
  const known = ["today", "yesterday", "this month", "last month"].map((n) => periodOf(n, "")).find((p) => p.from === since && p.to === until);
  return { from: since, to: until, days: span(since, until), label: known?.label ?? (since === until ? day(since) : `${day(since)} to ${day(until)}`), asked: true };
}

const MAX_DAYS = 730;
/** At most two years: a past stretch keeps its end, one that looks ahead keeps its start. */
function clamp(p: Period, forward: boolean): Period {
  if (span(p.from, p.to) <= MAX_DAYS) return p;
  return forward
    ? { from: p.from, to: addDays(p.from, MAX_DAYS - 1), days: MAX_DAYS, label: "those 2 years" }
    : { from: addDays(p.to, -(MAX_DAYS - 1)), to: p.to, days: MAX_DAYS, label: "the last 2 years" };
}
/** For lookups that look ahead: dates were asked for, not just the usual stretch back from today. */
const ahead = (p: Period) => p.to > today() || p.from >= today();
const dated = (p: Period) => p.asked ?? ahead(p);
/** The stretch cut into pieces no longer than the database function takes. */
function pieces(from: string, to: string, size: number): [string, string][] {
  const out: [string, string][] = [];
  for (let a = from; a <= to; a = addDays(a, size)) out.push([a, addDays(a, size - 1) < to ? addDays(a, size - 1) : to]);
  return out;
}

// ---- Reading -------------------------------------------------------------------------------------------------------

export type Member = { user_id: string; full_name: string | null; phone: string | null; email: string | null; date_of_birth: string | null; sub_status: string | null; sub_plan: string | null; sub_end: string | null; group_ids?: string[] | null; deleted_at: string | null };
export type Ctx = { db: SupabaseClient; p: Period; dir: () => Promise<Member[]> };

type Result = { data: unknown; error: { message: string; code?: string } | null };
const PAGE = 1000; // the most rows the database sends at once
const MAX_PAGES = 20;

/** Every row of a read, a page at a time. A failed read throws: it never looks like "there are none". */
async function all<T>(read: (from: number, to: number) => PromiseLike<Result>, what = ""): Promise<{ list: T[]; capped: boolean }> {
  const list: T[] = [];
  for (let i = 0; i < MAX_PAGES; i++) {
    const { data, error } = await read(i * PAGE, (i + 1) * PAGE - 1);
    if (error) throw Object.assign(new Error(`${what}${error.message}`), { code: error.code === "42501" ? "forbidden" : "data" });
    const got = (data ?? []) as T[];
    list.push(...got);
    if (got.length < PAGE) return { list, capped: false };
  }
  return { list, capped: true };
}

/** A read-only database function. `columns` keeps unwanted columns from ever arriving. */
export async function rpc<T>(db: SupabaseClient, fn: string, args: Record<string, unknown> = {}, columns?: string): Promise<T[]> {
  const got = await all<T>((a, b) => {
    const call = db.rpc(fn, args);
    return (columns ? call.select(columns) : call).range(a, b);
  }, `${fn}: `);
  if (got.capped) throw Object.assign(new Error(`${fn}: too many rows`), { code: "data" });
  return got.list;
}

export async function one<T>(query: PromiseLike<Result>): Promise<T[]> {
  const { data, error } = await query;
  if (error) throw Object.assign(new Error(error.message), { code: "data" });
  return (data ?? []) as T[];
}

const chunk = <T>(list: T[], size = 100) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));
const uniq = (ids: (string | null | undefined)[]) => [...new Set(ids.filter((x): x is string => !!x))];
/** Rows whose column is one of these ids, asked for in small batches so the address stays short. */
async function among<T>(ids: string[], read: (part: string[]) => PromiseLike<Result>): Promise<T[]> {
  return (await Promise.all(chunk(ids).map((part) => one<T>(read(part))))).flat();
}

type Profile = { id: string; full_name: string | null; phone: string | null; email: string | null };
export const profiles = async (db: SupabaseClient, ids: (string | null | undefined)[]) =>
  new Map((await among<Profile>(uniq(ids), (part) => db.from("profiles").select("id, full_name, phone, email").in("id", part))).map((p) => [p.id, p]));
const nameIn = (people: Map<string, Profile>, id: string | null) => (id ? people.get(id)?.full_name : null) ?? "–";
const nameOf = (dir: Member[], id: string | null) => dir.find((m) => m.user_id === id)?.full_name ?? "–";

// ---- Tables ------------------------------------------------------------------------------------------------------

export type Filters = { person?: string /* user id, already resolved by code */; status?: string; plan?: string; category?: string; search?: string; sort?: "most" | "least" | "newest" | "oldest"; limit?: number };
export type LookupResult = Table & { facts?: Record<string, string | number> };
export type Lookup = {
  id: string; about: string /* one line the planner reads */; page: string; source: string; filters: (keyof Filters)[];
  statuses?: string[]; usesPeriod: boolean; forward?: boolean /* from/to may lie ahead of today */; ai: boolean; privateColumns?: string[];
  run: (c: Ctx, f: Filters) => Promise<LookupResult>;
};

/** One row, with the raw values it can be filtered and sorted by. */
type Item = { cells: Cell[]; status?: string | null; plan?: string | null; category?: string | null; n?: number; at?: string | null };
type Extra = { facts?: (all: Item[]) => Record<string, string | number>; sum?: (all: Item[]) => number; capped?: boolean; note?: string };

/** Filters, sorts and limits the rows. Totals, facts and the title count everything that matched, before the limit. */
function build(id: string, heading: string | ((all: Item[]) => string), columns: string[], items: Item[], f: Filters, extra: Extra = {}): LookupResult {
  const same = (a: unknown, b: string) => String(a ?? "").toLowerCase() === b.toLowerCase();
  let got = items;
  let missed = "";
  for (const key of ["status", "plan", "category"] as const) {
    const want = f[key]?.trim();
    if (!want) continue;
    got = got.filter((x) => same(x[key], want));
    if (!got.length && !missed) missed = key;
  }
  const needle = f.search?.trim().toLowerCase();
  if (needle) got = got.filter((x) => x.cells.some((c) => String(c ?? "").toLowerCase().includes(needle)));
  if (f.sort === "most" || f.sort === "least") got = [...got].sort((a, b) => ((b.n ?? 0) - (a.n ?? 0)) * (f.sort === "most" ? 1 : -1));
  if (f.sort === "newest" || f.sort === "oldest") got = [...got].sort((a, b) => String(b.at ?? "").localeCompare(String(a.at ?? "")) * (f.sort === "newest" ? 1 : -1));
  const limit = f.limit === undefined || !Number.isFinite(f.limit) ? got.length : Math.min(200, Math.max(1, Math.trunc(f.limit)));
  const out: LookupResult = {
    id, columns, rows: got.slice(0, limit).map((x) => x.cells), total: got.length,
    title: missed ? `Nothing with that ${missed}` : typeof heading === "string" ? heading : heading(got),
  };
  if (needle || f.status || f.plan || f.category) out.filtered = true;
  if (extra.sum) out.sum = extra.sum(got);
  if (extra.facts) out.facts = extra.facts(got);
  if (extra.capped !== undefined) out.capped = extra.capped;
  if (extra.note) out.note = extra.note;
  return out;
}
const none = (id: string, note: string): LookupResult => ({ id, title: note, columns: [], rows: [], total: 0, note });
const summed = (all: Item[]) => all.reduce((s, x) => s + (x.n ?? 0), 0);
/** The row with the biggest figure, as "name, figure", so it can be said without the writer comparing. */
const top = (key: string, all: Item[], name: number, figure: (x: Item) => Cell = (x) => x.n ?? 0): Record<string, string> => {
  const best = all.reduce<Item | null>((b, x) => (!b || (x.n ?? 0) > (b.n ?? 0) ? x : b), null);
  return best && (best.n ?? 0) > 0 ? { [key]: `${best.cells[name]}, ${figure(best)}` } : {};
};
const tally = (all: Item[], key: "status" | "category") => {
  const by: Record<string, number> = {};
  for (const x of all) if (x[key]) by[title(x[key])] = (by[title(x[key])] ?? 0) + 1;
  return by;
};

// ---- Shared reads --------------------------------------------------------------------------------------------------

type Came = { visits: number; days: number; minutes: number; last: string };
type Session = { member_user_id: string; check_in: string; check_out: string | null };
/** Who came between two dates, from the attendance records themselves. Nobody with no visit is in it. */
async function visitsIn({ db, p }: Ctx): Promise<Map<string, Came>> {
  const got = await all<Session>((a, b) =>
    db.from("attendance_sessions").select("member_user_id, check_in, check_out")
      .gte("check_in", startOf(p.from)).lte("check_in", endOf(p.to))
      .order("check_in").order("id").range(a, b));
  if (got.capped) throw Object.assign(new Error("attendance: too many rows"), { code: "data" });
  const by = new Map<string, Came & { seen: Set<string> }>();
  for (const s of got.list) {
    const m = by.get(s.member_user_id) ?? { visits: 0, days: 0, minutes: 0, last: s.check_in, seen: new Set<string>() };
    m.visits++;
    m.minutes += ((s.check_out ? Date.parse(s.check_out) : Date.now()) - Date.parse(s.check_in)) / 60_000;
    m.last = s.check_in;
    m.seen.add(istDate(new Date(s.check_in)));
    m.days = m.seen.size;
    by.set(s.member_user_id, m);
  }
  return by;
}

const planStatus = (s: string | null) => (s ? title(s) : "No plan");
async function memberList({ dir }: Ctx, f: Filters, status?: string): Promise<LookupResult> {
  let list = (await dir()).filter((m) => !m.deleted_at);
  if (status) list = list.filter((m) => m.sub_status === status);
  const label = status ? `${title(status)} members` : "Members";
  // The screen knows the list by one id, whatever the filter.
  return build("members", (a) => `${label} (${a.length})`, ["Name", "Phone", "Email", "Plan", "Status", "Ends"],
    list.sort((a, b) => String(a.full_name).localeCompare(String(b.full_name)))
      .map((m) => ({ cells: [m.full_name ?? "–", m.phone ?? "–", m.email ?? "–", m.sub_plan ?? "–", planStatus(m.sub_status), day(m.sub_end)], status: m.sub_status ?? "NONE", plan: m.sub_plan, at: m.sub_end })), f);
}

type Due = { member_user_id: string; member_name: string | null; member_phone: string | null; invoice_number: string; due_on: string; balance: number; days_overdue: number };

/** A member the owner named: their plan, dues and visits. */
export async function namedMembers(c: Ctx, names: string[]): Promise<Table> {
  const d = (await c.dir()).filter((m) => !m.deleted_at && m.full_name);
  const has = (m: Member) => m.full_name!.toLowerCase().split(/\s+/).filter((part) => names.includes(part)).length;
  // A full name picks that one person, not everyone who shares a part of it.
  const best = Math.max(0, ...d.map(has));
  const hits = best ? d.filter((m) => has(m) === best).slice(0, 5) : [];
  const came = await visitsIn(c);
  const dues = await rpc<Due>(c.db, "staff_dues");
  return build("member", `Member details (${c.p.label})`, ["Name", "Phone", "Email", "Plan", "Status", "Ends", "Visits", "Last visit", "Unpaid"],
    hits.map((m) => {
      const s = came.get(m.user_id);
      const owe = dues.filter((x) => x.member_user_id === m.user_id).reduce((t, x) => t + Number(x.balance), 0);
      return { cells: [m.full_name, m.phone ?? "–", m.email ?? "–", m.sub_plan ?? "–", planStatus(m.sub_status), day(m.sub_end), s?.visits ?? 0, when(s?.last), inr(owe)] };
    }), {});
}

/** Gym-wide figures for the period (used for "analyse …" and when no keyword matched). */
async function overview(c: Ctx): Promise<LookupResult> {
  const { db, p } = c;
  const prevTo = addDays(p.from, -1);
  const prevFrom = addDays(p.from, -p.days);
  const [fin, prev, avg, att, dir] = await Promise.all([
    rpc<Record<string, number>>(db, "owner_finance_summary", { p_from: p.from, p_to: p.to }),
    rpc<Record<string, number>>(db, "owner_finance_summary", { p_from: prevFrom, p_to: prevTo }),
    rpc<{ avg_minutes: number; visits_per_day: number }>(db, "owner_gym_avg_visit", { p_days: p.days }),
    rpc<{ visits: number; members_visited: number }>(db, "owner_attendance_daily", { p_from: p.from, p_to: p.to }),
    c.dir(),
  ]);
  const f = fin[0] ?? {}; const g = prev[0] ?? {};
  const live = dir.filter((m) => !m.deleted_at);
  const visits = att.reduce((s, x) => s + x.visits, 0);
  const prevAtt = await rpc<{ visits: number }>(db, "owner_attendance_daily", { p_from: prevFrom, p_to: prevTo });
  const prevVisits = prevAtt.reduce((s, x) => s + x.visits, 0);
  const spent = (x: Record<string, number>) => inr(Number(x.equipment_expenses ?? 0) + Number(x.other_expenses ?? 0));
  const active = live.filter((m) => m.sub_status === "ACTIVE").length;
  const out = build("overview", `The gym, ${p.label} (compared with the ${p.days} days before)`, ["Figure", "This period", "Before"], [
    ["Money collected", inr(f.collected), inr(g.collected)],
    ["Refunds", inr(f.refunds), inr(g.refunds)],
    ["Expenses", inr(Number(f.equipment_expenses ?? 0) + Number(f.other_expenses ?? 0)), inr(Number(g.equipment_expenses ?? 0) + Number(g.other_expenses ?? 0))],
    ["Net", inr(f.net), inr(g.net)],
    ["Payments", f.payments ?? 0, g.payments ?? 0],
    ["Visits", visits, prevVisits],
    ...(p.to === today() ? [
      ["Visits per day", Math.round(Number(avg[0]?.visits_per_day ?? 0) * 10) / 10, "–"],
      ["Average visit", `${Math.round(Number(avg[0]?.avg_minutes ?? 0))} min`, "–"],
    ] : []),
    ["Members (active plan)", live.filter((m) => m.sub_status === "ACTIVE").length, "–"],
    ["Members (expired)", live.filter((m) => m.sub_status === "EXPIRED").length, "–"],
    ["Members (no plan)", live.filter((m) => !m.sub_status).length, "–"],
  ].map((cells) => ({ cells })), {});
  out.facts = { "Money collected": inr(f.collected), "Net amount": inr(f.net), "Expenses amount": spent(f), Payments: f.payments ?? 0, Visits: visits, "Active members": active };
  return out;
}

type Health = { user_id: string; medical_conditions: string[] | null; medical_other: string | null; allergies: string | null; medication: string | null; previous_surgery: string | null; injury_history: string | null; joint_pain: string | null; exercise_restrictions: string | null; under_medical_supervision: boolean; medical_clearance: boolean };
const HEALTH = "user_id, medical_conditions, medical_other, allergies, medication, previous_surgery, injury_history, joint_pain, exercise_restrictions, under_medical_supervision, medical_clearance";
const conditions = (x: Health) => (x.medical_conditions ?? []).map(title).join(", ") || "–";
const injuries = (x: Health) => [x.injury_history, x.joint_pain].filter(Boolean).join("; ") || "–";

/** The name, and whether they are a member, for one person, removed members and staff included. */
async function person({ db }: Ctx, id: string) {
  const [members, roles, people] = await Promise.all([
    rpc<Member>(db, "staff_member_directory", { p_include_deleted: true }),
    one<{ role: string; status: string; created_at: string }>(db.from("user_roles").select("role, status, created_at").eq("user_id", id)),
    profiles(db, [id]),
  ]);
  const member = members.find((m) => m.user_id === id);
  const profile = people.get(id);
  if (!member && !profile && !roles.length) return null;
  return { member, roles, profile, name: member?.full_name ?? profile?.full_name ?? "–" };
}
type Who = NonNullable<Awaited<ReturnType<typeof person>>>;
const NOBODY = "I found no such person.";
/** A lookup about one person: who they are first, then their records. */
const about = (id: string, read: (c: Ctx, f: Filters, who: Who, userId: string) => Promise<LookupResult>) => async (c: Ctx, f: Filters) => {
  const who = await person(c, f.person!);
  return who ? await read(c, f, who, f.person!) : none(id, NOBODY);
};

type Sub = { id: string; plan_name_snapshot: string; start_date: string; end_date: string; status: string; price_at_purchase: number; discount_amount: number; final_amount: number | null; yoga_classes_left: number };
const subsOf = (db: SupabaseClient, id: string) =>
  one<Sub>(db.from("subscriptions").select("id, plan_name_snapshot, start_date, end_date, status, price_at_purchase, discount_amount, final_amount, yoga_classes_left").eq("member_user_id", id).order("start_date", { ascending: false }));

const middle = (list: number[]) => (list.length ? [...list].sort((a, b) => a - b)[Math.floor((list.length - 1) / 2)] : null);
const minuteOfDay = (ts: string) => { const [h, m] = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(ts)).split(":").map(Number); return h * 60 + m; };

/** The months from the period's first to its last, and how far back from this month that is. */
function months(p: Period, atLeast = 1) {
  const index = (d: string) => Number(d.slice(0, 4)) * 12 + Number(d.slice(5, 7));
  const back = Math.max(atLeast, index(today()) - index(p.from) + 1);
  const until = p.to.slice(0, 7);
  return { back, within: (d: string) => d.slice(0, 7) <= until };
}

// ---- The lookups ---------------------------------------------------------------------------------------------------

const COMPLAINT_OPEN = ["SUBMITTED", "UNDER_REVIEW", "IN_PROGRESS"];
const COMPLAINT_ALL = [...COMPLAINT_OPEN, "RESOLVED", "REJECTED"];
const SUB_STATUS = ["PENDING_PAYMENT", "SCHEDULED", "ACTIVE", "FROZEN", "EXPIRED", "CANCELLED"];
const PAYMENT_STATUS = ["PENDING", "SUCCESS", "FAILED"];
const APPOINTMENT_STATUS = ["SCHEDULED", "COMPLETED", "CANCELLED", "NO_SHOW"];
const LIST: (keyof Filters)[] = ["search", "sort", "limit"];

type Spec = Partial<Pick<Lookup, "filters" | "statuses" | "usesPeriod" | "forward" | "ai" | "privateColumns">>;
const lk = (id: string, page: string, source: string, aboutLine: string, spec: Spec, run: Lookup["run"]): Lookup => {
  const l: Lookup = { id, page, source, about: aboutLine, filters: [], usesPeriod: false, ai: true, ...spec, run };
  // The guard every caller goes through: only listed filters, a known status, a period of at most two years.
  l.run = async (c, f) => {
    const clean: Filters = Object.fromEntries(Object.entries(f).filter(([k, v]) => l.filters.includes(k as keyof Filters) && v !== undefined && v !== ""));
    if (id.startsWith("person") && !clean.person) throw Object.assign(new Error(`${id}: no person`), { code: "person" });
    if (clean.status) {
      clean.status = String(clean.status).toUpperCase();
      if (!l.statuses?.includes(clean.status)) return none(id, "There is no such status on this list.");
    }
    return await run({ ...c, p: clamp(c.p, !!l.forward && ahead(c.p)) }, clean);
  };
  return l;
};

export const LOOKUPS: Lookup[] = [
  lk("overview", "/owner/reports", "money, expenses, visits and member counts", "The gym's totals for a period against the period before: money, expenses, visits, members.", { usesPeriod: true }, overview),

  lk("members", "/owner/members", "the member list", "All members with plan, status and end date. Status NONE means no plan.", { filters: ["status", "plan", ...LIST], statuses: [...SUB_STATUS, "NONE"], privateColumns: ["Phone", "Email"] }, (c, f) => memberList(c, f)),
  lk("members-active", "/owner/members", "the member list", "Members with an active plan.", { filters: ["plan", ...LIST], privateColumns: ["Phone", "Email"] }, (c, f) => memberList(c, f, "ACTIVE")),
  lk("members-expired", "/owner/members", "the member list", "Members whose plan has expired.", { filters: ["plan", ...LIST], privateColumns: ["Phone", "Email"] }, (c, f) => memberList(c, f, "EXPIRED")),
  lk("members-frozen", "/owner/members", "the member list", "Members whose plan is frozen.", { filters: ["plan", ...LIST], privateColumns: ["Phone", "Email"] }, (c, f) => memberList(c, f, "FROZEN")),

  lk("expiring", "/owner/dues", "membership end dates", "Active plans ending between two dates; the next 30 days when no dates are given.", { filters: ["plan", ...LIST], usesPeriod: true, forward: true, privateColumns: ["Phone", "Days left"] /* the screen shows it plus one, so the writer must not quote it */ }, async ({ dir, p }, f) => {
    const t = today();
    const asked = dated(p);
    const from = asked ? p.from : t; const until = asked ? p.to : addDays(t, 30);
    // A stretch wholly gone by holds plans that have since expired.
    const over = until < t;
    const window = !asked ? "in the next 30 days" : from === until ? `on ${day(from)}` : `from ${day(from)} to ${day(until)}`;
    const list = (await dir()).filter((m) => !m.deleted_at && m.sub_end && m.sub_end >= from && m.sub_end <= until && (m.sub_status === "ACTIVE" || (over && m.sub_status === "EXPIRED")))
      .sort((a, b) => String(a.sub_end).localeCompare(String(b.sub_end)));
    return build("expiring", (a) => `Memberships ending ${window} (${a.length})`, ["Name", "Phone", "Plan", "Ends", "Days left"],
      list.map((m) => ({ cells: [m.full_name ?? "–", m.phone ?? "–", m.sub_plan ?? "–", day(m.sub_end), span(t, String(m.sub_end)) - 1], plan: m.sub_plan, n: span(t, String(m.sub_end)) - 1, at: m.sub_end })), f,
      asked ? { facts: () => ({ Window: window }) } : {});
  }),

  lk("payments", "/owner/payments", "recorded payments", "Payments in a period. Category is the method: CASH, UPI, CARD, BANK_TRANSFER, ONLINE_GATEWAY, OTHER.", { filters: ["person", "status", "category", ...LIST], statuses: PAYMENT_STATUS, usesPeriod: true }, async ({ db, p, dir }, f) => {
    const got = await all<{ member_user_id: string; amount: number; payment_method: string; status: string; paid_at: string | null; created_at: string }>((a, b) => {
      let q = db.from("payments").select("member_user_id, amount, payment_method, status, paid_at, created_at").gte("created_at", startOf(p.from)).lte("created_at", endOf(p.to));
      if (f.person) q = q.eq("member_user_id", f.person);
      return q.order("created_at", { ascending: false }).order("id").range(a, b);
    });
    const d = await dir();
    const items = got.list.map((x) => ({ cells: [when(x.paid_at ?? x.created_at), nameOf(d, x.member_user_id), inr(x.amount), title(x.payment_method), title(x.status)], status: x.status, category: x.payment_method, n: Number(x.amount), at: x.paid_at ?? x.created_at }));
    const paid = (a: Item[]) => a.filter((x) => x.status === "SUCCESS");
    return build("payments", (a) => `Payments, ${p.label}: ${inr(summed(paid(a)))} from ${paid(a).length} paid`, ["Date", "Member", "Amount", "Method", "Status"], items, f,
      { sum: (a) => summed(paid(a)), capped: got.capped, facts: (a) => ({ Collected: inr(summed(paid(a))), "Paid payments": paid(a).length, "All entries": a.length }) });
  }),

  lk("dues", "/owner/dues", "unpaid bills", "Unpaid bills: who owes, how much, how late.", { filters: ["person", ...LIST], privateColumns: ["Phone"] }, async ({ db }, f) => {
    const list = (await rpc<Due>(db, "staff_dues")).filter((x) => !f.person || x.member_user_id === f.person);
    const items = list.map((x) => ({ cells: [x.member_name ?? "–", x.member_phone ?? "–", x.invoice_number, day(x.due_on), inr(x.balance), x.days_overdue ?? 0], n: Number(x.balance), at: x.due_on }));
    return build("dues", (a) => `Unpaid bills: ${inr(summed(a))} across ${a.length}`, ["Member", "Phone", "Invoice", "Due", "Balance", "Days overdue"], items, f,
      { sum: summed, facts: (a) => ({ Unpaid: inr(summed(a)), Bills: a.length, "Members who owe": new Set(a.map((x) => `${x.cells[0]}|${x.cells[1]}`)).size, ...top("Largest unpaid balance", a, 0, (x) => x.cells[4]), Overdue: a.filter((x) => Number(x.cells[5]) > 0).length }) });
  }),

  lk("visits", "/owner/attendance", "attendance records", "Visits per member in a period: count, days, average stay, last visit.", { filters: ["person", ...LIST], usesPeriod: true }, async (c, f) => {
    const [came, d] = await Promise.all([visitsIn(c), c.dir()]);
    // The directory holds members only, so staff who tapped the reader are left out.
    const list = d.flatMap((m) => { const v = came.get(m.user_id); return v && (!f.person || m.user_id === f.person) ? [{ name: m.full_name ?? "–", ...v }] : []; });
    return build("visits", `Visits by member, ${c.p.label}`, ["Member", "Visits", "Days", "Avg minutes", "Last visit"],
      list.sort((a, b) => b.visits - a.visits).map((x) => ({ cells: [x.name, x.visits, x.days, Math.round(x.minutes / x.visits), when(x.last)], n: x.visits, at: x.last })), f,
      { facts: (a) => ({ "Members who came": a.length, Visits: summed(a), ...top("Most visits", a, 0) }) });
  }),

  lk("inactive", "/owner/messages", "attendance records and active plans", "Active members with no visit in a period.", { filters: ["plan", ...LIST], usesPeriod: true, privateColumns: ["Phone"] }, async (c, f) => {
    const { p, dir } = c;
    const seen = await visitsIn(c);
    const list = (await dir()).filter((m) => !m.deleted_at && m.sub_status === "ACTIVE" && !seen.has(m.user_id));
    return build("inactive", (a) => `Active members with no visit, ${p.label} (${a.length})`, ["Name", "Phone", "Plan ends"],
      list.map((m) => ({ cells: [m.full_name ?? "–", m.phone ?? "–", day(m.sub_end)], plan: m.sub_plan, at: m.sub_end })), f);
  }),

  // Arrivals, the same count as the graph on Overview and Attendance.
  lk("hours", "/owner/attendance", "arrivals by hour", "Which hours members arrive and leave, busiest first.", { usesPeriod: true }, async ({ db, p }, f) => {
    const parts = await Promise.all(pieces(p.from, p.to, 366).map(([a, b]) => rpc<{ hour: number; came: number; went: number }>(db, "member_arrivals", { p_from: a, p_to: b })));
    const h = (n: number) => `${n % 12 || 12} ${n < 12 ? "am" : "pm"}`;
    const by = new Map<number, { came: number; went: number }>();
    for (const x of parts.flat()) { const t = by.get(x.hour) ?? { came: 0, went: 0 }; by.set(x.hour, { came: t.came + x.came, went: t.went + x.went }); }
    return build("hours", `Members arriving and leaving by hour, ${p.label}`, ["Hour", "Came", "Went"],
      [...by].sort((a, b) => b[1].came - a[1].came || a[0] - b[0]).map(([hour, n]) => ({ cells: [h(hour), n.came, n.went], n: n.came })), f, { facts: (a) => ({ Arrivals: summed(a), ...top("Busiest hour, most arrivals", a, 0) }) });
  }),

  lk("trainers", "/owner/trainers", "trainer clients and fees", "Each trainer's clients, visits, fees and the gym's cut. Only counts up to today.", { filters: [...LIST], usesPeriod: true }, async ({ db, p }, f) => {
    if (p.to !== today()) return none("trainers", UP_TO_TODAY);
    const list = await rpc<{ display_name: string; active_clients: number; clients_lapsed: number; client_visits: number; membership_revenue: number; pt_fee_monthly: number; owner_cut: number }>(db, "owner_trainer_stats", { p_days: p.days });
    return build("trainers", `Trainers, ${p.label}`, ["Trainer", "Active clients", "Lapsed", "Client visits", "Memberships", "PT fees / month", "Your cut"],
      list.map((x) => ({ cells: [x.display_name ?? "–", x.active_clients, x.clients_lapsed, x.client_visits, inr(x.membership_revenue), inr(x.pt_fee_monthly), inr(x.owner_cut)], n: x.active_clients })), f,
      { facts: (a) => ({ Trainers: a.length, "Active clients": summed(a) }) });
  }),

  lk("staff", "/owner/team", "this month's staff pay", "Staff salary, late and absent days, cuts and pay due this month.", { filters: [...LIST] }, async ({ db }, f) => {
    const list = await rpc<{ user_id: string; monthly_salary: number; late_days: number; absent_days: number; total_cut: number; net_pay: number }>(db, "owner_staff_payroll", { p_month: `${today().slice(0, 8)}01` });
    const people = await profiles(db, list.map((x) => x.user_id));
    return build("staff", "Staff pay this month", ["Staff", "Salary", "Late days", "Absent days", "Cut", "To pay"],
      list.map((x) => ({ cells: [nameIn(people, x.user_id), inr(x.monthly_salary), x.late_days, x.absent_days, inr(x.total_cut), inr(x.net_pay)], n: Number(x.net_pay) })), f,
      { sum: summed, facts: (a) => ({ "To pay": inr(summed(a)), Staff: a.length }) });
  }),

  lk("complaints", "/owner/complaints", "open complaints", "Complaints still open.", { filters: ["status", "category", ...LIST], statuses: COMPLAINT_OPEN }, async ({ db, dir }, f) => {
    const got = await all<{ title: string; status: string; priority: string; category: string; created_by: string; created_at: string }>((a, b) =>
      db.from("complaints").select("title, status, priority, category, created_by, created_at").in("status", COMPLAINT_OPEN).order("created_at", { ascending: false }).order("id").range(a, b));
    const d = await dir();
    return build("complaints", (a) => `Open complaints (${a.length})`, ["Raised", "By", "Title", "Priority", "Status"],
      got.list.map((x) => ({ cells: [day(x.created_at), nameOf(d, x.created_by), x.title, title(x.priority), title(x.status)], status: x.status, category: x.category, at: x.created_at })), f, { capped: got.capped || undefined });
  }),

  lk("equipment", "/owner/equipment", "open equipment problems", "Machines with a problem still open.", { filters: ["status", ...LIST], statuses: ["OPEN", "IN_PROGRESS"] }, async ({ db }, f) => {
    const got = await all<{ title: string; priority: string; status: string; created_at: string; equipment: { name: string } | null }>((a, b) =>
      db.from("equipment_issues").select("title, priority, status, created_at, equipment(name)").in("status", ["OPEN", "IN_PROGRESS"]).order("created_at", { ascending: false }).order("id").range(a, b));
    return build("equipment", (a) => `Open equipment issues (${a.length})`, ["Machine", "Issue", "Priority", "Status", "Reported"],
      got.list.map((x) => ({ cells: [x.equipment?.name ?? "–", x.title, title(x.priority), title(x.status), day(x.created_at)], status: x.status, at: x.created_at })), f, { capped: got.capped || undefined });
  }),

  lk("expenses", "/owner/expenses", "recorded expenses", "Money spent in a period. Category is the expense category.", { filters: ["category", ...LIST], usesPeriod: true }, async ({ db, p }, f) => {
    const list = await rpc<{ category: string; amount: number; incurred_on: string; note: string | null; equipment_name: string | null }>(db, "owner_expense_list", { p_from: p.from, p_to: p.to });
    return build("expenses", (a) => `Expenses, ${p.label}: ${inr(summed(a))}`, ["Date", "Category", "Amount", "Note"],
      list.map((x) => ({ cells: [day(x.incurred_on), x.equipment_name ? `${x.category} (${x.equipment_name})` : x.category, inr(x.amount), x.note ?? "–"], category: x.category, n: Number(x.amount), at: x.incurred_on })), f,
      { sum: summed, facts: (a) => ({ Spent: inr(summed(a)), Entries: a.length, ...top("Largest expense amount", a, 1, (x) => x.cells[2]) }) });
  }),

  lk("registrations", "/owner/registrations", "registration forms", "Sign-up forms sent in during a period. Category is MEMBER or TRAINER.", { filters: ["status", "category", ...LIST], statuses: ["PENDING_REVIEW", "APPROVED", "REJECTED"], usesPeriod: true, privateColumns: ["Phone", "Email"] }, async ({ db, p }, f) => {
    const got = await all<{ full_name: string; phone: string | null; email: string | null; registration_type: string; status: string; submitted_at: string }>((a, b) =>
      db.from("registration_requests").select("full_name, phone, email, registration_type, status, submitted_at")
        .gte("submitted_at", startOf(p.from)).lte("submitted_at", endOf(p.to)).order("submitted_at", { ascending: false }).order("id").range(a, b));
    return build("registrations", (a) => `Registrations, ${p.label} (${a.length})`, ["Submitted", "Name", "Phone", "Email", "Type", "Status"],
      got.list.map((x) => ({ cells: [day(x.submitted_at), x.full_name, x.phone ?? "–", x.email ?? "–", title(x.registration_type), title(x.status)], status: x.status, category: x.registration_type, at: x.submitted_at })), f,
      { capped: got.capped || undefined, facts: (a) => tally(a, "status") });
  }),

  lk("birthdays", "/owner/members", "members' dates of birth", "Members with a birthday this month.", { filters: ["search", "limit"], privateColumns: ["Phone"] }, async ({ dir }, f) => {
    const m = today().slice(5, 7);
    const list = (await dir()).filter((x) => !x.deleted_at && x.date_of_birth?.slice(5, 7) === m).sort((a, b) => String(a.date_of_birth).slice(8).localeCompare(String(b.date_of_birth).slice(8)));
    return build("birthdays", (a) => `Birthdays this month (${a.length})`, ["Name", "Phone", "Birthday"],
      list.map((x) => ({ cells: [x.full_name ?? "–", x.phone ?? "–", dayMonth(x.date_of_birth)] })), f);
  }),

  lk("health", "/owner/members", "members' health forms", "Members with medical conditions, allergies, medication, injuries, surgery or exercise limits.", { filters: ["person", "search", "limit"], ai: false }, async ({ db, dir }, f) => {
    const got = await all<Health>((a, b) => {
      let q = db.from("member_health_profiles").select(HEALTH);
      if (f.person) q = q.eq("user_id", f.person);
      return q.order("user_id").range(a, b);
    });
    const d = await dir();
    // Removed members are only shown when asked for by name.
    const gone = new Set(f.person ? [] : d.filter((m) => m.deleted_at).map((m) => m.user_id));
    const flagged = got.list.filter((x) => !gone.has(x.user_id) && (x.medical_conditions?.length || x.medical_other || x.allergies || x.medication || x.previous_surgery
      || x.injury_history || x.joint_pain || x.exercise_restrictions || x.under_medical_supervision));
    return build("health", (a) => `Members with health notes (${a.length})`, ["Member", "Conditions", "Allergies", "Other", "Medication", "Surgery", "Injuries / pain", "Restrictions"],
      flagged.map((x) => ({ cells: [nameOf(d, x.user_id), conditions(x), dash(x.allergies), dash(x.medical_other), dash(x.medication), dash(x.previous_surgery), injuries(x), dash(x.exercise_restrictions)] })), f, { capped: got.capped || undefined });
  }),

  // ---- One person
  lk("person", "/owner/members", "the member list, attendance and unpaid bills", "One person's summary: plan, visits, unpaid, joined, birthday, trainer, groups.", { filters: ["person"], usesPeriod: true, privateColumns: ["Phone", "Email"] }, about("person", async (c, f, who, id) => {
    const { db } = c;
    const [came, dues, last, clients, inGroups] = await Promise.all([
      visitsIn(c),
      rpc<Due>(db, "staff_dues"),
      one<{ check_in: string }>(db.from("attendance_sessions").select("check_in").eq("member_user_id", id).order("check_in", { ascending: false }).limit(1)),
      one<{ trainer_user_id: string }>(db.from("trainer_clients").select("trainer_user_id").eq("member_user_id", id).eq("status", "ACTIVE")),
      one<{ group_id: string }>(db.from("member_group_members").select("group_id").eq("member_user_id", id)),
    ]);
    const [trainers, groups] = await Promise.all([
      profiles(db, clients.map((x) => x.trainer_user_id)),
      among<{ name: string }>(uniq(inGroups.map((x) => x.group_id)), (part) => db.from("member_groups").select("name").in("id", part)),
    ]);
    const m = who.member;
    const visits = came.get(id)?.visits ?? 0;
    const owe = dues.filter((x) => x.member_user_id === id).reduce((t, x) => t + Number(x.balance), 0);
    const joined = who.roles.find((r) => r.role === "MEMBER")?.created_at ?? who.roles[0]?.created_at;
    const trainer = clients.map((x) => nameIn(trainers, x.trainer_user_id)).join(", ") || "–";
    const status = m ? planStatus(m.sub_status) : who.roles.map((r) => title(r.role)).join(", ") || "–";
    return build("member", `${who.name}${m?.deleted_at ? " (removed)" : ""}, ${c.p.label}`,
      ["Name", "Phone", "Email", "Plan", "Status", "Ends", "Visits", "Last visit", "Unpaid", "Joined", "Birthday", "Trainer", "Groups"],
      [{ cells: [who.name, m?.phone ?? who.profile?.phone ?? "–", m?.email ?? who.profile?.email ?? "–", m?.sub_plan ?? "–", status, day(m?.sub_end), visits, when(last[0]?.check_in), inr(owe), day(joined), dayMonth(m?.date_of_birth), trainer, groups.map((g) => g.name).join(", ") || "–"] }], f,
      { facts: () => ({ Name: who.name, Status: status, Visits: visits, Unpaid: inr(owe), ...(m?.deleted_at ? { Removed: day(m.deleted_at) } : {}) }) });
  })),

  lk("person-plans", "/owner/members", "their memberships", "One person's plan history.", { filters: ["person", "status", "plan", "sort", "limit"], statuses: SUB_STATUS }, about("person-plans", async ({ db }, f, who, id) => {
    const subs = await subsOf(db, id);
    return build("person-plans", (a) => `Plans of ${who.name} (${a.length})`, ["Plan", "Started", "Ends", "Status", "Price", "Discount"],
      subs.map((s) => ({ cells: [s.plan_name_snapshot, day(s.start_date), day(s.end_date), title(s.status), inr(s.final_amount ?? s.price_at_purchase), inr(s.discount_amount)], status: s.status, plan: s.plan_name_snapshot, n: Number(s.final_amount ?? s.price_at_purchase), at: s.start_date })), f,
      { facts: (a) => ({ Plans: a.length }) });
  })),

  lk("person-payments", "/owner/payments", "their payments", "All payments one person has made.", { filters: ["person", "status", "sort", "limit"], statuses: PAYMENT_STATUS }, about("person-payments", async ({ db }, f, who, id) => {
    const got = await all<{ amount: number; payment_method: string; status: string; paid_at: string | null; created_at: string }>((a, b) =>
      db.from("payments").select("amount, payment_method, status, paid_at, created_at").eq("member_user_id", id).order("created_at", { ascending: false }).order("id").range(a, b));
    const paid = (a: Item[]) => summed(a.filter((x) => x.status === "SUCCESS"));
    return build("person-payments", (a) => `Payments by ${who.name}: ${inr(paid(a))}`, ["Date", "Amount", "Method", "Status"],
      got.list.map((x) => ({ cells: [when(x.paid_at ?? x.created_at), inr(x.amount), title(x.payment_method), title(x.status)], status: x.status, n: Number(x.amount), at: x.paid_at ?? x.created_at })), f,
      { sum: paid, capped: got.capped || undefined, facts: (a) => ({ Paid: inr(paid(a)), Entries: a.length }) });
  })),

  lk("person-bills", "/owner/bills", "their bills", "One person's bills, paid and unpaid.", { filters: ["person", "status", "sort", "limit"], statuses: ["DUE", "PAID", "VOID"] }, about("person-bills", async ({ db }, f, who, id) => {
    const got = await all<{ invoice_number: string; issued_on: string; due_on: string; total: number; amount_paid: number; status: string }>((a, b) =>
      db.from("invoices").select("invoice_number, issued_on, due_on, total, amount_paid, status").eq("member_user_id", id).order("issued_on", { ascending: false }).order("id").range(a, b));
    const owed = (a: Item[]) => summed(a.filter((x) => x.status === "DUE"));
    return build("person-bills", (a) => `Bills of ${who.name} (${a.length})`, ["Invoice", "Issued", "Due", "Total", "Paid", "Balance", "Status"],
      got.list.map((x) => { const left = x.status === "DUE" ? Number(x.total) - Number(x.amount_paid) : 0; return { cells: [x.invoice_number, day(x.issued_on), day(x.due_on), inr(x.total), inr(x.amount_paid), inr(left), title(x.status)], status: x.status, n: left, at: x.issued_on }; }), f,
      { sum: owed, capped: got.capped || undefined, facts: (a) => ({ Bills: a.length, Unpaid: inr(owed(a)) }) });
  })),

  lk("person-visits", "/owner/attendance", "their attendance records", "One person's visits in a period and their usual times.", { filters: ["person", "sort", "limit"], usesPeriod: true }, about("person-visits", async ({ db, p }, f, who, id) => {
    const got = await all<{ check_in: string; check_out: string | null; status: string }>((a, b) =>
      db.from("attendance_sessions").select("check_in, check_out, status").eq("member_user_id", id).gte("check_in", startOf(p.from)).lte("check_in", endOf(p.to)).order("check_in", { ascending: false }).order("id").range(a, b));
    // A visit closed by hand or by the night sweep has no real leaving time.
    const stay = (s: { check_in: string; check_out: string | null; status: string }) => (s.status === "COMPLETED" && s.check_out ? Math.round((Date.parse(s.check_out) - Date.parse(s.check_in)) / 60_000) : null);
    const stays = got.list.map(stay).filter((x): x is number => x !== null);
    return build("person-visits", (a) => `Visits of ${who.name}, ${p.label} (${a.length})`, ["Came", "Left", "Minutes"],
      got.list.map((s) => ({ cells: [when(s.check_in), s.status === "ACTIVE" ? "Inside now" : s.status === "COMPLETED" ? when(s.check_out) : "Not recorded", stay(s) ?? "–"], n: stay(s) ?? 0, at: s.check_in })), f,
      { capped: got.capped || undefined, facts: (a) => ({
        Visits: a.length, Days: new Set(a.map((x) => istDate(new Date(String(x.at))))).size,
        "Usual arrival": clock(middle(a.map((x) => minuteOfDay(String(x.at))))),
        "Usual stay": stays.length ? `${middle(stays)} min` : "–",
      }) });
  })),

  lk("person-complaints", "/owner/complaints", "their complaints", "Complaints one person has raised.", { filters: ["person", "status", "category", "sort", "limit"], statuses: COMPLAINT_ALL }, about("person-complaints", async ({ db }, f, who, id) => {
    const list = await one<{ title: string; category: string; priority: string; status: string; created_at: string; action_taken: string | null }>(
      db.from("complaints").select("title, category, priority, status, created_at, action_taken").eq("created_by", id).order("created_at", { ascending: false }));
    return build("person-complaints", (a) => `Complaints from ${who.name} (${a.length})`, ["Raised", "Title", "Category", "Priority", "Status", "Action taken"],
      list.map((x) => ({ cells: [day(x.created_at), x.title, title(x.category), title(x.priority), title(x.status), x.action_taken ?? "–"], status: x.status, category: x.category, at: x.created_at })), f,
      { facts: (a) => ({ Complaints: a.length, ...tally(a, "status") }) });
  })),

  lk("person-appointments", "/owner/trainers", "their training sessions", "One person's training appointments, as member or trainer. All of them when no dates are given.", { filters: ["person", "status", "sort", "limit"], statuses: APPOINTMENT_STATUS, usesPeriod: true, forward: true }, about("person-appointments", async ({ db, p }, f, who, id) => {
    type A = { starts_at: string; ends_at: string; status: string; member_user_id: string; trainer_user_id: string };
    const read = (column: string) => one<A>(db.from("training_appointments").select("starts_at, ends_at, status, member_user_id, trainer_user_id").eq(column, id).order("starts_at", { ascending: false }).limit(PAGE));
    // The usual stretch back from today means no dates were asked for.
    const kept = p.asked ?? (p.to !== today() || p.from === today());
    const list = (await Promise.all([read("member_user_id"), read("trainer_user_id")])).flat()
      .filter((x) => !kept || (istDate(new Date(x.starts_at)) >= p.from && istDate(new Date(x.starts_at)) <= p.to))
      .sort((a, b) => b.starts_at.localeCompare(a.starts_at));
    const people = await profiles(db, list.flatMap((x) => [x.member_user_id, x.trainer_user_id]));
    return build("person-appointments", (a) => `Appointments of ${who.name} (${a.length})`, ["Starts", "Ends", "Member", "Trainer", "Status"],
      list.map((x) => ({ cells: [when(x.starts_at), when(x.ends_at), nameIn(people, x.member_user_id), nameIn(people, x.trainer_user_id), title(x.status)], status: x.status, at: x.starts_at })), f,
      { facts: (a) => ({ Appointments: a.length, ...tally(a, "status") }) });
  })),

  lk("person-freezes", "/owner/members", "their plan freezes", "When one person's plan was frozen, and why.", { filters: ["person", "sort", "limit"] }, about("person-freezes", async ({ db }, f, who, id) => {
    const subs = await subsOf(db, id);
    const list = await among<{ subscription_id: string; frozen_on: string; scheduled_resume_on: string; resumed_on: string | null; days_frozen: number | null; reason: string | null }>(
      subs.map((s) => s.id), (part) => db.from("subscription_freezes").select("subscription_id, frozen_on, scheduled_resume_on, resumed_on, days_frozen, reason").in("subscription_id", part));
    return build("person-freezes", (a) => `Freezes of ${who.name} (${a.length})`, ["Plan", "Frozen on", "Due back", "Resumed", "Days", "Reason"],
      list.sort((a, b) => b.frozen_on.localeCompare(a.frozen_on)).map((x) => ({ cells: [subs.find((s) => s.id === x.subscription_id)?.plan_name_snapshot ?? "–", day(x.frozen_on), day(x.scheduled_resume_on), day(x.resumed_on), x.days_frozen ?? "–", x.reason ?? "–"], n: x.days_frozen ?? 0, at: x.frozen_on })), f,
      { facts: (a) => ({ Freezes: a.length, "Days frozen": summed(a) }) });
  })),

  lk("person-yoga", "/owner/members", "their yoga class record", "One person's yoga classes left and how the count changed.", { filters: ["person", "sort", "limit"] }, about("person-yoga", async ({ db }, f, who, id) => {
    const [subs, events] = await Promise.all([
      subsOf(db, id),
      one<{ delta: number; reason: string; note: string | null; created_at: string }>(db.from("yoga_class_events").select("delta, reason, note, created_at").eq("member_user_id", id).order("created_at", { ascending: false }).limit(PAGE)),
    ]);
    const left = subs.filter((s) => s.status === "ACTIVE" || s.status === "FROZEN").reduce((t, s) => t + Number(s.yoga_classes_left ?? 0), 0);
    return build("person-yoga", `Yoga classes of ${who.name}: ${left} left`, ["Date", "Change", "Why", "Note"],
      events.map((x) => ({ cells: [when(x.created_at), x.delta, title(x.reason), x.note ?? "–"], n: x.delta, at: x.created_at })), f,
      { facts: () => ({ "Classes left": left }) });
  })),

  lk("person-health", "/owner/members", "their health form", "One person's medical conditions, medication, injuries and limits.", { filters: ["person"], ai: false }, about("person-health", async ({ db }, f, who, id) => {
    const list = await one<Health>(db.from("member_health_profiles").select(HEALTH).eq("user_id", id));
    return build("person-health", `Health notes of ${who.name}`, ["Member", "Conditions", "Other", "Allergies", "Medication", "Surgery", "Injuries / pain", "Restrictions", "Under a doctor", "Cleared to train"],
      list.map((x) => ({ cells: [who.name, conditions(x), dash(x.medical_other), dash(x.allergies), dash(x.medication), dash(x.previous_surgery), injuries(x), dash(x.exercise_restrictions), x.under_medical_supervision ? "Yes" : "No", x.medical_clearance ? "Yes" : "No"] })), f);
  })),

  // ---- Money
  lk("money-monthly", "/owner/payments", "monthly money figures and targets", "Collected, refunds, expenses, net and target for each month.", { filters: ["sort", "limit"], usesPeriod: true }, async ({ db, p }, f) => {
    const m = months(p, 12);
    const list = (await rpc<{ month: string; collected: number; refunds: number; expenses: number; net: number; target: number | null }>(db, "owner_finance_monthly", { p_months: Math.min(m.back, 24) })).filter((x) => m.within(x.month));
    return build("money-monthly", "Money by month", ["Month", "Collected", "Refunds", "Expenses", "Net", "Target"],
      list.reverse().map((x) => ({ cells: [monthName(x.month), inr(x.collected), inr(x.refunds), inr(x.expenses), inr(x.net), x.target == null ? "–" : inr(x.target)], n: Number(x.collected), at: x.month })), f,
      { sum: summed, facts: (a) => ({ Months: a.length, Collected: inr(summed(a)) }) });
  }),

  lk("payment-methods", "/owner/payments", "recorded payments by method", "Money collected and refunded by payment method in a period.", { filters: ["category", "sort"], usesPeriod: true }, async ({ db, p }, f) => {
    const list = await rpc<{ payment_method: string; payments: number; collected: number; refunded: number; net: number }>(db, "staff_financial_summary", { p_from: p.from, p_to: p.to });
    return build("payment-methods", `Money by payment method, ${p.label}`, ["Method", "Payments", "Collected", "Refunded", "Net"],
      list.map((x) => ({ cells: [title(x.payment_method), x.payments, inr(x.collected), inr(x.refunded), inr(x.net)], category: x.payment_method, n: Number(x.collected) })), f,
      { sum: summed, facts: (a) => ({ Collected: inr(summed(a)) }) });
  }),

  lk("refunds", "/owner/payments", "recorded refunds", "Refunds raised in a period.", { filters: ["person", "sort", "limit"], usesPeriod: true }, async ({ db, p, dir }, f) => {
    const [summary, got] = await Promise.all([
      rpc<{ refunds: number }>(db, "owner_finance_summary", { p_from: p.from, p_to: p.to }),
      all<{ payment_id: string; amount: number; status: string; reason: string | null; created_at: string }>((a, b) =>
        db.from("payment_refunds").select("payment_id, amount, status, reason, created_at").gte("created_at", startOf(p.from)).lte("created_at", endOf(p.to)).order("created_at", { ascending: false }).order("id").range(a, b)),
    ]);
    const paid = await among<{ id: string; member_user_id: string }>(uniq(got.list.map((x) => x.payment_id)), (part) => db.from("payments").select("id, member_user_id").in("id", part));
    const payer = new Map(paid.map((x) => [x.id, x.member_user_id]));
    const d = await dir();
    const total = Number(summary[0]?.refunds ?? 0);
    const items = got.list.filter((x) => !f.person || payer.get(x.payment_id) === f.person)
      .map((x) => ({ cells: [day(x.created_at), nameOf(d, payer.get(x.payment_id) ?? null), inr(x.amount), x.reason ?? "–", title(x.status)], status: x.status, n: Number(x.amount), at: x.created_at }));
    // The total comes from the database's own count; rows that cannot be seen must not read as "none".
    const hidden = !got.list.length && total > 0 ? `${inr(total)} was refunded ${p.label}, but I could not see the single refunds.` : undefined;
    return build("refunds", `Refunds, ${p.label}`, ["Date", "Member", "Amount", "Reason", "Status"], items, f,
      { sum: summed, note: hidden, capped: got.capped || undefined, facts: (a) => ({ Listed: a.length, ...(f.person ? {} : { "Verified refunds in the period": inr(total) }) }) });
  }),

  lk("plans", "/owner/plans", "the plan and service price lists", "Membership, PT and service plans with prices. Status ACTIVE or INACTIVE. Category MEMBERSHIP, PERSONAL_TRAINING or SERVICE.", { filters: ["status", "category", ...LIST], statuses: ["ACTIVE", "INACTIVE"] }, async ({ db }, f) => {
    type P = { name: string; kind: string; duration_days: number | null; price: number; is_active: boolean; free_yoga_classes?: number };
    const [memberships, services] = await Promise.all([
      one<P>(db.from("membership_plans").select("name, kind, duration_days, price, is_active, free_yoga_classes").order("price")),
      one<P>(db.from("service_plans").select("name, kind, duration_days, price, is_active").order("price")),
    ]);
    const item = (x: P, category: string, type: string): Item => ({ cells: [x.name, type, x.duration_days ?? "–", inr(x.price), x.free_yoga_classes ?? "–", x.is_active ? "On sale" : "Off"], status: x.is_active ? "ACTIVE" : "INACTIVE", category, n: Number(x.price) });
    return build("plans", (a) => `Plans and prices (${a.length})`, ["Name", "Type", "Days", "Price", "Free yoga classes", "Status"],
      [...memberships.map((x) => item(x, "MEMBERSHIP", `Membership (${title(x.kind)})`)), ...services.map((x) => item(x, x.kind, title(x.kind)))], f);
  }),

  // ---- Members over time
  lk("membership-movement", "/owner/reports", "membership records by month", "New members, renewals, ended and lost plans by month.", { usesPeriod: true }, async ({ db, p }, f) => {
    const m = months(p);
    const list = (await rpc<{ bucket: string; new_members: number; renewals: number; ended: number; churned: number; churn_rate: number | null }>(db, "owner_membership_movement", { p_grain: "month", p_periods: m.back })).filter((x) => m.within(x.bucket));
    const total = (k: "new_members" | "renewals" | "ended" | "churned") => list.reduce((s, x) => s + Number(x[k]), 0);
    return build("membership-movement", "New, renewed and ended memberships by month", ["Month", "New", "Renewals", "Ended", "Did not return", "Churn %"],
      list.reverse().map((x) => ({ cells: [monthName(x.bucket), x.new_members, x.renewals, x.ended, x.churned, x.churn_rate ?? "–"] })), f,
      { facts: () => ({ "New members": total("new_members"), Renewals: total("renewals"), Ended: total("ended"), "Did not return": total("churned") }) });
  }),

  lk("retention", "/owner/reports", "membership records by month", "Share of members kept from the start to the end of each month.", { usesPeriod: true }, async ({ db, p }, f) => {
    const m = months(p, 6);
    const list = (await rpc<{ month: string; active_start: number; active_end: number; retained: number; retention_rate: number | null }>(db, "owner_retention", { p_months: m.back })).filter((x) => m.within(x.month));
    return build("retention", "Members kept by month", ["Month", "At the start", "At the end", "Kept", "Kept %"],
      list.reverse().map((x) => ({ cells: [monthName(x.month), x.active_start, x.active_end, x.retained, x.retention_rate ?? "–"] })), f);
  }),

  lk("admissions", "/owner/registrations", "registrations and first memberships by month", "Registrations, approvals and first memberships by month.", { usesPeriod: true }, async ({ db, p }, f) => {
    const m = months(p);
    const list = (await rpc<{ bucket: string; registrations: number; approved: number; first_memberships: number }>(db, "owner_admissions", { p_grain: "month", p_periods: m.back })).filter((x) => m.within(x.bucket));
    const total = (k: "registrations" | "approved" | "first_memberships") => list.reduce((s, x) => s + Number(x[k]), 0);
    return build("admissions", "Admissions by month", ["Month", "Registrations", "Approved", "First memberships"],
      list.reverse().map((x) => ({ cells: [monthName(x.bucket), x.registrations, x.approved, x.first_memberships] })), f,
      { facts: () => ({ Registrations: total("registrations"), Approved: total("approved"), "First memberships": total("first_memberships") }) });
  }),

  lk("groups", "/owner/groups", "member groups", "Member groups and how many are in each.", { filters: [...LIST] }, async ({ db, dir }, f) => {
    const [groups, links, members] = await Promise.all([
      one<{ id: string; name: string }>(db.from("member_groups").select("id, name").order("name")),
      all<{ group_id: string; member_user_id: string }>((a, b) => db.from("member_group_members").select("group_id, member_user_id").order("group_id").order("member_user_id").range(a, b)),
      dir(),
    ]);
    const live = new Set(members.filter((m) => !m.deleted_at).map((m) => m.user_id));
    return build("groups", (a) => `Member groups (${a.length})`, ["Name", "Members"],
      groups.map((g) => { const n = links.list.filter((l) => l.group_id === g.id && live.has(l.member_user_id)).length; return { cells: [g.name, n], n }; }), f, { capped: links.capped || undefined });
  }),

  lk("usual-times", "/owner/attendance", "attendance records", "When each member usually arrives, leaves and how long they stay.", { filters: ["person", ...LIST], usesPeriod: true }, async ({ db, p }, f) => {
    const year = span(p.from, p.to) > 366;
    const list = (await rpc<{ member_user_id: string; full_name: string | null; visits: number; usual_in: number | null; usual_out: number | null; usual_stay: number | null }>(db, "member_timings", { p_from: year ? addDays(p.to, -365) : p.from, p_to: p.to }, "member_user_id, full_name, visits, usual_in, usual_out, usual_stay"))
      .filter((x) => !f.person || x.member_user_id === f.person);
    return build("usual-times", `Usual times, ${year ? "the last 12 months" : p.label}`, ["Member", "Visits", "Usually comes", "Usually leaves", "Usual minutes"],
      list.map((x) => ({ cells: [x.full_name ?? "–", x.visits, clock(x.usual_in), clock(x.usual_out), x.usual_stay ?? "–"], n: x.visits })), f);
  }),

  // ---- Gym floor
  lk("inside-now", "/owner/attendance", "open attendance records", "Who is in the gym right now, and the capacity.", { filters: ["search"] }, async ({ db }, f) => {
    const [open, settings, state] = await Promise.all([
      one<{ member_user_id: string; check_in: string }>(db.from("attendance_sessions").select("member_user_id, check_in").eq("status", "ACTIVE").order("check_in", { ascending: false })),
      one<{ max_capacity: number }>(db.from("gym_settings").select("max_capacity").eq("id", 1)),
      one<{ current_occupancy: number }>(db.from("occupancy_state").select("current_occupancy").eq("id", 1)),
    ]);
    const ids = uniq(open.map((x) => x.member_user_id));
    const [people, roles] = await Promise.all([profiles(db, ids), among<{ user_id: string; role: string }>(ids, (part) => db.from("user_roles").select("user_id, role").in("user_id", part))]);
    const who = (id: string) => title(roles.find((r) => r.user_id === id && r.role !== "MEMBER")?.role ?? "MEMBER");
    return build("inside-now", (a) => `Inside now (${a.length})`, ["Name", "Who", "Since"],
      open.map((x) => ({ cells: [nameIn(people, x.member_user_id), who(x.member_user_id), when(x.check_in)], category: who(x.member_user_id), at: x.check_in })), f,
      { facts: (a) => ({ "Inside now": a.length, "Members inside": a.filter((x) => x.category === "Member").length, Capacity: settings[0]?.max_capacity ?? "–", "Occupancy counter": state[0]?.current_occupancy ?? "–" }) });
  }),

  lk("expected-arrivals", "/owner/attendance", "members' plans for today", "How many members said they will come, by hour, today.", {}, async ({ db }, f) => {
    const list = await rpc<{ hour_start: string; planned_count: number }>(db, "expected_arrivals");
    return build("expected-arrivals", "Expected today, by hour", ["Hour", "Planning to come"],
      list.map((x) => ({ cells: [when(x.hour_start), x.planned_count], n: x.planned_count, at: x.hour_start })), f, { facts: (a) => ({ "Planning to come": summed(a) }) });
  }),

  lk("daily-visits", "/owner/attendance", "attendance records", "Visits for each day in a period.", { filters: ["sort", "limit"], usesPeriod: true }, async ({ db, p }, f) => {
    const list = await rpc<{ day: string; visits: number; members_visited: number }>(db, "owner_attendance_daily", { p_from: p.from, p_to: p.to });
    return build("daily-visits", `Visits by day, ${p.label}`, ["Date", "Visits", "People"],
      list.reverse().map((x) => ({ cells: [day(x.day), x.visits, x.members_visited], n: x.visits, at: x.day })), f,
      { facts: (a) => ({ Visits: summed(a), Days: a.length }) });
  }),

  lk("closures", "/owner/closures", "the holiday list", "Holidays between two dates, or from the last 90 days onwards when no dates are given, and the weekly closed days.", { usesPeriod: true, forward: true }, async ({ db, p }, f) => {
    const t = today();
    const asked = dated(p);
    const from = asked ? p.from : p.from < addDays(t, -90) ? p.from : addDays(t, -90);
    let q = db.from("gym_closures").select("closed_on, reason").gte("closed_on", from);
    if (asked) q = q.lte("closed_on", p.to);
    const [list, gym] = await Promise.all([
      one<{ closed_on: string; reason: string | null }>(q.order("closed_on").limit(PAGE)),
      one<{ closed_weekdays: number[] | null }>(db.from("gym_public_profile").select("closed_weekdays").eq("id", 1)),
    ]);
    const weekly = (gym[0]?.closed_weekdays ?? []).map((d) => ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"][d - 1]).join(", ") || "None";
    const next = list.find((x) => x.closed_on >= t);
    return build("closures", asked ? `Holidays, ${day(from)} to ${day(p.to)}` : `Holidays from ${day(from)}`, ["Date", "Reason"],
      list.map((x) => ({ cells: [day(x.closed_on), x.reason ?? "–"], at: x.closed_on })), f,
      { facts: () => ({ "Closed every week": weekly, "Next holiday": next ? day(next.closed_on) : "None listed" }) });
  }),

  lk("yoga-weekend", "/owner/dashboard", "this weekend's yoga plan", "The coming Saturday and Sunday yoga classes: plan and headcount.", {}, async ({ db }, f) => {
    const list = await rpc<{ class_date: string; closed: boolean; agenda: string | null; coming: number | null }>(db, "yoga_weekend");
    return build("yoga-weekend", "Yoga this weekend", ["Date", "Gym", "Plan", "Coming"],
      list.map((x) => ({ cells: [day(x.class_date), x.closed ? "Closed" : "Open", x.agenda ?? "–", x.coming ?? 0], at: x.class_date })), f);
  }),

  lk("appointments", "/owner/trainers", "training sessions", "Training appointments between two dates; with no dates, the last 30 days and everything booked ahead.", { filters: ["status", "person", ...LIST], statuses: APPOINTMENT_STATUS, usesPeriod: true, forward: true }, async ({ db, p }, f) => {
    type A = { starts_at: string; status: string; member_user_id: string; trainer_user_id: string };
    const got = await all<A>((a, b) => db.from("training_appointments").select("starts_at, status, member_user_id, trainer_user_id").gte("starts_at", startOf(p.from)).order("starts_at").order("id").range(a, b));
    // A stretch back from today keeps what is booked ahead; a single day or other dates are kept to.
    const kept = p.asked ?? (p.to !== today() || p.from === today());
    const list = got.list.filter((x) => (!kept || istDate(new Date(x.starts_at)) <= p.to) && (!f.person || x.member_user_id === f.person || x.trainer_user_id === f.person));
    const people = await profiles(db, list.flatMap((x) => [x.member_user_id, x.trainer_user_id]));
    return build("appointments", (a) => `Appointments (${a.length})`, ["Starts", "Member", "Trainer", "Status"],
      list.map((x) => ({ cells: [when(x.starts_at), nameIn(people, x.member_user_id), nameIn(people, x.trainer_user_id), title(x.status)], status: x.status, at: x.starts_at })), f,
      { capped: got.capped || undefined, facts: (a) => tally(a, "status") });
  }),

  // ---- Staff
  lk("team", "/owner/team", "the team list", "Owner, reception and trainers with role and status. Category is the role.", { filters: ["person", "status", "category", "search", "limit"], statuses: ["ACTIVE", "SUSPENDED"], privateColumns: ["Phone", "Email"] }, async ({ db }, f) => {
    let q = db.from("user_roles").select("user_id, role, status").neq("role", "MEMBER");
    if (f.person) q = q.eq("user_id", f.person);
    const list = await one<{ user_id: string; role: string; status: string }>(q.order("role"));
    const people = await profiles(db, list.map((x) => x.user_id));
    return build("team", (a) => `Team (${a.length})`, ["Name", "Role", "Status", "Phone", "Email"],
      list.map((x) => ({ cells: [nameIn(people, x.user_id), title(x.role), title(x.status), people.get(x.user_id)?.phone ?? "–", people.get(x.user_id)?.email ?? "–"], status: x.status, category: x.role })), f,
      { facts: (a) => tally(a, "category") });
  }),

  lk("staff-days", "/owner/team", "staff attendance against their shifts", "Staff late, early, absent and excused days in a period. With a person, day by day.", { filters: ["person", "sort", "limit"], usesPeriod: true }, async ({ db, p }, f) => {
    type D = { user_id: string; work_date: string; scheduled: boolean; state: string; is_late: boolean; is_early: boolean; late_minutes: number; worked_minutes: number | null; override_note: string | null };
    const parts = await Promise.all(pieces(p.from, p.to, 62).map(([a, b]) => rpc<D>(db, "owner_staff_days", { p_from: a, p_to: b, p_user: f.person ?? null }, "user_id, work_date, scheduled, state, is_late, is_early, late_minutes, worked_minutes, override_note")));
    const days = parts.flat().filter((x) => x.scheduled && x.state !== "UPCOMING");
    const people = await profiles(db, days.map((x) => x.user_id));
    const count = (list: D[]) => ({ Late: list.filter((x) => x.is_late).length, Absent: list.filter((x) => x.state === "ABSENT").length, Excused: list.filter((x) => x.state === "EXCUSED").length });
    const facts = () => count(days);
    if (f.person) return build("staff-days", `Staff days, ${p.label}`, ["Date", "Staff", "State", "Late minutes", "Worked minutes", "Note"],
      days.sort((a, b) => b.work_date.localeCompare(a.work_date)).map((x) => ({ cells: [day(x.work_date), nameIn(people, x.user_id), x.is_late ? "Late" : title(x.state), x.late_minutes, x.worked_minutes ?? "–", x.override_note ?? "–"], n: x.late_minutes, at: x.work_date })), f, { facts });
    return build("staff-days", `Staff days, ${p.label}`, ["Staff", "Working days", "Late", "Left early", "Absent", "Excused"],
      uniq(days.map((x) => x.user_id)).map((id) => { const own = days.filter((x) => x.user_id === id); const n = count(own); return { cells: [nameIn(people, id), own.length, n.Late, own.filter((x) => x.is_early).length, n.Absent, n.Excused], n: n.Late + n.Absent }; }), f, { facts });
  }),

  lk("staff-shifts", "/owner/team", "staff shifts", "Each staff member's weekly shift times.", { filters: ["person", "search"] }, async ({ db }, f) => {
    let q = db.from("staff_shifts").select("user_id, weekday, start_time, end_time, required_minutes");
    if (f.person) q = q.eq("user_id", f.person);
    const list = await one<{ user_id: string; weekday: number; start_time: string; end_time: string; required_minutes: number }>(q.order("user_id").order("weekday"));
    const people = await profiles(db, list.map((x) => x.user_id));
    const names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    return build("staff-shifts", "Staff shifts", ["Staff", "Day", "Starts", "Ends", "Required minutes"],
      list.map((x) => ({ cells: [nameIn(people, x.user_id), names[x.weekday - 1] ?? "–", hm(x.start_time), hm(x.end_time), x.required_minutes] })), f,
      { facts: (a) => ({ "Staff with shifts": new Set(a.map((x) => x.cells[0])).size }) });
  }),

  lk("salary-paid", "/owner/team", "salary payments", "Salary actually paid to staff, by date paid.", { filters: ["person", "sort", "limit"], usesPeriod: true }, async ({ db, p }, f) => {
    let q = db.from("staff_salary_payments").select("user_id, month, amount, payment_method, paid_on").gte("paid_on", p.from).lte("paid_on", p.to);
    if (f.person) q = q.eq("user_id", f.person);
    const list = await one<{ user_id: string; month: string; amount: number; payment_method: string; paid_on: string }>(q.order("paid_on", { ascending: false }).limit(PAGE));
    const people = await profiles(db, list.map((x) => x.user_id));
    return build("salary-paid", (a) => `Salary paid, ${p.label}: ${inr(summed(a))}`, ["Staff", "For month", "Amount", "Method", "Paid on"],
      list.map((x) => ({ cells: [nameIn(people, x.user_id), monthName(x.month), inr(x.amount), title(x.payment_method), day(x.paid_on)], n: Number(x.amount), at: x.paid_on })), f,
      { sum: summed, capped: list.length === PAGE || undefined, facts: (a) => ({ Paid: inr(summed(a)), Payments: a.length }) });
  }),

  // ---- Equipment, complaints, posts, readers, changes
  lk("equipment-list", "/owner/equipment", "the equipment list", "All machines with category, brand and status.", { filters: ["status", "category", "search", "limit"], statuses: ["AVAILABLE", "MAINTENANCE", "RETIRED"] }, async ({ db }, f) => {
    const got = await all<{ name: string; category: string | null; brand: string | null; model: string | null; status: string }>((a, b) =>
      db.from("equipment").select("name, category, brand, model, status").order("name").order("id").range(a, b));
    return build("equipment-list", (a) => `Equipment (${a.length})`, ["Name", "Category", "Brand", "Model", "Status"],
      got.list.map((x) => ({ cells: [x.name, x.category ?? "–", x.brand ?? "–", x.model ?? "–", title(x.status)], status: x.status, category: x.category })), f,
      { capped: got.capped || undefined, facts: (a) => tally(a, "status") });
  }),

  lk("equipment-costs", "/owner/equipment", "equipment costs and repairs", "Money spent on machines in a period. Category: Maintenance, Repair, Parts, Purchase, Other.", { filters: ["category", ...LIST], usesPeriod: true }, async ({ db, p }, f) => {
    const list = (await rpc<{ source: string; category: string; amount: number; incurred_on: string; note: string | null; equipment_name: string | null }>(db, "owner_expense_list", { p_from: p.from, p_to: p.to }, "source, category, amount, incurred_on, note, equipment_name"))
      .filter((x) => x.source !== "EXPENSE");
    return build("equipment-costs", (a) => `Equipment costs, ${p.label}: ${inr(summed(a))}`, ["Date", "Machine", "Category", "Amount", "Note"],
      list.map((x) => ({ cells: [day(x.incurred_on), x.equipment_name ?? "–", x.category, inr(x.amount), x.note ?? "–"], category: x.category, n: Number(x.amount), at: x.incurred_on })), f,
      { sum: summed, facts: (a) => ({ Spent: inr(summed(a)), Entries: a.length }) });
  }),

  lk("complaints-all", "/owner/complaints", "all complaints", "Every complaint, resolved ones too, with action taken and rating out of 5.", { filters: ["person", "status", "category", ...LIST], statuses: COMPLAINT_ALL }, async ({ db }, f) => {
    const got = await all<{ title: string; category: string; priority: string; status: string; created_by: string; created_at: string; resolved_at: string | null; action_taken: string | null; satisfaction_rating: number | null }>((a, b) => {
      let q = db.from("complaints").select("title, category, priority, status, created_by, created_at, resolved_at, action_taken, satisfaction_rating");
      if (f.person) q = q.eq("created_by", f.person);
      return q.order("created_at", { ascending: false }).order("id").range(a, b);
    });
    const people = await profiles(db, got.list.map((x) => x.created_by));
    return build("complaints-all", (a) => `All complaints (${a.length})`, ["Raised", "By", "Title", "Category", "Priority", "Status", "Resolved", "Action taken", "Rating"],
      got.list.map((x) => ({ cells: [day(x.created_at), nameIn(people, x.created_by), x.title, title(x.category), title(x.priority), title(x.status), day(x.resolved_at), x.action_taken ?? "–", x.satisfaction_rating ?? "–"], status: x.status, category: x.category, n: x.satisfaction_rating ?? 0, at: x.created_at })), f,
      { capped: got.capped || undefined, facts: (a) => tally(a, "status") });
  }),

  lk("posts", "/owner/community", "community posts", "Announcements, offers and community posts. Category is the post type.", { filters: ["status", "category", ...LIST], statuses: ["DRAFT", "PENDING_REVIEW", "PUBLISHED", "REJECTED", "ARCHIVED"] }, async ({ db }, f) => {
    const got = await all<{ post_type: string; audience: string; title: string; status: string; vote_count: number; created_at: string; published_at: string | null; expires_at: string | null }>((a, b) =>
      db.from("gym_posts").select("post_type, audience, title, status, vote_count, created_at, published_at, expires_at").order("created_at", { ascending: false }).order("id").range(a, b));
    return build("posts", (a) => `Posts (${a.length})`, ["Title", "Type", "For", "Status", "Published", "Ends", "Votes"],
      got.list.map((x) => ({ cells: [x.title, title(x.post_type), title(x.audience), title(x.status), day(x.published_at), day(x.expires_at), x.vote_count], status: x.status, category: x.post_type, n: x.vote_count, at: x.published_at ?? x.created_at })), f,
      { capped: got.capped || undefined, facts: (a) => tally(a, "status") });
  }),

  lk("devices", "/owner/devices", "fingerprint readers", "Fingerprint readers: name, status, last heard from.", { filters: ["status", "search"], statuses: ["ACTIVE", "INACTIVE", "REVOKED"] }, async ({ db }, f) => {
    const list = await rpc<{ device_name: string; status: string; last_heartbeat_at: string | null }>(db, "list_devices", {}, "device_name, status, last_heartbeat_at");
    return build("devices", (a) => `Fingerprint readers (${a.length})`, ["Name", "Status", "Last heard from"],
      list.map((x) => ({ cells: [x.device_name, title(x.status), when(x.last_heartbeat_at)], status: x.status, at: x.last_heartbeat_at })), f);
  }),

  lk("activity-log", "/owner/more", "the change log", "What the owner and staff changed in a period: when, who, what. With a person, only their actions.", { filters: ["person", ...LIST], usesPeriod: true }, async ({ db, p }, f) => {
    type L = { created_at: string; actor_name: string | null; action: string; target_name: string | null };
    const found: L[] = [];
    let before = new Date(Date.parse(endOf(p.to)) + 1).toISOString();
    let more = true;
    // Newest first, 200 at a time, until the period's start or 1,000 entries.
    for (let i = 0; i < 5 && more; i++) {
      const got = await rpc<L>(db, "owner_activity_log", { p_before: before, p_actor: f.person ?? null, p_limit: 200 }, "created_at, actor_name, action, target_name");
      const inside = got.filter((x) => Date.parse(x.created_at) >= Date.parse(startOf(p.from)));
      found.push(...inside);
      more = got.length >= 200 && inside.length === got.length;
      if (got.length) before = got[got.length - 1].created_at;
    }
    return build("activity-log", (a) => `Changes, ${p.label} (${a.length})`, ["When", "Who", "Action", "Target"],
      found.map((x) => ({ cells: [when(x.created_at), x.actor_name ?? "–", title(x.action), x.target_name ?? "–"], at: x.created_at })), f, { capped: more || undefined });
  }),
];

/** Each lookup with no filters, as the word matcher uses them. */
export const RUN: Record<string, (c: Ctx) => Promise<Table>> = Object.fromEntries(LOOKUPS.map((l) => [l.id, (c: Ctx) => l.run(c, {})]));

/** Figures counted back from today by the database, so a stretch that ended earlier cannot be answered from them. */
export const COUNTED_BACK = new Set(["trainers"]);

// markr. Intelligence: the owner's chat about their own gym and this app.
//
//   POST { question, period?: "30d" | "90d" | "6m" | "1y", last?: <id of the last answer> }
//   -> text/plain: first line is JSON { tables, period, id?, page?, more?, guide? }, then the answer as plain text.
//      Errors before that: JSON { success: false, error }.
//
// NO GENERATED TEXT reaches the owner. An answer is either an entry written by hand (knowledge.ts) or a sentence
// written by code from the rows a fixed query returned (summaries.ts, with the owner's own session, so the database's
// role checks apply). The only model call is for embeddings, to match a question to an entry or a topic; without it
// the words alone are matched, more strictly. Anything else is refused or answered "I don't know".
// Owner only. Every question is logged (as a hash) in ai_generation_logs; a daily limit holds use down.
// Secrets: CF_ACCOUNT_ID, CF_AI_TOKEN (Edge Function secrets only).

import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.119.0";
import { decide, DOC_TEXTS, early, periodPhrase, prepare, REFUSE, UNKNOWN, type Decision, type Vectors } from "./route.ts";
import { knowledgeReply, memberFollow, parseId, rupees, sentence, shown, topicReply, topicSource, UNREADABLE, UP_TO_TODAY, wantsList, type Cell, type Last, type Reply, type Table } from "./summaries.ts";

const MODEL = "@cf/baai/bge-m3";
const DAILY_LIMIT = 60;
const PAYMENTS_READ = 500;

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (data: unknown, status = 200) => Response.json(data, { status, headers: cors });

// ---- Dates, money ------------------------------------------------------------------------------------------------

const istDate = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(d);
const today = () => istDate(new Date());
const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const inr = rupees;
const day = (d: unknown) => (d ? new Date(`${String(d).slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "–");
const when = (ts: unknown) => (ts ? new Date(String(ts)).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }) : "–");
const title = (s: unknown) => String(s ?? "–").replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());

type Period = { from: string; to: string; days: number; label: string };

/** The period named in the question wins; otherwise the chip the owner picked; otherwise the last 30 days. */
function periodOf(text: string, chip: string): Period {
  const t = today();
  const span = (days: number, label: string): Period => ({ from: addDays(t, -(days - 1)), to: t, days, label });
  const q = text.toLowerCase();
  if (/\btoday\b/.test(q)) return span(1, "today");
  if (/\byesterday\b/.test(q)) return { from: addDays(t, -1), to: addDays(t, -1), days: 1, label: "yesterday" };
  if (/\bthis week\b/.test(q)) return span(7, "the last 7 days");
  if (/\bthis month\b/.test(q)) { const f = `${t.slice(0, 8)}01`; return { from: f, to: t, days: Math.round((Date.parse(t) - Date.parse(f)) / 86_400_000) + 1, label: "this month" }; }
  if (/\blast month\b/.test(q)) {
    const first = new Date(`${t.slice(0, 8)}01T00:00:00Z`); first.setUTCMonth(first.getUTCMonth() - 1);
    const f = first.toISOString().slice(0, 10); const l = addDays(`${t.slice(0, 8)}01`, -1);
    return { from: f, to: l, days: Math.round((Date.parse(l) - Date.parse(f)) / 86_400_000) + 1, label: "last month" };
  }
  const n = q.match(/\b(\d{1,3})\s*(day|days|week|weeks|month|months)\b/);
  if (n) { const k = Number(n[1]) * (n[2].startsWith("week") ? 7 : n[2].startsWith("month") ? 30 : 1); if (k > 0 && k <= 730) return span(k, `the last ${n[1]} ${n[2]}`); }
  if (/\b(year|12 months|annual)\b/.test(q)) return span(365, "the last 12 months");
  return { "90d": span(90, "the last 90 days"), "6m": span(182, "the last 6 months"), "1y": span(365, "the last 12 months") }[chip] ?? span(30, "the last 30 days");
}

// ---- Tables ------------------------------------------------------------------------------------------------------

// Counted back from today by the database, so a stretch that ended earlier cannot be answered from it.
const COUNTED_BACK = new Set(["trainers"]);

type Ctx = { db: SupabaseClient; p: Period; dir: () => Promise<Member[]> };
type Member = { user_id: string; full_name: string | null; phone: string | null; email: string | null; date_of_birth: string | null; sub_status: string | null; sub_plan: string | null; sub_end: string | null; deleted_at: string | null };

const table = (id: string, t: string, columns: string[], rows: Cell[][], extra: Pick<Table, "sum" | "capped"> = {}): Table => ({ id, title: t, columns, rows, total: rows.length, ...extra });

async function rpc<T>(db: SupabaseClient, fn: string, args: Record<string, unknown> = {}): Promise<T[]> {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw Object.assign(new Error(`${fn}: ${error.message}`), { code: error.code === "42501" ? "forbidden" : "data" });
  return (data ?? []) as T[];
}
async function rows<T>(query: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const { data, error } = await query;
  if (error) throw Object.assign(new Error(error.message), { code: "data" });
  return (data ?? []) as T[];
}
const nameOf = (dir: Member[], id: string | null) => dir.find((m) => m.user_id === id)?.full_name ?? "–";

type Came = { visits: number; days: number; minutes: number; last: string };
/** Who came between two dates, from the attendance records themselves. Nobody with no visit is in it. */
async function visitsIn({ db, p }: Ctx): Promise<Map<string, Came>> {
  const size = 1000; // the most rows the database sends at once
  const by = new Map<string, Came & { seen: Set<string> }>();
  for (let from = 0; ; from += size) {
    const page = await rows<{ member_user_id: string; check_in: string; check_out: string | null }>(
      db.from("attendance_sessions").select("member_user_id, check_in, check_out")
        .gte("check_in", `${p.from}T00:00:00+05:30`).lte("check_in", `${p.to}T23:59:59.999+05:30`)
        .order("check_in").order("id").range(from, from + size - 1),
    );
    for (const s of page) {
      const m = by.get(s.member_user_id) ?? { visits: 0, days: 0, minutes: 0, last: s.check_in, seen: new Set<string>() };
      m.visits++;
      m.minutes += ((s.check_out ? Date.parse(s.check_out) : Date.now()) - Date.parse(s.check_in)) / 60_000;
      m.last = s.check_in;
      m.seen.add(istDate(new Date(s.check_in)));
      m.days = m.seen.size;
      by.set(s.member_user_id, m);
    }
    if (page.length < size) return by;
  }
}

async function memberList({ dir }: Ctx, id: string, status?: string): Promise<Table> {
  let list = (await dir()).filter((m) => !m.deleted_at);
  if (status) list = list.filter((m) => m.sub_status === status);
  const label = status ? `${title(status)} members` : "Members";
  // The screen knows the list by one id, whatever the filter.
  return table(id.split("-")[0], `${label} (${list.length})`, ["Name", "Phone", "Email", "Plan", "Status", "Ends"],
    list.sort((a, b) => String(a.full_name).localeCompare(String(b.full_name)))
      .map((m) => [m.full_name ?? "–", m.phone ?? "–", m.email ?? "–", m.sub_plan ?? "–", m.sub_status ? title(m.sub_status) : "No plan", day(m.sub_end)]));
}

/** One fixed query per topic in topics.ts. */
const RUN: Record<string, (c: Ctx) => Promise<Table>> = {
  members: (c) => memberList(c, "members"),
  "members-active": (c) => memberList(c, "members-active", "ACTIVE"),
  "members-expired": (c) => memberList(c, "members-expired", "EXPIRED"),
  "members-frozen": (c) => memberList(c, "members-frozen", "FROZEN"),
  expiring: async ({ dir }) => {
    const t = today(); const until = addDays(t, 30);
    const list = (await dir()).filter((m) => !m.deleted_at && m.sub_end && m.sub_end >= t && m.sub_end <= until && m.sub_status === "ACTIVE")
      .sort((a, b) => String(a.sub_end).localeCompare(String(b.sub_end)));
    return table("expiring", `Memberships ending in the next 30 days (${list.length})`, ["Name", "Phone", "Plan", "Ends", "Days left"],
      list.map((m) => [m.full_name ?? "–", m.phone ?? "–", m.sub_plan ?? "–", day(m.sub_end), Math.round((Date.parse(String(m.sub_end)) - Date.parse(t)) / 86_400_000)]));
  },
  payments: async ({ db, p, dir }) => {
    const list = await rows<{ member_user_id: string; amount: number; payment_method: string; status: string; paid_at: string | null; created_at: string }>(
      db.from("payments").select("member_user_id, amount, payment_method, status, paid_at, created_at")
        .gte("created_at", `${p.from}T00:00:00+05:30`).lte("created_at", `${p.to}T23:59:59+05:30`).order("created_at", { ascending: false }).limit(PAYMENTS_READ),
    );
    const d = await dir();
    const ok = list.filter((x) => x.status === "SUCCESS");
    const total = ok.reduce((s, x) => s + Number(x.amount), 0);
    return table("payments", `Payments, ${p.label}: ${inr(total)} from ${ok.length} paid`, ["Date", "Member", "Amount", "Method", "Status"],
      list.map((x) => [when(x.paid_at ?? x.created_at), nameOf(d, x.member_user_id), inr(x.amount), title(x.payment_method), title(x.status)]), { sum: total, capped: list.length === PAYMENTS_READ });
  },
  dues: async ({ db }) => {
    const list = await rpc<{ member_name: string; member_phone: string; invoice_number: string; due_on: string; balance: number; days_overdue: number }>(db, "staff_dues");
    const total = list.reduce((s, x) => s + Number(x.balance), 0);
    return table("dues", `Unpaid bills: ${inr(total)} across ${list.length}`, ["Member", "Phone", "Invoice", "Due", "Balance", "Days overdue"],
      list.map((x) => [x.member_name ?? "–", x.member_phone ?? "–", x.invoice_number, day(x.due_on), inr(x.balance), x.days_overdue ?? 0]), { sum: total });
  },
  visits: async (c) => {
    const [came, d] = await Promise.all([visitsIn(c), c.dir()]);
    // The directory holds members only, so staff who tapped the reader are left out.
    const list = d.flatMap((m) => { const v = came.get(m.user_id); return v ? [{ name: m.full_name ?? "–", ...v }] : []; });
    return table("visits", `Visits by member, ${c.p.label}`, ["Member", "Visits", "Days", "Avg minutes", "Last visit"],
      list.sort((a, b) => b.visits - a.visits).map((x) => [x.name, x.visits, x.days, Math.round(x.minutes / x.visits), when(x.last)]));
  },
  inactive: async (c) => {
    const { p, dir } = c;
    const seen = await visitsIn(c);
    const list = (await dir()).filter((m) => !m.deleted_at && m.sub_status === "ACTIVE" && !seen.has(m.user_id));
    return table("inactive", `Active members with no visit, ${p.label} (${list.length})`, ["Name", "Phone", "Plan ends"],
      list.map((m) => [m.full_name ?? "–", m.phone ?? "–", day(m.sub_end)]));
  },
  // Arrivals, the same count as the graph on Overview and Attendance.
  hours: async ({ db, p }) => {
    const list = await rpc<{ hour: number; came: number; went: number }>(db, "member_arrivals", { p_from: p.from, p_to: p.to });
    const h = (n: number) => `${n % 12 || 12} ${n < 12 ? "am" : "pm"}`;
    const by = new Map<number, { came: number; went: number }>();
    for (const x of list) { const t = by.get(x.hour) ?? { came: 0, went: 0 }; by.set(x.hour, { came: t.came + x.came, went: t.went + x.went }); }
    return table("hours", `Members arriving and leaving by hour, ${p.label}`, ["Hour", "Came", "Went"],
      [...by].sort((a, b) => b[1].came - a[1].came || a[0] - b[0]).map(([hour, n]) => [h(hour), n.came, n.went]));
  },
  trainers: async ({ db, p }) => {
    const list = await rpc<{ display_name: string; active_clients: number; clients_lapsed: number; client_visits: number; membership_revenue: number; pt_fee_monthly: number; owner_cut: number }>(db, "owner_trainer_stats", { p_days: p.days });
    return table("trainers", `Trainers, ${p.label}`, ["Trainer", "Active clients", "Lapsed", "Client visits", "Memberships", "PT fees / month", "Your cut"],
      list.map((x) => [x.display_name ?? "–", x.active_clients, x.clients_lapsed, x.client_visits, inr(x.membership_revenue), inr(x.pt_fee_monthly), inr(x.owner_cut)]));
  },
  staff: async ({ db }) => {
    const list = await rpc<{ user_id: string; monthly_salary: number; late_days: number; absent_days: number; total_cut: number; net_pay: number }>(db, "owner_staff_payroll", { p_month: `${today().slice(0, 8)}01` });
    const names = await rows<{ id: string; full_name: string | null }>(db.from("profiles").select("id, full_name").in("id", list.map((x) => x.user_id)));
    return table("staff", "Staff pay this month", ["Staff", "Salary", "Late days", "Absent days", "Cut", "To pay"],
      list.map((x) => [names.find((n) => n.id === x.user_id)?.full_name ?? "–", inr(x.monthly_salary), x.late_days, x.absent_days, inr(x.total_cut), inr(x.net_pay)]), { sum: list.reduce((s, x) => s + Number(x.net_pay), 0) });
  },
  complaints: async ({ db, dir }) => {
    const list = await rows<{ title: string; status: string; priority: string; created_by: string; created_at: string }>(
      db.from("complaints").select("title, status, priority, created_by, created_at").not("status", "in", "(RESOLVED,CLOSED)").order("created_at", { ascending: false }).limit(100),
    );
    const d = await dir();
    return table("complaints", `Open complaints (${list.length})`, ["Raised", "By", "Title", "Priority", "Status"],
      list.map((x) => [day(x.created_at), nameOf(d, x.created_by), x.title, title(x.priority), title(x.status)]));
  },
  equipment: async ({ db }) => {
    const list = await rows<{ title: string; priority: string; status: string; created_at: string; repair_cost: number | null; equipment: { name: string } | null }>(
      db.from("equipment_issues").select("title, priority, status, created_at, repair_cost, equipment(name)").in("status", ["OPEN", "IN_PROGRESS"]).order("created_at", { ascending: false }),
    );
    return table("equipment", `Open equipment issues (${list.length})`, ["Machine", "Issue", "Priority", "Status", "Reported"],
      list.map((x) => [x.equipment?.name ?? "–", x.title, title(x.priority), title(x.status), day(x.created_at)]));
  },
  expenses: async ({ db, p }) => {
    const list = await rpc<{ category: string; amount: number; incurred_on: string; note: string | null; equipment_name: string | null }>(db, "owner_expense_list", { p_from: p.from, p_to: p.to });
    const total = list.reduce((s, x) => s + Number(x.amount), 0);
    return table("expenses", `Expenses, ${p.label}: ${inr(total)}`, ["Date", "Category", "Amount", "Note"],
      list.map((x) => [day(x.incurred_on), x.equipment_name ? `${x.category} (${x.equipment_name})` : x.category, inr(x.amount), x.note ?? "–"]), { sum: total });
  },
  registrations: async ({ db, p }) => {
    const list = await rows<{ full_name: string; phone: string | null; email: string | null; registration_type: string; status: string; submitted_at: string }>(
      db.from("registration_requests").select("full_name, phone, email, registration_type, status, submitted_at")
        .gte("submitted_at", `${p.from}T00:00:00+05:30`).lte("submitted_at", `${p.to}T23:59:59+05:30`).order("submitted_at", { ascending: false }),
    );
    return table("registrations", `Registrations, ${p.label} (${list.length})`, ["Submitted", "Name", "Phone", "Email", "Type", "Status"],
      list.map((x) => [day(x.submitted_at), x.full_name, x.phone ?? "–", x.email ?? "–", title(x.registration_type), title(x.status)]));
  },
  birthdays: async ({ dir }) => {
    const m = today().slice(5, 7);
    const list = (await dir()).filter((x) => !x.deleted_at && x.date_of_birth?.slice(5, 7) === m).sort((a, b) => String(a.date_of_birth).slice(8).localeCompare(String(b.date_of_birth).slice(8)));
    return table("birthdays", `Birthdays this month (${list.length})`, ["Name", "Phone", "Birthday"],
      list.map((x) => [x.full_name ?? "–", x.phone ?? "–", new Date(`${x.date_of_birth}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" })]));
  },
  health: async ({ db, dir }) => {
    const list = await rows<{ user_id: string; medical_conditions: string[]; medication: string | null; injury_history: string | null; joint_pain: string | null; exercise_restrictions: string | null; under_medical_supervision: boolean }>(
      db.from("member_health_profiles").select("user_id, medical_conditions, medication, injury_history, joint_pain, exercise_restrictions, under_medical_supervision"),
    );
    const d = await dir();
    const flagged = list.filter((x) => x.medical_conditions.length || x.medication || x.injury_history || x.joint_pain || x.exercise_restrictions || x.under_medical_supervision);
    return table("health", `Members with health notes (${flagged.length})`, ["Member", "Conditions", "Medication", "Injuries / pain", "Restrictions"],
      flagged.map((x) => [nameOf(d, x.user_id), x.medical_conditions.map(title).join(", ") || "–", x.medication ?? "–", [x.injury_history, x.joint_pain].filter(Boolean).join("; ") || "–", x.exercise_restrictions ?? "–"]));
  },
};

/** Gym-wide figures for the period (used for "analyse …" and when no keyword matched). */
async function overview(c: Ctx): Promise<Table> {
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
  return table("overview", `The gym, ${p.label} (compared with the ${p.days} days before)`, ["Figure", "This period", "Before"], [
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
  ]);
}

/** A member the owner named: their plan, dues and visits. */
async function namedMembers(c: Ctx, names: string[]): Promise<Table> {
  const d = (await c.dir()).filter((m) => !m.deleted_at && m.full_name);
  const has = (m: Member) => m.full_name!.toLowerCase().split(/\s+/).filter((part) => names.includes(part)).length;
  // A full name picks that one person, not everyone who shares a part of it.
  const best = Math.max(0, ...d.map(has));
  const hits = best ? d.filter((m) => has(m) === best).slice(0, 5) : [];
  const came = await visitsIn(c);
  const dues = await rpc<{ member_user_id: string; balance: number }>(c.db, "staff_dues");
  return table("member", `Member details (${c.p.label})`, ["Name", "Phone", "Email", "Plan", "Status", "Ends", "Visits", "Last visit", "Unpaid"],
    hits.map((m) => {
      const s = came.get(m.user_id);
      const owe = dues.filter((x) => x.member_user_id === m.user_id).reduce((t, x) => t + Number(x.balance), 0);
      return [m.full_name, m.phone ?? "–", m.email ?? "–", m.sub_plan ?? "–", m.sub_status ? title(m.sub_status) : "No plan", day(m.sub_end), s?.visits ?? 0, when(s?.last), inr(owe)];
    }));
}

RUN.overview = overview;

// ---- Embeddings --------------------------------------------------------------------------------------------------

async function embed(text: string[]): Promise<number[][]> {
  const account = Deno.env.get("CF_ACCOUNT_ID");
  const token = Deno.env.get("CF_AI_TOKEN");
  if (!account || !token) throw new Error("not configured");
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/ai/run/${MODEL}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ text }),
    signal: AbortSignal.timeout(6000),
  });
  const data = (await res.json().catch(() => null))?.result?.data;
  if (!res.ok || !Array.isArray(data) || data.length !== text.length) throw new Error(`model ${res.status}`);
  return data;
}

// The notes never change while the function runs, so they are embedded once per instance.
let notes: Promise<Vectors["docs"]> | null = null;
function noteVectors() {
  return notes ??= (async () => {
    const batches = [];
    for (let i = 0; i < DOC_TEXTS.length; i += 100) batches.push(embed(DOC_TEXTS.slice(i, i + 100).map((d) => d.text)));
    const all = (await Promise.all(batches)).flat();
    const docs: Vectors["docs"] = new Map();
    DOC_TEXTS.forEach((d, i) => docs.set(d.key, [...(docs.get(d.key) ?? []), all[i]]));
    return docs;
  })().catch((e) => { notes = null; throw e; });
}

async function vectorsFor(question: string): Promise<Vectors | undefined> {
  try {
    const [docs, [q]] = await Promise.all([noteVectors(), embed([prepare(question)])]);
    return { question: q, docs };
  } catch (e) {
    console.error("markr-ai embeddings:", e instanceof Error ? e.message : e);
    return undefined;
  }
}

async function sha256(text: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// ---- Answering ---------------------------------------------------------------------------------------------------

const plainReply = (text: string): Reply => ({ text, tables: [] });

async function answer(db: SupabaseClient, question: string, chip: string, last: Last | null): Promise<Reply & { period: Period }> {
  let members: Promise<Member[]> | null = null;
  const dir = () => members ??= rpc<Member>(db, "staff_member_directory", { p_include_deleted: false });
  const asked = periodPhrase(question);
  let period = periodOf(asked, chip);
  const done = (reply: Reply) => ({ ...reply, period });
  const run = async (id: string, phrase: string, list: boolean) => {
    period = periodOf(phrase, chip);
    if (COUNTED_BACK.has(id) && period.to !== today()) return done(plainReply(UP_TO_TODAY));
    const t = await RUN[id]({ db, p: period, dir });
    return done(topicReply(id, t, period.label, phrase, list));
  };

  try {
    let decision: Decision | null = early(question);
    let unreadable = false;
    if (!decision) {
      const [names, vectors] = await Promise.all([
        dir().then((list) => list.map((m) => m.full_name ?? ""), () => { unreadable = true; return []; }),
        vectorsFor(question),
      ]);
      decision = decide(question, names, vectors);
    }
    switch (decision.kind) {
      case "refuse": return done(plainReply(REFUSE));
      case "unknown": return done(plainReply(unreadable ? UNREADABLE : UNKNOWN));
      case "knowledge": return done(knowledgeReply(decision.id, "first"));
      case "topic": return await run(decision.id, asked, wantsList(question));
      case "member": {
        const t = await namedMembers({ db, p: period, dir }, decision.names);
        return done({ text: sentence("member", t, period.label), tables: t.total ? [shown(t)] : [], id: "m:" });
      }
      case "follow": {
        if (!last) return done(plainReply(UNKNOWN));
        if (last.kind === "knowledge") return done(knowledgeReply(last.id, decision.ask));
        if (last.kind === "member") return done(memberFollow(decision.ask));
        if (decision.ask === "more") return await run(last.id, last.period, true);
        period = periodOf(last.period, chip);
        return done(topicSource(last.id, last.period));
      }
    }
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === "forbidden") throw e;
    console.error("markr-ai:", e instanceof Error ? e.message : e);
    return done(plainReply(UNREADABLE));
  }
}

// ---- Handler -----------------------------------------------------------------------------------------------------

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ success: false, error: "Method not allowed" }, 405);

  const url = Deno.env.get("SUPABASE_URL")!;
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  try {
    const auth = req.headers.get("Authorization");
    if (!auth) return json({ success: false, error: "Authentication required" }, 401);
    const db = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
    const { data: { user } } = await db.auth.getUser();
    if (!user) return json({ success: false, error: "Invalid session" }, 401);
    const { data: owner } = await admin.from("user_roles").select("role").eq("user_id", user.id).eq("role", "OWNER").eq("status", "ACTIVE").maybeSingle();
    if (!owner) return json({ success: false, error: "Insufficient permissions" }, 403);

    const body = await req.json().catch(() => ({}));
    // Screens not yet updated send the conversation; only its newest question is read.
    const newest = Array.isArray(body.messages) ? body.messages.at(-1) : null;
    const raw = typeof body.question === "string" ? body.question : newest?.role === "user" && typeof newest.content === "string" ? newest.content : "";
    const question = raw.trim().slice(0, 1200);
    if (!question) return json({ success: false, error: "Ask a question" }, 400);

    const since = new Date(`${today()}T00:00:00+05:30`).toISOString();
    const { count } = await admin.from("ai_generation_logs").select("id", { count: "exact", head: true }).eq("requested_by", user.id).gte("created_at", since);
    if ((count ?? 0) >= DAILY_LIMIT) return json({ success: false, error: "Daily limit reached. Try again tomorrow." }, 429);

    const { data: log } = await admin.from("ai_generation_logs").insert({
      requested_by: user.id, feature_type: "GYM_ANALYSIS", model_name: MODEL, input_hash: await sha256(question.toLowerCase() + String(body.period ?? "")), status: "PENDING",
    }).select("id").single();
    const finish = (status: "COMPLETED" | "FAILED", code?: string) =>
      log?.id ? admin.from("ai_generation_logs").update({ status, completed_at: new Date().toISOString(), error_code: code ?? null }).eq("id", log.id) : null;

    let reply;
    try {
      reply = await answer(db, question, String(body.period ?? ""), parseId(body.last));
    } catch (e) {
      await finish("FAILED", (e as { code?: string }).code ?? "error");
      throw e;
    }
    await finish(reply.text === UNREADABLE ? "FAILED" : "COMPLETED", reply.text === UNREADABLE ? "data" : undefined);

    const { text, tables, id, page, more, guide, period } = reply;
    const head = JSON.stringify({ tables, period: { from: period.from, to: period.to, label: period.label }, id, page, more, guide });
    return new Response(`${head}\n${text}`, { headers: { ...cors, "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
  } catch (e) {
    const code = (e as { code?: string }).code ?? "error";
    console.error("markr-ai:", code, e instanceof Error ? e.message : e);
    return json({ success: false, error: code === "forbidden" ? "Insufficient permissions" : "markr. Intelligence could not answer. Try again." }, code === "forbidden" ? 403 : 502);
  }
});

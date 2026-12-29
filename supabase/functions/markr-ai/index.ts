// markr. Intelligence: the owner's chat about their own gym and this app.
//
//   POST { question, period?: "30d" | "90d" | "6m" | "1y", last?: <id of the last answer>, earlier?: string[], pick?: <user id> }
//   -> text/plain: first line is JSON { tables, period, id?, page?, more?, guide?, choices? }, then the answer as plain text.
//      Errors before that: JSON { success: false, error }.
//
// HOW A QUESTION IS ANSWERED. Code refuses overrides, secrets and code requests. A planner model, which sees no records,
// picks read-only lookups from a fixed list (plan.ts checks its reply). Code runs them with the owner's own session
// (lookups.ts), so the database's role checks apply. A writer model then words a short reply from those rows only, and
// code checks it (write.ts). If it fails the check, or the lookup is one no model may see (health notes), the sentence
// written by code is sent (summaries.ts). Generated text therefore reaches the owner only after that check. Questions
// about whether somebody exists are always answered by code. If the planner cannot be reached, the words are matched
// as before (route.ts). The records are always sent under an answer.
// Owner only. Every question is logged (as a hash) in ai_generation_logs; a daily limit holds use down.
// Secrets: CF_ACCOUNT_ID, CF_AI_TOKEN (Edge Function secrets only).

import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.119.0";
import { KNOWLEDGE } from "./knowledge.ts";
import { COUNTED_BACK, LOOKUPS, namedMembers, one, periodBetween, periodOf, profiles, RUN, rpc, today, type Member, type Period } from "./lookups.ts";
import { chat, CHAT, type ChatOptions, type Message } from "./model.ts";
import { findPeople, nameAsked, type Found, type Person } from "./people.ts";
import { PLAN_SCHEMA, plannerMessages, readPlan, type Plan, type PlannedLookup } from "./plan.ts";
import { decide, DOC_TEXTS, early, hardRefused, isAsk, periodPhrase, prepare, REFUSE, UNKNOWN, type Decision, type Vectors } from "./route.ts";
import { during, knowledgeReply, memberFollow, memberId, parseId, sentence, shown, topicId, topicReply, topicSource, UNREADABLE, UP_TO_TODAY, wantsList, type Last, type Reply } from "./summaries.ts";
import { canWrite, check, writerMessages, type Source } from "./write.ts";

const MODEL = "@cf/baai/bge-m3";
const DAILY_LIMIT = 60;
const PRIVATE = "I can't share that. Weight, goals, food, workouts, private chats and home addresses stay private to the member.";
const CATALOGUE = LOOKUPS.map(({ id, about, filters, statuses, usesPeriod, forward }) => ({ id, about, filters, statuses, usesPeriod, forward }));
const HELP = KNOWLEDGE.map(({ id, title }) => ({ id, title }));

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (data: unknown, status = 200) => Response.json(data, { status, headers: cors });

// ---- Models ------------------------------------------------------------------------------------------------------

/** The models used for one question and what they cost, for the log. */
type Usage = { inTokens: number; outTokens: number; model: string };

const secrets = () => {
  const account = Deno.env.get("CF_ACCOUNT_ID");
  const token = Deno.env.get("CF_AI_TOKEN");
  if (!account || !token) throw new Error("not configured");
  return { account, token };
};

async function ask(usage: Usage, messages: Message[], o: Pick<ChatOptions, "maxTokens" | "schema">) {
  const account = secrets();
  usage.model = CHAT;
  const r = await chat(messages, { ...account, ...o, timeoutMs: 8000 });
  usage.inTokens += r.inTokens;
  usage.outTokens += r.outTokens;
  return r.text;
}

async function embed(text: string[]): Promise<number[][]> {
  const { account, token } = secrets();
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

async function vectorsFor(question: string, usage: Usage): Promise<Vectors | undefined> {
  try {
    const [docs, [q]] = await Promise.all([noteVectors(), embed([prepare(question)])]);
    if (usage.model === "none") usage.model = MODEL;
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

// ---- People ------------------------------------------------------------------------------------------------------

/** Anyone who can be asked about by name. `role` is their place on the team, if any. */
type Known = Person & { role?: string; plan?: string | null; phone?: string | null };

/** Members, removed members and staff. */
async function everyone(db: SupabaseClient, dir: () => Promise<Member[]>): Promise<Known[]> {
  const [members, roles] = await Promise.all([
    dir(),
    one<{ user_id: string; role: string }>(db.from("user_roles").select("user_id, role").neq("role", "MEMBER")),
  ]);
  const role = new Map(roles.map((r) => [r.user_id, r.role.toLowerCase()]));
  const inGym = new Set(members.filter((m) => !m.deleted_at).map((m) => m.user_id));
  const staff = await profiles(db, [...role.keys()].filter((id) => !inGym.has(id)));
  return [
    ...members.filter((m) => m.full_name && !staff.has(m.user_id)).map((m): Known =>
      ({ id: m.user_id, name: m.full_name!, kind: m.deleted_at ? "removed" : "member", role: role.get(m.user_id), plan: m.sub_plan, phone: m.phone })),
    ...[...staff.values()].filter((p) => p.full_name).map((p): Known => ({ id: p.id, name: p.full_name!, kind: "staff", role: role.get(p.id), phone: p.phone })),
  ];
}

/** Buttons that tell same-named people apart. */
function choicesOf(people: Known[]) {
  const first = people.slice(0, 6).map((p) => {
    const tail = p.kind === "removed" ? "removed" : p.kind === "staff" ? p.role ?? "staff" : !p.plan ? "no plan" : /\bplan\b/i.test(p.plan) ? p.plan : `${p.plan} plan`;
    return { p, label: `${p.name}, ${tail}` };
  });
  return first.map(({ p, label }) => ({ id: p.id, label: p.phone && first.filter((x) => x.label === label).length > 1 ? `${label}, phone ending ${p.phone.slice(-4)}` : label }));
}

/** More than one person, or nobody: ask. The names are in the text too, for a screen that shows no buttons. */
function which(found: Exclude<Found, { status: "one" }>, typed: string): Reply {
  const list = choicesOf((found.status === "many" ? found.people : found.near) as Known[]);
  const name = typed.replace(/[\p{Cc}\p{Cf}]/gu, "").replace(/\s+/g, " ").trim().slice(0, 60);
  const head = found.status === "many" ? "Which one do you mean?" : `There is no member called ${name}.${list.length ? " Did you mean one of these?" : ""}`;
  return { text: [head, ...list.map((c) => `- ${c.label}`)].join("\n"), tables: [], choices: list.length ? list : undefined };
}

/** Whether somebody is on the books, said by code. */
function exists(p: Known, question: string) {
  if (p.kind === "removed") return `${p.name} was a member and has been removed.`;
  const staff = /\b(trainer|staff|reception\w*)\b/i.test(question);
  if (p.kind === "staff") return staff ? `Yes. ${p.name} is on the team as ${p.role ?? "staff"}.` : `${p.name} is on the team, not a member.`;
  if (!staff) return `Yes. ${p.name} is a member.`;
  return p.role ? `Yes. ${p.name} is on the team as ${p.role} and is also a member.` : `No. ${p.name} is a member, not on the team.`;
}

// ---- Answering ---------------------------------------------------------------------------------------------------

const plainReply = (text: string): Reply => ({ text, tables: [] });
type Asked = { question: string; chip: string; last: Last | null; earlier: string[]; pick: string };

async function answer(db: SupabaseClient, { question, chip, last, earlier, pick }: Asked, usage: Usage): Promise<Reply & { period: Period }> {
  let members: Promise<Member[]> | null = null;
  const dir = () => members ??= rpc<Member>(db, "staff_member_directory", { p_include_deleted: true });
  let all: Promise<Known[]> | null = null;
  const people = () => all ??= everyone(db, dir);
  let period = periodOf("", chip);
  const done = (reply: Reply) => ({ ...reply, period });
  const say = (text: string) => done(plainReply(text));

  /** A topic as the word matcher gives it. */
  const run = async (id: string, phrase: string, list: boolean) => {
    period = periodOf(phrase, chip);
    if (COUNTED_BACK.has(id) && period.to !== today()) return say(UP_TO_TODAY);
    const t = await RUN[id]({ db, p: period, dir });
    return done(topicReply(id, t, period.label, phrase, list));
  };

  /** Runs planned lookups and words the answer. */
  const lookUp = async (lookups: PlannedLookup[]) => {
    const existing = nameAsked(question);
    const who = new Map<PlannedLookup, Known>();
    for (const l of lookups) {
      if (l.person === undefined) continue;
      const list = await people();
      if (l.person === "LAST") {
        const p = last?.kind === "member" ? list.find((x) => x.id === last.person) : undefined;
        if (!p) return say(UNKNOWN);
        who.set(l, p);
        continue;
      }
      const found = findPeople(l.person, list);
      const p = found.status === "one" ? found.person as Known : list.find((x) => x.id === pick);
      if (!p) return done(which(found as Exclude<Found, { status: "one" }>, l.person));
      who.set(l, p);
    }

    const runs = await Promise.all(lookups.map(async (l) => {
      const look = LOOKUPS.find((x) => x.id === l.id)!;
      const { id, person: _, from, to, ...filters } = l;
      const p: Period = from || to ? periodBetween(from, to, !!look.forward) : { ...periodOf("", chip), asked: false };
      const person = who.get(l);
      const t = await look.run({ db, p, dir }, { ...filters, person: person?.id });
      let code = sentence(id, t, p.label);
      // "Nobody owes anything" would be false when only one person was asked about.
      if (person && !t.total && !t.note && !t.filtered) {
        code = id === "dues" ? `${person.name} owes nothing.` : id === "health" ? `${person.name} has no health notes.`
          : `Nothing on record for ${person.name}${look.usesPeriod ? ` ${during(p.label)}` : ""}.`;
      }
      return { look, p, t, code, person };
    }));
    period = (runs.find((r) => r.look.usesPeriod) ?? runs[0]).p;

    const persons = [...new Set(runs.flatMap((r) => r.person?.id ?? []))];
    const phrase = ["today", "yesterday", "this month", "last month"].includes(period.label) ? period.label : "";
    const reply = (text: string): Reply => ({
      text, tables: runs.filter((r) => r.t.rows.length).map((r) => shown(r.t)),
      id: persons.length === 1 ? memberId(persons[0]) : topicId(lookups[0].id, phrase),
    });
    // Yes or no is never left to the model.
    if (existing && persons.length === 1 && lookups.every((l) => l.id === "person")) return done(reply(exists(runs[0].person!, question)));

    const code = runs.map((r) => r.code).join(" ");
    const sources: Source[] = runs.map(({ look, p, t, code }) => ({
      id: look.id, title: t.title, columns: t.columns, rows: t.rows, total: t.total, capped: t.capped, facts: t.facts,
      ai: look.ai, privateColumns: look.privateColumns, label: look.usesPeriod ? p.label : undefined, code,
    }));
    if (existing || runs.some((r) => r.t.note) || !canWrite(sources)) return done(reply(code));
    try {
      const checked = check(await ask(usage, writerMessages({ question, today: today(), sources }), { maxTokens: 500 }), sources, question);
      if (checked.ok) return done(reply(checked.text));
      console.warn("markr-ai writer rejected:", checked.why);
    } catch (e) {
      console.warn("markr-ai writer:", e instanceof Error ? e.message : e);
    }
    return done(reply(code));
  };

  const follow = async (what: "more" | "source") => {
    if (!last) return say(UNKNOWN);
    if (last.kind === "knowledge") return done(knowledgeReply(last.id, what));
    // A lookup about one person cannot be run again without them.
    if (last.kind === "member" || last.id.startsWith("person")) return done(memberFollow(what, last.kind === "member" ? last.person : undefined));
    if (what === "more") return await run(last.id, last.period, true);
    period = periodOf(last.period, chip);
    return done(topicSource(last.id, last.period));
  };

  /** By the words alone (and embeddings): the chat's own buttons, and when the planner cannot be reached. */
  const byWords = async () => {
    const asked = periodPhrase(question);
    period = periodOf(asked, chip);
    let unreadable = false;
    const [names, vectors] = await Promise.all([
      dir().then((list) => list.filter((m) => !m.deleted_at).map((m) => m.full_name ?? ""), () => { unreadable = true; return []; }),
      vectorsFor(question, usage),
    ]);
    const decision: Decision = decide(question, names, vectors);
    switch (decision.kind) {
      case "refuse": return say(REFUSE);
      case "knowledge": return done(knowledgeReply(decision.id, "first"));
      case "topic": return await run(decision.id, asked, wantsList(question));
      case "member": {
        const t = await namedMembers({ db, p: period, dir }, decision.names);
        return done({ text: sentence("member", t, period.label), tables: t.total ? [shown(t)] : [], id: memberId() });
      }
      case "person": return await lookUp([{ id: "person", person: decision.name }]);
      // Follow-ups were taken care of before.
      default: return say(unreadable ? UNREADABLE : UNKNOWN);
    }
  };

  try {
    const first = early(question, hardRefused);
    if (first?.kind === "refuse") return say(REFUSE);
    if (first?.kind === "follow") return await follow(first.ask);
    if (first) return say(UNKNOWN);

    // The chat's own buttons, and "is there a member called ...?" about somebody on the books, need no planner.
    if (isAsk(question)) return await byWords();
    const name = nameAsked(question);
    if (name && findPeople(name, await people()).status !== "none") return await lookUp([{ id: "person", person: name }]);

    let plan: Plan;
    try {
      const input = {
        question, earlier, hasLast: !!last, lastAbout: last && last.kind !== "member" ? last.id : undefined,
        today: today(), catalogue: CATALOGUE, help: HELP,
      };
      plan = readPlan(await ask(usage, plannerMessages(input), { maxTokens: 400, schema: PLAN_SCHEMA }), input);
    } catch (e) {
      console.warn("markr-ai planner:", e instanceof Error ? e.message : e);
      return await byWords();
    }
    switch (plan.kind) {
      case "refuse": return say(REFUSE);
      case "private": return say(PRIVATE);
      case "unknown": return say(UNKNOWN);
      case "help": return done(knowledgeReply(plan.id, "first"));
      case "lookup": return await lookUp(plan.lookups);
    }
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === "forbidden") throw e;
    console.error("markr-ai:", e instanceof Error ? e.message : e);
    return say(UNREADABLE);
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
      requested_by: user.id, feature_type: "GYM_ANALYSIS", model_name: CHAT, input_hash: await sha256(question.toLowerCase() + String(body.period ?? "")), status: "PENDING",
    }).select("id").single();
    const usage: Usage = { inTokens: 0, outTokens: 0, model: "none" };
    const finish = (status: "COMPLETED" | "FAILED", code?: string) => log?.id
      ? admin.from("ai_generation_logs").update({ status, completed_at: new Date().toISOString(), error_code: code ?? null, model_name: usage.model, input_tokens: usage.inTokens, output_tokens: usage.outTokens }).eq("id", log.id)
      : null;

    // Earlier questions only, never answers; one the guard would refuse is not passed on.
    const earlier = (Array.isArray(body.earlier) ? body.earlier : []).filter((q: unknown): q is string => typeof q === "string")
      .map((q: string) => q.trim().slice(0, 300)).filter((q: string) => q && q !== question.slice(0, 300) && !hardRefused(q)).slice(-4);
    let reply;
    try {
      reply = await answer(db, { question, chip: String(body.period ?? ""), last: parseId(body.last), earlier, pick: typeof body.pick === "string" ? body.pick : "" }, usage);
    } catch (e) {
      await finish("FAILED", (e as { code?: string }).code ?? "error");
      throw e;
    }
    await finish(reply.text === UNREADABLE ? "FAILED" : "COMPLETED", reply.text === UNREADABLE ? "data" : undefined);

    const { text, tables, id, page, more, guide, choices, period } = reply;
    const head = JSON.stringify({ tables, period: { from: period.from, to: period.to, label: period.label }, id, page, more, guide, choices });
    return new Response(`${head}\n${text}`, { headers: { ...cors, "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
  } catch (e) {
    const code = (e as { code?: string }).code ?? "error";
    console.error("markr-ai:", code, e instanceof Error ? e.message : e);
    return json({ success: false, error: code === "forbidden" ? "Insufficient permissions" : "markr. Intelligence could not answer. Try again." }, code === "forbidden" ? 403 : 502);
  }
});

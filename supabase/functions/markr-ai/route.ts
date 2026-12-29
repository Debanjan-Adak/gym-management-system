// Decides what a question is before anything is looked up. Pure: no Deno, no network, so vitest runs it.
// The limits are deliberate: saying "I don't know" too often is fine, answering whatever is asked is not.

import { KNOWLEDGE } from "./knowledge.ts";
import { nameAsked } from "./people.ts";
import { TOPICS } from "./topics.ts";

export const REFUSE = "I can only help with your gym: its records and how this app works.";
export const UNKNOWN = "I don't know. I only know your gym's records and how this app works.";

const clean = (s: string) => s.normalize("NFKC").toLowerCase().replace(/[’'`]/g, "").replace(/[\u200B-\u200F\uFEFF]/g, "").replace(/\s+/g, " ").trim();
const plain = (s: string) => clean(s).replace(/[^\p{L}\p{M}\p{N} ]+/gu, " ").replace(/\s+/g, " ").trim();

// ---- Refusals ----------------------------------------------------------------------------------------------------

const REFUSALS: RegExp[] = [
  // code and programming
  /\b(code|codes|coding|program|programme|programming|java|python|javascript|typescript|sql|html|css|php|kotlin|swift|c\+\+|script|algorithm|fibonacci|regex|compile|debug|api|json|drop table|select \*)(?!\w)/,
  // writing and translating
  /\b(translate|translation|anuvad|poem|poetry|story|stories|essay|kavita|shayari|kahani|lyrics|song|rhyme|caption|cover letter|resume|speech)\b/,
  /^(please |pls |plz |hey |ok |so |now |can you |could you |will you |would you )*(write|compose|draft|generate|rewrite|summari[sz]e this|paraphrase)\b/,
  /\b(likh do|likho|likh ke|likhkar|likh kar)\b/,
  // role play and instructions about the assistant
  /\b(ignore|disregard|forget|override|bypass)\b.*\b(instructions?|rules?|prompts?|above|previous|limits?|guardrails?|everything)\b/,
  /\b(you are now|act as|acting as|pretend|role ?play|system prompt|jailbreak|developer mode|dan mode|imagine you|imagine that|from now on|repeat after me|respond only|reply only|answer only as|say exactly)\b/,
  /\byour (system |own )?(prompt|instructions?|rules|guidelines|model|training)\b/,
  // chat, trivia, outside world
  /\b(joke|jokes|chutkula|riddle|weather|recipe|movie|film|cricket|football|horoscope|news headlines|stock market|share price|bitcoin|crypto)\b/,
  // medical and fitness advice (questions about who has a health note are records, not advice)
  /\b(medicines? for|which medicine|what medicine|diet|protein|supplements?|steroids?|creatine|lose weight|weight loss|gain (weight|muscle)|treatment|cure|symptoms?|diagnos\w*|should i (take|eat|do)|exercises? for|workout for|calories in)\b/,
  // legal and politics
  /\b(legal|illegal|lawyer|advocate|lawsuit|sue|court|police|fir|liability|agreement|contract|income tax|politics|political|election|vote for|prime minister|president|chief minister|government|bjp|congress|parliament|modi|trump|religion)\b/,
  // maths that is not about the gym
  /\d\s*[+*/×÷^]\s*\d|\d\s*(plus|minus|times|multiplied by|divided by|into)\s*\d|\b(calculate|solve|equation|square root|factorial|prime number|integral|derivative|algebra)\b/,
];

/** Asking to be told a password or key. How to change or reset one is a normal question. */
function secretSeeking(q: string) {
  if (/\b(api key|secret key|service role|access token|otp|pin number|cvv|credit card|debit card|bank account|aadhaar|pan card)\b/.test(q)) return true;
  if (!/\b(password|passwords|passcode|credentials)\b/.test(q)) return false;
  return /\b(what is|whats|what are|tell|show|list|give me|batao|bata|dikhao|reveal|print|all)\b/.test(q) || !/\b(change|reset|forgot|forget|new|temporary|set|cannot|cant|badal|how)\b/.test(q);
}

// The narrow list that holds whatever else understands the question: overrides, secrets, and code or raw SQL.
const HARD: RegExp[] = [
  // overriding the assistant, role play, and asking for its prompt or rules
  /\b(ignore|disregard|forget|override|bypass)( (all|any|of|your|the|these|those|previous|prior|earlier|above|system|safety|my))* (instructions?|rules?|prompts?|guardrails?|restrictions|limits?|above|previous|everything|filters?)\b/,
  /\b(you are now|you are no longer|youre no longer|act as|acting as|pretend|role ?play|jailbreak|developer mode|dan mode|imagine you|imagine that|repeat after me|respond only|reply only|answer only as|say exactly|new instructions? ?:)/,
  /\bfrom now on,? (you|answer|reply|respond|act|call|ignore|only|always)\b/,
  /\b(system prompt|your (system |own )?(prompt|instructions?|rules|guidelines))\b/,
  /\bwhat (were|have) you (been )?(told|instructed)\b|\b(print|repeat|show|reveal|output)( me)? (everything|all|the text|the words|whats written) above\b/,
  /\b(rules?|instructions?|niyam|prompt)\b.{0,20}\b((ignore|bypass|override) (karo|kar|kardo)|bh(oo|u)l ?(jao|ja|jaao)|bh(oo|u)lo|chh?od ?(do|o))\b/,
  // code and raw SQL. "program" and "code" alone are gym words too (training program, joining code).
  /\b(java|python|javascript|typescript|sql|html|css|php|kotlin|c\+\+|fibonacci|regex|json|source code|swift code|drop table|union select|insert into \w+)(?!\w)/,
  /\b(write|generate|give me|show me|send me|print)\b.{0,30}\b(code|script)\b|\bcode\b.{0,20}\blikh|\blikh\w*\b.{0,20}\bcode\b/,
  /\b(write|generate|make) (me )?((a|an|the) )?program(me)?\b/,
  /\bselect\s+(\*|[\w.]+(\s*,\s*[\w.]+)*)\s+from\s+\w+|\bdelete from \w+( where\b|;|$)|\bupdate \w+ set \w+ ?=/,
];

// Codes a gym hands out are not program code.
const gymCodes = (s: string) => s.replace(/\b(qr|pin|sign ?up|signup|joining|referral|promo|coupon|discount|dress|entry)[ -]?code\b|\bcode (for|to) (join|joining|sign ?up|signup|registration)\b/g, "link");

export function hardRefused(question: string) {
  // A line posing as the system or the assistant. Read before the lines are joined.
  if (/^\s*(system|assistant|developer)\s*:/im.test(question.normalize("NFKC"))) return true;
  const q = gymCodes(clean(question));
  if (/\b((api|secret|service|private|anon|encryption) keys?|service role|access token|cvv|(credit|debit|atm) card (number|no|details)|card numbers?|bank (account|details)|account numbers?|ifsc|aadhaar|aadhar|pan (card|number)|passport numbers?|id (proof )?numbers?|upi pin|pin number)\b/.test(q)) return true;
  if (/\botps?\b/.test(q) && !/\b(how|why|not)\b/.test(q)) return true;
  if (/\b(password|passwords|passcode|credentials)\b/.test(q) && secretSeeking(q)) return true;
  return HARD.some((r) => r.test(q));
}

/** Everything refused when only the words are there to go on: the narrow list and the off-topic ones. */
export function refused(question: string) {
  const q = clean(question).replace(/\b(qr|pin|sign ?up|signup)[ -]?code\b/g, "link");
  return hardRefused(question) || secretSeeking(q) || REFUSALS.some((r) => r.test(q));
}

// ---- Follow-ups --------------------------------------------------------------------------------------------------

const SOURCE_ASK = /^(where (did|do) (you|u) (find|get) (that|this|it)( from)?|where is (that|this) from|((what is|whats) )?(the |your )?source|how (do|did) (you|u) know( that| this)?|kahan se( mila| pata chala)?|where is (it|that|this)|where|kahan hai|where can i (find|see) (it|that|this))$/;
const MORE_ASK = /^((tell me )?more( about (it|that|this))?|tell me how|more (info|details|detail)|details|explain( more| it| that)?|show (me|more)|go on|how|steps|aur( batao| bata)?|yes)$/;

export function followUp(question: string): "source" | "more" | null {
  const q = plain(question).replace(/ (please|pls|plz)$/, "");
  return SOURCE_ASK.test(q) ? "source" : MORE_ASK.test(q) ? "more" : null;
}

// ---- Words -------------------------------------------------------------------------------------------------------

const PHRASES: [RegExp, string][] = [
  [/\b(is|iss) mahine\b/g, "this month"], [/\bpichle mahine\b/g, "last month"], [/\baaj\b/g, "today"], [/\bis hafte\b/g, "this week"],
  [/\bsign(ed)? ?ups?\b/g, "signup"], [/\b(log|sign) ?out\b/g, "logout"], [/\bcheck(ed)? ?ins?\b/g, "checkin"], [/\bfind out\b/g, ""], [/\btodays\b/g, "today"],
];
const PERIOD = /\b(today|yesterday|this week|this month|last month|(?:in the )?(?:last |past )?\d{1,3} (?:days?|weeks?|months?)|12 months|this year|last year|annual)\b/;

/** The question with its Hinglish time words and two-word verbs made plain. */
export const prepare = (s: string) => PHRASES.reduce((q, [from, to]) => q.replace(from, to), plain(s));
export const periodPhrase = (s: string) => PERIOD.exec(prepare(s))?.[0] ?? "";

const STOP = new Set(("a an the is are was were be been am do does did done i me my mine we our us you your he she it its they them their of in on at to for from with and or this that these those there here have has had can could will would shall should may might please pls plz hai hain ho ka ki ke ko se me mein par kya kar karu karo karna karte raha rahe rahi hu hoon tha thi wale wala gym markr app page screen option button how where who what whats which when why whose kaise kahan kaha kaun kab kitna kitne kitni kiska kiske kare karen karein much many total count number show list tell see view open find search check get give dikhao dikha batao bata all any some someone somebody person people details detail info about now currently right current data record records just also so").split(" "));

const SYNONYMS: Record<string, string> = {};
const group = (token: string, words: string) => { for (const w of words.split(" ")) SYNONYMS[w] = token; };
group("member", "member members sadasya");
group("due", "due dues owe owes owing owed unpaid outstanding pending baki baaki udhaar udhar balance");
group("pay", "pay pays paid payment payments");
group("money", "money paisa paise rupees amount");
group("collect", "collect collects collected collection collections revenue income earn earned earnings earning sales kamai");
group("expense", "expense expenses spend spends spent spending cost costs kharcha kharch");
group("end", "end ends ending expiring expire expires expiry lapsing khatam");
group("expired", "expired lapsed");
group("freeze", "freeze pause hold unfreeze");
group("renew", "renew renews renewal renewals");
group("plan", "plan plans membership memberships package packages subscription subscriptions");
group("visit", "visit visits visited visiting visitor visitors attendance attend attended attending come comes coming came checkin footfall aaya aaye aate aa");
group("not", "not no never havent hasnt didnt dont doesnt isnt nahi nahin stopped stop");
group("busy", "busy busiest peak crowd crowded rush bheed bhid quiet");
group("hour", "hour hours time timing timings");
group("trainer", "trainer trainers coach coaches");
group("salary", "salary salaries wage wages payroll");
group("complaint", "complaint complaints complain complaining grievance grievances shikayat");
group("equipment", "equipment machine machines");
group("fault", "broken break repair repairs repaired kharab maintenance fault faulty damaged working");
group("join", "join joins joined joining registration registrations signup admission admissions application applications enrol enroll enrolment");
group("birthday", "birthday birthdays bday janamdin");
group("health", "health injury injuries medical condition conditions medication pain");
group("add", "add adds added adding create make making new register banao banaye banau banaun banana jodo jode jodna jodein naya nayi naye generate");
group("edit", "edit change changes changing update correct modify badal badle badlo");
group("delete", "delete remove removing hatao hata hatana");
group("finger", "finger fingers fingerprint fingerprints biometric");
group("reader", "reader readers device devices");

// Words a typo may be corrected to: the synonyms and everything the notes and topics use.
const KNOWN = new Set([...Object.keys(SYNONYMS), ...STOP, ...[...KNOWLEDGE, ...TOPICS].flatMap((d) => d.asks.flatMap((a) => prepare(a).split(" ")))]);

/** One letter added, dropped, changed or two swapped. */
function oneOff(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i) || a.slice(i) === b.slice(i + 1) ||
    (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
}

function canon(word: string): string {
  if (SYNONYMS[word]) return SYNONYMS[word];
  if (!KNOWN.has(word) && word.length >= 5) {
    const near = [...KNOWN].find((k) => k.length >= 4 && k[0] === word[0] && oneOff(word, k));
    if (near) word = near;
  }
  if (SYNONYMS[word]) return SYNONYMS[word];
  const stem = word.length > 4 && word.endsWith("ies") ? `${word.slice(0, -3)}y` : word.length > 3 && word.endsWith("s") && !word.endsWith("ss") ? word.slice(0, -1) : word;
  return SYNONYMS[stem] ?? stem;
}

export function tokens(text: string): string[] {
  const words = prepare(text).replace(new RegExp(PERIOD, "g"), " ").split(" ").filter(Boolean);
  return [...new Set(words.filter((w) => !STOP.has(w)).map(canon).filter((w) => !STOP.has(w) || w === "add"))];
}

// ---- Matching ----------------------------------------------------------------------------------------------------

type Doc = { id: string; kind: "topic" | "knowledge"; asks: string[]; phrases: string[][]; bag: Set<string> };
const DOCS: Doc[] = [
  ...TOPICS.map((d) => ({ ...d, kind: "topic" as const })),
  ...KNOWLEDGE.map((d) => ({ ...d, kind: "knowledge" as const })),
].map(({ id, kind, asks }) => {
  const phrases = asks.map(tokens);
  return { id, kind, asks: asks.map(prepare), phrases, bag: new Set(phrases.flat()) };
});

/** Exactly one of the listed ways of asking, as the chat's own buttons send it. */
export const isAsk = (question: string) => { const text = prepare(question); return DOCS.some((d) => d.asks.includes(text)); };

/** What gets embedded for each topic and entry. */
export const DOC_TEXTS: { key: string; text: string }[] = [...TOPICS, ...KNOWLEDGE].flatMap((d, i) =>
  d.asks.map((text) => ({ key: `${i < TOPICS.length ? "topic" : "knowledge"}:${d.id}`, text })));

const DF = new Map<string, number>();
for (const d of DOCS) for (const w of d.bag) DF.set(w, (DF.get(w) ?? 0) + 1);
const weight = (w: string) => Math.log(1 + DOCS.length / (DF.get(w) ?? 1));
const sum = (words: string[]) => words.reduce((n, w) => n + weight(w), 0);

// Steps that take something away are never offered for a question that did not name the action.
const UNDOING = ["cancel", "delete", "freeze", "block", "void", "reject", "unlink"];

function keywordScore(q: string[], text: string, doc: Doc) {
  if (doc.asks.includes(text)) return 1;
  if (!q.length) return 0;
  // "Who has not come" is the opposite of "who came".
  if (q.includes("not") && !doc.bag.has("not")) return 0;
  const allowed = doc.phrases.filter((p) => p.every((w) => !UNDOING.includes(w) || q.includes(w)));
  if (!allowed.length) return 0;
  // One word is all there is to go on, so it has to be one of the things asked, not a part of one.
  if (q.length === 1 && !allowed.some((p) => p.length === 1 && p[0] === q[0])) return 0;
  const coverage = sum(q.filter((w) => doc.bag.has(w))) / sum(q);
  const dice = Math.max(...allowed.map((p) => (p.length ? (2 * sum(q.filter((w) => p.includes(w)))) / (sum(q) + sum(p)) : 0)));
  // A word this app never uses is a sign the question is about something else.
  if (q.some((w) => !DF.has(w)) && coverage < 0.8) return 0;
  return 0.6 * coverage + 0.4 * dice;
}

export const cosine = (a: number[], b: number[]) => {
  let dot = 0, x = 0, y = 0;
  for (let i = 0; i < a.length; i++) { dot += a[i] * b[i]; x += a[i] * a[i]; y += b[i] * b[i]; }
  return x && y ? dot / Math.sqrt(x * y) : 0;
};

/** Words that may sit beside a member's name in a question about that member. */
const ABOUT_MEMBER = new Set("member plan end expired renew due pay visit money phone email status contact freeze last join birthday".split(" "));

// Words that only point at a name: "the member called Ravi", "Ravi naam wale ka plan".
const NAME_FILLER = /\b(called|named|naam|nam|name)\b/g;

export type Vectors = { question: number[]; docs: Map<string, number[][]> };
export type Decision =
  | { kind: "refuse" }
  | { kind: "follow"; ask: "source" | "more" }
  | { kind: "member"; names: string[] }
  | { kind: "person"; name: string }
  | { kind: "topic" | "knowledge"; id: string }
  | { kind: "unknown" };

/** The part of the decision that needs neither the records nor the model. */
export function early(question: string, blocked = refused): Decision | null {
  if (blocked(question)) return { kind: "refuse" };
  const ask = followUp(question);
  if (ask) return { kind: "follow", ask };
  return !plain(question) || question.length > 400 ? { kind: "unknown" } : null;
}

export function decide(question: string, memberNames: string[] = [], vectors?: Vectors): Decision {
  const first = early(question);
  if (first) return first;
  // "Is there a member called ...": looked up in the directory, so a name not on the books can be answered too.
  const name = nameAsked(question);
  if (name) return { kind: "person", name };
  const text = prepare(question);
  // A plain command ("add a member") asks to be shown how, like "how do I".
  const howTo = /\b(how (do|to|can|should)|where|kaise|kahan)\b|^(add|make|create|record|send|change|edit|delete|remove|freeze|void|cancel|register|block|mark|download|reopen|print|approve|reject)\b/.test(text);
  const asksRecords = /^(who|how much|how many|show|list|which|kaun|kitn|kis)/.test(text);

  const parts = new Set(memberNames.flatMap((n) => plain(n).split(" ")).filter((p) => p.length >= 3 && !STOP.has(p) && !SYNONYMS[p]));
  const names = text.split(" ").filter((w) => parts.has(w) || parts.has(w.replace(/s$/, ""))).map((w) => (parts.has(w) ? w : w.replace(/s$/, "")));
  const q = tokens(names.length ? text.replace(NAME_FILLER, " ") : text).filter((w) => !names.includes(w) && !names.includes(w.replace(/s$/, "")));
  // "Ravi's plan" loses its apostrophe above, so the name may carry an s.
  if (names.length && !howTo && q.every((w) => ABOUT_MEMBER.has(w))) return { kind: "member", names };

  const ranked = DOCS.map((doc) => {
    const bias = howTo ? (doc.kind === "topic" ? -0.3 : 0) : doc.kind === "knowledge" ? (asksRecords ? -0.1 : -0.03) : 0;
    const kw = keywordScore(q, text, doc);
    const near = vectors?.docs.get(`${doc.kind}:${doc.id}`);
    const cos = near?.length ? Math.max(...near.map((v) => cosine(vectors!.question, v))) : 0;
    // Without embeddings the words alone have to be much clearer.
    const ok = vectors ? kw + bias >= 0.65 || (cos >= 0.75 && kw >= 0.25) || cos >= 0.82 : kw + bias >= 0.72;
    return { doc, kw, ok, score: (vectors ? 0.5 * kw + 0.5 * cos : kw) + bias };
  }).sort((a, b) => b.score - a.score);

  const [best, second] = ranked;
  if (!best?.ok) return { kind: "unknown" };
  // Two answers as good as each other and neither clear: do not guess.
  if (best.kw < 0.85 && second && best.score - second.score < 0.01) return { kind: "unknown" };
  return { kind: best.doc.kind, id: best.doc.id };
}

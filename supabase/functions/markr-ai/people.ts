// Finding a person by name, and reading a name out of "is there a member called ...?". Pure: no Deno, no network.
// A near spelling is only ever offered as a suggestion, never treated as the person asked for.

import { KNOWLEDGE } from "./knowledge.ts";
import { TOPICS } from "./topics.ts";

export type Person = { id: string; name: string; kind: "member" | "removed" | "staff" };
export type Found = { status: "one"; person: Person } | { status: "many"; people: Person[] } | { status: "none"; near: Person[] };

/** Possessive and punctuation gone, spaces single. Case and accents are kept here. */
const tidy = (s: string) => s.normalize("NFKC").replace(/[\u200B-\u200F\uFEFF]/g, "").replace(/[’'`]s(?![\p{L}\p{N}])/giu, "")
  .replace(/[’'`]/g, "").replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();

// Only the Latin accent marks go; vowel signs in other scripts are part of the name.
const fold = (s: string) => tidy(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").normalize("NFC").toLowerCase();

// ---- Finding -----------------------------------------------------------------------------------------------------

/** Letters added, dropped, changed or two swapped, counted. */
function distance(a: string, b: string) {
  const x = [...a], y = [...b];
  const d = x.map((_, i) => [i + 1]);
  const at = (i: number, j: number): number => (i < 0 ? j + 1 : j < 0 ? i + 1 : d[i][j]);
  for (let i = 0; i < x.length; i++) {
    for (let j = 0; j < y.length; j++) {
      let n = Math.min(at(i - 1, j) + 1, at(i, j - 1) + 1, at(i - 1, j - 1) + (x[i] === y[j] ? 0 : 1));
      if (i && j && x[i] === y[j - 1] && x[i - 1] === y[j]) n = Math.min(n, at(i - 2, j - 2) + 1);
      d[i][j] = n;
    }
  }
  return at(x.length - 1, y.length - 1);
}

/** How far the query is from a name, word by word. Infinity when any word is too far to be a slip. */
function slip(words: string[], name: string[]) {
  return words.reduce((total, w) => {
    const size = [...w].length;
    const best = Math.min(...name.map((n) => (n === w ? 0 : size < 3 ? Infinity : distance(w, n))));
    return total + (best <= (size >= 6 ? 2 : 1) ? best : Infinity);
  }, 0);
}

const current = (p: Person) => (p.kind === "removed" ? 1 : 0);

export function findPeople(query: string, all: Person[]): Found {
  const asked = fold(query);
  if (!asked) return { status: "none", near: [] };
  const people = all.map((person) => ({ person, full: fold(person.name), words: fold(person.name).split(" ") }));
  // "Ravis plan" may be a possessive without its apostrophe, so also try without the last s.
  const forms = [...new Set([asked, asked.split(" ").map((w) => (w.length > 3 ? w.replace(/s$/, "") : w)).join(" ")])];
  const tiers: ((q: string, p: (typeof people)[number]) => boolean)[] = [
    // One word that is somebody's whole name may still mean another who shares it, so only two or more win alone.
    (q, p) => q.includes(" ") && p.full === q,
    (q, p) => q.split(" ").every((w) => p.words.includes(w)),
    (q, p) => q.split(" ").every((w) => p.words.some((n) => n === w || (w.length >= 3 && n.startsWith(w)))),
  ];
  for (const matches of tiers) {
    for (const q of forms) {
      const hit = people.filter((p) => matches(q, p))
        .sort((a, b) => Number(b.full === q) - Number(a.full === q) || current(a.person) - current(b.person)).map((p) => p.person);
      if (hit.length) return hit.length === 1 ? { status: "one", person: hit[0] } : { status: "many", people: hit };
    }
  }
  const near = people.map((p) => ({ person: p.person, far: Math.min(...forms.map((q) => slip(q.split(" "), p.words))) }))
    .filter((p) => p.far < Infinity)
    .sort((a, b) => a.far - b.far || current(a.person) - current(b.person));
  return { status: "none", near: near.slice(0, 3).map((p) => p.person) };
}

// ---- Reading a name out of a question ----------------------------------------------------------------------------

const set = (words: string) => new Set(words.split(" "));

// A phrase holding one of these is a sentence, not a name.
const JOINING = set("a an the is are was were and or with without who whom whose which what where when why how no not of in on at to for from by has have had there here this that these those he she it they them his her their my our your me we you i ka ki ke ko se hai hain jo jiska called named naam name");

// Everything the app's own notes and lookups talk about, and other things a gym has. None of it is taken for a name.
const ORDINARY = new Set([
  ...JOINING,
  ...[...KNOWLEDGE, ...TOPICS].flatMap((d) => d.asks.flatMap((a) => fold(a).split(" "))),
  ...set("any some all one anyone someone somebody anybody nobody everyone person people guy girl man woman male female lady boy client clients customer customers member members staff trainer trainers new old active inactive expired frozen removed deleted pending unpaid overdue due dues defaulter defaulters complaint complaints problem problems issue issues error doubt question way option feature plan plans offer offers discount discounts holiday holidays class classes batch batches slot slots shift shifts birthday birthdays payment payments bill bills expense expenses profit loss report reports data record records list total today yesterday tomorrow week month year morning evening night time sauna steam shower showers locker lockers parking pool swimming cafe wifi ac cardio weights treadmill dumbbell dumbbells zumba yoga crossfit aerobics boxing dance bench rack rope bike cycle mirror water towel music receptionist reception cleaner manager owner gym branch equipment machine machines section room area service services facility facilities lounge floor studio bar ladies gents changing massage physio store shop naya nayi naye purana kitne kitna koi kaun sab aur bhi"),
]);

const WORD = String.raw`[\p{L}\p{M}]+`;
const NAME = String.raw`(?<name>${WORD}(?: ${WORD}){0,3}?)`;
const WHO = "(?:member|person|someone|somebody|anyone|anybody|client|customer|staff member|staff|trainer|guy|girl)";
const THERE = "(?:(?:is|was) there|do (?:we|you|i) have|have we got)";
const MARK = "(?:called|named|by the name of|by the name|with the name|whose name is)";
const rx = (s: string) => new RegExp(`^${s}$`, "iu");

// The question itself says a name follows.
const MARKED = [
  rx(`(?:${THERE} )?(?:(?:a|an|any) )?${WHO} ${MARK} ${NAME}`),
  rx(`(?:find|search for|search|look up|lookup) (?:(?:a|the) )?(?:${WHO} )?${MARK} ${NAME}`),
  rx(`(?:koi )?${NAME} (?:naam|name) (?:ka|ki|ke)(?: koi)?(?: (?:member|banda|bandi|insaan|aadmi|ladka|ladki|trainer|staff))?(?: (?:hai|he))?`),
  rx(`(?:koi )?(?:member|banda|staff|trainer) (?:hai )?(?:jiska|jinka) (?:naam|name) ${NAME}(?: (?:hai|he))?`),
];
// Only the shape suggests a name, so every word has to be one the app never uses.
const BARE = [
  rx(`${THERE} (?:a|an|any) member ${NAME}`),
  rx(`do (?:we|you|i) have (?:a|an) ${NAME}`),
  rx(`is ${NAME} (?:(?:a|our|my) )?(?:member|trainer|staff|staff member)`),
  rx(`is ${NAME} one of (?:our|my|the) (?:members|trainers|staff)`),
  rx(`(?:koi )?${NAME} (?:(?:hamara|humara|apna) )?member (?:hai|he)`),
  rx(`(?:find|search for|search|look up|lookup) (?:(?:a|the) )?(?:(?:member|person) )?${NAME}`),
];

/** The name in a question asking whether somebody is on the books, or null. */
export function nameAsked(question: string): string | null {
  const q = tidy(question)
    .replace(/^(?:(?:please|pls|plz|hey|hi|ok|okay|so|and|kya|can you|could you|tell me if|tell me|check if|check whether|do you know if) )+/i, "")
    .replace(/(?: (?:please|pls|plz|kya|bhai|or not|here|(?:in|at) (?:the|our|my|this) gym|of (?:the|our|my|this) gym))+$/i, "");
  for (const [list, marked] of [[MARKED, true], [BARE, false]] as const) {
    for (const shape of list) {
      const name = shape.exec(q)?.groups?.name;
      if (!name) continue;
      const words = fold(name).split(" ");
      // A marked name may hold an app word in the middle, never at either end: "called Ravi phone number" is more than a name.
      if (!words.some((w) => JOINING.has(w)) && !(marked ? [words[0], words[words.length - 1]] : words).some((w) => ORDINARY.has(w))) return name;
    }
  }
  return null;
}

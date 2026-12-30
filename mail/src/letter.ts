/** What a person writes, from the first word until it leaves, and the quiet questions asked before it goes. */
import type { LeakFound, LeakSeen } from "./leaks.js"; import type { Marked, Secrecy } from "./secrecy.js"; import { domainOf, isAddress, plain, type Person } from "./address.js";
import { MailError } from "./company.js";
import { htmlWords } from "./mime.js"; import type { LockWish } from "./lock.js"; import type { PollWish } from "./poll.js";

export interface LetterFile { key: string; name: string; type: string; size: number; cid?: string }
export interface Letter {
  from: string; name: string; to: Person[]; cc: Person[]; bcc: Person[]; replyTo: Person[]; subject: string; text: string; html: string; files: LetterFile[];
  answers: string; refs: string[];                       // the email this one answers, and the names of the whole conversation
  /** A signature of this mailbox, "" for none, or nothing for the usual one. */ signature?: string; /** The older email under the answer. */ quote?: { text: string; html: string }; /** Words only, no styling. */ plain?: boolean; /** Public, internal or secret, as the writer chose; nothing: as the company starts, or as the email it answers. */ secrecy?: Secrecy | ""; /** The email this one passes on, by its id in this mailbox. */ passes?: string; /** Fully locked in the writer's browser: the only file is the locked email itself, and nothing else of it is known here. */ full?: "pgp" | "smime" | null;
  every?: "day" | "week" | "month";                      // sent again and again until it is called back
  /** One of many: the link that stops it, and the words around it in the writer's language. */ stop?: { link: string; why: string; stop: string }; /** How long after it left it comes back when nobody answered. */ remind?: number; /** Asks the other side to say when it is read; they decide. */ receipt?: boolean;
  /** What the calendars of the people it goes to have to know. Only the engine writes this. */ calendar?: { method: string; text: string };
  /** Only a notice with a link travels; the email itself stays here and opens with a code or a password. */ lock?: LockWish; /** A question to everybody it goes to. */ poll?: PollWish;
  /** Somebody looks at it before it leaves: which check, and who was asked. Only the engine writes these four. */ check?: string; asks?: string[]; passed?: { by: string; at: number }; /** What the look for leaks found in one version of it. Only the engine writes this. */ leak?: LeakSeen; /** Sent back by whoever looked at it, with their words. */ back?: { by: string; words: string; at: number };
  /** It waits although it was sent: over the number of today, until a person has looked, or because the whole app has sent enough today. */ waits?: "grow" | "look" | "busy"; /** Written over the same draft as another email, on another device: which one. Only the engine writes this. */ apart?: string; /** The device that saved it last, by the name it gave for a copy of its own: when it asks again because an answer got lost, nobody else has changed anything. */ hand?: string;
  counted?: number; sent?: number;                       // filled in when it is sent
}
/** The lines above the words. */
export type Head = Pick<Letter, "subject" | "to" | "cc" | "bcc">;
export type LetterState = "draft" | "waiting" | "asking" | "leaving" | "many";
export interface LetterRow { id: string; state: LetterState; version: number; made: number; changed: number; due: number | null; later: boolean; letter: Letter }
export interface SendLimits { day: number | null; month: number | null }
/** going: on its way; late: that server asked us to wait, we keep trying; there: taken by the other side; refused: it will not arrive. */
export interface Trip { address: string; state: "going" | "late" | "there" | "refused"; hidden?: boolean; code?: number; words?: string; at?: number; /** When they said they had read it. */ seen?: number; /** When it was taken back from them. */ back?: number; /** Over a locked line, or an open one; left out where nobody can know. */ locked?: boolean }
export { whyOf, type Why } from "./cause.js";
export const MOST_PEOPLE = 500;
export const noLetter = (): Letter => ({ from: "", name: "", to: [], cc: [], bcc: [], replyTo: [], subject: "", text: "", html: "", files: [], answers: "", refs: [] });
export const addressesIn = (l: Letter): string[] => [...new Set([...l.to, ...l.cc, ...l.bcc].map((p) => plain(p.address)).filter(Boolean))];

/** What stops an email from leaving at all. */
export function checkLetter(l: Letter, mine: string[]): void {
  const no = (code: string, detail = ""): never => { throw new MailError(code, detail); };
  if (!mine.includes(plain(l.from))) no("from_not_yours", l.from);
  for (const p of [...l.to, ...l.cc, ...l.bcc, ...l.replyTo]) if (!isAddress(plain(p.address))) no("address_wrong", p.address);
  const n = addressesIn(l).length; if (!n) no("nobody"); if (n > MOST_PEOPLE) no("people_too_many", String(MOST_PEOPLE));
}
export interface Question { /** What stands in it that may not simply leave, and what happens then. */ found?: LeakFound[]; how?: LeakSeen["does"]; /** What the secrecy mark of the email asks for. */ marked?: Marked; ask: "went" | "answered" | "given" | "hole" | "leak" | "mark" | "open_line" | "file_forgotten" | "first_time" | "look_alike" | "outside" | "reply_all" | "subject_empty" | "empty" | "fake_answer" | "other_for_name" | "money"; address?: string; near?: string; count?: number; /** When that was. */ at?: number }
/** The next time for an email that repeats: the same hour on the person's own clock, also when the clocks change, and the last day of a
 * month that is too short. */
export function nextTime(at: number, every: "day" | "week" | "month", zone: string): number {
  const parts = (t: number): number[] => { const p = new Intl.DateTimeFormat("en-GB", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).formatToParts(t), g = (k: string): number => Number(p.find((x) => x.type === k)!.value); return [g("year"), g("month"), g("day"), g("hour"), g("minute"), g("second")]; };
  const [y, m, d, h, i, s] = parts(at) as [number, number, number, number, number, number], day = every === "month" ? Math.min(d, new Date(Date.UTC(y, m + 1, 0)).getUTCDate()) : d + (every === "week" ? 7 : 1), want = Date.UTC(y, every === "month" ? m : m - 1, day, h, i, s);
  let t = want; for (let k = 0; k < 3; k++) { const [a, b, c, e, f, g] = parts(t) as [number, number, number, number, number, number], off = Date.UTC(a, b - 1, c, e, f, g) - want; if (!off) break; t -= off; } return t;
}
/** How many letters must change to make one word of the other, up to 2. */
export function apart(a: string, b: string): number {
  if (a === b) return 0; if (Math.abs(a.length - b.length) > 1) return 3; let i = 0, x = a.length, y = b.length; while (i < x && i < y && a[i] === b[i]) i++; while (x > i && y > i && a[x - 1] === b[y - 1]) { x--; y--; }
  const l = x - i, r = y - i; if (l <= 1 && r <= 1) return 1; return l === 2 && r === 2 && a[i] === b[i + 1] && a[i + 1] === b[i] ? 1 : 3;                  // one letter other, more, less, or two swapped
}
/** The questions a careful colleague would ask before an email goes. None of them stops anything. `fileWords` are the words for
 * "attached" in the reader's languages; `people` are those written to before, with how often. */
export function questions(l: Letter, x: { ours: string[]; people: { address: string; went: number; name?: string }[]; fileWords?: string[]; answersFake?: boolean; /** The end of an account nobody has checked yet. */ money?: string }): Question[] {
  const out: Question[] = [], who = addressesIn(l), known = new Map(x.people.map((p) => [p.address, p.went])), own = (l.text || htmlWords(l.html)).split("\n").filter((s) => !s.trimStart().startsWith(">")).join("\n").toLocaleLowerCase();
  if (x.answersFake) out.push({ ask: "fake_answer" }); if (x.money) out.push({ ask: "money", near: x.money });
  const hole = /\{\{\s*([^{}|]{1,60}?)\s*(?:\|[^{}]{0,200})?\}\}/u.exec(`${l.subject}\n${own}`); if (hole) out.push({ ask: "hole", near: hole[0].replace(/^\{\{\s*|\s*(?:\|.*)?\}\}$/g, "") });
  if (!l.subject.trim()) out.push({ ask: "subject_empty" }); if (!own.trim() && !l.files.length) out.push({ ask: "empty" });
  if (!l.files.length && (x.fileWords ?? []).some((w) => w && (/^[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}\s'-]+$/u.test(w) ? new RegExp(`(^|[^\\p{L}])${w}($|[^\\p{L}])`, "iu").test(own) : own.includes(w)))) out.push({ ask: "file_forgotten" });
  for (const a of who) {
    if (known.get(a) || x.ours.includes(domainOf(a))) { if (known.get(a) || !x.people.some((p) => p.went > 0 && apart(a, p.address) === 1)) continue; }
    const near = x.people.filter((p) => p.went > 0 && p.address !== a && apart(a, p.address) === 1).sort((p, q) => q.went - p.went)[0];
    const said = [...l.to, ...l.cc, ...l.bcc].find((p) => plain(p.address) === a)?.name.trim().toLocaleLowerCase() ?? "", usual = said ? x.people.filter((p) => p.went > 0 && p.address !== a && p.name?.trim().toLocaleLowerCase() === said).sort((p, q) => q.went - p.went)[0] : undefined;
    if (usual && !near) { out.push({ ask: "other_for_name", address: a, near: usual.address }); continue; }
    if (near) out.push({ ask: "look_alike", address: a, near: near.address }); else out.push({ ask: "first_time", address: a });
  }
  const outside = who.filter((a) => !x.ours.includes(domainOf(a))); if (outside.length && outside.length < who.length) out.push({ ask: "outside", count: outside.length, address: outside[0]! });
  if (l.answers && who.length > 10) out.push({ ask: "reply_all", count: who.length });
  return out;
}

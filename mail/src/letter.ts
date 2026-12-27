/** What a person writes, from the first word until it leaves, and the quiet questions asked before it goes. */
import { domainOf, isAddress, plain, type Person } from "./address.js";
import { MailError } from "./company.js";
import { htmlWords } from "./mime.js";

export interface LetterFile { key: string; name: string; type: string; size: number; cid?: string }
export interface Letter {
  from: string; name: string; to: Person[]; cc: Person[]; bcc: Person[]; replyTo: Person[]; subject: string; text: string; html: string; files: LetterFile[];
  answers: string; refs: string[];                       // the email this one answers, and the names of the whole conversation
  counted?: number; sent?: number;                       // filled in when it is sent
}
export type LetterState = "draft" | "waiting" | "leaving";
export interface LetterRow { id: string; state: LetterState; version: number; made: number; changed: number; due: number | null; later: boolean; letter: Letter }
export interface SendLimits { day: number | null; month: number | null }
/** going: on its way; late: that server asked us to wait, we keep trying; there: taken by the other side; refused: it will not arrive. */
export interface Trip { address: string; state: "going" | "late" | "there" | "refused"; hidden?: boolean; code?: number; words?: string; at?: number }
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
export interface Question { ask: "file_forgotten" | "first_time" | "look_alike" | "outside" | "reply_all" | "subject_empty" | "empty" | "fake_answer"; address?: string; near?: string; count?: number }
/** How many letters must change to make one word of the other, up to 2. */
export function apart(a: string, b: string): number {
  if (a === b) return 0; if (Math.abs(a.length - b.length) > 1) return 3; let i = 0, x = a.length, y = b.length; while (i < x && i < y && a[i] === b[i]) i++; while (x > i && y > i && a[x - 1] === b[y - 1]) { x--; y--; }
  const l = x - i, r = y - i; if (l <= 1 && r <= 1) return 1; return l === 2 && r === 2 && a[i] === b[i + 1] && a[i + 1] === b[i] ? 1 : 3;                  // one letter other, more, less, or two swapped
}
/** The questions a careful colleague would ask before an email goes. None of them stops anything. `fileWords` are the words for
 * "attached" in the reader's languages; `people` are those written to before, with how often. */
export function questions(l: Letter, x: { ours: string[]; people: { address: string; went: number }[]; fileWords?: string[]; answersFake?: boolean }): Question[] {
  const out: Question[] = [], who = addressesIn(l), known = new Map(x.people.map((p) => [p.address, p.went])), own = (l.text || htmlWords(l.html)).split("\n").filter((s) => !s.trimStart().startsWith(">")).join("\n").toLocaleLowerCase();
  if (x.answersFake) out.push({ ask: "fake_answer" });
  if (!l.subject.trim()) out.push({ ask: "subject_empty" }); if (!own.trim() && !l.files.length) out.push({ ask: "empty" });
  if (!l.files.length && (x.fileWords ?? []).some((w) => w && (/^[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}\s'-]+$/u.test(w) ? new RegExp(`(^|[^\\p{L}])${w.replace(/[-]/g, "\\-")}($|[^\\p{L}])`, "iu").test(own) : own.includes(w)))) out.push({ ask: "file_forgotten" });
  for (const a of who) {
    if (known.get(a) || x.ours.includes(domainOf(a))) { if (known.get(a) || !x.people.some((p) => p.went > 0 && apart(a, p.address) === 1)) continue; }
    const near = x.people.filter((p) => p.went > 0 && p.address !== a && apart(a, p.address) === 1).sort((p, q) => q.went - p.went)[0];
    if (near) out.push({ ask: "look_alike", address: a, near: near.address }); else out.push({ ask: "first_time", address: a });
  }
  const outside = who.filter((a) => !x.ours.includes(domainOf(a))); if (outside.length && outside.length < who.length) out.push({ ask: "outside", count: outside.length, address: outside[0]! });
  if (l.answers && who.length > 10) out.push({ ask: "reply_all", count: who.length });
  return out;
}

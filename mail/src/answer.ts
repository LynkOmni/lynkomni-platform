/** Ask your inbox: a question in a person's own words is answered from their own emails, and every answer shows the email it stands in.
 * First the question becomes words to search for, then the mailbox itself finds the emails, and only those are read. An answer counts only when the
 * words it leans on really stand in one of them: otherwise nothing was found, and that is what it says. Nothing in an email can give an order here. */
import { spaced } from "./search.js";
import { small } from "./language.js";
import { guard, put, strange, Veil, type Smart } from "./smart.js";

export interface Seek { words: string[]; after: string; before: string }
/** One email that may hold the answer, with the part of it that is about the question. */
export interface Read { at: number; mine: boolean; who: string; subject: string; words: string; code: string; file: string; part: string }
export interface Answered { text: string; check: string[]; from: { n: number; quote: string; file: boolean }[] }
/** How many emails are read for one question, and how much of each. */
export const READ_MOST = 12;
const EACH = 4200, DAY = /^\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])$/;
const day = (at: number): string => new Date(at).toISOString().slice(0, 10);

/** The words of a question worth searching for: not the small ones every sentence has. */
export function ownWords(q: string): string[] { return [...new Set((q.normalize("NFKC").toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}'’.-]*/gu) ?? []).map((w) => w.replace(/^['’.-]+|['’.-]+$/g, "").replace(/['’]s$/, "")).filter((w) => w && !small(w) && (w.length > 2 || /\p{N}|[^\p{Script=Latin}]/u.test(w))))].slice(0, 20); }
/** The question as it goes to the word index: any of these words, and longer ones by their beginning, so "contract" finds "contracts". */
export function askFor(words: string[]): string { return [...new Set(words.map((w) => { const t = spaced(w).replace(/"/g, " ").replace(/\s+/g, " ").trim(); return /[\p{L}\p{N}]/u.test(t) ? `"${t}"${!t.includes(" ") && [...t].length > 3 ? "*" : ""}` : ""; }).filter(Boolean))].slice(0, 40).join(" OR "); }

/** What to search for. A model knows other words for the same thing, also in the other languages of the mailbox. */
export async function helpSeek(s: Smart, q: string, langs: string[], now: number): Promise<Seek> {
  const v = new Veil(), g = await put(s, { task: "seek", rules: `${guard(v.mark)}\nThe person asks something that may stand in their own emails. Don't answer it. Give the words to search their mailbox with, each on its own line: names and figures from the question, the most telling words, and other words for the same thing${langs.length ? `, also in these languages: ${langs.join(", ")}` : ""}. At most 14 lines and nothing else. Today is ${day(now)}. Only if the question itself names a time the email was sent in, add the lines after:YYYY-MM-DD and before:YYYY-MM-DD.`, person: v.hide(q), read: "", most: 600 });
  const out: Seek = { words: [], after: "", before: "" };
  for (const l of v.show(g.text).split("\n").slice(0, 30)) { const m = /^\W*(after|before)\s*:\s*(\d{4}-\d{2}-\d{2})\W*$/i.exec(l); if (m) { if (DAY.test(m[2]!)) out[m[1]!.toLowerCase() as "after"] = m[2]!; continue; } const w = l.replace(/^\s*(?:[-*•–]|\d{1,2}[.)])\s+/, "").replace(/^["'“”]+|["'“”,.;]+$/g, "").trim(); if (w && w.length <= 60 && w.split(/\s+/).length <= 5 && out.words.length < 16) out.words.push(w); }
  if (out.after && out.before && out.after >= out.before) out.after = out.before = ""; return out;
}

/** The part of a long text that is about the question: its beginning, and the places where most of the words stand. */
export function around(text: string, words: string[], most = EACH): string {
  const t = text.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim(); if (t.length <= most) return t; const low = t.toLowerCase(), size = 700, score = new Map<number, Set<string>>();
  for (const w of words.map((x) => x.toLowerCase()).filter((x) => x.length > 1)) for (let i = low.indexOf(w), n = 0; i >= 0 && n < 60; i = low.indexOf(w, i + w.length), n++) { const k = Math.floor(i / size); if (!score.has(k)) score.set(k, new Set()); score.get(k)!.add(w); }
  const take = new Set([0]); for (const [k] of [...score].sort((a, b) => b[1].size - a[1].size || a[0] - b[0])) { for (const j of [k, k + 1, k - 1]) if (j >= 0 && j * size < t.length && take.size * size < most) take.add(j); if (take.size * size >= most) break; }
  const l = [...take].sort((a, b) => a - b); return l.map((k, i) => `${i && l[i - 1] !== k - 1 ? "\n...\n" : ""}${t.slice(k * size, (k + 1) * size)}`).join("");
}

const bare = (s: string): string => s.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, "");
/** Whether these words really stand there. A gap may be left out with dots; every part around it must stand there, in its order. */
export function stands(quote: string, text: string): boolean { const l = quote.split(/\.{3}|…|\[\.\.\.\]/).map(bare).filter(Boolean), t = bare(text); if (!l.length || Math.max(...l.map((x) => x.length)) < (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Thai}]/u.test(quote) ? 3 : 6)) return false; let at = 0; for (const p of l) { const i = t.indexOf(p, at); if (i < 0) return false; at = i + p.length; } return true; }

/** The answer, or null when it stands in none of the emails. */
export async function helpAnswer(s: Smart, q: string, l: Read[], now: number): Promise<Answered | null> {
  if (!l.length) return null; const v = new Veil(), head = (m: Read): string => `${m.mine ? "written by the person" : `from ${m.who}`}, ${day(m.at)}, subject: ${m.subject}`;
  const read = l.map((m, i) => `EMAIL ${i + 1}, ${v.hide(head(m))}\n${v.hide(m.words, m.code)}${m.part ? `\nIN THE FILE ${m.file}:\n${v.hide(m.part)}` : ""}`).join("\n\n=====\n\n");
  const g = await put(s, { task: "ask", rules: `${guard(v.mark)}\nAnswer the person's question only from the emails between the signs, never from anything else you know. Today is ${day(now)}. Where two emails disagree, the newer one counts, and say so. Give exactly this and nothing else:\nANSWER: the answer in one to three short sentences, in the language of the question\nFROM 2: "the words of email 2 that show it, copied exactly as they stand there"\nwith one FROM line for each email the answer rests on. When the emails don't hold the answer, or only something like it, give the single word NOTHING.`, person: v.hide(q), read: `<${v.mark}>\n${read}\n</${v.mark}>`, most: 2000 });
  if (/^\W*NOTHING\b/i.test(g.text)) return null; const rest: string[] = [], from: Answered["from"] = [];
  for (const line of g.text.split("\n")) { const m = /^\W*FROM\s*(?:EMAIL\s*)?#?(\d{1,2})\W*?[:\-–]\s*(.*)$/i.exec(line); if (!m) { rest.push(line); continue; } const n = Number(m[1]) - 1, e = l[n], quote = v.show(m[2]!).replace(/^["'“”„«»\s]+|["'“”„«»\s]+$/g, ""); if (!e || from.some((x) => x.n === n)) continue; const word = stands(quote, `${e.subject}\n${e.words}`), file = !word && !!e.part && stands(quote, e.part); if (word || file) from.push({ n, quote: quote.slice(0, 400), file }); }
  const text = v.show(rest.join("\n").replace(/^\W*ANSWER\s*:\s*/i, "")).slice(0, 1500); if (!text || !from.length || /^\W*NOTHING\b/i.test(text)) return null;
  return { text, from, check: strange(text, q, day(now), ...from.map((f) => { const e = l[f.n]!; return `${head(e)}\n${new Date(e.at).toUTCString()}\n${e.words}\n${e.part}`; })) };
}

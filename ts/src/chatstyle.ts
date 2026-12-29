/** Bold words, bulleted and numbered lines in a chat message, drawn from the marks a person typed (core/chat_desk.py plain is the
 *  reference for reading a message without them). The words themselves are drawn by `words`, which escapes them and may make links. */
import { DK_BOLD } from "./chatdesk.js";

type Words = (text: string) => string;
const csBold = (line: string, words: Words): string => {
  let html = "", from = 0;
  for (const m of line.matchAll(DK_BOLD)) { const at = m.index + m[1]!.length; html += words(line.slice(from, at)) + `<strong>${words(m[2]!)}</strong>`; from = m.index + m[0].length; }
  return html + words(line.slice(from));
};
const csKind = (line: string): "ul" | "ol" | "" => (/^\s*[-\u2022] \s*\S/.test(line) ? "ul" : /^\s*\d{1,2}[.)] \s*\S/.test(line) ? "ol" : "");
/** The message as it is shown. One numbered line alone stays as it was typed: it is more often a date or a price than a list. */
export function chatStyled(text: string, words: Words): string {
  const lines = text.split("\n"); let html = "", plain: string[] = [];
  const flush = (): void => { if (plain.length) html += plain.map((x) => csBold(x, words)).join("\n"); plain = []; };
  for (let i = 0; i < lines.length; i++) {
    const kind = csKind(lines[i]!); let to = i; while (kind && to + 1 < lines.length && csKind(lines[to + 1]!) === kind) to++;
    if (!kind || (kind === "ol" && to === i)) { plain.push(lines[i]!); continue; }
    flush(); const first = kind === "ol" ? parseInt(lines[i]!.trim(), 10) : 1;
    html += `<${kind} data-order="fixed" data-why="steps"${first !== 1 ? ` start="${first}"` : ""}>${lines.slice(i, to + 1).map((x) => `<li>${csBold(x.replace(/^\s*(?:[-\u2022]|\d{1,2}[.)]) \s*/, ""), words)}</li>`).join("")}</${kind}>`; i = to;
  }
  flush(); return html;
}
/** Puts a mark on the chosen words of a message being written, or takes it off again. Lines are marked whole. */
export function chatMark(text: string, a: number, b: number, kind: "bold" | "list" | "steps"): { text: string; a: number; b: number } {
  if (kind === "bold") {
    const part = text.slice(a, b), left = part.length - part.trimStart().length, right = part.length - part.trimEnd().length; a += left; b = Math.max(a, b - right);
    if (text[a - 1] === "*" && text[b] === "*") return { text: text.slice(0, a - 1) + text.slice(a, b) + text.slice(b + 1), a: a - 1, b: b - 1 };
    return { text: `${text.slice(0, a)}*${text.slice(a, b)}*${text.slice(b)}`, a: a + 1, b: b + 1 };
  }
  const from = text.lastIndexOf("\n", a - 1) + 1, end = text.indexOf("\n", b), to = end < 0 ? text.length : end, want = kind === "list" ? "ul" : "ol", was = text.slice(from, to).split("\n"), off = was.every((x) => csKind(`${x}x`) === want);
  const now = was.map((x, i) => { const bare = x.replace(/^\s*(?:[-\u2022]|\d{1,2}[.)]) ?/, ""); return off ? bare : kind === "list" ? `- ${bare}` : `${i + 1}. ${bare}`; }).join("\n");
  return { text: text.slice(0, from) + now + text.slice(to), a: was.length > 1 ? from : from + now.length, b: from + now.length };
}
/** What a person is looking for while they write: "/" and the start of a saved reply, or "@" and the start of a name. */
export function chatAsk(before: string): { sign: "/" | "@"; words: string } | null {
  const m = /(?:^|\s)([/@])([^\s/@]{0,30})$/u.exec(before); return m ? { sign: m[1] as "/" | "@", words: m[2]! } : null;
}
/** The things whose name or words fit, those whose name begins so first. */
export function chatFits<X extends { name: string; more?: string }>(all: readonly X[], words: string, most = 6): X[] {
  const w = words.toLowerCase(), rank = (x: X): number => (x.name.toLowerCase().startsWith(w) ? 0 : x.name.toLowerCase().includes(w) ? 1 : (x.more ?? "").toLowerCase().includes(w) ? 2 : 3);
  return all.map((x) => ({ x, r: rank(x) })).filter((y) => y.r < 3).sort((p, q) => p.r - q.r).slice(0, most).map((y) => y.x);
}
/** Languages in which the same word twice in a row is nearly always a slip; in others ("nous nous", "die die") it can be right. */
const CS_TWICE = new Set(["en", "es", "it", "nl", "pl", "pt", "sv", "nb"]);
export interface ChatSlip { kind: "twice" | "name"; at: number; to: number; was: string; put: string }
/** One letter more, fewer, other, or two that changed places. */
function csNear(a: string, b: string): boolean {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++;
  const x = a.slice(i), y = b.slice(i); return x.slice(1) === y.slice(1) || x === y.slice(1) || x.slice(1) === y || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
}
/** A look over an answer before it goes: a word written twice, and a name of the customer or the business that is nearly right. It only suggests. */
export function chatSlips(text: string, names: readonly string[], lang: string): ChatSlip[] {
  const out: ChatSlip[] = [], words = [...text.matchAll(/[\p{L}\p{M}'\u2019-]+/gu)].map((m) => ({ w: m[0], at: m.index, to: m.index + m[0].length })), known = names.flatMap((n) => n.split(/\s+/)).filter((n) => [...n].length >= 5);
  words.forEach((x, i) => {
    const p = words[i - 1], w = x.w.toLowerCase();
    if (p && CS_TWICE.has(lang.split("-")[0]!) && p.w.toLowerCase() === w && w.length > 1 && /^ +$/.test(text.slice(p.to, x.at)) && !(w === "had" || w === "that")) out.push({ kind: "twice", at: p.to, to: x.to, was: x.w, put: "" });
    const n = known.some((k) => k.toLowerCase() === w) ? undefined : known.find((k) => csNear(k.toLowerCase(), w)); if (n) out.push({ kind: "name", at: x.at, to: x.to, was: x.w, put: n });
  });
  return out;
}

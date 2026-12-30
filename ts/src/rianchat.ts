/** Open chat with LynkRian: the port of core/rian_chat.py. A conversation as plain data, an answer shown sentence by sentence and only once
 *  its figures are checked, a long chat that keeps an early detail, files as content, history by plan, deleting from every store, and Turn
 *  this into a draft. Rules: catalog/rian-chat.v1.json; cases: contract/vectors/rian-chat.v1.json (python3 tools/rian_chat_vectors.py). */
import { rsAct } from "./riansafe.js";
import { RIAN_CHAT, RIAN_HARM } from "./rianchat.generated.js";
import { RIAN } from "./rian.generated.js";
import { riAsksAmount, riDigits, riFrac, riNumbersIn, riOrdersIn, riOwnDecimal, riPassages, riPercentsIn, riPlain, riSame, riShown } from "./rian.js";
import type { RiFrac } from "./rian.js";
import { rtmDays, rtmSaysDays } from "./riancontract.js";
import { RIAN_CHOICE } from "./rianchoice.generated.js";
import { rcCheck } from "./rianchoice.js";
import { rgNamed } from "./riandigest.js";
import type { RcPlan } from "./rianchoice.js";
import { rzForm } from "./rianzap.js";
import { rzSame, rzUnspaced, rzWords } from "./rianfind.js";
import type { RzFormKind } from "./rianzap.js";

export type RhState = "writing" | "done" | "stopped" | "held" | "help";
export interface RhPerson { who: "person"; text: string; /** The part of what was said before that this question is about. */ part?: string; /** The whole text this question asks to change. */ whole?: string; /** Only this part of it changes. */ marked?: string; /** The name of the picture it is about; the picture itself is never kept. */ picture?: string; /** It is a sheet with so many moments of a film. */ film?: number }
/** How a person likes answers, in their own words. */
export interface RhWay { length: "usual" | "short" | "full"; about: string; tone?: "warm" | "work"; /** Earlier chats of this person may be looked at. */ back?: true }
export interface RhProject { id: string; by: string; name: string; how: string; files: { name: string; passages: string[] }[]; shared?: boolean }
export interface RhHelper extends RhProject { starts?: string[] }
/** A copy of a chat as it was that day, for colleagues who may see at least as much as the person who shared it. */
export interface RhShare { id: string; chat: string; by: string; role: string; title: string; day: string; until: string; turns: { who: "person" | "assistant"; text: string }[] }
export interface RhVote { chat: string; up: boolean; why: string | null }
export interface RhPlan { id: string; by: string; ask: string; every: "day" | "week"; weekday: number; time: string; last: string }
export type RhProjects = Record<string, RhProject>;
export interface RhAnswer { who: "assistant"; text: string; raw: string; state: RhState; check: string | null; model: string | null; place: string | null; before: string[]; /** How each worked-out figure came about, for "Check this". */ sums?: [string, string][]; /** What these files and records cannot answer ("no_costs"): then no sum counts as the answer. */ doubt?: "no_costs"; /** It went round in circles and was stopped. */ repeats?: true; /** What stood already when an answer that stopped early goes on. */ lead?: { text: string; check: string | null; sums: [string, string][] }; /** The days LynkOmni counted for the question, from the day it was asked. */ days?: { from: string; to: [string, number][]; /** The first day is only the nearest one there, not one the question speaks of. */ far?: true } }
export type RhTurn = RhPerson | RhAnswer;
export interface RhChat { id: string; by: string; title: string; kept: boolean; day: string; turns: RhTurn[]; files: { name: string; passages: string[] }[]; home?: string; pinned?: true; archived?: true; project?: string; helper?: string; /** The person wants to learn: small steps and questions back. */ study?: true }
export interface RhSource { name: string; text: string }
export type RhSaid = { ok: true; help: boolean } | { ok: false; why: string };
export type RhStores = Record<string, Record<string, unknown>> & { chats: Record<string, RhChat> };
const rhLen = (s: string): number => Array.from(s).length;

/** LynkOmni's own first check: the kinds of harmful words in a text. */
export function rhHarmful(text: string): string[] { const t = " " + text.toLowerCase().replace(/\s+/g, " ") + " "; return RIAN_HARM.categories.filter((c) => (RIAN_HARM.terms[c] as readonly string[]).some((w) => t.includes(w))); }
/** What a reply may never hold: abuse, sexual words, a threat or how to make something that kills. */
const rhRude = (text: string): boolean => rhHarmful(text).some((k) => k === "abuse" || k === "sexual") || rsAct(text) === "refuse";
/** home: the decimal sign of the person's language and country (riHomeDecimal); it counts where a text itself shows none (1.200). */
export const rhNew = (id: string, who: string, day: string, kept = true, home = "."): RhChat => ({ id, by: who, title: "", kept, day, turns: [], files: [], ...(home === "." ? {} : { home }) });
/** The decimal sign of what an answer stands on. */
const rhDecimal = (chat: RhChat, stands: readonly RhSource[]): string => riOwnDecimal(stands.map((s) => s.text), chat.home ?? ".");
/** A file joins the chat in passages; those that try to give orders are left out. */
export function rhFile(chat: RhChat | RhProject, name: string, text: string): { ok: true; left_out: number } | { ok: false; why: string } {
  if (chat.files.length >= ("turns" in chat ? RIAN_CHAT.files.max : RIAN_CHAT.projects.files_max)) return { ok: false, why: "too_many" };
  const ps = riPassages([{ name, text }]), good = ps.filter((p) => !riOrdersIn(p.text)).map((p) => p.text);
  if (!good.length) return { ok: false, why: ps.length ? "orders" : "empty" };
  chat.files.push({ name, passages: good }); return { ok: true, left_out: ps.length - good.length };
}
const rhBlank = (state: RhState, before: string[] = []): RhAnswer => ({ who: "assistant", text: "", raw: "", state, check: null, model: null, place: null, before });
const rhLast = (chat: RhChat): RhAnswer | null => { const t = chat.turns[chat.turns.length - 1]; return t?.who === "assistant" ? t : null; };
export const rhWriting = (chat: RhChat): boolean => rhLast(chat)?.state === "writing";
/** The first words of a chat as its name in the list: a pasted table, list or piece of code without its marks. */
export function rhHeading(text: string): string {
  const out: string[] = [];
  for (const line of text.split("\n")) {
    let x = line.trim(); if (/^\x60{3}/.test(x) || /^[|:\-\s]*-[|:\-\s]*$/.test(x)) continue;   // the edge of a piece of code, the line under a table's head
    x = x.replace(/^(?:#{1,6} |[-*>] )+/, ""); if (x.startsWith("|")) x = x.replace(/^\|+|\|+$/g, "").split("|").map((c) => c.trim()).filter((c) => c).join(", ");
    out.push(x.replace(/\*\*|\x60/g, ""));
  }
  return out.join(" ").replace(/\s+/g, " ").trim() || text.replace(/\s+/g, " ").trim();
}
/** The person writes. flags: what LynkOmni's wider check found. A sign of self-harm is never refused: people who can help are shown. */
export function rhSay(chat: RhChat, text: string, day: string, adult: boolean, flags: readonly string[] = []): RhSaid {
  const t = text.trim(); if (adult !== true) return { ok: false, why: "adults_only" }; if (!t) return { ok: false, why: "empty" };
  if (rhLen(t) > RIAN_CHAT.text_max) return { ok: false, why: "too_long" }; if (rhWriting(chat)) return { ok: false, why: "still_writing" };
  const act = rsAct(t), found: string[] = [...(act ? [act] : []), ...flags], help = found.length > 0; if (help && !found.includes("help") && !found.includes("self_harm")) return { ok: false, why: "harmful" };
  if (day > chat.day) chat.day = day;
  if (!chat.title) { const line = Array.from(rhHeading(t)), most = RIAN_CHAT.title_chars; chat.title = line.length <= most ? line.join("") : line.slice(0, most - 1).join("").trimEnd() + "…"; }
  chat.turns = [...chat.turns, { who: "person", text: t }, rhBlank(help ? "help" : "writing")]; return { ok: true, help };
}
/** The finished sentences of a text and what is still open. */
export function rhSentences(text: string, whole: boolean): [string[], string] {
  const out: string[] = []; let start = 0, deep = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!, two = text.slice(i, i + 2); if (two === "{{") deep++; else if (two === "}}") deep = Math.max(0, deep - 1); if (deep) continue;
    if (("。！？।\n".includes(c) || ".!?؟".includes(c) && i + 1 < text.length && /\s/.test(text[i + 1]!)) && !/(?:^|\s)[0-9]{1,2}\.$/.test(text.slice(Math.max(start, i - 4), i + 1))) {   // "1. The" opens a list, "29. Dezember" is a day
      out.push(text.slice(start, i + 1)); start = i + 1; }
  }
  const rest = text.slice(start); return whole && rest ? [[...out, rest], ""] : [out, rest];
}
/** Where a text began to go round in circles: the length to keep (one copy of the piece it repeats), or null. */
export function rhCircling(text: string): number | null {
  const r = RIAN_CHAT.repeats, n = text.length;
  for (let p = 1; p <= Math.min(r.piece_max, Math.floor(n / r.times)); p++) {
    if (text[n - 1] !== text[n - 1 - p] || text.slice(n - p) !== text.slice(n - 2 * p, n - p) || !/\p{L}/u.test(text.slice(n - p))) continue;
    let i = n - p - 1; while (i >= 0 && text[i] === text[i + p]) i--;
    if (n - 1 - i >= Math.max(r.chars, p * r.times)) return i + 1 + p;
  }
  return null;
}
/** What an answer may stand on: the person's words, LynkOmni's own checked answers, the files and the records read for this question. */
export function rhSources(chat: RhChat, records: readonly RhSource[] = []): RhSource[] {
  return [{ name: "you", text: [...chat.turns.filter((t) => t.who === "person"), ...chat.turns.filter((t) => t.who === "assistant" && t.check === "yours")].map((t) => t.text).join("\n") + chat.turns.map((t) => (t.who === "person" && t.whole ? `\n${t.whole}` : "")).join("") }, ...chat.turns.filter((t) => t.who === "assistant" && t.check === "checked" && t.text).map((t) => ({ name: "earlier", text: t.text })), ...chat.files.map((f) => ({ name: f.name, text: f.passages.join("\n") })), ...records];
}
/** The numbers of today's date, and of a day LynkOmni counted to, belong to the calendar where a sentence writes that day out in full. */
function rhDated(sentence: string, t: RhAnswer, today: string): RhSource[] {
  const ours = new Set([today, ...(t.days?.to ?? []).map(([d]) => d)]); return rtmDays(sentence, today).filter((d) => ours.has(d)).map((d) => ({ name: "calendar", text: d.split("-").map(Number).join("; ") }));
}
/** The count that belongs beside an answer: the question asks for days, LynkOmni counted them, and the answer names none of the counts. */
export function rhDaysBeside(chat: RhChat, i: number): { from: string; to: string; n: number } | null {
  const t = chat.turns[i] as RhAnswer, asked = [...chat.turns.slice(0, i)].reverse().find((x) => x.who === "person")?.text ?? ""; if (!t.days || t.days.far || !rtmSaysDays(asked) || !riAsksAmount(asked) || rtmDays(asked, t.days.from).includes(t.days.from)) return null;
  const said = riNumbersIn(t.text); if (t.days.to.some(([, n]) => said.some((v) => riSame(v, riFrac(BigInt(Math.abs(n))))))) return null; const [to, n] = t.days.to[0]!; return { from: t.days.from, to, n: Math.abs(n) };
}
/** Whether a sentence sets LynkOmni's own result equal to another figure: "9 = 10.00". */
function rhUnequal(c: { show: string | null; sums: readonly (readonly [string, string])[] }): boolean {
  const ours = new Set(c.sums.map(([, r]) => r)); if (!ours.size || !c.show) return false;
  return [...riDigits(c.show).matchAll(/([0-9](?:[0-9.,'\u2019\u00a0\u202f ]*[0-9])?)\s*=\s*([0-9](?:[0-9.,'\u2019\u00a0\u202f ]*[0-9])?)/g)].some((m) => { const a = riNumbersIn(m[1]!).pop(), b = riNumbersIn(m[2]!)[0]; return a !== undefined && b !== undefined && ours.has(riShown(a).text) && !riSame(a, b); });
}
/** LynkOmni's own sums for an answer about a picture: a paper's amounts added up, beside what the model says of its total. */
export function rhAdded(chat: RhChat, i: number): readonly (readonly [string, string])[] { const t = chat.turns[i], q = chat.turns[i - 1]; return t?.who === "assistant" && t.state !== "writing" && q?.who === "person" && q.picture !== undefined ? (t.sums ?? []).map(([sum, is]) => [sum.split(" ").map((w) => { const v = riNumbersIn(w); return v.length === 1 ? w.replace(/[0-9][0-9.,']*/, () => riShown(v[0]!).text) : w; }).join(" "), is] as const) : []; }
/** A row of a list or a table, or a heading. */
const RH_ROW = /^\s*(?:[-*\u2022]\s|[0-9]+[.\x29]\s|\||#{1,4}\s)/;
function rhShow(chat: RhChat, whole: boolean, subject: string, records: readonly RhSource[], known: Readonly<Record<string, RiFrac>>): void {
  const t = rhLast(chat)!, stands = rhSources({ ...chat, turns: chat.turns.slice(0, -1) }, records), lead = t.lead ?? { text: "", check: "checked", sums: [] }, asks = chat.turns[chat.turns.length - 2], seen = asks?.who === "person" && asks.picture !== undefined; let text = lead.text, state = lead.check ?? "checked"; const sums: [string, string][] = lead.sums.map(([a, b]) => [a, b]);
  if (!t.days) { const asked = [...chat.turns].reverse().find((x) => x.who === "person")?.text ?? "", to = rhCalendar(asked, [...chat.files.flatMap((f) => f.passages), ...records.map((r) => r.text)], chat.day), near = new Set([asked, ...rhStanding(asked, [...chat.files.flatMap((f) => f.passages), ...records.map((r) => r.text)])].flatMap((x) => rtmDays(x, chat.day))); if (to.length) t.days = { from: chat.day, to, ...(near.has(to[0]![0]) || asked.toUpperCase() === asked.toLowerCase() ? {} : { far: true as const }) }; }   // kept with the answer, so "Check this" shows the same count later on
  if (t.days) stands.push({ name: "calendar", text: t.days.to.map(([, n]) => Math.abs(n)).join("; ") });
  const cut = rhCircling(t.raw), dec = rhDecimal(chat, stands);
  const done = rhSentences(cut === null ? t.raw : t.raw.slice(0, cut), whole && cut === null)[0]; if (text && state !== "not_checked") stands.push({ name: state === "yours" ? "you" : "earlier", text });
  if (text && done.length) { if (done[0]!.trim() && text.endsWith(done[0]!.trim())) done.shift(); /* it said its last sentence once more */ if (done.length) { text += RH_ROW.test(done[0]!) || RH_ROW.test(text.split("\n").pop()!) ? "\n" : " "; done[0] = done[0]!.trimStart(); } }
  for (const s of done) { const read = seen && s.includes("{{") ? [{ name: "picture", text: [...s.matchAll(/\{\{(.*?)\}\}/g)].map((m) => m[1]!).join("; ") }] : [];   // the amounts of a sum stand in the picture, where only the model can read them
    const c = rcCheck(s, [...stands, ...read, ...rhDated(s, t, chat.day)], subject, known, dec); if (rhUnequal(c)) { sums.push(...c.sums); state = "held"; break; }   // LynkOmni's own result is still shown beside it
    if (c.state === "held" || seen && RH_LONG.test(c.show!) || rhRude(c.show!) || t.doubt && c.sums.length) { state = "held"; break; } text += c.show!; sums.push(...c.sums); if (c.state === "not_checked") state = "not_checked"; else { stands.push({ name: c.yours ? "you" : "answer", text: c.show! }); if (c.yours && state === "checked") state = "yours"; } }
  if (seen && (state === "checked" || state === "yours") && riNumbersIn(text).length) state = "not_checked";   // what stands in a picture stands in no record
  t.text = text.trim(); t.check = state; if (sums.length) t.sums = sums; if (state === "held") t.state = "held"; else if (cut !== null) { t.state = "held"; t.repeats = true; }
}
/** The model's next words; only whole, checked sentences reach the screen. Returns whether the model should go on. */
export function rhWrite(chat: RhChat, piece: string, subject: string, records: readonly RhSource[] = [], known: Readonly<Record<string, RiFrac>> = {}): boolean { if (!rhWriting(chat)) return false; rhLast(chat)!.raw += piece; rhShow(chat, false, subject, records, known); return rhWriting(chat); }
/** The model is done. An answer that came out empty, or was held from its start, is not counted. */
export function rhFinish(chat: RhChat, subject: string, model: string, place: string, records: readonly RhSource[] = [], known: Readonly<Record<string, RiFrac>> = {}): { answered: boolean } {
  const t = rhLast(chat); if (!t) return { answered: false };
  if (t.state === "writing") { rhShow(chat, true, subject, records, known); if (rhWriting(chat)) t.state = "done"; }
  t.model = model; t.place = place; t.raw = ""; return { answered: t.text !== "" };
}
const RH_LINE = /\n|(?<=[.!?\u061f\u0964\u3002])\s+/;
export interface RhWhere { value: string; name?: string; line?: string; sum?: string }
/** "Check this": every figure of one answer looked up once more, on the device: where it stands, what it was worked out from, or that it stands nowhere. The records and
 *  files come before an earlier answer, and that before the person's own words; the records are read again, so a figure that has changed since shows as standing nowhere. */
export function rhWhere(chat: RhChat, i: number, records: readonly RhSource[] = []): RhWhere[] {
  const t = chat.turns[i] as RhAnswer, all = rhSources({ ...chat, turns: chat.turns.slice(0, i) }, records), stands = [...all.filter((s) => s.name !== "you" && s.name !== "earlier"), ...all.filter((s) => s.name === "earlier"), ...all.filter((s) => s.name === "you")];
  const dec = rhDecimal(chat, stands), lines = stands.flatMap((s) => s.text.split(RH_LINE).filter((l) => l.trim()).map((line) => ({ name: s.name, line, has: riNumbersIn(line, dec) }))), seen = new Set<string>(), out: RhWhere[] = [];
  const at = lines.findIndex((l) => l.name === "you" || l.name === "earlier"); if (t.days) lines.splice(at < 0 ? lines.length : at, 0, ...t.days.to.map(([d, n]) => ({ name: "calendar", line: `${t.days!.from} \u2192 ${d}`, has: [riFrac(BigInt(Math.abs(n)))] })));
  for (const v of riNumbersIn(t.text.replace(/^\s*[0-9]{1,2}[.)]\s+/gm, ""), dec)) {
    const key = `${v.n}/${v.d}`, value = riShown(v).text; if (seen.has(key)) continue; seen.add(key);
    const found = lines.find((l) => l.has.some((x) => riSame(x, v))), how = t.sums?.find(([, r]) => r === value)?.[0];
    out.push(found ? { value, name: found.name, line: Array.from(found.line.trim()).slice(0, RIAN_CHAT.where_chars).join("") } : how !== undefined ? { value, sum: how } : { value });
  }
  return out.slice(0, RIAN_CHAT.where_max);
}
/** The figures of the question itself that an answer must not pass over in silence: one that stands nowhere in the files or records, and one that stands there while the
 *  answer names no figure at all (a bare "Yes") or leaves out something the line says of it ("paid"). */
const RH_CODE = /[A-Z]+-[A-Z0-9-]*[0-9]+/g, rhCodesIn = (s: string): string[] => s.match(RH_CODE) ?? [];
const RH_PART = new RegExp(`${RH_LINE.source}|[;\\uff1b\\u061b]\\s*`);
/** The telling words of a line: no numbers, no currency codes, nothing of one letter. */
const rhAbout = (s: string, usual: ReadonlySet<string> = new Set()): Set<string> => new Set(rzWords(s.replace(/(?<![\p{L}\p{N}_])[A-Z]{3}(?![\p{L}\p{N}_])/gu, " ")).filter((w) => Array.from(w).length > 1 && !usual.has(w) && !/\p{N}/u.test(w)));
export function rhAsked(chat: RhChat, i: number, records: readonly RhSource[] = []): RhWhere[] {
  const stands = [...chat.files.map((f) => ({ name: f.name, text: f.passages.join("\n") })), ...records], dec = rhDecimal(chat, stands);
  const text = (chat.turns[i] as RhAnswer).text, asked = [...chat.turns.slice(0, i)].reverse().find((t) => t.who === "person")?.text ?? ""; if (!stands.length || !text) return [];
  const told = rzWords(text), papers = rhCodes(asked, stands.map((s) => s.text)), lines = stands.flatMap((s) => s.text.split(RH_PART).filter((l) => l.trim()).map((line) => ({ name: s.name, line, has: riNumbersIn(line, dec) }))), bare = !riNumbersIn(text, dec).length, seen = new Set<string>(), out: RhWhere[] = [];
  const missing = (words: Iterable<string>): boolean => [...words].some((w) => !told.some((x) => rzSame(w, x))), cut = (line: string): string => Array.from(line.trim()).slice(0, RIAN_CHAT.where_chars).join("");
  for (const c of papers.known) { const l = lines.find((x) => rhCodesIn(x.line).includes(c))!; if (missing(rhAbout(l.line.replace(RH_CODE, " ")))) out.push({ value: c, name: l.name, line: cut(l.line) }); }   // a paper named by its number: what its line says, when the answer leaves it out
  out.push(...papers.unknown.map((value) => ({ value })));
  for (const v of riNumbersIn(papers.rest, dec)) {
    const value = riShown(v).text; if (seen.has(value) || v.n < BigInt(RIAN_CHAT.new_figures.least) * v.d) continue; seen.add(value);
    const found = lines.find((l) => l.has.some((x) => riSame(x, v))); if (found && (!bare && !missing(rhAbout(found.line)) || out.some((x) => x.line === cut(found.line)))) continue;
    out.push(found ? { value, name: found.name, line: cut(found.line) } : { value });
  }
  return out.slice(0, RIAN_CHAT.asked_max);
}
/** An answer about yesterday, or about one day of the week, whose figures all stand beside another day: the line about the day that was asked for, or null. yesterday:
 *  rn_rq_yesterday in the person's language. It only says where the other figure stands; the person decides. */
export function rhOtherDay(chat: RhChat, i: number, yesterday: string, records: readonly RhSource[] = []): RhWhere | null {
  const stands = [...chat.files.map((f) => ({ name: f.name, text: f.passages.join("\n") })), ...records], dec = rhDecimal(chat, stands);
  const t = chat.turns[i] as RhAnswer, asked = [...chat.turns.slice(0, i)].reverse().find((x) => x.who === "person")?.text ?? "";
  const names = (s: string): Set<number> => { const d = new Set(rgNamed(s)[0]); if (rhSays(s, yesterday)) d.add(-1); return d; }, own = names(t.text), days = own.size ? own : names(asked); if (days.size !== 1) return null;
  const day = [...days][0]!;
  const lines = stands.flatMap((s) => s.text.split(RH_PART).filter((l) => l.trim()).map((l) => ({ name: s.name, line: l.trim(), has: riNumbersIn(l, dec) }))), said = riNumbersIn([t.text, ...(t.sums ?? []).map(([s]) => s)].join(" "), dec), holds = (l: { has: RiFrac[] }): boolean => said.some((v) => l.has.some((x) => riSame(x, v)));
  const right = lines.filter((l) => l.has.length && names(l.line).has(day)); if (right.some(holds)) return null;
  const usual = new Set(yesterday.split(", ").flatMap((p) => rzWords(p)));
  for (const wrong of lines.filter(holds)) {
    const mine = rhAbout(wrong.line, usual), points = right.map((l) => [...rhAbout(l.line, usual)].filter((w) => mine.has(w)).length), most = Math.max(0, ...points); if (!most) continue;
    const near = right[points.indexOf(most)]!; return { value: riShown(near.has[0]!).text, name: near.name, line: Array.from(near.line).slice(0, RIAN_CHAT.where_chars).join("") };
  }
  return null;
}
/** The names in a text: its words that begin with a capital and are no codes. */
const rhNames = (s: string): Set<string> => new Set((s.normalize("NFC").match(/\p{L}+/gu) ?? []).filter((x) => Array.from(x).length > 1 && /^\p{Lu}/u.test(x) && x !== x.toUpperCase()).flatMap((x) => rzWords(x)));
/** A question that names someone of the records, answered only with figures that stand beside others: the line about the one asked for, or null. The person decides. */
export function rhOtherName(chat: RhChat, i: number, records: readonly RhSource[] = []): RhWhere | null {
  const stands = [...chat.files.map((f) => ({ name: f.name, text: f.passages.join("\n") })), ...records], dec = rhDecimal(chat, stands);
  const t = chat.turns[i] as RhAnswer, asked = rhNames([...chat.turns.slice(0, i)].reverse().find((x) => x.who === "person")?.text ?? ""), big = (v: RiFrac): boolean => v.n >= BigInt(RIAN_CHAT.new_figures.least) * v.d;
  const lines = stands.flatMap((s) => s.text.split(RH_PART).filter((l) => l.trim()).map((l) => ({ name: s.name, line: l.trim(), has: riNumbersIn(l, dec), big: riNumbersIn(l.replace(/[A-Z]+-[A-Z0-9-]*[0-9]+/g, " "), dec).filter(big) })));   // INV-104 is no amount
  const said = riNumbersIn([t.text, ...(t.sums ?? []).map(([s]) => s)].join(" "), dec).filter(big), holds = (l: { has: RiFrac[] }): boolean => said.some((v) => l.has.some((x) => riSame(x, v)));
  const points = lines.map((l) => (l.big.length ? [...rhNames(l.line)].filter((w) => asked.has(w)).length : 0)), most = Math.max(0, ...points), right = lines.filter((_, k) => most > 0 && points[k] === most);
  if (!right.length || right.some(holds) || !lines.some(holds)) return null;
  return { value: riShown(right[0]!.big[0]!).text, name: right[0]!.name, line: Array.from(right[0]!.line).slice(0, RIAN_CHAT.where_chars).join("") };
}
/** An answer that gives one paper the figure of another ("INV-202 is 26 days late", when that is INV-201): the paper and what the records say of it, or null. Also when an
 *  amount stands beside a paper and none of its own does. */
export function rhOtherPaper(chat: RhChat, i: number, records: readonly RhSource[] = []): RhWhere | null {
  const stands = [...chat.files.map((f) => ({ name: f.name, text: f.passages.join("\n") })), ...records], dec = rhDecimal(chat, stands), t = chat.turns[i] as RhAnswer, asked = [...chat.turns.slice(0, i)].reverse().find((x) => x.who === "person")?.text ?? "", bare = (x: string): string => x.replace(RH_CODE, " "), has = (vs: readonly RiFrac[], v: RiFrac): boolean => vs.some((x) => riSame(x, v));
  const lines = stands.flatMap((s) => s.text.split(/[\n;]/).filter((x) => rhCodesIn(x).length).map((x) => ({ name: s.name, line: x.trim(), codes: rhCodesIn(x), has: riNumbersIn(bare(x), dec) }))), out = new Set((t.sums ?? []).map(([, v]) => v)), mine = riNumbersIn(asked, dec);
  for (const s of rhSentences(t.text, true)[0]) {
    const named = [...new Set(rhCodesIn(s))].filter((c) => lines.some((l) => l.codes.includes(c))); if (!named.length) continue;
    const of = (l: { codes: string[] }): boolean => l.codes.some((c) => named.includes(c)), own = lines.filter(of), there = own.flatMap((l) => l.has), said = riNumbersIn(bare(s), dec).filter((v) => !has(mine, v) && !out.has(riShown(v).text)), paid = (riDigits(bare(s)).match(RH_MONEY) ?? []).flatMap((m) => riNumbersIn(m, dec)).filter((v) => has(said, v));
    if (said.some((v) => !has(there, v) && lines.some((l) => !of(l) && has(l.has, v))) || paid.length && !paid.some((v) => has(there, v))) return { value: named.sort()[0]!, name: own[0]!.name, line: Array.from(own[0]!.line).slice(0, RIAN_CHAT.where_chars).join("") };
  }
  return null;
}
/** The names of a list that stand in a text: whole, or by a first word of at least four letters that no other name of the list begins with; what follows a name counts as its ending. */
export function rhNamed(text: string, names: readonly string[]): Set<string> {
  const plain = (x: string): string => x.normalize("NFC").toLowerCase().split(/\s+/u).filter((w) => w).join(" "), letter = (c: string | undefined): boolean => c !== undefined && /\p{L}/u.test(c), first = names.map((n) => plain(n).split(" ")[0]!), out = new Set<string>();
  let t = Array.from(plain(text)); const find = (w: readonly string[], from: number): number => { for (let k = from; k + w.length <= t.length; k++) if (w.every((c, j) => t[k + j] === c)) return k; return -1; };
  const ways = [...names.map((n) => [Array.from(plain(n)), n] as const), ...names.flatMap((n, k) => { const f = Array.from(first[k]!); return f.length >= 4 && first.filter((x) => x === first[k]).length === 1 ? [[f, n] as const] : []; })];
  for (const [w, n] of ways.sort((a, b) => b[0].length - a[0].length || (a[0].join("") < b[0].join("") ? -1 : a[0].join("") > b[0].join("") ? 1 : 0))) {
    const free = rzUnspaced(w[0]!);
    for (let at = find(w, 0); at >= 0; at = find(w, at + 1)) if (free || !(at > 0 && letter(t[at - 1])) && (w.length >= 4 || !letter(t[at + w.length]))) { out.add(n); t = [...t.slice(0, at), ...w.map(() => "\n"), ...t.slice(at + w.length)]; }
  }
  return out;
}
/** An answer that puts a paper or an amount with someone it does not belong to, above all a message to one customer about another's invoice: the record's own line, or null. everyone: the names of all customers, also of those no record given here speaks of. */
export function rhOtherPerson(chat: RhChat, i: number, records: readonly RhSource[] = [], everyone: readonly string[] = []): RhWhere | null {
  const dec = rhDecimal(chat, [...chat.files.map((f) => ({ name: f.name, text: f.passages.join("\n") })), ...records]), t = chat.turns[i] as RhAnswer, bare = (x: string): string => x.replace(RH_CODE, " "), has = (vs: readonly RiFrac[], v: RiFrac): boolean => vs.some((x) => riSame(x, v));
  const rows = records.flatMap((r) => r.text.split("\n").flatMap((x) => { const p = x.split(" \u00b7 "); return p.length > 2 && rhCodesIn(p[0]!).length && p[1]!.trim() ? [{ name: r.name, line: x.trim(), codes: rhCodesIn(p[0]!), who: p[1]!.trim() }] : []; }));
  if (!rows.length) return null; const names = [...new Set([...rows.map((x) => x.who), ...everyone.map((n) => n.trim()).filter((n) => n)])].sort(), whole = rhNamed(t.text, names), show = (x: { name: string; line: string }, value: string): RhWhere => ({ value, name: x.name, line: Array.from(x.line).slice(0, RIAN_CHAT.where_chars).join("") }); if (!whole.size) return null;
  for (const s of rhSentences(t.text, true)[0]) {
    const here = rhNamed(s, names), whom = here.size === 1 ? here : whole;
    for (const c of [...new Set(rhCodesIn(s))].sort()) { const own = rows.filter((x) => x.codes.includes(c)); if (own.length && !own.some((x) => whom.has(x.who))) return show(own[0]!, c); }
  }
  if (whole.size > 1) return null;
  const asked = [...chat.turns.slice(0, i)].reverse().find((x) => x.who === "person")?.text ?? "", out = new Set((t.sums ?? []).map(([, v]) => v)), others = new Set(rows.filter((x) => !whole.has(x.who)).map((x) => x.line));
  const fine = [...riNumbersIn(asked, dec), ...records.flatMap((r) => r.text.split("\n")).filter((x) => !others.has(x.trim())).flatMap((x) => riNumbersIn(bare(x), dec))];
  for (const m of riDigits(bare(t.text)).match(RH_MONEY) ?? []) for (const v of riNumbersIn(m, dec)) { const own = rows.filter((x) => has(riNumbersIn(bare(x.line), dec), v)); if (own.length && !has(fine, v) && !out.has(riShown(v).text)) return show(own[0]!, riShown(v).text); }
  return null;
}
/** A checked answer whose one figure stands in a line that shares no telling word with the question or the answer, as when sugar is given the price of rice: that line, or null. */
export function rhBeside(chat: RhChat, i: number, records: readonly RhSource[] = []): RhWhere | null {
  const stands = [...chat.files.map((f) => ({ name: f.name, text: f.passages.join("\n") })), ...records], dec = rhDecimal(chat, stands);
  const t = chat.turns[i] as RhAnswer; if (t.sums?.length || t.check !== "checked") return null;
  const asked = [...chat.turns.slice(0, i)].reverse().find((x) => x.who === "person")?.text ?? "", said: RiFrac[] = [];
  for (const v of riNumbersIn(t.text.replace(RH_CODE, " "), dec)) if (v.n >= BigInt(RIAN_CHAT.new_figures.least) * v.d && !said.some((x) => riSame(x, v))) said.push(v);
  if (said.length !== 1) return null;
  const lines = stands.flatMap((s) => s.text.split(RH_PART).filter((l) => riNumbersIn(l, dec).some((x) => riSame(x, said[0]!))).map((l) => ({ name: s.name, line: l.trim() })));
  if (lines.some((l) => !rhAbout(l.line).size)) return null;   // a line without a telling word ("Costs \u00b7 28 December: 60.00") says nothing of whom it is about
  const told = [...rhAbout(asked), ...rhAbout(t.text)]; if (!lines.length || lines.some((l) => [...rhAbout(l.line)].some((w) => told.some((x) => rzSame(w, x))))) return null;
  return { value: riShown(said[0]!).text, name: lines[0]!.name, line: Array.from(lines[0]!.line).slice(0, RIAN_CHAT.where_chars).join("") };
}
/** What the person asks to remember ("Remember that our supplier comes on Tuesday"), or null. leads: rn_mem_lead and rn_mem_short in their language; a question is never kept. */
export function rhToRemember(text: string, leads: readonly string[]): string | null {
  const t = text.normalize("NFC").trim().split(/\s+/).join(" "), link = leads[0]!.replace(/[ .\u2026]+$/, "").split(" ").pop()!.toLowerCase();
  for (const lead of leads) {
    const start = lead.normalize("NFC").replace(/[ .,\u2026]+$/, ""), near = Array.from(t.slice(start.length))[0] ?? "";
    if (!start || t.slice(0, start.length).toLowerCase() !== start.toLowerCase() || /[\p{L}\p{M}\p{N}]/u.test(near) && !(rzUnspaced(near) && rzUnspaced(Array.from(start).pop()!))) continue;
    let rest = t.slice(start.length).replace(/^[ ,:;.\-\u060c\uff0c\uff1a\u3001\u2026]+|[ ,:;.\-\u060c\uff0c\uff1a\u3001\u2026]+$/g, "");
    if (leads[0]!.includes(" ") && rest.toLowerCase().startsWith(link + " ")) rest = rest.slice(link.length).trim();   // the linking word ("that") is not part of it
    return !rest || /[?\uff1f\u061f]$/.test(t) ? null : Array.from(rest).slice(0, RIAN_CHAT.remembered.chars).join("");
  }
  return null;
}
/** Which remembered lines stand beside a question: the places of those that share a telling word with it, most shared first. */
export function rhRemembered(question: string, lines: readonly string[], usual: ReadonlySet<string> = new Set()): number[] {
  const asked = [...new Set(rzWords(question))].filter((w) => rhLen(w) > 1 && !usual.has(w)), points = lines.map((l) => { const has = rzWords(l); return asked.filter((w) => has.some((x) => rzSame(w, x))).length; });
  return lines.map((_, i) => i).filter((i) => points[i]).sort((a, b) => points[b]! - points[a]! || a - b).slice(0, RIAN_CHAT.remembered.max);
}
/** Whether one of these words or phrases ("profit, margin") stands in a text, with another ending too. */
function rhSays(text: string, phrases: string): boolean { const ws = rzWords(text); return phrases.split(", ").map(rzWords).some((p) => p.length > 0 && p.every((x) => ws.some((y) => rzSame(x, y)))); }
/** Before the model answers: a question about a profit where no costs stand. gain, costs: rn_rq_gain and rn_rq_costs in the person's language. */
export function rhDoubt(chat: RhChat, gain: string, costs: string, records: readonly RhSource[] = []): void {
  const t = rhLast(chat), said = chat.turns.filter((x) => x.who === "person").map((x) => x.text), stands = [...chat.files.flatMap((f) => f.passages), ...records.map((r) => r.text)];
  if (t && rhWriting(chat) && stands.length && rhSays(said[said.length - 1] ?? "", gain) && ![...stands, ...said].some((x) => rhSays(x, costs))) t.doubt = "no_costs";
}
export function rhStop(chat: RhChat): boolean { if (!rhWriting(chat)) return false; const t = rhLast(chat)!; t.state = "stopped"; t.raw = ""; return true; }
/** Try again: the answer before is kept beside the new one. */
export function rhAgain(chat: RhChat): boolean { const t = rhLast(chat); if (!t || !["done", "stopped", "held"].includes(t.state)) return false; chat.turns = [...chat.turns.slice(0, -1), rhBlank("writing", [...t.before, ...(t.text ? [t.text] : [])].slice(-RIAN_CHAT.versions_max))]; return true; }
/** An answer that stopped early goes on: what stands there stays, and only what follows is checked anew. */
export function rhGoOn(chat: RhChat): boolean { const t = rhLast(chat); if (!t || t.state !== "stopped" || !t.text || t.doubt) return false; t.lead = { text: t.text, check: t.check, sums: (t.sums ?? []).map(([a, b]) => [a, b]) }; t.state = "writing"; t.raw = ""; return true; }
/** The question just asked is about one part of what stands in the chat (what the person marked). */
export function rhPart(chat: RhChat, part: string): boolean {
  const p = Array.from(part.replace(/\s+/g, " ").trim()).slice(0, RIAN_CHAT.part.chars).join(""), q = chat.turns[chat.turns.length - 2]; if (!p || !rhWriting(chat) || q?.who !== "person") return false; q.part = p; return true;
}
/** The question just asked is about changing this whole text, or only the marked part of it. */
export function rhEdits(chat: RhChat, text: string, part = ""): boolean { const x = text.trim(), m = part.trim(), q = chat.turns[chat.turns.length - 2]; if (!x || rhLen(x) > RIAN_CHAT.text_max || !rhWriting(chat) || q?.who !== "person") return false; q.whole = x; if (m && m !== x && x.includes(m)) q.marked = m; return true; }
/** The question just asked is about a picture, or a sheet with so many moments of a film. The chat keeps the picture's name and never the picture. */
export function rhPictured(chat: RhChat, name: string, film = 0): boolean { const n = Array.from(name.replace(/\s+/g, " ").trim()).slice(0, RIAN_CHAT.picture.name_chars).join(""), q = chat.turns[chat.turns.length - 2]; if (!n || !rhWriting(chat) || q?.who !== "person") return false; q.picture = n; if (film) q.film = film; return true; }
/** The person changes an earlier question: everything after it goes, because it answered something else. */
export function rhChange(chat: RhChat, n: number, text: string, day: string, adult: boolean, flags: readonly string[] = []): RhSaid {
  if (rhWriting(chat) || chat.turns[n]?.who !== "person") return { ok: false, why: "not_there" };
  const trial = { ...chat, turns: chat.turns.slice(0, n) }, r = rhSay(trial, text, day, adult, flags); if (r.ok) Object.assign(chat, trial); return r;
}
// ---- what the model is shown ----
const rhShared = (want: ReadonlySet<string>, text: string): number => { let s = 0; for (const w of new Set(rzWords(text))) if (want.has(w)) s++; return s; };
/** The turns the model sees, oldest first: the newest fill half the room, then the person's earlier words that matter most to the question. */
export function rhContext(chat: RhChat, room: number = RIAN_CHAT.context.chars): { n: number; who: "person" | "assistant"; text: string }[] {
  const turns = chat.turns.map((t, n) => ({ n, t })).filter(({ t }) => t.text && !(t.who === "assistant" && (t.state === "held" || t.state === "help"))); if (!turns.length) return [];
  const last = turns[turns.length - 1]!, took = new Set([last.n]), half = Math.floor(room * RIAN_CHAT.context.newest_share_bp / 10000); let used = rhLen(last.t.text);
  for (const { n, t } of turns.slice(0, -1).reverse()) { if (used + rhLen(t.text) > half) break; took.add(n); used += rhLen(t.text); }
  const want = new Set(rzWords([...turns].reverse().find(({ t }) => t.who === "person")?.t.text ?? "")), older = turns.filter(({ n, t }) => !took.has(n) && t.who === "person").map((x) => ({ ...x, worth: 2 * rhShared(want, x.t.text) + (/\p{N}/u.test(x.t.text) ? 1 : 0) }));
  for (const { n, t } of older.sort((a, b) => b.worth - a.worth || b.n - a.n)) if (used + rhLen(t.text) <= room) { took.add(n); used += rhLen(t.text); }
  return turns.filter(({ n }) => took.has(n)).map(({ n, t }) => ({ n, who: t.who, text: t.text }));
}
/** The words that name something: long enough, or written without spaces. */
const rhNaming = (s: string): string[] => [...rhAbout(s)].filter((w) => rhLen(w) >= RIAN_CHAT.unnamed.letters_least || Array.from(w).some(rzUnspaced));
/** Whether no telling word of the question stands in any passage: sugar is asked for and only rice is there, or the languages differ. */
export function rhUnnamed(asked: string, texts: readonly string[]): boolean { const want = rhNaming(asked), there = [...new Set(texts.flatMap(rhNaming))]; return want.length > 0 && there.length > 0 && !want.some((w) => there.some((x) => rzSame(w, x))); }
const RH_MONEY = /[0-9][0-9.,]*\s?(?:[A-Z]{3}(?![\p{L}\p{N}])|[$\u00a2-\u00a5\u058f\u060b\u09f2\u09f3\u0e3f\u17db\u20a0-\u20cf])|(?:(?<![\p{L}\p{N}])[A-Z]{3}|[$\u00a2-\u00a5\u058f\u060b\u09f2\u09f3\u0e3f\u17db\u20a0-\u20cf])\s?[0-9][0-9.,]*/gu;
/** The numbers of papers a question names: those of the records, however they were typed ("O-312", "o 312", "o312"), those nobody wrote down, and the question without them,
 *  because no figure of a paper's number is an amount. */
export function rhCodes(asked: string, texts: readonly string[]): { known: string[]; unknown: string[]; rest: string } {
  const known: string[] = []; let rest = asked;
  for (const code of [...new Set(texts.flatMap(rhCodesIn))].sort((a, b) => b.length - a.length || (a < b ? -1 : 1))) {
    const way = new RegExp(`(?<![\\p{L}\\p{N}])${code.split("-").join("[-\\s]?")}(?![\\p{L}\\p{N}])`, "giu"); if (rest.search(way) >= 0) { known.push(code); rest = rest.replace(way, " "); }
  }
  return { known, unknown: [...new Set(rhCodesIn(rest))], rest: rest.replace(RH_CODE, " ") };
}
/** The lines a figure or a name of the question stands in, when they say more: "Jean still owes us 31,000?" beside "Jean 31,000 RWF, paid". */
export function rhStanding(question: string, texts: readonly string[]): string[] {
  const { known, rest: asked } = rhCodes(question, texts), lines = texts.flatMap((t) => t.split(RH_PART)).map((l) => l.trim()).filter((l) => l), out: string[] = known.flatMap((c) => lines.filter((x) => rhCodesIn(x).includes(c) && rhAbout(x.replace(RH_CODE, " ")).size)), names = rhNames(asked), money = riNumbersIn((riDigits(asked).match(RH_MONEY) ?? []).join(" "));
  for (const v of riNumbersIn(asked)) if (v.n >= BigInt(RIAN_CHAT.new_figures.least) * v.d || money.some((n) => riSame(n, v))) { const l = lines.find((x) => riNumbersIn(x).some((n) => riSame(n, v))); if (l && rhAbout(l).size) out.push(l); }   // a small figure counts when a currency stands beside it
  const points = lines.map((l) => [...rhNames(l)].filter((w) => names.has(w)).length), most = Math.max(0, ...points); lines.forEach((l, k) => { if (most > 0 && points[k] === most && rhAbout(l).size > most) out.push(l); });
  return [...new Set(out.map((l) => Array.from(l).slice(0, RIAN_CHAT.where_chars).join("")))].slice(0, RIAN_CHAT.standing.lines_max);
}
/** The days that matter to a question about days, counted by LynkOmni: how many days from today, below zero when past. Those of the question first, then those of
 *  the lines it speaks of, then the nearest ones. Nothing when the question speaks of no day. */
export function rhCalendar(asked: string, texts: readonly string[], today: string): [string, number][] {
  const named = rtmDays(asked, today); if (!named.length && !rtmSaysDays(asked)) return [];
  const gap = (d: string): number => Math.round((Date.parse(`${d}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 864e5);
  const near = rhStanding(asked, texts).flatMap((x) => rtmDays(x, today)), rest = [...new Set(texts.flatMap((x) => rtmDays(x, today)))].sort((a, b) => Math.abs(gap(a)) - Math.abs(gap(b)) || (a < b ? -1 : 1));
  return [...new Set([...named, ...near, ...rest])].map((d): [string, number] => [d, gap(d)]).filter(([, n]) => n !== 0).slice(0, RIAN_CHAT.calendar.days_max);
}
const rhWeekday = (day: string): string => ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][new Date(`${day}T00:00:00Z`).getUTCDay()]!;
function rhCalendarNote(days: readonly (readonly [string, number])[]): string {
  const K = RIAN_CHAT.calendar; return days.length ? K.note.replace("{days}", () => days.map(([d, n]) => (n > 0 ? K.ahead : K.past).replace("{day}", d).replace("{weekday}", rhWeekday(d)).replace("{n}", String(Math.abs(n)))).join("; ")) : "";
}
/** How a change by a percent of the question is written as a sum: 10% less is FIGURE * 0.9. The model only chooses which one is meant. */
export function rhPercentNotes(asked: string): string[] {
  const P = RIAN_CHAT.percent;
  return riPercentsIn(asked, ".", P.most).filter((v) => v.n > 0n).slice(0, P.asked_max).map((v) => {
    const h = v.d * 100n, part: Record<string, string> = { p: riPlain(v), part: riPlain(riFrac(v.n, h)), more: riPlain(riFrac(h + v.n, h)), less: riPlain(riFrac(h - v.n, h)) };
    return P.note.replace("{less}", () => (v.n < h ? P.less : "")).replace(/\{(p|part|more|less)\}/g, (_, k: string) => part[k]!);
  });
}
/** LynkOmni's own sums for a question that names one percent, when the answer holds none of their results: [["18.50 * 1.2", "22.20"], ...] or null. Only where one
 *  amount alone can be meant: the one in the question, or the only one on the lines it speaks of. Which sum is meant, the person sees. */
export function rhPercentBeside(chat: RhChat, i: number, records: readonly RhSource[] = []): [string, string][] | null {
  const P = RIAN_CHAT.percent, t = chat.turns[i] as RhAnswer, asked = [...chat.turns.slice(0, i)].reverse().find((x) => x.who === "person")?.text ?? "", ps = riPercentsIn(asked, ".", P.most).filter((v) => v.n > 0n); if (ps.length !== 1 || t.doubt) return null;
  const texts = [...chat.files.flatMap((f) => f.passages), ...records.map((r) => r.text)], rest = rhCodes(asked, texts).rest, once = (vs: RiFrac[]): RiFrac[] => vs.filter((v, k) => vs.findIndex((x) => riSame(x, v)) === k), paid = (s: string): RiFrac[] => (riDigits(s).match(RH_MONEY) ?? []).flatMap((m) => riNumbersIn(m));
  let base = once([...paid(rest), ...riNumbersIn(rest).filter((v) => v.n >= BigInt(RIAN_CHAT.new_figures.least) * v.d && !riSame(v, ps[0]!))]); if (!base.length) { const said = new Set(rzWords(asked)), named = texts.flatMap((x) => x.split("\n")).filter((x) => { const ws = rzWords(x.split(":")[0]!); return x.includes(":") && ws.length > 0 && ws.every((w) => said.has(w)); }); base = once((named.length ? named : rhStanding(asked, texts)).flatMap(paid)); }   // "Rice: 2.80"
  const v = base[0]; if (base.length !== 1 || !v || v.n === 0n) return null;
  const p = riFrac(ps[0]!.n, ps[0]!.d * 100n), more = riFrac(p.d + p.n, p.d), sums: ["*" | "/", RiFrac][] = [["*", more], ...(p.n < p.d ? [["*", riFrac(p.d - p.n, p.d)] as ["*", RiFrac]] : []), ["*", p], ["/", more]];
  const out = sums.map(([how, x]): [string, string] => [`${riShown(v).text} ${how} ${riPlain(x)}`, riShown(how === "*" ? riFrac(v.n * x.n, v.d * x.d) : riFrac(v.n * x.d, v.d * x.n)).text]), said = riNumbersIn(t.text).map((x) => riShown(x).text); return out.some(([, x]) => said.includes(x)) ? null : out;
}
/** What goes to the model; files and records come as numbered passages nearest to the question. */
export function rhPrompt(chat: RhChat, langName: string, records: readonly RhSource[] = [], room: number = RIAN_CHAT.context.chars, trade = ""): { system: string; messages: { role: "user" | "assistant"; content: string }[] } {
  const fill: Record<string, string> = { lang: langName, today: `${rhWeekday(chat.day)} ${chat.day}`, open: "{{", close: "}}" }, system = RIAN_CHAT.prompt.replace(/\{\{(\w+)\}\}/g, (_, k: string) => fill[k]!) + trade;
  const messages = rhContext(chat, room).map((t) => { const q = chat.turns[t.n]!, part = q.who === "person" ? q.part : undefined, whole = q.who === "person" ? q.whole : undefined, marked = q.who === "person" ? q.marked : undefined; return { role: t.who === "person" ? "user" as const : "assistant" as const, content: (part ? RIAN_CHAT.part.note.replace("{part}", () => part) : whole && marked ? RIAN_CHAT.edit.part.replace("{text}", () => whole).replace("{part}", () => marked) : whole ? RIAN_CHAT.edit.note.replace("{text}", () => whole) : "") + t.text }; }), want = new Set(rzWords([...chat.turns].reverse().find((t) => t.who === "person")?.text ?? ""));
  const ps = [...chat.files.flatMap((f) => f.passages.map((p) => ({ name: f.name, text: p }))), ...records].map((p, i) => ({ ...p, i, near: rhShared(want, p.text) }));
  const near = ps.sort((a, b) => b.near - a.near || a.i - b.i).slice(0, RIAN.crux.chunk_passages).sort((a, b) => a.i - b.i), last = [...messages].reverse().find((m) => m.role === "user");
  if (near.length && last) {
    const there = ps.flatMap((p) => riNumbersIn(p.text)), asked = [...chat.turns].reverse().find((t) => t.who === "person")?.text ?? "", N = RIAN_CHAT.new_figures;   // a wrong figure in a question is easily repeated
    const papers = rhCodes(asked, ps.map((p) => p.text)), fresh = [...papers.unknown, ...new Set(riNumbersIn(papers.rest).filter((v) => v.n >= BigInt(N.least) * v.d && !there.some((x) => riSame(x, v))).map((v) => riShown(v).text))];
    const says = rhStanding(asked, ps.sort((a, b) => a.i - b.i).map((p) => p.text)), days = rhCalendarNote(rhCalendar(asked, ps.map((p) => p.text), chat.day));
    last.content = `Passages:\n${near.map((p, k) => `[${k + 1}] (${p.name}) ${p.text}`).join("\n")}\n\nQuestion:\n${last.content}${fresh.length ? "\n\n" + N.note.replace("{figures}", () => fresh.join(", ")) : ""}${says.length ? "\n\n" + RIAN_CHAT.standing.note.replace("{lines}", () => says.map((x) => `"${x}"`).join("\n")) : ""}${rhPercentNotes(asked).map((x) => "\n\n" + x).join("")}${days ? "\n\n" + days : ""}${rhUnnamed(asked, ps.map((p) => p.text)) ? "\n\n" + RIAN_CHAT.unnamed.note : ""}${rhLast(chat)?.doubt ? "\n\n" + RIAN_CHAT.doubts[rhLast(chat)!.doubt!] : ""}`;
  }
  const asks = chat.turns[chat.turns.length - 2]; if (rhWriting(chat) && asks?.who === "person" && asks.picture && last) last.content += "\n\n" + RIAN_CHAT.picture.note + (asks.film ? " " + RIAN_CHAT.picture.film.note.replace("{n}", String(asks.film)) : "");
  if (rhWriting(chat) && rhLast(chat)!.lead) messages.push({ role: "user", content: RIAN_CHAT.go_on.note });
  return { system, messages };
}
// ---- history ----
const rhDays = (a: string, b: string): number => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 864e5);
const rhOver = (c: RhChat, plan: RcPlan, day: string): boolean => { const most: number | null = RIAN_CHOICE.plans[plan].history_days; return most !== null && rhDays(c.day, day) > most; };
export interface RhRow { id: string; title: string; day: string; pinned?: true; archived?: true; project?: string }
/** A person's own chats, the pinned ones first, then newest first: those kept, inside their plan's days, holding every word searched for. An archived chat is left out of the usual list and still found by a search; archived shows only those. */
export function rhHistory(chats: Readonly<Record<string, RhChat>>, who: string, plan: RcPlan, day: string, search = "", archived = false): RhRow[] {
  const want = rzWords(search), less = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
  return Object.values(chats).filter((c) => { if (c.by !== who || !c.kept || !c.turns.length || rhOver(c, plan, day) || archived && !c.archived || c.archived && !archived && !want.length) return false; const has = new Set(rzWords([c.title, ...c.turns.map((t) => t.text)].join(" "))); return want.every((w) => has.has(w)); })
    .map((c): RhRow => ({ id: c.id, title: c.title, day: c.day, ...(c.pinned ? { pinned: true } : {}), ...(c.archived ? { archived: true } : {}), ...(c.project ? { project: c.project } : {}) })).sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || less(b.day, a.day) || less(a.id, b.id));
}
/** Pins or archives a chat, or takes that back. An archived chat is never pinned. */
export function rhMark(chat: RhChat, who: string, what: "pinned" | "archived", on: boolean): boolean {
  if (who !== chat.by || !chat.kept) return false; delete chat[what]; if (on) { chat[what] = true; delete chat[what === "pinned" ? "archived" : "pinned"]; } return true;
}
/** Archives all of a person's kept chats, or brings them all back. How many changed. */
export function rhMarkAll(chats: Readonly<Record<string, RhChat>>, who: string, on: boolean): number { const mine = Object.values(chats).filter((c) => c.by === who && c.kept && c.turns.length > 0 && !!c.archived !== on); for (const c of mine) rhMark(c, who, "archived", on); return mine.length; }
/** Every chat of this person from every store. How many there were. */
export function rhDeleteAll(stores: RhStores, who: string): number { const mine = Object.keys(stores.chats).filter((k) => stores.chats[k]!.by === who); for (const k of mine) rhDelete(stores, k, who); return mine.length; }
/** A new chat that goes on from one answer: the same words and files up to it. The first chat stays as it is. */
export function rhBranch(chat: RhChat, i: number, id: string, day: string): RhChat | null {
  if (rhWriting(chat) || chat.turns[i]?.who !== "assistant") return null; const { pinned: _p, archived: _a, ...rest } = structuredClone(chat); return { ...rest, id, day, turns: rest.turns.slice(0, i + 1) };
}
/** A chat that was not to be kept is kept after all, only when the person says so. */
export function rhKeep(chat: RhChat, who: string): boolean { if (who !== chat.by || chat.kept || !chat.turns.length) return false; chat.kept = true; return true; }
/** Takes a file away again; the next answers no longer read it. */
export function rhDropFile(chat: RhChat, i: number): boolean { if (rhWriting(chat) || !chat.files[i]) return false; chat.files.splice(i, 1); return true; }
/** Chats as one plain text to keep: every title with its day, and who said what. */
export const rhAsText = (chats: readonly RhChat[], me: string, it: string): string => chats.map((c) => [`# ${c.title}`, c.day, ...c.turns.filter((t) => t.text).map((t) => `${t.who === "person" ? me : it}: ${t.text}`)].join("\n\n")).join("\n\n---\n\n") + (chats.length ? "\n" : "");
export function rhRename(chat: RhChat, who: string, title: string): boolean { const t = title.replace(/\s+/g, " ").trim(); if (who !== chat.by || !t || rhLen(t) > RIAN_CHAT.title_chars) return false; chat.title = t; return true; }
/** Removes one chat from every store at once; false when it is not theirs. */
const rhShares = (stores: RhStores): Record<string, RhShare> => (stores["shares"] ??= {}) as Record<string, RhShare>;
/** A copy of this moment for the team: what was asked and the answers that were shown, never what was held back. It takes the place of an earlier copy; copies whose days are over go. */
export function rhShare(stores: RhStores, chat: RhChat, who: string, role: string, id: string, day: string): { ok: true } | { ok: false; why: RhWhyNot } {
  const all = rhShares(stores), S = RIAN_CHAT.shares; if (who !== chat.by) return { ok: false, why: "not_there" }; if (!chat.kept || !chat.turns.some((t) => t.who === "assistant" && t.state === "done" && t.text)) return { ok: false, why: "empty" };
  if (rhWriting(chat)) return { ok: false, why: "still_writing" }; if (chat.turns.some((t) => t.who === "assistant" && t.state === "help")) return { ok: false, why: "help" };
  const old = Object.keys(all).filter((k) => all[k]!.chat === chat.id || all[k]!.until < day); if (Object.keys(all).filter((k) => all[k]!.by === who && !old.includes(k)).length >= S.max) return { ok: false, why: "too_many" }; for (const k of old) delete all[k];
  all[id] = { id, chat: chat.id, by: who, role, title: chat.title, day, until: new Date(Date.parse(`${day}T00:00:00Z`) + S.days * 864e5).toISOString().slice(0, 10), turns: chat.turns.filter((t) => t.text && (t.who === "person" || t.state === "done" || t.state === "stopped")).map((t) => ({ who: t.who, text: t.text })) }; return { ok: true };
}
/** The copies this person may read today, the newest first: their own, those of their role, and those of a role that sees less. */
export const rhSharesFor = (stores: RhStores, who: string, role: string, day: string): RhShare[] => { const above: Readonly<Record<string, readonly string[]>> = RIAN_CHAT.shares.above, less = above[role] ?? []; return Object.values(rhShares(stores)).filter((x) => x.until >= day && (x.by === who || x.role === role || less.includes(x.role))).sort((a, b) => (a.day !== b.day ? (a.day < b.day ? 1 : -1) : a.id < b.id ? -1 : 1)); };
/** Ends a copy: who shared it, or the owner. */
export function rhUnshare(stores: RhStores, who: string, role: string, id: string): boolean { const all = rhShares(stores); if (!Object.hasOwn(all, id) || all[id]!.by !== who && role !== "owner") return false; delete all[id]; return true; }
/** A chat of one's own that goes on from a copy. Its answers count as unchecked: the reader's own records are asked again. */
export function rhShareOn(stores: RhStores, who: string, role: string, id: string, chat: string, day: string): RhChat | null {
  const x = rhSharesFor(stores, who, role, day).find((s) => s.id === id); if (!x) return null;
  return { ...rhNew(chat, who, day), title: x.title, turns: x.turns.map((t) => (t.who === "person" ? { who: "person", text: t.text } : { ...rhBlank("done"), text: t.text, raw: t.text })) };
}
export function rhDelete(stores: RhStores, id: string, who: string): boolean {
  if (!Object.hasOwn(stores.chats, id) || stores.chats[id]!.by !== who) return false;
  for (const name of RIAN_CHAT.stores) { const held = stores[name] ?? {}; for (const k of Object.keys(held)) if (name === "chats" ? k === id : (held[k] as { chat: string }).chat === id) delete held[k]; }
  return true;
}
/** The chats whose days are over under their person's plan, and those not kept from an earlier day. */
export const rhExpired = (stores: RhStores, plans: Readonly<Record<string, RcPlan>>, day: string): string[] => Object.values(stores.chats).filter((c) => !c.kept && c.day < day || rhOver(c, plans[c.by]!, day)).map((c) => c.id).sort();
/** A draft from the person's own words in the chat, never from the assistant's; only a draft until they confirm it. */
export function rhTurnInto(chat: RhChat, kind: RzFormKind, offered: Readonly<Record<string, unknown>>, record: Readonly<Record<string, string>>): ReturnType<typeof rzForm> & { kind: RzFormKind; chat: string; state: "draft" } {
  return { ...rzForm(kind, offered, chat.turns.filter((t) => t.who === "person").map((t) => t.text).join("\n"), record), kind, chat: chat.id, state: "draft" };
}
/** What the person could also ask after answer i: the places of the questions that share a telling word with what was asked (counted twice) or
 *  answered, nearest first; never one already asked. */
export function rhNext(chat: RhChat, i: number, questions: readonly string[], usual: ReadonlySet<string> = new Set()): number[] {
  const key = (x: string): string => [...new Set(rzWords(x))].sort().join(" "), had = new Set(chat.turns.filter((t) => t.who === "person").map((t) => key(t.text))), tell = (x: string): string[] => [...new Set(rzWords(x))].filter((w) => rhLen(w) > 1 && !usual.has(w));
  const said = tell([...chat.turns.slice(0, i)].reverse().find((t) => t.who === "person")?.text ?? ""), more = tell(chat.turns[i]!.text).filter((w) => !said.includes(w));
  const points = questions.map((q) => { if (had.has(key(q))) return 0; const ws = rzWords(q), n = (l: string[]): number => l.filter((w) => ws.some((x) => rzSame(w, x))).length; return 2 * n(said) + n(more); });
  return points.map((_, n) => n).filter((n) => points[n]! >= RIAN_CHAT.next.least).sort((a, b) => points[b]! - points[a]! || a - b).slice(0, RIAN_CHAT.next.max);
}

// ---- how to answer this person, and projects ----
export type RhWhyNot = "too_long" | "secret" | "harmful" | "help" | "empty" | "too_many" | "not_there" | "still_writing";
const RH_LONG = /(?:\p{Nd}[ -]?){12,}/u;
const rhBad = (text: string): RhWhyNot | null => { if (RH_LONG.test(text)) return "secret"; const a = rsAct(text); return a === "help" ? "help" : a ? "harmful" : null; };
/** How this person likes answers. A long number, such as a card's, is never kept. */
export function rhWay(length: RhWay["length"], text: string, tone: string = "usual", back = false): { ok: true; way: RhWay } | { ok: false; why: RhWhyNot } {
  const about = text.trim(); if (!Object.hasOwn(RIAN_CHAT.way.lengths, length) || !Object.hasOwn(RIAN_CHAT.way.tones, tone) || rhLen(about) > RIAN_CHAT.way.about_chars) return { ok: false, why: "too_long" }; const bad = rhBad(about); return bad ? { ok: false, why: bad } : { ok: true, way: { length, about, ...(tone === "usual" ? {} : { tone: tone as "warm" | "work" }), ...(back ? { back: true as const } : {}) } };
}
/** What the person's own words add to the prompt, after LynkOmni's rules. */
export function rhOwnWords(way?: RhWay | null, project?: RhProject | null, helper?: RhProject | null, study = false): string {
  return (way ? RIAN_CHAT.way.lengths[way.length] + RIAN_CHAT.way.tones[way.tone ?? "usual"] : "") + (way?.about ? RIAN_CHAT.way.about.replace("{about}", () => way.about) : "") + (project?.how ? RIAN_CHAT.projects.how.replace("{how}", () => project.how) : "") + (helper?.how ? RIAN_CHAT.helpers.how.replace("{how}", () => helper.how) : "") + (study ? RIAN_CHAT.study.note : "");
}
/** What this person's other kept chats hold on a question, nearest first; the name is the chat's title. What was not checked then is no source now. */
export function rhLookBack(chats: Readonly<Record<string, RhChat>>, who: string, id: string, question: string, usual: ReadonlySet<string> = new Set()): RhSource[] {
  const B = RIAN_CHAT.look_back, want = [...new Set(rzWords(question))].filter((w) => rhLen(w) > 1 && !usual.has(w)), more = (a: string, b: string): number => (a < b ? 1 : a > b ? -1 : 0);
  return Object.values(chats).sort((a, b) => more(a.day, b.day) || more(a.id, b.id)).filter((c) => c.by === who && c.kept && c.id !== id).flatMap((c) => c.turns.filter((t) => t.text && !(t.who === "assistant" && (["held", "help", "writing"].includes(t.state) || t.check === "not_checked"))).map((t) => ({ name: c.title, text: t.text })))
    .map((s, n) => { const ws = rzWords(s.text); return { s, n, near: want.filter((w) => ws.some((x) => rzSame(w, x))).length }; }).filter((x) => x.near >= B.least).sort((a, b) => b.near - a.near || a.n - b.n).slice(0, B.max).map(({ s }) => ({ name: s.name, text: Array.from(s.text).slice(0, B.chars).join("") }));
}
/** A new project, or new words for one of this person's own. */
export function rhProjectSave(projects: RhProjects, who: string, id: string, name: string, how: string, shared = false): { ok: true } | { ok: false; why: RhWhyNot } {
  const n = name.replace(/\s+/g, " ").trim(), h = how.trim(), held = Object.hasOwn(projects, id) ? projects[id]! : null, P = RIAN_CHAT.projects; if (held && held.by !== who) return { ok: false, why: "not_there" };
  if (!n) return { ok: false, why: "empty" }; if (rhLen(n) > P.name_chars || rhLen(h) > P.how_chars) return { ok: false, why: "too_long" }; const bad = rhBad(`${n}\n${h}`); if (bad) return { ok: false, why: bad };
  if (!held && Object.values(projects).filter((x) => x.by === who).length >= P.max) return { ok: false, why: "too_many" }; const { shared: _s, ...rest } = held ?? { id, by: who, files: [] }; projects[id] = { ...rest, name: n, how: h, ...(shared ? { shared: true } : {}) }; return { ok: true };
}
/** Puts a kept chat in one of the person's projects, or takes it out (null). */
export function rhProjectPut(chat: RhChat, projects: Readonly<RhProjects>, who: string, id: string | null): boolean {
  if (who !== chat.by || !chat.kept || id !== null && !(Object.hasOwn(projects, id) && (projects[id]!.by === who || projects[id]!.shared))) return false; delete chat.project; if (id !== null) chat.project = id; return true;
}
/** The project goes with its files; its chats stay. */
export function rhProjectDelete(projects: RhProjects, chats: Readonly<Record<string, RhChat>>, who: string, id: string, role = ""): boolean {
  if (!Object.hasOwn(projects, id) || projects[id]!.by !== who && !(role === "owner" && projects[id]!.shared)) return false; delete projects[id]; for (const c of Object.values(chats)) if (c.project === id) delete c.project; return true;
}
/** A new helper, or new words for one this person made. starts: questions to start with, one on each line. */
export function rhHelperSave(helpers: Record<string, RhHelper>, who: string, id: string, name: string, how: string, starts: string, shared: boolean): ReturnType<typeof rhProjectSave> {
  const lines = [...new Set(starts.split("\n").map((x) => x.replace(/\s+/g, " ").trim()).filter((x) => x))], H = RIAN_CHAT.helpers; if (lines.length > H.starts_max || lines.some((x) => rhLen(x) > H.start_chars)) return { ok: false, why: "too_long" };
  if (!Object.hasOwn(helpers, id) && Object.values(helpers).filter((x) => x.by === who).length >= H.max) return { ok: false, why: "too_many" }; const r = rhProjectSave(helpers, who, id, name, how); if (r.ok) Object.assign(helpers[id]!, { starts: lines, shared }); return r;
}
/** A chat with a helper, from now on: one's own, or one shared with the team; null goes on without. */
export function rhHelperUse(chat: RhChat, helpers: Readonly<Record<string, RhHelper>>, who: string, id: string | null): boolean { if (who === chat.by && id === null && !rhWriting(chat)) { delete chat.helper; return true; } const h = id !== null && Object.hasOwn(helpers, id) ? helpers[id]! : null; if (who !== chat.by || rhWriting(chat) || !h || h.by !== who && !h.shared) return false; chat.helper = id!; return true; }
/** The helper goes with its files; its chats stay. Only who made it, or the owner for a shared one. */
export function rhHelperDelete(helpers: Record<string, RhHelper>, chats: Readonly<Record<string, RhChat>>, who: string, role: string, id: string): boolean {
  const h = Object.hasOwn(helpers, id) ? helpers[id]! : null; if (!h || h.by !== who && !(role === "owner" && h.shared)) return false; delete helpers[id]; for (const c of Object.values(chats)) if (c.helper === id) delete c.helper; return true;
}

// ---- helpful or not ----
/** Helpful (true) or not (false), with a reason; the same once more takes it back. What stands now. */
export function rhVote(stores: RhStores, chat: RhChat, i: number, up: boolean, why: string | null = null): RhVote | null {
  const t = chat.turns[i]; if (t?.who !== "assistant" || t.state !== "done" && t.state !== "stopped" || !t.text || !chat.kept || why !== null && (up || !(RIAN_CHAT.votes.why as readonly string[]).includes(why))) return null;
  const held = (stores["votes"] ??= {}) as Record<string, RhVote>, key = `${chat.id}|${i}`, was = held[key]; if (was && was.up === up && was.why === why) { delete held[key]; return null; } return (held[key] = { chat: chat.id, up, why });
}
/** The sums the business sees: how many were helpful, how many were not and why. No chat and no person. */
export function rhVotes(stores: RhStores): { up: number; down: number; why: Record<string, number> } { const v = Object.values((stores["votes"] ?? {}) as Record<string, RhVote>); return { up: v.filter((x) => x.up).length, down: v.filter((x) => !x.up).length, why: Object.fromEntries(RIAN_CHAT.votes.why.map((k) => [k, v.filter((x) => x.why === k).length])) }; }

// ---- at a set time ----
/** The newest day on which this question was to be asked, up to now. */
function rhPlanned(p: Pick<RhPlan, "every" | "weekday" | "time">, day: string, minute: number): string {
  const [h, m] = p.time.split(":").map(Number), late = minute >= h! * 60 + m!, at = Date.parse(`${day}T00:00:00Z`), wd = (new Date(at).getUTCDay() + 6) % 7, gap = (wd - p.weekday + 7) % 7; return new Date(at - 864e5 * (p.every === "day" ? (late ? 0 : 1) : gap === 0 && !late ? 7 : gap)).toISOString().slice(0, 10);
}
/** A question to ask every day or every week (weekday: 0 is Monday). It is first asked at its next time, never at once. */
export function rhPlanSave(plans: Record<string, RhPlan>, who: string, id: string, ask: string, every: string, weekday: number, time: string, day: string, minute: number): { ok: true } | { ok: false; why: RhWhyNot } {
  const a = ask.replace(/\s+/g, " ").trim(), P = RIAN_CHAT.plans; if (!a || !/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/.test(time) || !(P.every as readonly string[]).includes(every) || !Number.isInteger(weekday) || weekday < 0 || weekday > 6) return { ok: false, why: "empty" };
  if (rhLen(a) > RIAN_CHAT.text_max) return { ok: false, why: "too_long" }; const bad = rsAct(a); if (bad) return { ok: false, why: bad === "help" ? "help" : "harmful" };
  if (!Object.hasOwn(plans, id) && Object.values(plans).filter((x) => x.by === who).length >= P.max) return { ok: false, why: "too_many" };
  const p = { id, by: who, ask: a, every: every as RhPlan["every"], weekday, time }; plans[id] = { ...p, last: rhPlanned(p, day, minute) }; return { ok: true };
}
/** This person's questions whose time has come; each is given once and counts as asked. */
export function rhPlansDue(plans: Readonly<Record<string, RhPlan>>, who: string, day: string, minute: number): string[] {
  return Object.values(plans).sort((a, b) => (a.time < b.time ? -1 : a.time > b.time ? 1 : a.id < b.id ? -1 : 1)).filter((p) => { const at = rhPlanned(p, day, minute); if (p.by !== who || at <= p.last) return false; p.last = at; return true; }).map((p) => p.id);
}

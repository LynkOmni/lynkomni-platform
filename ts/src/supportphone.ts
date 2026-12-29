/** LynkSupport on a phone with buttons only (SUPPORT): the TypeScript twin of core/support_phone.py, on contract/vectors/support-phone.v1.json. Asking needs no PIN,
 *  reading a ticket does; words are never required; nobody's voice is recorded; no text
 *  is sent when there is an answer (LynkOmni's own messages never go by text), the person dials again. The same menu serves LynkOmni's own support and a business's own help desk. */
import { CH_MAIN_MENU, CH_MORE } from "./channels.js";
import type { ChLine } from "./channels.js";

const SPC_PER_PAGE = 4, SPC_SAID = 75, SPC_MIN = 3, SPC_MAX = 160;
export const SPC_TOPICS = ["technical", "payments", "orders", "general", "access", "security", "fraud", "safety", "billing", "account", "privacy", "complaint", "ads"] as const;
export type SpcScreen = "menu" | "topic" | "stops" | "write" | "short" | "sent" | "pin" | "wrong" | "locked" | "none" | "list" | "one" | "answer" | "answer_short" | "saved" | "bye";
export interface SpcState { screen: SpcScreen; off: number; topic: string; stops: string; id: string; in: boolean }
type SpcRow = readonly [id: string, text: string];
export interface SpcTicket { id: string; number: string; about: string; step: string; by: string; who: string; said: string; may: "answer" | "again" | "" }
export interface SpcCtx { name: string; topics: readonly SpcRow[]; stops: readonly SpcRow[]; fast: readonly string[]; tickets: () => readonly SpcTicket[]; sent: { number: string; by: string }; left: number; pin: (typed: string) => "ok" | "duress" | "wrong" | "locked" }
export interface SpcAction { ask?: { topic: string; stops: string; text: string }; say?: string; text?: string; again?: string; duress?: true }
export const spcStart = (): SpcState => ({ screen: "menu", off: 0, topic: "", stops: "", id: "", in: false });

const spcOne = (text: string): string => text.split(/\s+/).filter(Boolean).join(" ");
/** The words as they are kept, or null when they are too few or too many (letters are counted whole, as in Python). */
export function spcWords(text: string): string | null { const t = spcOne(text), n = [...t].length; return n >= SPC_MIN && n <= SPC_MAX ? t : null; }
/** An answer in pieces that fit the phone, cut between words when it can be. */
export function spcPages(text: string): string[] {
  const out: string[] = []; let rest = [...spcOne(text)];
  while (rest.length > SPC_SAID) { let cut = rest.lastIndexOf(" ", SPC_SAID); if (cut <= SPC_SAID / 2) cut = SPC_SAID; out.push(rest.slice(0, cut).join("").trim()); rest = [...rest.slice(cut).join("").trim()]; }
  return rest.length ? [...out, rest.join("")] : out;
}
const spcUp: Readonly<Partial<Record<SpcScreen, SpcScreen>>> = { topic: "menu", stops: "topic", write: "stops", short: "stops", pin: "menu", wrong: "menu", none: "menu", list: "menu", one: "list", answer: "one", answer_short: "one" };

export function spcPage(s: SpcState, ctx: SpcCtx): ChLine[] {
  const back: ChLine = ["ch_back", { n: 0 }], line = (key: string, vals: ChLine[1] = {}): ChLine => [key, vals], say = (names: readonly string[]): ChLine[] => names.map((name, i): ChLine => ["ch_s_choice", { n: i + 1, name }]);
  const rows = (all: readonly string[]): ChLine[] => [...say(all.slice(s.off, s.off + SPC_PER_PAGE)), ...(all.length > s.off + SPC_PER_PAGE ? [line("ch_more", { n: CH_MORE })] : [])];
  switch (s.screen) {
    case "menu": return [line("spc_title", { name: ctx.name }), line("spc_ask", { n: 1 }), line("spc_mine", { n: 2 }), line("ch_end", { n: 0 })];
    case "topic": return [line("sup_topic"), ...rows(ctx.topics.map((x) => x[1])), back];
    case "stops": return [line("sup_stops"), ...say(ctx.stops.map((x) => x[1])), back];
    case "write": case "short": return [...(s.screen === "short" ? [line("spc_short")] : []), line("spc_write"), line("spc_skip", { n: 1 }), back];
    case "sent": return [line("spc_sent", { number: ctx.sent.number }), line("spc_by", { when: ctx.sent.by }), line("spc_text")];
    case "pin": case "wrong": return [...(s.screen === "wrong" ? [line("bp_wrong_pin", { left: ctx.left })] : []), line("bp_enter_pin"), back];
    case "locked": return [line("bp_locked")];
    case "none": return [line("spc_none"), back];
    case "list": return [line("spc_yours"), ...rows(ctx.tickets().map((x) => `${x.about}: ${x.step}`)), back];
    case "one": {
      const x = ctx.tickets().find((y) => y.id === s.id); if (!x) return [line("spc_none"), back];
      const said = spcPages(x.said), out: ChLine[] = s.off ? [] : [line("spc_ticket", { number: x.number, step: x.step })];
      if (said.length) out.push(line("spc_said", { name: x.who, text: said[s.off]! })); else if (x.by) out.push(line("spc_by", { when: x.by }));
      if (s.off + 1 < said.length) out.push(line("ch_more", { n: CH_MORE }));
      return [...out, ...(x.may === "answer" ? [line("spc_answer", { n: 1 })] : x.may === "again" ? [line("spc_again", { n: 1 })] : []), back];
    }
    case "answer": case "answer_short": return [...(s.screen === "answer_short" ? [line("spc_short")] : []), line("spc_write_answer"), back];
    case "saved": return [line("spc_saved"), line("spc_text")];
    default: return [line("ch_bye")];
  }
}
export function spcStep(state: SpcState, text: string, ctx: SpcCtx): [SpcState, boolean, SpcAction | null] {
  const s = { ...state }, t = text.trim(), n = /^[0-9]{1,2}$/.test(t) ? Number(t) : -1, scr = s.screen;
  const go = (screen: SpcScreen, more: Partial<SpcState> = {}): [SpcState, boolean, null] => [{ ...s, ...more, screen }, false, null], stay = (): [SpcState, boolean, null] => [s, false, null], ends = (screen: SpcScreen, a: SpcAction | null = null): [SpcState, boolean, SpcAction | null] => [{ ...s, screen }, true, a];
  if (scr === "menu") return t === "0" ? ends("bye") : n === 1 ? go("topic", { off: 0 }) : n === 2 ? go(!s.in ? "pin" : ctx.tickets().length ? "list" : "none", { off: 0 }) : stay();
  const up = spcUp[scr]; if (!up) return [s, true, null];
  if (t === CH_MAIN_MENU) return [{ ...spcStart(), in: s.in }, false, null];
  if (t === "0") return (scr === "topic" || scr === "list") && s.off ? go(scr, { off: s.off - SPC_PER_PAGE }) : scr === "one" && s.off ? go(scr, { off: s.off - 1 }) : go((scr === "write" || scr === "short") && ctx.fast.includes(s.topic) ? "topic" : up, { off: 0 });
  switch (scr) {
    case "topic": case "list": {
      const ids = scr === "topic" ? ctx.topics.map((x) => x[0]) : ctx.tickets().map((x) => x.id); if (t === CH_MORE && ids.length > s.off + SPC_PER_PAGE) return go(scr, { off: s.off + SPC_PER_PAGE });
      const x = n >= 1 && n <= SPC_PER_PAGE ? ids[s.off + n - 1] : undefined; return x === undefined ? stay() : scr === "list" ? go("one", { id: x, off: 0 }) : go(ctx.fast.includes(x) || !ctx.stops.length ? "write" : "stops", { topic: x, stops: "", off: 0 });
    }
    case "stops": { const x = n >= 1 ? ctx.stops[n - 1] : undefined; return x ? go("write", { stops: x[0] }) : stay(); }
    case "write": case "short": { const w = t === "1" ? "" : spcWords(t); return w === null ? go("short") : ends("sent", { ask: { topic: s.topic, stops: s.stops, text: w } }); }
    case "pin": case "wrong": { const r = ctx.pin(t); return r === "locked" ? ends("locked") : r === "duress" ? [{ ...s, screen: "none" }, false, { duress: true }] : r === "ok" ? go(ctx.tickets().length ? "list" : "none", { in: true, off: 0 }) : go("wrong"); }
    case "one": { const x = ctx.tickets().find((y) => y.id === s.id); if (!x) return stay(); return t === CH_MORE && s.off + 1 < spcPages(x.said).length ? go("one", { off: s.off + 1 }) : n === 1 && x.may === "answer" ? go("answer") : n === 1 && x.may === "again" ? ends("saved", { again: x.id }) : stay(); }
    case "none": return stay();
    default: { const w = spcWords(t); return w === null ? go("answer_short") : ends("saved", { say: s.id, text: w }); }
  }
}
/** One text message: "1 words" asks for help, "2" says where the newest ticket stands (never its words), "2 words" answers it. */
export function spcParseSms(text: string): { ask: string } | { say: string } | { where: true } | null {
  const t = spcOne(text), at = t.indexOf(" "), head = at < 0 ? t : t.slice(0, at), rest = at < 0 ? "" : t.slice(at + 1), w = spcWords(rest);
  return head === "1" ? (w ? { ask: w } : null) : head === "2" ? (!rest ? { where: true } : w ? { say: w } : null) : null;
}

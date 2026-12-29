/** My family and my home on a basic phone (LynkSchool and LynkProperty, build section 9B): the port of fam_start, fam_page and fam_step in
 *  core/channels.py; contract/vectors/channels.v1.json proves the two agree. Nothing is said before the PIN, paying only asks the licensed
 *  provider, and a repair is told by its number, never by voice. Words: web/pos (fp_). */
import { CH_MAIN_MENU, CH_MORE, CH_PER_PAGE } from "./channels.js";
import type { ChLine } from "./channels.js";

export type FpDay = "present" | "late" | "absent" | "open" | "none";
export interface FpFacts { day: FpDay; card: number | null; owed: string | null; due: string; pays: boolean; repairs: readonly (readonly [string, string])[]; work: readonly (readonly [string, string])[] }
export interface FpState { screen: "pin" | "wrong" | "locked" | "list" | "one" | "card" | "work" | "read" | "pay" | "kinds" | "sure" | "repairs" | "asked" | "sent" | "bye"; id: string; off: number; quiet: boolean; what: string }
type FpAct = "card" | "work" | "pay" | "report" | "repairs";
export interface FpCtx { things: readonly (readonly [string, string, "learner" | "home"])[]; facts: (id: string) => FpFacts; kinds: readonly (readonly [string, string])[]; urgent: readonly string[]; names: Record<FpAct | "yes", string>; left: number; pin: (typed: string) => "ok" | "duress" | "wrong" | "locked" }
export type FpAction = { duress: true } | { pay: string } | { report: [string, string] };
const FP_DAY: Record<FpDay, string> = { present: "fp_day_present", late: "fp_day_late", absent: "fp_day_absent", open: "fp_day_open", none: "fp_day_none" };
export const fpStart = (): FpState => ({ screen: "pin", id: "", off: 0, quiet: false, what: "" });
/** Homework with its lesson, in pages of whole words: shown by text or USSD, read aloud on a voice call. */
export function fpPages(text: string): string[] {
  const chars = [...text.split(/\s+/).filter(Boolean).join(" ")], size = chars.every((c) => c.codePointAt(0)! < 256) ? 110 : 60, out: string[] = []; let now = "";
  for (let w of chars.join("").split(" ")) {
    while ([...w].length > size) { if (now) out.push(now); now = ""; const l = [...w]; out.push(l.slice(0, size).join("")); w = l.slice(size).join(""); }
    if ([...now].length + [...w].length + (now ? 1 : 0) > size) { out.push(now); now = w; } else if (w) now = now ? `${now} ${w}` : w;
  }
  return now ? [...out, now] : out;
}
export function fpActs(kind: "learner" | "home", f: FpFacts): FpAct[] {
  const pay: FpAct[] = f.owed && f.pays ? ["pay"] : []; return kind === "learner" ? [...(f.card ? ["card" as const] : []), ...(f.work.length ? ["work" as const] : []), ...pay] : [...pay, "report", ...(f.repairs.length ? ["repairs" as const] : [])];
}
export function fpPage(s: FpState, ctx: Omit<FpCtx, "pin">): ChLine[] {
  const back: ChLine[] = [["ch_back", { n: 0 }], ["ch_main_menu", { n: CH_MAIN_MENU }]], pick = (l: readonly string[]): ChLine[] => l.map((name, i): ChLine => ["ch_s_choice", { n: i + 1, name }]);
  if (s.screen === "pin" || s.screen === "wrong") return [...(s.screen === "wrong" ? [["bp_wrong_pin", { left: ctx.left }] as ChLine] : []), ["ppl_door_pin", {}], ["ch_end", { n: 0 }]];
  if (s.screen === "locked") return [["bp_locked", {}]];
  if (s.screen === "asked") return [["fp_asked", {}]];
  if (s.screen === "sent") return [["fp_sent", {}]];
  if (s.screen === "bye") return [["ch_bye", {}]];
  if (s.screen === "list" || s.screen === "kinds") {
    const rows = s.screen === "kinds" ? ctx.kinds.map((x) => x[1]) : s.quiet ? [] : ctx.things.map((x) => x[1]);
    return [[s.screen === "kinds" ? "fp_what" : rows.length ? "fp_title" : "fp_none", {}], ...pick(rows.slice(s.off, s.off + CH_PER_PAGE)), ...(rows.length > s.off + CH_PER_PAGE ? [["ch_more", { n: CH_MORE }] as ChLine] : []), s.screen === "kinds" || s.off ? ["ch_back", { n: 0 }] : ["ch_end", { n: 0 }]];
  }
  const [, name, kind] = ctx.things.find((x) => x[0] === s.id)!, f = ctx.facts(s.id);
  if (s.screen === "one") return [kind === "learner" ? [FP_DAY[f.day], { name }] : ["fp_name", { name }], f.owed ? ["fp_owed", { amount: f.owed, day: f.due }] : ["fp_nothing", {}], ...pick(fpActs(kind, f).map((a) => ctx.names[a])), ...back];
  if (s.screen === "card") return [["fp_card", { name, n: f.card ?? 0 }], ...back];
  if (s.screen === "work") return [...pick(f.work.slice(s.off, s.off + CH_PER_PAGE).map((x) => x[0])), ...(f.work.length > s.off + CH_PER_PAGE ? [["ch_more", { n: CH_MORE }] as ChLine] : []), ...back];
  if (s.screen === "read") { const p = fpPages(f.work[Number(s.what)]![1]); return [["fp_words", { text: p[s.off]! }], ...(p.length > s.off + 1 ? [["ch_more", { n: CH_MORE }] as ChLine] : []), ...back]; }
  if (s.screen === "repairs") return [...pick(f.repairs.slice(0, CH_PER_PAGE).map(([k, st]) => `${k}: ${st}`)), ...back];
  if (s.screen === "pay") return [["fp_pay", { amount: f.owed ?? "", name }], ...pick([ctx.names.yes]), ...back];
  return [["fp_sure", { what: ctx.kinds.find((x) => x[0] === s.what)![1] }], ...(ctx.urgent.includes(s.what) ? [["fp_danger", {}] as ChLine] : []), ...pick([ctx.names.yes]), ["ch_back", { n: 0 }]];
}
export function fpStep(state: FpState, text: string, ctx: FpCtx): [FpState, boolean, FpAction | null] {
  const s = { ...state }, t = (text ?? "").trim(), n = /^\d+$/.test(t) ? Number(t) : 0, to = (x: Partial<FpState>): [FpState, boolean, null] => [{ ...s, ...x }, false, null];
  if (s.screen === "pin" || s.screen === "wrong") {
    if (t === "0") return [{ ...s, screen: "bye" }, true, null];
    const r = ctx.pin(t); return [{ ...s, screen: r === "ok" || r === "duress" ? "list" : r, quiet: r === "duress" }, r === "locked", r === "duress" ? { duress: true } : null];
  }
  if (t === CH_MAIN_MENU && ["one", "card", "work", "read", "repairs", "pay", "kinds", "sure"].includes(s.screen)) return to({ screen: "list", id: "", off: 0, what: "" });
  if (s.screen === "list" || s.screen === "kinds") {
    const rows: readonly (readonly string[])[] = s.screen === "kinds" ? ctx.kinds : s.quiet ? [] : ctx.things;
    if (t === "0") return s.off ? to({ off: s.off - CH_PER_PAGE }) : s.screen === "kinds" ? to({ screen: "one", off: 0 }) : [{ ...s, screen: "bye" }, true, null];
    if (t === CH_MORE && rows.length > s.off + CH_PER_PAGE) return to({ off: s.off + CH_PER_PAGE });
    if (n < 1 || n > CH_PER_PAGE || s.off + n > rows.length) return to({}); const x = rows[s.off + n - 1]![0]!;
    return s.screen === "list" ? to({ screen: "one", id: x, off: 0 }) : to({ screen: "sure", what: x });
  }
  if (s.screen === "one") {
    if (t === "0") return to({ screen: "list", id: "" }); const acts = fpActs(ctx.things.find((x) => x[0] === s.id)![2], ctx.facts(s.id)), a = acts[n - 1];
    return a ? to({ screen: a === "report" ? "kinds" : a, off: 0 }) : to({});
  }
  if (s.screen === "work") {
    const l = ctx.facts(s.id).work; if (t === "0") return s.off ? to({ off: s.off - CH_PER_PAGE }) : to({ screen: "one" });
    if (t === CH_MORE && l.length > s.off + CH_PER_PAGE) return to({ off: s.off + CH_PER_PAGE }); return n >= 1 && n <= CH_PER_PAGE && s.off + n <= l.length ? to({ screen: "read", what: String(s.off + n - 1), off: 0 }) : to({});
  }
  if (s.screen === "read") return t === "0" ? (s.off ? to({ off: s.off - 1 }) : to({ screen: "work", what: "" })) : t === CH_MORE && fpPages(ctx.facts(s.id).work[Number(s.what)]![1]).length > s.off + 1 ? to({ off: s.off + 1 }) : to({});
  if ((s.screen === "card" || s.screen === "repairs" || s.screen === "pay") && t === "0") return to({ screen: "one" });
  if (s.screen === "pay" && t === "1") return [{ ...s, screen: "asked" }, true, { pay: s.id }];
  if (s.screen === "sure") return t === "0" ? to({ screen: "kinds" }) : t === "1" ? [{ ...s, screen: "sent" }, true, { report: [s.id, s.what] }] : to({});
  return [s, ["asked", "sent", "bye", "locked"].includes(s.screen), null];
}

/** LynkJobs on a basic phone (build section 8B): the port of jobs_start, jobs_page and jobs_step in core/channels.py; contract/vectors/channels.v1.json
 *  proves the two agree. Finding work and applying are free. Applying and answering an offer need the PIN, and the cloud writes what happened.
 *  Words: web/jobphone (ch_j_). */
import { CH_MAIN_MENU, CH_MORE } from "./channels.js";
import type { ChLine } from "./channels.js";

const JP_PAGE = 4;
export interface JpAsk { kind: "yes_no" | "choice" | "number"; text: string; choices?: readonly string[] }
export interface JpJob { what: string; org: string; pay: string; place: string; last: string; asks: readonly JpAsk[]; web: boolean; sent: boolean }
export interface JpMine { what: string; step: string; note: string; times: readonly string[]; offer: string }
export interface JpCtx { name: string; jobs: readonly JpJob[]; mine: readonly JpMine[]; pin_ok: (t: string) => boolean }
export interface JpPhone { screen: "home" | "jobs" | "mine" | "job" | "ask" | "pin" | "one" | "told" | "bye"; i: number; q: number; off: number; said: string[]; yes: boolean; from: "" | "job" | "one" }
export type JpDid = { apply: [number, string[]] } | { pick: [number, number] } | { answer: [number, boolean] };
export const jpStart = (): JpPhone => ({ screen: "home", i: -1, q: 0, off: 0, said: [], yes: false, from: "" });

export function jpPage(s: JpPhone, ctx: Omit<JpCtx, "pin_ok">): ChLine[] {
  const back: ChLine[] = [["ch_back", { n: 0 }], ["ch_main_menu", { n: CH_MAIN_MENU }]], choice = (l: readonly string[]): ChLine[] => l.map((name, i): ChLine => ["ch_s_choice", { n: i + 1, name }]), yesNo: ChLine[] = [["ch_j_yes", { n: 1 }], ["ch_j_no", { n: 2 }]];
  switch (s.screen) {
    case "home": return [["ch_j_home", {}], ["ch_j_open", { n: 1, count: ctx.jobs.length }], ["ch_j_mine", { n: 2, count: ctx.mine.length }], ["ch_end", { n: 0 }]];
    case "jobs": case "mine": {
      const l = s.screen === "jobs" ? ctx.jobs.map((x) => [x.what, x.pay] as const) : ctx.mine.map((x) => [x.what, x.step] as const); if (!l.length) return [[s.screen === "jobs" ? "ch_j_none" : "ch_j_none_mine", {}], ...back];
      return [...l.slice(s.off, s.off + JP_PAGE).map(([what, more], i): ChLine => ["ch_j_one", { n: i + 1, what, more }]), ...(s.off + JP_PAGE < l.length ? [["ch_more", { n: CH_MORE }] as ChLine] : []), ...back];
    }
    case "job": { const { what, org, pay, place, last, sent, web } = ctx.jobs[s.i]!; return [["ch_j_job", { what, org, pay, place, last }], sent ? ["ch_j_sent_before", {}] : web ? ["ch_j_web", {}] : ["ch_j_apply", { n: 1 }], ...back]; }
    case "ask": { const q = ctx.jobs[s.i]!.asks[s.q]!; return [["ch_say", { text: q.text }], ...(q.kind === "yes_no" ? yesNo : q.kind === "choice" ? choice(q.choices ?? []) : [["ch_j_number", {}] as ChLine]), ...(q.kind === "number" ? [] : back)]; }
    case "pin": return [[s.from === "job" ? "ch_j_goes" : s.yes ? "ch_j_say_yes" : "ch_j_say_no", { name: ctx.name }], ["ch_j_pin", {}], ...back];
    case "one": { const x = ctx.mine[s.i]!; return [["ch_j_step", { what: x.what, step: x.step }], ...(x.note ? [["ch_say", { text: x.note }] as ChLine] : []), ...(x.times.length ? [["ch_j_pick", {}] as ChLine, ...choice(x.times.slice(0, JP_PAGE))] : []), ...(x.offer ? [["ch_j_offer", { offer: x.offer }] as ChLine, ...yesNo] : []), ...back]; }
    case "told": return [["ch_j_told", {}], ["ch_end", { n: 0 }]];
    default: return [["ch_bye", {}]];
  }
}
export function jpStep(state: JpPhone, text: string, ctx: JpCtx): [JpPhone, boolean, JpDid | null] {
  const s: JpPhone = { ...state, said: [...state.said] }, t = (text ?? "").trim(), n = /^[0-9]{1,9}$/.test(t) ? Number(t) : -1, at = s.screen, to = (screen: JpPhone["screen"], more: Partial<JpPhone> = {}): [JpPhone, boolean, null] => [{ ...s, ...more, screen }, false, null], stay: [JpPhone, boolean, null] = [s, false, null];
  if (at === "told" || at === "bye") return [{ ...s, screen: "bye" }, true, null]; const typing = at === "ask" && ctx.jobs[s.i]!.asks[s.q]!.kind === "number"; if (t === CH_MAIN_MENU && !typing) return [jpStart(), false, null];
  if (at === "home") return n === 0 ? [{ ...s, screen: "bye" }, true, null] : n === 1 || n === 2 ? to(n === 1 ? "jobs" : "mine", { off: 0 }) : stay;
  if (at === "jobs" || at === "mine") { const len = ctx[at].length; if (n === 0) return s.off ? to(at, { off: s.off - JP_PAGE }) : to("home"); if (t === CH_MORE && s.off + JP_PAGE < len) return to(at, { off: s.off + JP_PAGE }); return n >= 1 && n <= Math.min(JP_PAGE, len - s.off) ? to(at === "jobs" ? "job" : "one", { i: s.off + n - 1 }) : stay; }
  if (at === "job") { const x = ctx.jobs[s.i]!; return n === 0 ? to("jobs") : n === 1 && !x.sent && !x.web ? to(x.asks.length ? "ask" : "pin", { q: 0, said: [], from: "job" }) : stay; }
  if (at === "ask") {
    const asks = ctx.jobs[s.i]!.asks, q = asks[s.q]!; if (n === 0 && !typing) return s.q ? to("ask", { q: s.q - 1, said: s.said.slice(0, -1) }) : to("job");
    const got = q.kind === "yes_no" ? (n === 1 ? "yes" : n === 2 ? "no" : null) : q.kind === "choice" ? (q.choices?.[n - 1] ?? null) : n >= 0 ? String(n) : null; if (got === null) return stay;
    const said = [...s.said, got]; return s.q + 1 < asks.length ? to("ask", { q: s.q + 1, said }) : to("pin", { said, from: "job" });
  }
  if (at === "one") { const x = ctx.mine[s.i]!; if (n === 0) return to("mine"); if (x.times.length) return n >= 1 && n <= Math.min(JP_PAGE, x.times.length) ? [{ ...s, screen: "told" }, false, { pick: [s.i, n - 1] }] : stay; return x.offer && (n === 1 || n === 2) ? to("pin", { yes: n === 1, from: "one" }) : stay; }
  if (t === "0") return to(s.from === "one" ? "one" : "job"); if (!ctx.pin_ok(t)) return stay; return [{ ...s, screen: "told" }, false, s.from === "one" ? { answer: [s.i, s.yes] } : { apply: [s.i, s.said] }];
}

/** What still waits to go to the other side, on the insurer's and the supplier's desks (MED, blueprint section 121; ts/src/medpost.ts).
 *  A step shows here until the cloud has it. What the cloud did not take keeps its reason, and the person who did it, or whoever leads,
 *  sends it again or takes it away. The rest of the work goes on meanwhile. MedSandPost stands in for the cloud in demos and tests. */
import { alertNoteHtml, alertTagHtml } from "./alertcard.js";
import { medMinuteDraw } from "./medalert.js";
import type { LiveCoverDesk } from "./medcover.js";
import type { MedLetter } from "./meddoor.js";
import type { LiveMedPost, MedPostDoor, MedPostKept, MedStep } from "./medpost.js";
import type { LiveSupplyDesk, MedSupplySent } from "./medsupply.js";

export interface MedPostHost {
  t: (k: string) => string; esc: (x: string) => string; me: () => string; open: () => boolean; hidden: () => boolean; online: () => boolean; screen: () => HTMLElement | null; draw: () => void;
  who: (id: string) => string; leads: () => boolean; label: (x: MedStep) => string;
  /** After every round: the desk takes over what the cloud has. */
  sync: () => void | Promise<unknown>;
}
const PO_WHY = (why: string): string => (why === "role" ? "td_po_role" : why === "state" || why === "changed" ? "td_po_changed" : why === "licence" ? "td_po_licence" : "");

export class MedPostView {
  private asked = 0;
  constructor(private readonly h: MedPostHost, private readonly P: () => LiveMedPost) {}
  /** Send now what may go; the page follows when the cloud has answered. */
  async kick(): Promise<void> { const h = this.h, me = h.me(); if (!h.open() || h.hidden() || !me) return; await this.P().round(me); await h.sync(); if (h.me() === me) h.draw(); }
  /** With the page's clock: every few seconds, never under a finger or while somebody types. */
  tick(now: number): void {
    const h = this.h, me = h.me(); if (!h.open() || h.hidden() || !me || !h.online() || now - this.asked < 5_000) return; this.asked = now;
    const P = this.P(); void P.round(me).then(async (moved) => { if (!moved) return; await h.sync(); const el = h.screen(); if (h.me() === me && el && !medMinuteDraw(el, h.draw)) this.late = true; });
    if (this.late) { const el = h.screen(); if (el && medMinuteDraw(el, h.draw)) this.late = false; }
  }
  private late = false;
  /** Beside a claim or an order in a list. */
  tag(kind: MedLetter["kind"], id: string): string { const x = this.P().waits(kind, id); return !x ? "" : x.fail ? alertTagHtml(this.h.t, "please_check", this.h.t("td_po_refused")) : `<span class="tag">${this.h.esc(this.h.t("td_po_waits"))}</span>`; }
  /** `only`: just the steps that belong on this page. */
  html(only: (x: MedStep) => boolean = () => true): string {
    const { t, esc, me, who, leads, label } = this.h; if (this.h.hidden()) return ""; const l = this.P().steps().filter(only); if (!l.length) return "";
    return `<section class="card" aria-labelledby="c_post"><h3 id="c_post">${esc(t("td_po_title"))}</h3><ul data-order="fixed" data-why="steps">${l.map((x) => {
      const w = x.fail ? PO_WHY(x.fail) : "", may = x.by === me() || leads(), k = esc(x.key);
      return `<li class="row"><div><strong>${esc(label(x))}</strong><span class="sub">${esc(who(x.by))}</span>${x.fail ? alertNoteHtml(t, { word: "please_check", text: t("td_po_refused"), ...(w ? { how: t(w) } : {}) }) : `<span class="tag">${esc(t("td_po_waits"))}</span>`}</div>${x.fail && may ? `<div class="acts po-acts"><button class="primary" data-act="po:again|${k}">${esc(t("action_retry"))}</button><button class="secondary" data-act="po:drop|${k}">${esc(t("td_po_remove"))}</button></div>` : ""}</li>`; }).join("")}</ul></section>`;
  }
  act(a: string): boolean {
    if (!a.startsWith("po:")) return false; const i = a.indexOf("|"), what = a.slice(3, i), key = a.slice(i + 1), P = this.P(), x = P.steps().find((y) => y.key === key && y.fail); if (!x || (x.by !== this.h.me() && !this.h.leads())) return true;
    if (what === "again") { P.again(key); void this.kick(); } else if (what === "drop") P.drop(key); this.h.draw(); return true;
  }
}

const SDAY = 86_400, noon = (day: number): number => day * SDAY + SDAY / 2;
type Run = Awaited<ReturnType<MedPostDoor["payRuns"]>>[number];
/** A stand-in for the cloud: the same letters and answers as services/health.py, in memory only. */
export class MedSandPost {
  letters: MedLetter[] = []; runs: Run[] = []; private n = 0;
  /** A demo's own refusal for one letter, as the cloud would give it. */
  readonly no = new Map<string, string>();
  constructor(private readonly online: () => boolean, private readonly now: () => number) {}
  private step(l: MedLetter, state: string, by: string | null, d: Record<string, unknown>, at = this.now()): void { l.state = state; l.n = ++this.n; l.history.push({ state, at, by, d: structuredClone(d) }); }
  private net(on: () => boolean, id = ""): void { if (!on()) throw new Error("offline"); const w = this.no.get(id); if (w) throw new Error(w); }
  put(kind: MedLetter["kind"], id: string, from: string, to: string, body: Record<string, unknown>, steps: readonly [string, number, string | null, Record<string, unknown>][]): void { const l: MedLetter = { n: 0, kind, id, from, to, state: "", body: structuredClone(body), history: [] }; this.letters.push(l); for (const [state, day, by, d] of steps) this.step(l, state, by, d, noon(day)); }
  /** What a device already has when it starts, so its first screen never waits. */
  kept(me: string, roles: readonly string[]): MedPostKept { return { letters: structuredClone(this.letters.filter((l) => l.from === me || l.to === me)), out: [], at: Object.fromEntries(roles.map((r) => [r, this.n])) }; }
  /** The payment partner's answer to one run, played by the demo. */
  partner(ok: boolean): boolean { const r = this.runs.find((x) => x.state === "released"); if (!r) return false; r.state = ok ? "paid" : "failed"; if (ok) for (const l of this.letters) if (l.kind === "claim" && r.claims.includes(l.id)) this.step(l, "paid", null, {}); return true; }
  /** `on`: the other side of a demo has its own internet. */
  door(me: string, on: () => boolean = this.online): MedPostDoor {
    const find = (kind: string, id: string, other: string): MedLetter => { const l = this.letters.find((x) => x.kind === kind && x.id === id && ((x.from === me && x.to === other) || (x.to === me && x.from === other))); if (!l) throw new Error("unknown"); return l; };
    return {
      inbox: async (_by, after) => { this.net(on); const l = this.letters.filter((x) => (x.from === me || x.to === me) && x.n > after); return { letters: structuredClone(l), at: Math.max(after, ...l.map((x) => x.n)) }; },
      send: async (_by, kind, to, body) => { const id = String(body.id); this.net(on, id); const old = this.letters.some((x) => x.kind === kind && x.id === id && x.from === me), first = kind === "claim" ? "sent" : kind === "approval" ? "asked" : "ordered"; if (!old) { const l: MedLetter = { n: 0, kind, id, from: me, to, state: "", body: structuredClone(body), history: [] }; this.letters.push(l); this.step(l, first, null, {}); } return { state: first, again: old }; },
      answer: async (by, kind, id, other, to, d = {}) => { this.net(on, id); const l = find(kind, id, other); if (l.state === to) return { state: to, again: true }; this.step(l, to, by, d); return { state: to, again: false }; },
      recall: async (by, batch, item, why) => { this.net(on, batch); const to = [...new Set(this.letters.filter((l) => l.kind === "supply" && l.to === me && l.history.some((h) => ((h.d["batches"] ?? []) as MedSupplySent[]).some((b) => b.batch === batch))).map((l) => l.from))].filter((p) => !this.letters.some((l) => l.kind === "recall" && l.id === batch && l.to === p)); for (const p of to) { const l: MedLetter = { n: 0, kind: "recall", id: batch, from: me, to: p, state: "", body: { id: batch, batch, item, why }, history: [] }; this.letters.push(l); this.step(l, "called", by, {}); } return to; },
      payPrepare: async (by, place) => { this.net(on); const busy = new Set(this.runs.filter((r) => r.state !== "failed").flatMap((r) => r.claims)), l = this.letters.filter((x) => x.kind === "claim" && x.to === me && x.from === place && (x.state === "approved" || x.state === "part_approved") && !busy.has(x.id)); if (!l.length) throw new Error("nothing"); const r = { ref: `PAY-${this.runs.length + 1}`, claims: l.map((x) => x.id), cents: l.reduce((a, x) => a + Number(x.history.filter((h) => typeof h.d["pays"] === "number").at(-1)!.d["pays"]), 0) }; this.runs.push({ ...r, place, by, released: null, state: "prepared" }); return r; },
      payRelease: async (by, ref) => { this.net(on); const r = this.runs.find((x) => x.ref === ref); if (!r || r.state !== "prepared") throw new Error("unknown"); if (r.by === by) throw new Error("another_person"); r.released = by; r.state = "released"; },
      payRuns: async () => { this.net(on); return structuredClone(this.runs); },
    };
  }
  /** The sample desk of a demo, written as the letters that would have led to it. */
  fromCover(D: LiveCoverDesk, me: string): void {
    for (const c of D.claimsOf(me)) {
      const days = D.L.days(c.id), a = D.appeals.get(c.id), steps: [string, number, string | null, Record<string, unknown>][] = days.map((h, i) => [h.state, h.day, h.state === "sent" || h.state === "paid" ? null : h.by, i === days.length - 1 || h.state === "approved" ? { ...(c.pays ? { pays: c.pays } : {}), ...(c.why ? { why: c.why } : {}) } : {}]);
      if (a?.open) steps.push(["appealed", a.day, null, { why: a.why }]); this.put("claim", c.id, c.place, me, { id: c.id, member: c.member, code: c.code, day: c.day, cents: c.cents }, steps);
    }
    for (const q of D.approvals.values()) this.put("approval", q.id, q.place, me, { id: q.id, member: q.member, code: q.code, cents: q.cents, emergency: q.emergency }, [["asked", q.day, null, {}], ...(q.answer ? [[q.answer.ok ? "yes" : "no", q.answer.day, q.answer.by, q.answer.why ? { why: q.answer.why } : {}] as [string, number, string, Record<string, unknown>]] : [])]);
    for (const r of D.runs.values()) this.runs.push({ ref: r.id, place: r.place, claims: [...r.claims], cents: r.cents, by: r.by, released: r.released, state: r.state });
  }
  fromSupply(D: LiveSupplyDesk, counts: ReadonlyMap<string, Record<string, unknown>>): void {
    for (const o of D.L.orders.values()) {
      const w = D.work.get(o.id); if (!w) continue; const why = w.why ? { why: w.why } : {}, steps: [string, number, string | null, Record<string, unknown>][] = [["ordered", w.day, null, {}]];
      if (o.state === "refused") steps.push(["refused", w.day, w.by, why]); else if (o.state !== "ordered") steps.push(["accepted", w.day, w.by, { lines: w.agreed, promised: w.promised, ...why }]);
      if (o.sent.length) steps.push(["sent", w.sent_day ?? w.day, w.packed_by, { parcel: w.parcel, batches: o.sent }]);
      if (w.arrived_day !== null) steps.push([D.problemsOf(o.id).length ? "short" : "delivered", w.arrived_day, null, { counts: counts.get(o.id) ?? {} }]);
      this.put("supply", o.id, o.place, D.supplier, { id: o.id, lines: o.lines }, steps);
    }
    for (const n of D.notices) this.put("recall", n.batch, D.supplier, n.place, { id: n.batch, batch: n.batch, item: n.item, why: n.why }, [["called", n.day, null, {}], ...(n.answered === null ? [] : [["kept", n.answered, null, { qty: n.kept }] as [string, number, null, Record<string, unknown>]])]);
  }
}

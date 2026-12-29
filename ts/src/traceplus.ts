/** More of what LynkTrace's office does with a shipment (build section 7B; catalog/shipping.v1.json plus): telling people outside who said
 *  yes, its papers, its emissions, what waiting costs, and figures by carrier, road and month. On ts/src/tracelive.ts. Whole numbers only. */
import { dwkType } from "./dispatchweek.js";
import { SHIPPING } from "./shipping.generated.js";
import type { LiveTrace, TrLeg, TrRes, TrShipment } from "./tracelive.js";

const TXP = SHIPPING.plus, txNo = (why: string): TrRes => ({ ok: false, why }), txInt = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
const txShare = (a: number, b: number, c: number): number => Number((2n * BigInt(a) * BigInt(b) + BigInt(c)) / (2n * BigInt(c)));
export type TxAbout = keyof typeof TXP.message_kinds;
export type TxPaperKind = (typeof TXP.paper_kinds)[number];
/** `contact`: a reference into the vault, never the contact itself. */
export interface TxPerson { id: string; shipment: string; name: string; contact: string; about: TxAbout[]; yes: number | null; by: string }
export interface TxNews { person: string; shipment: string; about: TxAbout; kind: string; ref: string; t: number }
export interface TxPaper { id: string; shipment: string; kind: TxPaperKind; name: string; type: string; bytes: number; sha: string; by: string; t: number }
/** `mg`: grams of CO2 equivalent for one tonne carried one kilometre, times 1,000, as the business's source gives it. */
export interface TxFactor { mode: TrLeg["mode"]; mg: number; source: string; by: string }
export interface TxRate { carrier: string; free_s: number; steps: { after_s: number; day: number }[]; currency: string; by: string }
export interface TxWait { shipment: string; leg: number; carrier: string; came: number; until: number; over_days: number; cost: number; currency: string; state: "free" | "soon" | "costs"; ended: boolean }
export interface TxGroup { key: string; n: number; on_time_bp: number | null; late_s: number | null }

export class LiveTracePlus {
  people: TxPerson[] = []; news: TxNews[] = []; papers: TxPaper[] = []; factors: TxFactor[] = []; rates: TxRate[] = []; km: Record<string, number> = {}; collected: Record<string, number> = {}; private n = 0;
  constructor(readonly L: LiveTrace) {}
  private may(who: string, what: "manage" | "scan" | "read_costs"): boolean { const r = this.L.people.find((p) => p.id === who)?.role ?? ""; return (SHIPPING.roles[what] as readonly string[]).includes(r); }

  // ---- telling people outside ----
  invite(by: string, shipment: string, x: { name: string; contact: string; about: readonly TxAbout[] }): TrRes { if (!this.may(by, "manage")) return txNo("not_allowed"); if (!this.L.get(shipment)) return txNo("no_shipment"); if (!x.name.trim()) return txNo("name_missing"); if (!x.contact.trim() || /\S+@\S+\.\S+|\d{7}/.test(x.contact)) return txNo("contact"); const about = [...new Set(x.about)]; if (!about.length) return txNo("about"); if (this.people.filter((p) => p.shipment === shipment).length >= TXP.people_most) return txNo("too_many"); const id = `o${++this.n}`; this.people.push({ id, shipment, name: x.name.trim(), contact: x.contact.trim(), about, yes: null, by }); return { ok: true, id }; }
  /** The person's own answer, from the message that asked them; an empty choice is a no and nothing more is sent. */
  answer(id: string, about: readonly TxAbout[]): TrRes { const p = this.people.find((x) => x.id === id); if (!p) return txNo("no_person"); p.about = [...new Set(about)]; p.yes = p.about.length ? this.L.now() : null; return { ok: true }; }
  drop(by: string, id: string): TrRes { if (!this.may(by, "manage")) return txNo("not_allowed"); const n = this.people.length; this.people = this.people.filter((p) => p.id !== id); return n === this.people.length ? txNo("no_person") : { ok: true }; }
  /** What must be told now: each thing once to each person, and only what happened after their yes. */
  tell(): TxNews[] {
    const now = this.L.now(), out: TxNews[] = []; for (const p of this.people) { const s = this.L.get(p.shipment); if (p.yes === null || !s) continue; const things: { about: TxAbout; ref: string; t: number }[] = s.issues.map((i) => ({ about: "problem" as const, ref: i.id, t: i.t })); const a = this.L.arrival(s.id), done = this.L.pieces(s.id).every((x) => x.delivered); if (done) things.push({ about: "delivered", ref: "done", t: s.hands.at(-1)?.t ?? now }); else if (s.promised !== null && a && a.arrive > s.promised) things.push({ about: "late", ref: String(s.promised), t: now });
      for (const x of things) if (p.about.includes(x.about) && x.t >= p.yes && !this.news.some((n) => n.person === p.id && n.about === x.about && n.ref === x.ref)) out.push({ person: p.id, shipment: s.id, about: x.about, kind: TXP.message_kinds[x.about], ref: x.ref, t: now }); }
    this.news.push(...out); return out;
  }

  // ---- papers ----
  file(by: string, shipment: string, x: { kind: TxPaperKind; name: string; data: Uint8Array; sha: string }): TrRes { if (!this.may(by, "scan") && !this.may(by, "manage")) return txNo("not_allowed"); if (!this.L.get(shipment)) return txNo("no_shipment"); if (!(TXP.paper_kinds as readonly string[]).includes(x.kind)) return txNo("kind"); const type = dwkType(x.data); if (!type) return txNo("type"); if (x.data.length > 10_000_000) return txNo("too_big"); const mine = this.papers.filter((p) => p.shipment === shipment); if (mine.some((p) => p.sha === x.sha)) return txNo("already_there"); if (mine.length >= TXP.papers_most) return txNo("too_many"); const id = `f${++this.n}`; this.papers.push({ id, shipment, kind: x.kind, name: x.name.trim(), type, bytes: x.data.length, sha: x.sha, by, t: this.L.now() }); return { ok: true, id }; }

  // ---- emissions ----
  setFactor(by: string, mode: TrLeg["mode"], grams_x1000: number, source: string): TrRes { if (!this.may(by, "manage")) return txNo("not_allowed"); if (!txInt(grams_x1000) || !grams_x1000 || grams_x1000 > TXP.factor_max_mg) return txNo("amount"); if (!source.trim()) return txNo("source"); this.factors = [...this.factors.filter((f) => f.mode !== mode), { mode, mg: grams_x1000, source: source.trim(), by }]; return { ok: true }; }
  setKm(by: string, shipment: string, leg: number, km: number): TrRes { if (!this.may(by, "manage")) return txNo("not_allowed"); if (!this.L.get(shipment)?.legs[leg]) return txNo("no_leg"); if (!txInt(km) || !km || km > TXP.legs_km_max) return txNo("amount"); this.km[`${shipment}|${leg}`] = km; return { ok: true }; }
  /** Weight times distance times the figure of each leg. A leg without its distance or its figure is named, and the whole is then not final. */
  emissions(shipment: string): { grams: number; legs: { leg: number; mode: TrLeg["mode"]; km: number | null; grams: number | null; source: string }[]; whole: boolean; weight_g: number } | null {
    const s = this.L.get(shipment); if (!s) return null; const weight_g = s.weights.reduce((a, b) => a + b, 0); const legs = s.legs.map((l, i) => { const km = this.km[`${shipment}|${i}`] ?? null, f = this.factors.find((x) => x.mode === l.mode); return { leg: i, mode: l.mode, km, grams: km === null || !f ? null : txShare(weight_g * km, f.mg, 1_000_000_000), source: f?.source ?? "" }; }); return { grams: legs.reduce((a, l) => a + (l.grams ?? 0), 0), legs, whole: legs.every((l) => l.grams !== null), weight_g };
  }

  // ---- what waiting costs ----
  setRate(by: string, r: Omit<TxRate, "by">): TrRes { if (!this.may(by, "manage")) return txNo("not_allowed"); if (!r.carrier.trim()) return txNo("name_missing"); if (!/^[A-Z]{3}$/.test(r.currency)) return txNo("currency"); if (!txInt(r.free_s) || !r.steps.length || r.steps.some((x, i) => !txInt(x.after_s) || !txInt(x.day) || (i === 0 ? x.after_s !== 0 : x.after_s <= r.steps[i - 1]!.after_s))) return txNo("amount"); if (this.rates.length >= TXP.rates_most) return txNo("too_many"); const c = r.carrier.trim(); this.rates = [...this.rates.filter((x) => x.carrier !== c), { ...r, carrier: c, by }]; return { ok: true }; }
  /** Taken away from where a leg ended: the wait stops there. */
  collect(by: string, shipment: string, leg: number, t = this.L.now()): TrRes { const l = this.L.get(shipment)?.legs[leg]; if (!this.may(by, "scan") && !this.may(by, "manage")) return txNo("not_allowed"); if (!l || l.came === null) return txNo("state"); if (t < l.came || t > this.L.now()) return txNo("time"); if (this.collected[`${shipment}|${leg}`] !== undefined) return txNo("state"); this.collected[`${shipment}|${leg}`] = t; return { ok: true }; }
  /** Every leg that came and has a carrier with waiting prices. A day that began counts whole, as carriers count it. */
  waits(): TxWait[] {
    const now = this.L.now(), out: TxWait[] = []; for (const s of this.L.shipments) s.legs.forEach((l, i) => { const r = this.rates.find((x) => x.carrier === l.carrier); if (!r || l.came === null) return; const next = s.legs[i + 1]?.left ?? null, end = this.collected[`${s.id}|${i}`] ?? next, at = end ?? now, until = l.came + r.free_s, over = Math.max(0, at - until), days = Math.ceil(over / 86_400); let cost = 0; for (let d = 0; d < days; d++) cost += [...r.steps].reverse().find((x) => d * 86_400 >= x.after_s)!.day; out.push({ shipment: s.id, leg: i, carrier: l.carrier, came: l.came, until, over_days: days, cost, currency: r.currency, state: over > 0 ? "costs" : end === null && until - now <= TXP.wait_soon_s ? "soon" : "free", ended: end !== null }); });
    const w = { costs: 0, soon: 1, free: 2 }; return out.sort((a, b) => Number(a.ended) - Number(b.ended) || w[a.state] - w[b.state] || a.until - b.until);
  }

  // ---- figures ----
  /** Legs that came, on time when not later than planned. A group below five shows only its size. */
  figures(who: string, by: "carrier" | "road" | "month"): TxGroup[] | null {
    if (!this.may(who, "read_costs")) return null; const m = new Map<string, { n: number; ok: number; late: number }>(); for (const s of this.L.shipments) for (const l of s.legs) if (l.came !== null) { const k = by === "carrier" ? l.carrier : by === "road" ? `${l.from} → ${l.to}` : new Date(l.came * 1000).toISOString().slice(0, 7), g = m.get(k) ?? { n: 0, ok: 0, late: 0 }; g.n++; if (l.came <= l.arrive) g.ok++; else g.late += l.came - l.arrive; m.set(k, g); }
    return [...m].map(([key, g]): TxGroup => (g.n < TXP.min_group ? { key, n: g.n, on_time_bp: null, late_s: null } : { key, n: g.n, on_time_bp: Math.floor((g.ok * 10_000) / g.n), late_s: g.n === g.ok ? 0 : Math.round(g.late / (g.n - g.ok)) })).sort((a, b) => (by === "month" ? (a.key < b.key ? 1 : -1) : b.n - a.n || (a.key < b.key ? -1 : 1)));
  }
  /** What a shipment's page needs at a glance. */
  of(s: TrShipment): { people: TxPerson[]; papers: TxPaper[] } { return { people: this.people.filter((p) => p.shipment === s.id), papers: this.papers.filter((p) => p.shipment === s.id) }; }
}

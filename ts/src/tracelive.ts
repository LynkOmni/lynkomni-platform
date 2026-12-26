/** LynkTrace's working engine (section 7B; LOCATION UPDATE, master blueprint section 91; rules in catalog/shipping.v1.json, read
 *  through ts/src/shipping.generated.ts). Shipments of one or many pieces over any number of legs and carriers: scans in any order,
 *  sealed hand-overs, problems with their next step, cold goods, arrival times with their reasons, splitting, returns and carriers
 *  compared. It works alone; the steps a customer sees stay with the one tracking engine, which reads this one only through
 *  receiverView. Whole numbers only: grams, seconds, tenths of a degree, minor units. Times are UTC seconds. */
import { SHIPPING } from "./shipping.generated.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";

const TRC = SHIPPING;
export type TrMode = (typeof TRC.modes)[number];
export type TrStep = (typeof TRC.steps)[number];
export type TrHolder = (typeof TRC.holders)[number];
export type TrMethod = (typeof TRC.methods)[number];
export type TrProblem = keyof typeof TRC.exceptions;
export type TrNext = "new_address" | "new_time" | "pickup_point" | "return_to_sender" | "documents" | "wait" | "retry_payment";
export interface TrRes { ok: boolean; why?: string; id?: string }
export interface TrLeg { mode: TrMode; carrier: string; from: string; to: string; leave: number; arrive: number; left: number | null; came: number | null; cost: number; currency: string }
export interface TrScan { id: string; piece: number; step: TrStep; place: string | null; t: number; by: string }
export interface TrHand { id: string; pieces: number[]; from: TrHolder; to: TrHolder; method: TrMethod; t: number; by: string; gap: boolean; before: string; seal: string }
export interface TrIssue { id: string; problem: TrProblem; t: number; by: string; next: TrNext | null; ended: number | null }
export interface TrCold { min: number; max: number; allow_s: number }
export interface TrShipment { id: string; ref: string; made: number; weights: number[]; legs: TrLeg[]; scans: TrScan[]; hands: TrHand[]; issues: TrIssue[]; cold: TrCold | null; readings: { t: number; d: number }[]; of: { shipment: string; pieces: number[]; why: "split" | "return" } | null; promised: number | null }
export interface TrArrival { arrive: number; early: number; late: number; from: "history" | "plan" | "arrived"; reasons: ("left_late" | "left_early" | "running_late" | "usual_slower" | "usual_faster" | "problem_open")[] }
export interface TrColdReport { verdict: (typeof TRC.cold.verdicts)[number]; lowest: number | null; highest: number | null; outside_s: number; gaps: { from: number; to: number }[]; readings: number }

const trWhole = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
const tceNo = (why: string): TrRes => ({ ok: false, why });
const TRC_START = "0".repeat(64);
const trSeal = (h: Omit<TrHand, "seal" | "id">, shipment: string): string =>
  shaHex(sha256(shaUtf8(JSON.stringify([shipment, h.before, h.pieces, h.from, h.to, h.method, h.t, h.by, h.gap]))));
/** The value at a share of a sorted list, by the nearest rank. */
const trRank = (sorted: readonly number[], bp: number): number => sorted[Math.max(0, Math.ceil((sorted.length * bp) / 10_000) - 1)]!;

export class LiveTrace {
  shipments: TrShipment[] = [];
  /** More checks before pieces change hands or a part of the trip starts (ts/src/tracecare.ts): the reason it may not, or null. */
  guards: ((x: { what: "hand"; s: TrShipment; pieces: readonly number[]; to: TrHolder } | { what: "leave"; s: TrShipment; leg: number }) => string | null)[] = [];
  private stop(x: Parameters<LiveTrace["guards"][number]>[0]): string | null { for (const g of this.guards) { const w = g(x); if (w) return w; } return null; }
  private n = 0;
  constructor(public people: readonly { id: string; role: string }[], public now: () => number) {}

  private may(who: string, what: keyof typeof TRC.roles): boolean { const r = this.people.find((p) => p.id === who)?.role; return !!r && (TRC.roles[what] as readonly string[]).includes(r); }
  /** A carrier works only on the legs it carries; everybody else on every shipment of the business. */
  private mayScan(who: string, s: TrShipment, n?: number): boolean {
    if (!this.may(who, "scan")) return false;
    if (this.people.find((p) => p.id === who)?.role !== "carrier") return true;
    return n === undefined ? s.legs.some((l) => l.carrier === who) : s.legs[n]?.carrier === who;
  }
  get(id: string): TrShipment | undefined { return this.shipments.find((s) => s.id === id); }

  // ---- sending
  send(x: { ref: string; weights: readonly number[]; legs: readonly Omit<TrLeg, "left" | "came">[]; by: string; cold?: TrCold; promised?: number }): TrRes {
    if (!this.may(x.by, "manage")) return tceNo("not_allowed");
    if (!x.ref.trim()) return tceNo("ref_missing");
    if (this.shipments.some((s) => s.ref === x.ref.trim())) return tceNo("already_there");
    return this.make(x.ref.trim(), x.weights, x.legs, x.cold ?? null, x.promised ?? null, null);
  }

  private make(ref: string, weights: readonly number[], legs: readonly Omit<TrLeg, "left" | "came">[], cold: TrCold | null, promised: number | null, of: TrShipment["of"]): TrRes {
    if (!weights.length || !weights.every((w) => trWhole(w) && w > 0)) return tceNo("pieces");
    if (!legs.length) return tceNo("legs_missing");
    for (const [i, l] of legs.entries()) {
      if (!trWhole(l.leave) || !trWhole(l.arrive) || !trWhole(l.cost)) return tceNo("not_whole");
      if (l.arrive <= l.leave || (i > 0 && l.leave < legs[i - 1]!.arrive)) return tceNo("times");
      if (i > 0 && l.from !== legs[i - 1]!.to) return tceNo("legs_apart");
    }
    if (cold && (![cold.min, cold.max].every(Number.isSafeInteger) || !trWhole(cold.allow_s) || cold.max < cold.min)) return tceNo("limits");
    const id = `sh${++this.n}`;
    this.shipments.push({ id, ref, made: this.now(), weights: [...weights], legs: legs.map((l) => ({ ...l, left: null, came: null })), scans: [], hands: [], issues: [], cold: cold ? { ...cold } : null, readings: [], of, promised });
    return { ok: true, id };
  }

  // ---- on the way
  /** One scan of one piece, online or made earlier without a network. The same scan twice changes nothing. */
  scan(shipment: string, x: Omit<TrScan, "place"> & { place?: string | null }): TrRes {
    const s = this.get(shipment);
    if (!s) return tceNo("no_shipment");
    if (!this.mayScan(x.by, s)) return tceNo("not_allowed");
    if (!Number.isSafeInteger(x.piece) || x.piece < 1 || x.piece > s.weights.length) return tceNo("no_piece");
    if (!trWhole(x.t) || x.t > this.now()) return tceNo("time");
    if (!(TRC.steps as readonly string[]).includes(x.step)) return tceNo("step");
    if (s.scans.some((y) => y.id === x.id)) return { ok: true, id: x.id };
    s.scans.push({ id: x.id, piece: x.piece, step: x.step, place: x.place ?? null, t: x.t, by: x.by });
    s.scans.sort((a, b) => a.t - b.t || (a.id < b.id ? -1 : 1));
    return { ok: true, id: x.id };
  }

  /** Where each piece got to, by its latest scan, and the pieces nobody has scanned at a step the others reached. */
  pieces(shipment: string): { piece: number; step: TrStep | null; place: string | null; t: number | null; missing: boolean; delivered: boolean }[] {
    const s = this.get(shipment);
    if (!s) return [];
    const rows = s.weights.map((_, i) => {
      const last = s.scans.filter((x) => x.piece === i + 1).at(-1);
      return { piece: i + 1, step: last?.step ?? null, place: last?.place ?? null, t: last?.t ?? null, missing: false, delivered: this.holder(s, i + 1) === "receiver" };
    });
    const hub = s.scans.filter((x) => x.place).at(-1);
    if (hub) for (const r of rows) r.missing = !r.delivered && !s.scans.some((x) => x.piece === r.piece && x.place === hub.place);
    return rows;
  }

  leg(shipment: string, n: number, what: "left" | "came", t: number, by: string): TrRes {
    const s = this.get(shipment), l = s?.legs[n];
    if (!s || !l) return tceNo("no_leg");
    if (!this.mayScan(by, s, n)) return tceNo("not_allowed");
    if (!trWhole(t) || t > this.now()) return tceNo("time");
    if (what === "left" && n > 0 && s.legs[n - 1]!.came === null) return tceNo("leg_before");
    if (what === "came" && (l.left === null || t < l.left)) return tceNo("not_left");
    if (what === "left" && n > 0 && t < s.legs[n - 1]!.came!) return tceNo("time");
    if (l[what] !== null) return l[what] === t ? { ok: true } : tceNo("already_said");
    const no = what === "left" ? this.stop({ what: "leave", s, leg: n }) : null; if (no) return tceNo(no);
    l[what] = t;
    return { ok: true };
  }

  // ---- hand-overs
  /** Who has a piece now, by its last hand-over. */
  holder(s: TrShipment, piece: number): TrHolder { return s.hands.filter((h) => h.pieces.includes(piece)).at(-1)?.to ?? "sender"; }

  /** A hand-over, sealed onto the one before. Handing over what somebody else last had is kept and marked as a gap. */
  handOver(shipment: string, x: { pieces: readonly number[]; from: TrHolder; to: TrHolder; method: TrMethod; proof_ok: boolean; t: number; by: string }): TrRes & { gap?: boolean } {
    const s = this.get(shipment);
    if (!s) return tceNo("no_shipment");
    if (!this.mayScan(x.by, s)) return tceNo("not_allowed");
    const pieces = [...new Set(x.pieces)].sort((a, b) => a - b);
    if (!pieces.length || pieces.some((p) => !Number.isSafeInteger(p) || p < 1 || p > s.weights.length)) return tceNo("no_piece");
    if (x.from === "receiver" || x.to === "sender" || x.from === x.to && x.from !== "carrier") return tceNo("holders");
    if (!trWhole(x.t) || x.t > this.now() || x.t < (s.hands.at(-1)?.t ?? 0)) return tceNo("time");
    if (pieces.some((p) => this.holder(s, p) === "receiver")) return tceNo("delivered");
    if (x.to === "receiver" && !x.proof_ok) return tceNo("proof_missing");
    const no = this.stop({ what: "hand", s, pieces, to: x.to }); if (no) return tceNo(no);
    const gap = pieces.some((p) => this.holder(s, p) !== x.from);
    const h = { pieces, from: x.from, to: x.to, method: x.method, t: x.t, by: x.by, gap, before: s.hands.at(-1)?.seal ?? TRC_START };
    const id = `h${++this.n}`;
    s.hands.push({ ...h, id, seal: trSeal(h, s.id) });
    if (x.to === "receiver") for (const i of s.issues) if (i.ended === null) i.ended = x.t;
    return { ok: true, id, gap };
  }

  /** Whether the chain of hand-overs is whole: the first one that was changed, taken out or put in, and the gaps in custody. */
  chain(shipment: string): { whole: boolean; broken_at: number | null; gaps: number[] } {
    const s = this.get(shipment);
    let before = TRC_START, broken: number | null = null;
    const gaps: number[] = [];
    s?.hands.forEach((h, i) => {
      if (broken === null && (h.before !== before || trSeal(h, s.id) !== h.seal)) broken = i;
      before = h.seal;
      if (h.gap) gaps.push(i);
    });
    return { whole: !!s && broken === null, broken_at: broken, gaps };
  }

  // ---- problems
  problem(shipment: string, problem: TrProblem, by: string, t: number = this.now()): TrRes & { offer?: readonly TrNext[] } {
    const s = this.get(shipment);
    if (!s) return tceNo("no_shipment");
    if (!this.mayScan(by, s)) return tceNo("not_allowed");
    if (!(problem in TRC.exceptions)) return tceNo("problem");
    if (s.issues.some((i) => i.problem === problem && i.ended === null)) return tceNo("already_open");
    const id = `p${++this.n}`;
    s.issues.push({ id, problem, t, by, next: null, ended: null });
    return { ok: true, id, offer: TRC.exceptions[problem] };
  }
  /** The next step chosen by the receiver or the business: only one that fits the problem. */
  choose(shipment: string, issue: string, next: TrNext): TrRes {
    const i = this.get(shipment)?.issues.find((x) => x.id === issue);
    if (!i || i.ended !== null) return tceNo("no_problem");
    if (!(TRC.exceptions[i.problem] as readonly TrNext[]).includes(next)) return tceNo("not_offered");
    i.next = next;
    return { ok: true };
  }
  solved(shipment: string, issue: string, by: string): TrRes {
    const i = this.get(shipment)?.issues.find((x) => x.id === issue);
    if (!i || i.ended !== null) return tceNo("no_problem");
    if (!this.may(by, "manage")) return tceNo("not_allowed");
    i.ended = this.now();
    return { ok: true };
  }

  // ---- cold goods
  read(shipment: string, rows: readonly { t: number; d: number }[]): TrRes & { kept?: number } {
    const s = this.get(shipment);
    if (!s?.cold) return tceNo("not_cold");
    let kept = 0;
    for (const r of rows) {
      if (!trWhole(r.t) || r.t > this.now() || !Number.isSafeInteger(r.d) || s.readings.some((x) => x.t === r.t)) continue;
      s.readings.push({ t: r.t, d: r.d }); kept++;
    }
    s.readings.sort((a, b) => a.t - b.t);
    return { ok: true, kept };
  }

  /** The record for an inspector, from the first leg's start to the end: how cold, how long outside, and what is missing. */
  coldReport(shipment: string): TrColdReport | null {
    const s = this.get(shipment), c = s?.cold;
    if (!s || !c) return null;
    const from = s.legs[0]!.left, to = s.legs.at(-1)!.came ?? this.now();
    const r = from === null ? [] : s.readings.filter((x) => x.t >= from && x.t <= to), gaps: { from: number; to: number }[] = [];
    const out = (d: number): boolean => d < c.min || d > c.max;
    let outside_s = 0;
    if (from !== null) {
      const marks = [from, ...r.map((x) => x.t), to];
      marks.forEach((t, i) => { if (i > 0 && t - marks[i - 1]! > TRC.cold.gap_s) gaps.push({ from: marks[i - 1]!, to: t }); });
      for (let i = 1; i < r.length; i++) if (out(r[i]!.d) || out(r[i - 1]!.d)) outside_s += r[i]!.t - r[i - 1]!.t;
    }
    const d = r.map((x) => x.d);
    const verdict = outside_s > c.allow_s ? "out_of_limits" : gaps.length || !r.length || d.some(out) && outside_s === 0 ? "please_check" : "kept";
    return { verdict, lowest: d.length ? Math.min(...d) : null, highest: d.length ? Math.max(...d) : null, outside_s, gaps, readings: r.length };
  }

  // ---- arrival
  /** Seconds the same way really took, in this business's finished trips, shortest first. */
  usual(l: Pick<TrLeg, "mode" | "carrier" | "from" | "to">, but = ""): number[] {
    return this.shipments.filter((s) => s.id !== but).flatMap((s) => s.legs).filter((x) => x.left !== null && x.came !== null && x.mode === l.mode && x.carrier === l.carrier && x.from === l.from && x.to === l.to)
      .map((x) => x.came! - x.left!).sort((a, b) => a - b);
  }

  /** When it should arrive, as an estimate with its range, where it came from and why it moved. */
  arrival(shipment: string): TrArrival | null {
    const s = this.get(shipment), A = TRC.arrival;
    if (!s) return null;
    const last = s.legs.at(-1)!;
    if (last.came !== null) return { arrive: last.came, early: last.came, late: last.came, from: "arrived", reasons: [] };
    const reasons = new Set<TrArrival["reasons"][number]>(), now = this.now();
    let mid = 0, low = 0, high = 0, learned = true;
    for (const l of s.legs) {
      if (l.came !== null) { mid = low = high = l.came; continue; }
      const plan = l.arrive - l.leave, past = this.usual(l, s.id), known = past.length >= A.min_history;
      const [m, a, b] = known ? [trRank(past, 5_000), trRank(past, A.low_bp), trRank(past, A.high_bp)] : [plan, plan, plan];
      learned &&= known;
      if (known && m > plan) reasons.add("usual_slower"); else if (known && m < plan) reasons.add("usual_faster");
      if (l.left !== null) { if (l.left > l.leave) reasons.add("left_late"); else if (l.left < l.leave) reasons.add("left_early"); }
      else if (Math.max(mid, now) > l.leave) reasons.add("left_late");
      const go = (t: number): number => l.left ?? Math.max(t, l.leave, now);                        // a leg still to start waits for its own time
      mid = go(mid) + m; low = go(low) + a; high = go(high) + b;
      if (mid < now) { mid = now; reasons.add("running_late"); }
      low = Math.max(low, now); high = Math.max(high, mid);
    }
    if (s.issues.some((i) => i.ended === null)) reasons.add("problem_open");
    return { arrive: mid, early: Math.min(low, mid), late: high, from: learned ? "history" : "plan", reasons: [...reasons].sort() };
  }

  // ---- splitting and coming back
  /** Some pieces go another way from here. They leave this shipment's count and keep their link to it. */
  split(shipment: string, pieces: readonly number[], ref: string, legs: readonly Omit<TrLeg, "left" | "came">[], by: string): TrRes {
    const s = this.get(shipment), list = [...new Set(pieces)];
    if (!s) return tceNo("no_shipment");
    if (!this.may(by, "manage")) return tceNo("not_allowed");
    if (!list.length || list.some((p) => !s.weights[p - 1])) return tceNo("no_piece");
    if (list.some((p) => this.holder(s, p) === "receiver" || this.gone(s, p))) return tceNo("piece_gone");
    if (s.weights.filter((_, i) => !this.gone(s, i + 1)).length <= list.length) return tceNo("nothing_left");
    if (this.shipments.some((x) => x.ref === ref.trim()) || !ref.trim()) return tceNo("ref");
    return this.make(ref.trim(), list.map((p) => s.weights[p - 1]!), legs, s.cold, s.promised, { shipment: s.id, pieces: list, why: "split" });
  }
  private gone(s: TrShipment, piece: number): boolean { return this.shipments.some((x) => x.of?.shipment === s.id && x.of.why === "split" && x.of.pieces.includes(piece)); }

  /** Pieces come back: only what was delivered, and each only once. */
  comeBack(shipment: string, pieces: readonly number[], ref: string, legs: readonly Omit<TrLeg, "left" | "came">[], by: string): TrRes {
    const s = this.get(shipment), list = [...new Set(pieces)];
    if (!s) return tceNo("no_shipment");
    if (!this.may(by, "manage")) return tceNo("not_allowed");
    if (!list.length || list.some((p) => !s.weights[p - 1] || this.holder(s, p) !== "receiver")) return tceNo("not_delivered");
    if (this.shipments.some((x) => x.of?.shipment === s.id && x.of.why === "return" && x.of.pieces.some((p) => list.includes(p)))) return tceNo("already_back");
    if (this.shipments.some((x) => x.ref === ref.trim()) || !ref.trim()) return tceNo("ref");
    return this.make(ref.trim(), list.map((p) => s.weights[p - 1]!), legs, null, null, { shipment: s.id, pieces: list, why: "return" });
  }

  // ---- carriers
  /** Carriers side by side on their finished legs: how often on time and how much a kilogram cost, each currency apart. */
  carriers(by: string): { carrier: string; legs: number; on_time: number; on_time_bp: number; per_kg: { currency: string; amount: number }[] }[] | null {
    if (!this.may(by, "read_costs")) return null;
    const m = new Map<string, { legs: number; on_time: number; cost: Map<string, [cost: number, grams: number]> }>();
    for (const s of this.shipments) for (const l of s.legs) {
      if (l.came === null) continue;
      const r = m.get(l.carrier) ?? { legs: 0, on_time: 0, cost: new Map<string, [number, number]>() }, c = r.cost.get(l.currency) ?? [0, 0];
      r.legs++; if (l.came <= l.arrive) r.on_time++;
      r.cost.set(l.currency, [c[0] + l.cost, c[1] + s.weights.reduce((a, b) => a + b, 0)]);
      m.set(l.carrier, r);
    }
    return [...m].filter(([, r]) => r.legs >= TRC.carriers.min_shipments).map(([carrier, r]) => ({
      carrier, legs: r.legs, on_time: r.on_time, on_time_bp: Math.round((r.on_time * 10_000) / r.legs),
      per_kg: [...r.cost].map(([currency, [cost, grams]]) => ({ currency, amount: Math.round((cost * 1000) / grams) })).sort((a, b) => (a.currency < b.currency ? -1 : 1)),
    })).sort((a, b) => b.on_time_bp - a.on_time_bp || (a.carrier < b.carrier ? -1 : 1));
  }

  /** All that the receiver may see: how many pieces, the furthest step all of them reached, the times and an open problem's choices. */
  receiverView(shipment: string): { pieces: number; delivered: number; step: TrStep | "waiting" | "delivered"; arrival: Pick<TrArrival, "arrive" | "early" | "late">; choices: readonly TrNext[] } | null {
    const s = this.get(shipment);
    if (!s) return null;
    const rows = this.pieces(shipment).filter((p) => !this.gone(s, p.piece)), waiting = rows.filter((p) => !p.delivered), a = this.arrival(shipment)!;
    const order = (x: TrStep | null): number => (x === null ? -1 : (TRC.steps as readonly string[]).indexOf(x));
    const least = waiting.reduce<TrStep | null>((m, p, i) => (i === 0 || order(p.step) < order(m) ? p.step : m), null);
    const open = s.issues.find((i) => i.ended === null && i.next === null);
    return Object.freeze({ pieces: rows.length, delivered: rows.length - waiting.length, step: waiting.length ? least ?? "waiting" : "delivered", arrival: { arrive: a.arrive, early: a.early, late: a.late }, choices: open ? TRC.exceptions[open.problem] : [] });
  }
}

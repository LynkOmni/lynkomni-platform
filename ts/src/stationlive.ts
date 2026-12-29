/** LynkStation's working engine (STATION UPDATE, master blueprint section 88; rules in catalog/station.v1.json through
 *  ts/src/station.generated.ts; prices and measures in ts/src/station.ts): pumps, prices, fills, payments, the emergency stop, power cuts
 *  and the station keeper. Everything that happens is one entry with its own key in the station's record, and the state is only ever what
 *  the record says: another device that takes over reads the same record and stands where the first one stood, and an entry that comes
 *  twice counts once. The pump's legal meter is only read. Works alone and without the internet. Times are UTC seconds. */
import { STATION_RULES } from "./station.generated.js";
import { fuAmount, fuCash, fuDiscounted, fuMeter, fuStopAt, fuWhole } from "./station.js";
import type { FuGrade, FuUnit } from "./station.js";

type FuRole = (typeof STATION_RULES.roles.all)[number];
export type FuPumpState = (typeof STATION_RULES.pumps.states)[number];
export type FuMode = (typeof STATION_RULES.pumps.modes)[number];
export type FuFlag = (typeof STATION_RULES.flags)[number];
export type FuWay = (typeof STATION_RULES.pay.offline)[number] | (typeof STATION_RULES.pay.confirmed_by_provider)[number];
export interface FuPerson { id: string; role: FuRole }
export interface FuNozzle { id: string; grade: FuGrade; tank: string; meter: number }
export interface FuPump { id: string; mode: FuMode; nozzles: readonly FuNozzle[] }
export interface FuSetup { id: string; unit: FuUnit; currency: string; cash_step: number; digits: number; offset: number; regulated: boolean; no_discount: boolean; pumps: readonly FuPump[]; prices: Partial<Record<FuGrade, number>>; people: readonly FuPerson[] }
export interface FuEntry { key: string; dev: string; n: number; t: number; by: string; kind: string; d: Record<string, unknown> }
export interface FuPaid { id: string; way: FuWay; amount: number; state: "waiting" | "paid" | "failed" }
export interface FuFill { id: string; pump: string; nozzle: string; grade: FuGrade; qty: number; price: number; amount: number; from: number; to: number; t: number; by: string; kind: "sale" | "test" | "drive_off"; prepaid: number; back: { amount: number; way: FuWay; state: "due" | "done" } | null; pays: FuPaid[]; flags: FuFlag[] }
export interface FuPrice { id: string; grade: FuGrade; price: number; at: number; by: string; ref: string; second: string | null; state: "waiting" | "planned" | "live" | "replaced"; live_t: number | null }
export interface FuNow { state: FuPumpState; price: Partial<Record<FuGrade, number>>; nozzle: string | null; stop: number | null; off: number; from: number; qty: number; held: number; /** Only this grade may start: a fleet card, a limit or another company's card is for one fuel. */ only: FuGrade | null; before: FuPumpState | null; need: { pay: string; money: number; way: FuWay; grade: FuGrade } | null; by: string }
export interface FuRes { ok: boolean; why?: string; id?: string }
export const fuNo = (why: string): FuRes => ({ ok: false, why });
export const fuOffline = (w: string): boolean => (STATION_RULES.pay.offline as readonly string[]).includes(w);

export class LiveStation {
  log: FuEntry[] = []; fills: FuFill[] = []; prices: FuPrice[] = []; flags: { t: number; flag: FuFlag; of: string }[] = []; stops: { t: number; by: string; pump: string | null }[] = [];
  /** Sold by a pump that tells us nothing, worked out from the meters of a closed shift. */
  manual: { t: number; nozzle: string; qty: number }[] = [];
  now_: Record<string, FuNow> = {}; meters: Record<string, number> = {}; live: Partial<Record<FuGrade, number>>;
  private keys = new Set<string>(); private last = new Map<string, number>(); private late: FuEntry[] = []; private parts: { prefix: string; take: (e: FuEntry) => void }[] = [];
  constructor(readonly s: FuSetup, readonly dev: string, private now: () => number) {
    this.live = { ...s.prices };
    for (const p of s.pumps) { this.now_[p.id] = { state: "free", price: { ...s.prices }, nozzle: null, stop: null, off: 0, from: 0, qty: 0, held: 0, only: null, before: null, need: null, by: "" }; for (const n of p.nozzles) this.meters[n.id] = n.meter; }
  }
  role(by: string): FuRole | "" { return this.s.people.find((p) => p.id === by)?.role ?? ""; }
  private pump(id: string): FuPump | undefined { return this.s.pumps.find((p) => p.id === id); }
  private nozzle(id: string): FuNozzle { return this.s.pumps.flatMap((p) => p.nozzles).find((n) => n.id === id)!; }
  fill(id: string): FuFill | undefined { return this.fills.find((f) => f.id === id); }

  /** A part of the station (tanks, chargers, fleet) keeps its own state from the same record: what is there already is read first. */
  attach(prefix: string, take: (e: FuEntry) => void): void { this.parts.push({ prefix, take }); const seen = new Set<string>(); for (const e of this.log) if (e.kind.startsWith(prefix) && !seen.has(e.key)) { seen.add(e.key); take(e); } }
  write(kind: string, d: Record<string, unknown>, by: string, key?: string): FuEntry { return this.put(kind, d, by, key); }
  clock(): number { return this.now(); }
  allowed(by: string, what: "decide" | "sell" | "receive" | "deliver" | "cook"): boolean { return (STATION_RULES.roles[what] as readonly string[]).includes(this.role(by)); }
  mark(t: number, flag: FuFlag, of: string): void { this.flags.push({ t, flag, of }); }

  // ---- the record -----------------------------------------------------------------------------------------------------------
  private put(kind: string, d: Record<string, unknown>, by: string, key?: string): FuEntry {
    const n = (this.last.get(this.dev) ?? 0) + 1, e: FuEntry = { key: key ?? `${this.dev}#${n}`, dev: this.dev, n, t: this.now(), by, kind, d }; this.join([e]); return e;
  }
  /** Entries from any device of the station, or in the cloud from the station: each counts once, and a device's own come in its own
   *  order; one that arrives before the one it follows waits for it. */
  join(entries: readonly FuEntry[]): number {
    let done = 0; this.late.push(...entries.filter((e) => e.n > (this.last.get(e.dev) ?? 0)));
    for (let go = true; go;) {
      go = false; const rest: FuEntry[] = [];
      for (const e of this.late) {
        const at = this.last.get(e.dev) ?? 0; if (e.n <= at) continue; if (e.n !== at + 1) { rest.push(e); continue; }
        this.last.set(e.dev, e.n); go = true; this.log.push(e); if (this.keys.has(e.key)) continue; this.keys.add(e.key); this.apply(e); for (const p of this.parts) if (e.kind.startsWith(p.prefix)) p.take(e); done++;
      }
      this.late = rest;
    }
    return done;
  }
  /** What a device has that this one has not said it holds yet, in order. */
  after(have: Record<string, number>): FuEntry[] { return this.log.filter((e) => e.n > (have[e.dev] ?? 0)); }
  have(): Record<string, number> { return Object.fromEntries(this.last); }
  waiting(): number { return this.late.length; }
  /** Another device takes over from the same record. */
  takeOver(dev: string): LiveStation { const x = new LiveStation(this.s, dev, this.now); x.join(this.log); return x; }

  private start(p: FuNow): void { if (p.nozzle && p.state === "nozzle_up") p.state = "filling"; }
  private free(id: string): void { const p = this.now_[id]!; Object.assign(p, { state: p.before === "stopped" ? "stopped" : "free", nozzle: null, stop: null, off: 0, qty: 0, held: 0, only: null, before: null, need: null, by: "", price: { ...this.live } }); }
  private close(e: FuEntry, id: string, meter: number, flags: FuFlag[] = []): void {
    const p = this.now_[id]!, nz = this.nozzle(p.nozzle!), qty = fuMeter(p.from, meter, this.s.digits), price = fuDiscounted(p.price[nz.grade] ?? 0, p.off, this.s.no_discount ? p.price[nz.grade] ?? 0 : null), was = p.need;
    this.meters[nz.id] = meter; if (!qty) { const need = p.need; this.free(id); if (need) this.unused(e, id, nz, meter, need); return; }
    const f: FuFill = { id: `${id}:${e.key}`, pump: id, nozzle: nz.id, grade: nz.grade, qty, price, amount: fuAmount(qty, price), from: p.from, to: meter, t: e.t, by: p.by, kind: "sale", prepaid: 0, back: null, pays: [], flags };
    if (was) { const took = Math.min(f.amount, was.money); f.prepaid = was.money; f.pays.push({ id: was.pay, way: was.way, amount: took, state: "paid" }); if (was.money > took) f.back = { amount: was.money - took, way: was.way, state: "due" }; }
    this.fills.push(f); for (const x of flags) this.mark(e.t, x, f.id); this.free(id);
  }
  /** Paid first and nothing taken: the whole sum goes back. */
  private unused(e: FuEntry, id: string, nz: FuNozzle, meter: number, need: NonNullable<FuNow["need"]>): void {
    this.fills.push({ id: `${id}:${e.key}`, pump: id, nozzle: nz.id, grade: need.grade, qty: 0, price: this.live[need.grade] ?? 0, amount: 0, from: meter, to: meter, t: e.t, by: e.by, kind: "sale", prepaid: need.money, back: { amount: need.money, way: need.way, state: "due" }, pays: [], flags: [] });
  }
  private apply(e: FuEntry): void {
    const d = e.d as { pump: string; nozzle: string; meter: number; fill: string; pay: string; way: FuWay; money: number; amount: number; grade: FuGrade; ok: boolean; price: number; at: number; ref: string; id: string; stop: number | null; off: number; test: boolean; only?: FuGrade; meters: Record<string, number> };
    const p = d.pump ? this.now_[d.pump] : undefined, f = d.fill ? this.fill(d.fill) : undefined;
    switch (e.kind) {
      case "authorised": if (p) { Object.assign(p, { stop: d.stop, off: d.off, by: e.by, held: 1, only: d.only ?? null }); this.start(p); } break;
      case "prepaid": if (p) { p.need = { pay: d.pay, money: d.money, way: d.way, grade: d.grade }; p.by = e.by; if (fuOffline(d.way)) { p.held = 1; p.stop = fuStopAt(d.money, p.price[d.grade]!); this.start(p); } } break;
      case "confirmed": {
        const q = Object.values(this.now_).find((x) => x.need?.pay === d.pay && !x.held);
        if (q) { if (d.ok) { q.held = 1; q.stop = fuStopAt(q.need!.money, q.price[q.need!.grade]!); this.start(q); } else { q.need = null; q.by = ""; } break; }
        const pay = this.fills.flatMap((x) => x.pays).find((x) => x.id === d.pay); if (pay && pay.state === "waiting") pay.state = d.ok ? "paid" : "failed"; break;
      }
      case "nozzle_up": if (p) { p.nozzle = d.nozzle; p.from = this.meters[d.nozzle]!; if (d.meter !== p.from) { this.gap(e, d.pump, d.nozzle, p.from, d.meter); p.from = d.meter; this.meters[d.nozzle] = d.meter; } p.state = p.state === "stopped" ? "stopped" : p.held ? "filling" : "nozzle_up"; } break;
      case "flow": if (p?.nozzle) p.qty = fuMeter(p.from, d.meter, this.s.digits); break;
      case "nozzle_down": if (p?.nozzle) this.close(e, d.pump, d.meter); break;
      case "paid": f?.pays.push({ id: d.pay, way: d.way, amount: d.amount, state: fuOffline(d.way) ? "paid" : "waiting" }); break;
      case "given_back": if (f?.back) f.back.state = "done"; break;
      case "drive_off": if (f) { f.kind = "drive_off"; f.flags.push("drive_off"); this.mark(e.t, "drive_off", f.id); } break;
      case "test": if (f) f.kind = "test"; break;
      case "stop": this.stops.push({ t: e.t, by: e.by, pump: d.pump ?? null }); for (const [id, x] of Object.entries(this.now_)) if (!d.pump || id === d.pump) { x.before = "stopped"; x.state = "stopped"; } break;
      case "go_on": for (const [id, x] of Object.entries(this.now_)) if (!d.pump || id === d.pump) { x.before = null; if (!x.nozzle) x.state = "free"; } break;                  // a nozzle still lifted stays stopped until it is hung back
      case "power_back":
        for (const [nz, m] of Object.entries(d.meters)) {
          const id = this.s.pumps.find((x) => x.nozzles.some((y) => y.id === nz))!.id, x = this.now_[id]!;
          if (x.nozzle === nz) this.close(e, id, m); else if (m !== this.meters[nz]) { this.gap(e, id, nz, this.meters[nz]!, m); this.meters[nz] = m; }
        } break;
      case "price": this.prices.push({ id: d.id, grade: d.grade, price: d.price, at: d.at, by: e.by, ref: d.ref, second: null, state: this.s.regulated ? "waiting" : "planned", live_t: null }); break;
      case "price_agreed": { const x = this.prices.find((y) => y.id === d.id); if (x?.state === "waiting") { x.second = e.by; x.state = "planned"; } break; }
      case "price_live": {
        const x = this.prices.find((y) => y.id === d.id); if (x?.state !== "planned") break;
        for (const y of this.prices) if (y.grade === x.grade && y.state === "live") y.state = "replaced"; x.state = "live"; x.live_t = e.t; this.live[x.grade] = x.price;
        for (const q of Object.values(this.now_)) if (!q.nozzle && !q.need && !q.held) q.price = { ...this.live }; break;                      // one that fills, or is paid already, keeps its price until free
      }
    }
  }
  /** The meter moved with nobody told: a fill of its own, to be looked at. */
  private gap(e: FuEntry, pump: string, nozzle: string, from: number, to: number): void {
    const nz = this.nozzle(nozzle), qty = fuMeter(from, to, this.s.digits), price = this.live[nz.grade] ?? 0, id = `${pump}:${e.key}:${nozzle}`;
    this.fills.push({ id, pump, nozzle, grade: nz.grade, qty, price, amount: fuAmount(qty, price), from, to, t: e.t, by: "", kind: "sale", prepaid: 0, back: null, pays: [], flags: ["meter_gap"] }); this.mark(e.t, "meter_gap", id);
  }

  // ---- fills ------------------------------------------------------------------------------------------------------------------
  /** Still to be paid on this fill; what waits for the provider counts as asked, not as paid. */
  due(f: FuFill): number { return f.kind === "sale" ? f.amount - f.pays.filter((p) => p.state === "paid").reduce((a, p) => a + p.amount, 0) : 0; }
  asked(f: FuFill): number { return this.due(f) - f.pays.filter((p) => p.state === "waiting").reduce((a, p) => a + p.amount, 0); }
  unpaid(pump?: string): FuFill[] { return this.fills.filter((f) => (!pump || f.pump === pump) && this.due(f) > 0); }
  /** One tap: the next nozzle on this pump may fill, up to a quantity if one is named. */
  authorise(pump: string, by: string, o: { stop?: number | null; off?: number } = {}): FuRes {
    const p = this.now_[pump]; if (!p) return fuNo("fu_why_pump"); if (!this.allowed(by, "sell")) return fuNo("fu_why_role"); if (p.held || p.need || !["free", "nozzle_up"].includes(p.state)) return fuNo("fu_why_busy");
    if (this.unpaid(pump).length >= STATION_RULES.pumps.waiting_max) return fuNo("fu_why_unpaid"); if (!fuWhole(o.stop ?? 0, o.off ?? 0) || o.stop === 0) return fuNo("fu_why_amount");
    this.put("authorised", { pump, stop: o.stop ?? null, off: o.off ?? 0 }, by); return { ok: true };
  }
  /** Paid first: the pump stops exactly there. With an electronic way it starts only once the provider confirms. */
  prepay(pump: string, grade: FuGrade, money: number, way: FuWay, by: string): FuRes {
    const p = this.now_[pump]; if (!p || !this.pump(pump)!.nozzles.some((n) => n.grade === grade)) return fuNo("fu_why_pump"); if (by && !this.allowed(by, "sell")) return fuNo("fu_why_role"); if (!by && way === "cash") return fuNo("fu_why_role");
    if (p.held || p.need || p.state !== "free") return fuNo("fu_why_busy"); if (!fuWhole(money) || !money || !p.price[grade]) return fuNo("fu_why_amount");
    const pay = `${this.dev}-p${(this.last.get(this.dev) ?? 0) + 1}`; this.put("prepaid", { pump, grade, money, way, pay }, by); return { ok: true, id: pay };
  }
  /** Only the provider's answer, written by the cloud. */
  confirm(pay: string, ok: boolean): void { this.put("confirmed", { pay, ok }, "provider", `provider:${pay}`); }
  /** The pump's own signals. `no` is the pump's own fill number, so a signal said again counts once. */
  up(pump: string, nozzle: string, meter: number, no: number): FuRes {
    const p = this.now_[pump], P = this.pump(pump); if (!p || !P?.nozzles.some((n) => n.id === nozzle) || !fuWhole(meter)) return fuNo("fu_why_pump"); if (p.nozzle) return fuNo("fu_why_busy");
    if (p.need && this.nozzle(nozzle).grade !== p.need.grade) return fuNo("fu_why_grade"); if (p.only && this.nozzle(nozzle).grade !== p.only) return fuNo("fu_why_grade");
    if (P.mode === "postpay" && !p.held && !p.need && p.state === "free" && this.unpaid(pump).length < STATION_RULES.pumps.waiting_max) this.put("authorised", { pump, stop: null, off: 0 }, "", `${pump}/${no}/open`);
    this.put("nozzle_up", { pump, nozzle, meter }, "", `${pump}/${no}/up`); return { ok: true };
  }
  /** The most this fill may still give, in thousandths; null: no limit; 0: it must stand still. */
  mayGive(pump: string): number | null { const p = this.now_[pump]!; return p.state !== "filling" ? 0 : p.stop === null ? null : Math.max(0, p.stop - p.qty); }
  /** What the pump shows while it fills. */
  running(pump: string): number { const p = this.now_[pump]!, g = p.nozzle ? this.nozzle(p.nozzle).grade : null; return g ? fuAmount(p.qty, fuDiscounted(p.price[g] ?? 0, p.off, this.s.no_discount ? p.price[g] ?? 0 : null)) : 0; }
  flow(pump: string, meter: number): void { if (this.now_[pump]?.nozzle) this.put("flow", { pump, meter }, ""); }
  down(pump: string, meter: number, no: number): void { this.put("nozzle_down", { pump, meter }, "", `${pump}/${no}/down`); }
  /** Pay a finished fill, all or a part. Cash counts at once; any other way when the provider says so. */
  pay(fill: string, way: FuWay, amount: number, by: string, given = amount): FuRes & { change?: number } {
    const f = this.fill(fill); if (!f) return fuNo("fu_why_fill"); if (by ? !this.allowed(by, "sell") : way === "cash") return fuNo("fu_why_role"); if (!fuWhole(amount, given) || !amount || amount > this.asked(f)) return fuNo("fu_why_amount");
    const due = way === "cash" && amount === this.due(f) ? fuCash(amount, this.s.cash_step) : amount; if (way === "cash" && given < due) return fuNo("fu_why_given");
    const pay = `${this.dev}-p${(this.last.get(this.dev) ?? 0) + 1}`; this.put("paid", { fill, way, amount, pay }, by); return { ok: true, id: pay, ...(way === "cash" ? { change: given - due } : {}) };
  }
  /** Cash is handed back by a person; any other way only when the provider has done it. */
  giveBack(fill: string, by: string): FuRes {
    const b = this.fill(fill)?.back; if (!b || b.state === "done") return fuNo("fu_why_fill"); if (by === "provider" ? fuOffline(b.way) : !this.allowed(by, "sell") || !fuOffline(b.way)) return fuNo("fu_why_role"); this.put("given_back", { fill }, by, `back:${fill}`); return { ok: true };
  }
  driveOff(fill: string, by: string): FuRes { const f = this.fill(fill); if (!f || f.kind !== "sale" || this.due(f) <= 0) return fuNo("fu_why_fill"); if (!this.allowed(by, "sell")) return fuNo("fu_why_role"); this.put("drive_off", { fill }, by, `off:${fill}`); return { ok: true }; }
  /** Drawn for a calibration test and poured back: not a sale. */
  testFill(fill: string, by: string): FuRes { const f = this.fill(fill); if (!f || f.kind !== "sale" || f.pays.length) return fuNo("fu_why_fill"); if (!this.allowed(by, "decide")) return fuNo("fu_why_role"); this.put("test", { fill }, by, `test:${fill}`); return { ok: true }; }

  // ---- stop, power --------------------------------------------------------------------------------------------------------------
  /** The emergency stop: anybody, no PIN, no internet, one pump or all of them. */
  stop(pump: string | null = null, by = ""): void { this.put("stop", pump ? { pump } : {}, by); }
  goOn(by: string, pump: string | null = null): FuRes { if (!this.allowed(by, "decide")) return fuNo("fu_why_role"); this.put("go_on", pump ? { pump } : {}, by); return { ok: true }; }
  /** After a power cut every meter is read again: a fill that was running is closed at what the meter says. */
  powerBack(meters: Record<string, number>): FuRes { if (Object.keys(meters).some((n) => this.meters[n] === undefined)) return fuNo("fu_why_pump"); this.put("power_back", { meters }, ""); return { ok: true }; }

  // ---- prices -----------------------------------------------------------------------------------------------------------------
  /** A new price from a moment on. Where prices are regulated a second person confirms it, with the official reference. */
  plan(grade: FuGrade, price: number, at: number, by: string, ref = "", id?: string): FuRes {
    if (!this.allowed(by, "decide")) return fuNo("fu_why_role"); if (!fuWhole(price) || !price || this.live[grade] === undefined) return fuNo("fu_why_amount"); if (at > this.now() + STATION_RULES.prices.notice_max_days * 86_400) return fuNo("fu_why_day"); if (this.s.regulated && !ref.trim()) return fuNo("fu_why_ref");
    const k = id ?? `${this.dev}-c${(this.last.get(this.dev) ?? 0) + 1}`; this.put("price", { id: k, grade, price, at, ref: ref.trim() }, by, `price:${k}`); this.tick(); return { ok: true, id: k };
  }
  agree(id: string, by: string, typed: number): FuRes {
    const x = this.prices.find((p) => p.id === id); if (!x || x.state !== "waiting") return fuNo("fu_why_price"); if (!this.allowed(by, "decide")) return fuNo("fu_why_role"); if (by === x.by) return fuNo("fu_why_second"); if (typed !== x.price) return fuNo("fu_why_differs");
    this.put("price_agreed", { id }, by, `agreed:${id}`); this.tick(); return { ok: true };
  }
  /** Planned prices whose moment has come, in order; one that came late starts when it came, never backdated. */
  tick(): void { for (const x of this.prices.filter((p) => p.state === "planned" && p.at <= this.now()).sort((a, b) => a.at - b.at)) this.put("price_live", { id: x.id }, "", `live:${x.id}`); }
  /** What the sign, the till and each pump show. A pump differs only while it fills or is paid already, and says so. */
  shown(grade: FuGrade): { sign: number; pumps: Record<string, { price: number; until_free: boolean }> } {
    const sign = this.live[grade] ?? 0; return { sign, pumps: Object.fromEntries(this.s.pumps.filter((p) => p.nozzles.some((n) => n.grade === grade)).map((p) => { const x = this.now_[p.id]!; return [p.id, { price: x.price[grade] ?? 0, until_free: !!(x.nozzle || x.need || x.held) }]; })) };
  }

  // ---- adding up ----------------------------------------------------------------------------------------------------------------
  /** Every nozzle: what its meter moved since the start against the fills on record. They always agree, or the difference is named. */
  check(): { nozzle: string; meter: number; fills: number; diff: number }[] {
    return this.s.pumps.flatMap((p) => p.nozzles).map((n) => { const meter = fuMeter(n.meter, this.meters[n.id]!, this.s.digits), fills = [...this.fills, ...this.manual].filter((f) => f.nozzle === n.id).reduce((a, f) => a + f.qty, 0); return { nozzle: n.id, meter, fills, diff: meter - fills }; });
  }
  takings(): Record<string, number> { const out: Record<string, number> = {}; for (const f of this.fills) for (const p of f.pays) if (p.state === "paid") out[p.way] = (out[p.way] ?? 0) + p.amount; return out; }
}

/** Many stations under one head office: a price sent once to all, and which stations do not hold it yet. */
export class FuNetwork {
  stations = new Map<string, LiveStation>(); private held = new Map<string, (() => void)[]>(); offline = new Set<string>();
  add(s: LiveStation): void { this.stations.set(s.s.id, s); }
  price(id: string, grade: FuGrade, price: number, at: number, by: string, to: readonly string[] = [...this.stations.keys()]): Record<string, string> {
    const out: Record<string, string> = {}; for (const k of to) { const s = this.stations.get(k)!, go = (): string => s.plan(grade, price, at, by, "", id).why ?? "held"; if (this.offline.has(k)) { this.held.set(k, [...(this.held.get(k) ?? []), go]); out[k] = "waiting"; } else out[k] = go(); } return out;
  }
  back(id: string): void { this.offline.delete(id); for (const f of this.held.get(id) ?? []) f(); this.held.delete(id); }
  /** The stations that do not show this price yet. */
  without(id: string): string[] { return [...this.stations].filter(([, s]) => s.prices.find((p) => p.id === id)?.state !== "live").map(([k]) => k); }
}

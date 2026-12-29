/** LynkStation for somebody else's customers (STATION UPDATE, master blueprint 88.5 and 88.12; catalog/station.v1.json outside): another
 *  company's fuel card, a driver of another charging network, a car that pays by itself. The station asks, only the cloud writes the
 *  partner's answer, and one yes is one fill or one charge. */
import { STATION_RULES } from "./station.generated.js";
import type { FuGrade } from "./station.js";
import type { FuChargers } from "./stationcharge.js";
import { fuNo } from "./stationlive.js";
import type { FuEntry, FuRes, LiveStation } from "./stationlive.js";

export type FoKind = (typeof STATION_RULES.outside.kinds)[number];
/** asked, then allowed or refused; open once the pump or the charger is theirs; done when it was filled or charged; ended when a yes was not used in time. */
export interface FoAsk { id: string; what: FoKind; ref: string; at: string; grade: FuGrade | null; t: number; state: "asked" | "allowed" | "refused" | "open" | "done" | "ended"; most: number | null; why: string; charge: string | null }

export class FuOutside {
  list: FoAsk[] = [];
  constructor(readonly s: LiveStation, private readonly chargers: FuChargers | null = null, /** Whether the partner can be asked now. */ private online: () => boolean = () => true) { s.attach("outside.", (e) => this.take(e)); for (const k of ["nozzle_down", "power_back"]) s.attach(k, (e) => this.closed(e)); }
  get(id: string): FoAsk | undefined { return this.list.find((x) => x.id === id); }
  private busy(at: string): boolean { return this.list.some((x) => x.at === at && ["asked", "allowed", "open"].includes(x.state)); }
  private ask(what: FoKind, at: string, ref: string, more: Record<string, unknown>): FuRes { if (!ref.trim()) return fuNo("fu_why_card"); if (this.busy(at)) return fuNo("fu_why_busy"); if (!this.online()) return fuNo("fu_why_online"); const id = `out-${this.s.dev}-${this.list.length + 1}`; this.s.write("outside.asked", { id, what, at, ref, ...more }, "", `outside:${id}`); return { ok: true, id }; }
  /** Another company's fuel card at a pump, for one grade. */
  card(pump: string, ref: string, grade: FuGrade, odometer: number | null = null): FuRes { const p = this.s.now_[pump], has = this.s.s.pumps.find((x) => x.id === pump)?.nozzles.some((n) => n.grade === grade); if (!p || !has) return fuNo("fu_why_pump"); if (p.held || p.need || !["free", "nozzle_up"].includes(p.state)) return fuNo("fu_why_busy"); return this.ask("fleet_card", pump, ref, { grade, odometer }); }
  /** A driver of another network, or a car that says whose contract pays. */
  driver(what: "roaming" | "plug_and_charge", point: string, ref: string): FuRes { if (!this.chargers?.points.some((p) => p.id === point)) return fuNo("fu_why_charger"); if (this.chargers.at(point)) return fuNo("fu_why_busy"); return this.ask(what, point, ref, {}); }
  private late(x: FoAsk): boolean { return this.s.clock() - x.t > STATION_RULES.outside.valid_s; }
  /** After every answer that arrives, and now and then: a yes opens the pump, and what was not answered or used in time ends. */
  follow(): void {
    for (const x of this.list) {
      if ((x.state === "asked" || x.state === "allowed") && this.late(x)) { this.s.write("outside.ended", { id: x.id }, "", `outside:${x.id}/end`); continue; }
      if (x.state !== "allowed" || x.what !== "fleet_card") continue; const p = this.s.now_[x.at]!; if (p.held || p.need || !["free", "nozzle_up"].includes(p.state)) continue;
      this.s.write("authorised", { pump: x.at, stop: x.most, off: 0, only: x.grade }, "", `outside:${x.id}/pump`); this.s.write("outside.open", { id: x.id }, "", `outside:${x.id}/open`);
    }
  }
  /** The car is plugged in and its network said yes: it charges as shown, and nothing is paid here. */
  charge(id: string, o: { meter: number; most: number; seen: boolean }): FuRes { const x = this.get(id); if (x?.state !== "allowed" || x.what === "fleet_card" || this.late(x)) return fuNo("fu_why_charger"); const r = this.chargers!.start(x.at, o); if (!r.ok) return r; this.s.write("outside.open", { id, charge: r.id }, "", `outside:${id}/open`); return r; }
  /** The charge is over and the car has left: the finished bill goes to the driver's own network. */
  finish(id: string): FuRes { const x = this.get(id), c = this.chargers?.list.find((y) => y.id === x?.charge); if (x?.state !== "open" || !c || c.state !== "done") return fuNo("fu_why_charger"); const due = this.chargers!.due(c), r: FuRes = due > 0 ? this.chargers!.pay(c.id, "network", due, "") : { ok: true }; if (r.ok) this.s.write("outside.done", { id }, "", `outside:${id}/done`); return r; }
  /** Filled: the whole fill is asked from the card's company. */
  private closed(e: FuEntry): void {
    for (const x of this.list) {
      if (x.state !== "open" || x.what !== "fleet_card" || this.s.now_[x.at]!.nozzle || (e.d["pump"] && e.d["pump"] !== x.at)) continue; const f = this.s.fills.filter((y) => y.id.startsWith(`${x.at}:${e.key}`)).at(-1); if (!f) { if (!this.s.now_[x.at]!.held) x.state = "ended"; continue; }
      f.pays.push({ id: `${x.id}/pay`, way: "fleet_card", amount: f.amount, state: "waiting" }); x.state = "done";
    }
  }
  private take(e: FuEntry): void {
    const d = e.d as { id: string; what: FoKind; at: string; ref: string; grade?: FuGrade; ok: boolean; most?: number | null; why?: string; charge?: string }, x = this.get(d.id);
    if (e.kind === "outside.asked") { if (!x) this.list.push({ id: d.id, what: d.what, ref: d.ref, at: d.at, grade: d.grade ?? null, t: e.t, state: "asked", most: null, why: "", charge: null }); return; }
    if (!x) return;
    if (e.kind === "outside.said") { if (x.state === "asked") { x.state = d.ok ? "allowed" : "refused"; x.most = d.most ?? null; x.why = d.why ?? ""; } }
    else if (e.kind === "outside.open") { x.state = "open"; x.charge = d.charge ?? null; } else if (e.kind === "outside.done") x.state = "done"; else if (e.kind === "outside.ended" && x.state !== "open") x.state = "ended";
  }
}

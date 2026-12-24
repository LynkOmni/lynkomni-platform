/** LynkStatus beside its incidents (build section 6; rules in catalog/status.v1.json signals, figures and follow). Health signals only
 *  suggest an incident: after three readings in a row over the line, once while the trouble lasts, for a person to confirm. The same
 *  readings tell a live route whether to use a partner now, so LynkExchange and payments never keep their own idea of what is up.
 *  Public figures are the middle of real measurements with their time, or not measured yet. Notices go once per person per step to those
 *  who asked, by the free way they chose. Times are whole minutes since 1970 (UTC). */
import { STATUS, STATUS_SERVICES } from "./status.generated.js";
import { stWorks } from "./statuslive.js";
import type { LiveStatus, StChannel, StIncident, StKind, StState, StStep } from "./statuslive.js";

const SG = STATUS.signals;
export type SgMetric = keyof typeof SG.metrics;
export type SgFigure = (typeof STATUS.figures.list)[number];
export interface SgReading { metric: SgMetric; services: string[]; country: string; partner: string; value: number; at: number }
export interface SgNotice { account: string; channel: StChannel; incident: string; kind: StKind; step: StStep; state: StState; works: readonly string[]; stop: string }
export interface SgHook { event: "status.incident"; incident: string; kind: StKind; step: StStep; state: StState; services: string[]; countries: string[]; at: number }

const sgRule = (m: SgMetric): { kind: StKind; over: number; state: StState; partner?: boolean } => SG.metrics[m];
const sgKey = (r: Pick<SgReading, "metric" | "services" | "country" | "partner">): string => [r.metric, [...r.services].sort().join(","), r.country, r.partner].join("|");

export class StatusSignals {
  private readonly readings = new Map<string, SgReading[]>();
  private readonly open = new Map<string, string>();                                  // what is troubled, its incident
  private readonly measured = new Map<SgFigure, { ms: number; at: number }[]>();
  private readonly told = new Set<string>();
  constructor(private readonly S: LiveStatus) {}

  /** One reading. Returns the incident it suggested, or null. A reading that is not a whole number, or older than the last one, is left out. */
  read(r: SgReading): string | null {
    if (!(r.metric in SG.metrics) || !Number.isInteger(r.value) || r.value < 0 || !Number.isInteger(r.at) || (sgRule(r.metric).partner === true) !== (r.partner !== "")) return null;
    const k = sgKey(r), list = this.readings.get(k) ?? []; if (list.length && r.at < list[list.length - 1]!.at) return null;
    list.push({ ...r, services: [...r.services] }); this.readings.set(k, list.slice(-SG.readings));
    if (this.good(k)) { this.open.delete(k); return null; }                             // three good ones: the next trouble is a new one
    const had = this.open.get(k), old = had ? this.S.incidents.find((i) => i.id === had) : undefined;
    if (!this.bad(k, r.at) || (old && old.step !== "resolved")) return null;             // still the same trouble; one a person dismissed waits for good readings too
    const R = sgRule(r.metric), first = this.readings.get(k)![0]!.at;
    const made = this.S.suggest("signal", { kind: R.kind, services: r.services, countries: r.country ? [r.country] : [], partner: r.partner, state: R.state, at: first });
    if (!made.ok) return null; this.open.set(k, made.id!); return made.id!;
  }
  private bad(k: string, at: number): boolean { const l = this.readings.get(k) ?? []; return l.length >= SG.readings && l.every((x) => x.value > sgRule(x.metric).over) && at - l[0]!.at <= SG.within_minutes; }
  private good(k: string): boolean { const l = this.readings.get(k) ?? []; return l.length >= SG.clear_readings && l.every((x) => x.value <= sgRule(x.metric).over); }
  /** May a new payment or exchange go this way now? Rested while a signal is over its line; known trouble a person confirmed counts too. */
  route(partner: string, country: string, at: number): boolean {
    for (const [k, l] of this.readings) { const r = l[l.length - 1]; if (r && r.partner === partner && (r.country === "" || r.country === country) && (this.bad(k, r.at) || (this.open.has(k) && !this.good(k)))) return false; }
    return !this.S.incidents.some((i) => i.confirmedBy !== null && i.step !== "resolved" && i.step !== "dismissed" && i.partner === partner && i.from <= at && (i.countries.length === 0 || i.countries.includes(country)) && i.spans[i.spans.length - 1]!.state === "down");
  }

  /** A real measurement in whole milliseconds. */
  measure(figure: SgFigure, ms: number, at: number): boolean { if (!(STATUS.figures.list as readonly string[]).includes(figure) || !Number.isInteger(ms) || ms < 0 || !Number.isInteger(at)) return false; const l = this.measured.get(figure) ?? []; l.push({ ms, at }); this.measured.set(figure, l.filter((x) => x.at > at - STATUS.figures.window_minutes)); return true; }
  /** Every public figure: the middle of the last hour (of two middle ones the higher, so it is never flattering) with its time, or null when there are too few. */
  figures(at: number): { figure: SgFigure; ms: number | null; at: number | null }[] {
    return STATUS.figures.list.map((figure) => {
      const l = (this.measured.get(figure) ?? []).filter((x) => x.at > at - STATUS.figures.window_minutes && x.at <= at); if (l.length < STATUS.figures.min_readings) return { figure, ms: null, at: null };
      return { figure, ms: l.map((x) => x.ms).sort((a, b) => a - b)[Math.floor(l.length / 2)]!, at: Math.max(...l.map((x) => x.at)) };
    });
  }

  /** The messages for an incident's latest step, once per person per step and state, by the way each chose, with what stops them. */
  notices(id: string): SgNotice[] {
    const i = this.S.incidents.find((x) => x.id === id); if (!i) return []; const last = i.updates[i.updates.length - 1]!, out: SgNotice[] = [];
    for (const w of this.S.toldOf(id)) {
      const key = `${w.account}|${id}|${last.step}|${last.state}`; if (this.told.has(key)) continue; this.told.add(key);
      const f = this.S.follows.find((x) => x.account === w.account && (x.scope === "incident" ? x.id === id : x.scope === "service" ? i.services.includes(x.id) : i.countries.length === 0 || i.countries.includes(x.id)))!;
      out.push({ account: w.account, channel: w.channel, incident: id, kind: i.kind, step: last.step, state: last.step === "resolved" ? "normal" : last.state, works: stWorks(i.kind), stop: `${f.scope}:${f.id}` });
    }
    return out;
  }
  /** What a developer's webhook carries: public facts only, never who follows it, who wrote it or a partner's name. Null until a person confirmed it. */
  hook(id: string): SgHook | null { const i: StIncident | undefined = this.S.incidents.find((x) => x.id === id); if (!i || i.confirmedBy === null) return null; const u = i.updates[i.updates.length - 1]!; return { event: "status.incident", incident: id, kind: i.kind, step: u.step, state: u.step === "resolved" ? "normal" : u.state, services: i.services.flatMap((s) => STATUS_SERVICES.find((x) => x.id === s)?.families ?? []), countries: [...i.countries], at: u.at }; }
}

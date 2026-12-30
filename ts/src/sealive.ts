/** LynkMotion Sea's working engine (section 7B; LOCATION UPDATE, master blueprint section 91; rules in catalog/voyages.v1.json, read
 *  through ts/src/voyages.generated.ts, on the shared location core ts/src/location.ts). Voyages along a planned line, port calls,
 *  crew certificates and rest, the sealed logbook, anchor and mooring watch, man overboard, fuel, catches, passengers, weather and
 *  noon reports, on LynkMotion alone and on board with no network. It is advisory and never says that it is safe to sail. Papers,
 *  servicing and costs of a vessel stay with LiveMotion, where a vessel is a unit like any other. Whole numbers only: metres,
 *  seconds, millilitres, grams, millimetres. Times are UTC seconds, days are YYYY-MM-DD. */
import { VOYAGES } from "./voyages.generated.js";
import { locDistanceM, locDistanceMm, locInZone, locLonDiff, locOffLineMm, locSilence, locZoneMoves, locZoneProblems } from "./location.js";
import type { LocKept, LocMove, LocPlace, LocZone } from "./location.js";
import { LOCATION } from "./location.generated.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";

const VO = VOYAGES;
export type VoState = (typeof VO.voyage.states)[number];
export type VoTell = (typeof VO.voyage.late_tells)[number];
export type VoWarn = (typeof VO.before.needs_reason)[number] | (typeof VO.before.shown_only)[number];
export type VoLogKind = (typeof VO.logbook.kinds)[number];
export type VoAreaKind = (typeof VO.areas.kinds)[number];
export interface VoRes { ok: boolean; why?: string; id?: string }
export interface VoPerson { id: string; role: string }
export interface VoVessel { id: string; name: string; usual_mms: number; capacity: number | null; needs: string[]; wind_mms: number | null; wave_mm: number | null }
export interface VoCall { port: string; came: number; left: number | null }
export interface VoVoyage {
  id: string; vessel: string; ref: string; skipper: string; line: LocPlace[]; width_m: number; leave: number; deadline: number; state: VoState;
  left: number | null; ended: number | null; crew: string[]; passengers: number; calls: VoCall[]; told: number[];
  reason: string; deadlines: { was: number; reason: string; by: string }[]; over: boolean;
}
export interface VoAlarm { id: string; what: "outside" | "blind"; t: number; answer: string | null; by: string | null; answered: number | null }
export interface VoWatch { id: string; vessel: string; kind: (typeof VO.watch.kinds)[number]; place: LocPlace; radius_m: number; from: number; to: number | null; by: string; alarms: VoAlarm[] }
export interface VoOverboard { id: string; vessel: string; t: number; presses: number; place: LocPlace | null; age_s: number | null; old: boolean; outcome: string | null; by: string | null; closed: number | null }
export interface VoLogLine { id: string; vessel: string; voyage: string | null; t: number; wrote: number; kind: VoLogKind; note: string; by: string; late: boolean; corrects: string | null; before: string; seal: string }
export interface VoForecast { voyage: string; source: string; made: number; hours: { t: number; wind_mms: number; wave_mm: number }[] }
export interface VoNoon { id: string; voyage: string; from: number; to: number; distance_m: number; speed_mms: number; gaps: number; fuel_ml: number | null; fuel_check: boolean; left_m: number | null; arrives: number | null; confirmed: string | null }
export interface VoArrival { at: number; left_m: number; speed_mms: number; source: "speed_made_good" | "usual_speed"; late_s: number }
interface VoFuel { vessel: string; t: number; ml: number; taken: boolean; by: string }
interface VoCatch { id: string; voyage: string; species: string; name: string; kept_g: number; returned_g: number; t: number; check: boolean; by: string }
interface VoDuty { person: string; from: number; to: number }

const voWhole = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
const voNo = (why: string): VoRes => ({ ok: false, why });
const voDay = (t: number): string => new Date(t * 1000).toISOString().slice(0, 10);
const voDayNo = (d: string): number => Math.round(Date.parse(`${d}T00:00:00Z`) / 86_400_000);
const voDayOk = (d: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && voDay(voDayNo(d) * 86_400) === d;
const voPos = (x: LocKept): LocPlace => [x.lat, x.lon];
const voGood = (x: LocKept): boolean => x.state === "ok" && x.acc_m <= VO.voyage.accuracy_m;
const voDiv = (a: number, b: number): number => Number((2n * BigInt(a) + BigInt(b)) / (2n * BigInt(b)));

/** A long leg is cut into even pieces the location core accepts; the line itself stays the same. */
export function voLine(points: readonly LocPlace[]): LocPlace[] {
  const most = LOCATION.zones.corridor_leg_udeg, out: LocPlace[] = points.length ? [points[0]!] : [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!, b = points[i]!, dy = b[0] - a[0], dx = locLonDiff(a[1], b[1]);
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(dy), Math.abs(dx)) / most));
    for (let k = 1; k < n; k++) {
      const lon = a[1] + Math.round((dx * k) / n);
      out.push([a[0] + Math.round((dy * k) / n), lon > 180_000_000 ? lon - 360_000_000 : lon < -180_000_000 ? lon + 360_000_000 : lon]);
    }
    out.push(b);
  }
  return out;
}

/** Every time the good positions changed side, the first side included, when enough of them in a row agree. */
export function voSides(kept: readonly LocKept[], inside: (p: LocPlace) => boolean): { t: number; inside: boolean }[] {
  const out: { t: number; inside: boolean }[] = [];
  let seen: boolean | null = null, since = 0, run = 0;
  for (const x of kept) {
    if (!voGood(x)) continue;
    const here = inside(voPos(x));
    if (here === seen) run++; else { seen = here; since = x.t; run = 1; }
    if (run >= VO.voyage.confirm_fixes && out.at(-1)?.inside !== here) out.push({ t: since, inside: here });
  }
  return out;
}

/** Distance really sailed: a step counts once it is larger than what the positions may be wrong by. Rounded once. */
export function voSailed(kept: readonly LocKept[], from: number, to: number): { distance_m: number; gaps: number } {
  let mm = 0, gaps = 0, at: LocKept | null = null, prev: LocKept | null = null;
  for (const x of kept) {
    if (!voGood(x) || x.t < from || x.t > to) continue;
    if (prev && x.t - prev.t > LOCATION.trips.gap_s) gaps++;
    if (!at) at = x;
    else { const d = locDistanceMm(voPos(at), voPos(x)); if (d > (at.acc_m + x.acc_m) * 1000) { mm += d; at = x; } }
    prev = x;
  }
  return { distance_m: voDiv(mm, 1000), gaps };
}

/** The way left along the line: to the end of the nearest leg, then every leg after it. */
export function voLeft(p: LocPlace, line: readonly LocPlace[]): number {
  let leg = 1, best = Infinity;
  for (let i = 1; i < line.length; i++) { const d = locOffLineMm(p, [line[i - 1]!, line[i]!]); if (d <= best) { best = d; leg = i; } }
  let mm = locDistanceMm(p, line[leg]!);
  for (let i = leg + 1; i < line.length; i++) mm += locDistanceMm(line[i - 1]!, line[i]!);
  return voDiv(mm, 1000);
}

/** Whole degrees from true north, 0 to 359, over the short distances of a search. */
export function voBearing(a: LocPlace, b: LocPlace): number {
  const mid = ((a[0] + b[0]) / 2_000_000) * (Math.PI / 180);
  const deg = Math.round((Math.atan2(locLonDiff(a[1], b[1]) * Math.cos(mid), b[0] - a[0]) * 180) / Math.PI);
  return (deg + 360) % 360;
}

const VO_START = "start";
const voSeal = (x: Omit<VoLogLine, "seal">): string =>
  shaHex(sha256(shaUtf8(JSON.stringify([x.before, x.id, x.vessel, x.voyage, x.t, x.wrote, x.kind, x.note, x.by, x.late, x.corrects]))));

export class LiveSea {
  vessels: VoVessel[] = [];
  voyages: VoVoyage[] = [];
  watches: VoWatch[] = [];
  overboards: VoOverboard[] = [];
  log: VoLogLine[] = [];
  noons: VoNoon[] = [];
  forecasts: VoForecast[] = [];
  fuel: VoFuel[] = [];
  catches: VoCatch[] = [];
  landed: { voyage: string; species: string; g: number; by: string }[] = [];
  areas: { id: string; name: string; kind: VoAreaKind; zone: LocZone; stay_s: number | null; source: string }[] = [];
  certificates: { person: string; kind: string; ends: string; told: number[] }[] = [];
  duties: VoDuty[] = [];
  restRule: { day_s: number; week_s: number; source: string } | null = null;
  private n = 0;
  constructor(public people: readonly VoPerson[], public now: () => number) {}

  private id(p: string): string { return `${p}${++this.n}`; }
  private may(who: string, what: keyof typeof VO.roles): boolean { const r = this.people.find((p) => p.id === who)?.role; return !!r && (VO.roles[what] as readonly string[]).includes(r); }
  vessel(id: string): VoVessel | undefined { return this.vessels.find((v) => v.id === id); }
  voyage(id: string): VoVoyage | undefined { return this.voyages.find((v) => v.id === id); }
  /** Who commands this voyage: its own skipper, or the owner or a manager; never another vessel's skipper. */
  private commands(who: string, v: VoVoyage): boolean { return this.may(who, "manage") || (who === v.skipper && this.may(who, "command")); }
  private aboard(who: string, v: VoVoyage): boolean { return this.may(who, "shore") || who === v.skipper || v.crew.includes(who); }
  private move(v: VoVoyage, to: VoState): boolean { if (!(VO.voyage.moves[v.state] as readonly string[]).includes(to)) return false; v.state = to; return true; }

  addVessel(v: { name: string; usual_mms: number; capacity?: number; needs?: string[]; wind_mms?: number; wave_mm?: number; by: string }): VoRes {
    if (!this.may(v.by, "manage")) return voNo("not_allowed");
    if (!v.name.trim()) return voNo("name_missing");
    if (this.vessels.some((x) => x.name.toLowerCase() === v.name.trim().toLowerCase())) return voNo("name_taken");
    if (!voWhole(v.usual_mms) || v.usual_mms === 0 || ![v.capacity, v.wind_mms, v.wave_mm].every((x) => x === undefined || voWhole(x))) return voNo("not_whole");
    const id = this.id("v");
    this.vessels.push({ id, name: v.name.trim(), usual_mms: v.usual_mms, capacity: v.capacity ?? null, needs: v.needs ?? [], wind_mms: v.wind_mms ?? null, wave_mm: v.wave_mm ?? null });
    return { ok: true, id };
  }

  // ---- crew: certificates and rest
  addCertificate(person: string, kind: string, ends: string, by: string): VoRes {
    if (!this.may(by, "manage")) return voNo("not_allowed");
    if (!this.people.some((p) => p.id === person)) return voNo("no_person");
    if (!kind.trim() || !voDayOk(ends)) return voNo("date");
    this.certificates.push({ person, kind: kind.trim(), ends, told: [] });
    return { ok: true };
  }
  /** Reminders that fall due today, each once; a certificate already renewed is left alone. */
  certificateReminders(): { person: string; kind: string; days: number }[] {
    const today = voDayNo(voDay(this.now())), out: { person: string; kind: string; days: number }[] = [];
    for (const c of this.certificates) {
      const days = voDayNo(c.ends) - today;
      if (days < 0 || this.certificates.some((x) => x.person === c.person && x.kind === c.kind && x.ends > c.ends)) continue;
      const step = [...VO.crew.remind_days].reverse().find((d) => days <= d);
      if (step === undefined || c.told.includes(step)) continue;
      c.told.push(step);
      out.push({ person: c.person, kind: c.kind, days });
    }
    return out;
  }
  setRestRule(day_s: number, week_s: number, source: string, by: string): VoRes {
    if (!this.may(by, "manage")) return voNo("not_allowed");
    if (!voWhole(day_s) || !voWhole(week_s) || day_s > VO.crew.windows_s[0] || week_s > VO.crew.windows_s[1]) return voNo("not_whole");
    if (!source.trim()) return voNo("source_missing");
    this.restRule = { day_s, week_s, source: source.trim() };
    return { ok: true };
  }
  addDuty(person: string, from: number, to: number, by: string): VoRes {
    if (!this.may(by, "command")) return voNo("not_allowed");
    if (!voWhole(from) || !voWhole(to) || to <= from) return voNo("times");
    if (this.duties.some((d) => d.person === person && d.from < to && from < d.to)) return voNo("overlaps");
    this.duties.push({ person, from, to });
    return { ok: true };
  }
  /** Where a person's rest falls below the organisation's own rule. The least rest in any window begins or ends at a watch's edge. */
  restShort(person: string): { window_s: number; from: number; rest_s: number; needs_s: number }[] | null {
    if (!this.restRule) return null;
    const mine = this.duties.filter((d) => d.person === person), out: { window_s: number; from: number; rest_s: number; needs_s: number }[] = [];
    for (const [w, needs] of [[VO.crew.windows_s[0], this.restRule.day_s], [VO.crew.windows_s[1], this.restRule.week_s]] as const) {
      const starts = [...new Set(mine.flatMap((d) => [d.from, d.to - w]))].sort((a, b) => a - b);
      let worst: (typeof out)[number] | null = null;
      for (const s of starts) {
        const rest = w - mine.reduce((sum, d) => sum + Math.max(0, Math.min(d.to, s + w) - Math.max(d.from, s)), 0);
        if (rest < needs && (!worst || rest < worst.rest_s)) worst = { window_s: w, from: s, rest_s: rest, needs_s: needs };
      }
      if (worst) out.push(worst);
    }
    return out;
  }

  // ---- voyages
  plan(p: { vessel: string; ref: string; skipper: string; line: LocPlace[]; width_m: number; leave: number; deadline: number; crew?: string[]; by: string }): VoRes {
    if (!this.may(p.by, "command")) return voNo("not_allowed");
    if (!this.vessel(p.vessel)) return voNo("no_vessel");
    if (!this.may(p.skipper, "command")) return voNo("no_skipper");
    if (!p.ref.trim() || this.voyages.some((v) => v.ref === p.ref.trim())) return voNo("ref");
    if (!voWhole(p.leave) || !voWhole(p.deadline) || p.deadline <= p.leave) return voNo("times");
    if ((p.crew ?? []).some((c) => !this.people.some((x) => x.id === c))) return voNo("no_person");
    const line = voLine(p.line), bad = locZoneProblems({ shape: "corridor", points: line, width_m: p.width_m });
    if (bad.length) return voNo(bad[0] === "size" ? "line_width" : "line_broken");
    const id = this.id("y");
    this.voyages.push({ id, vessel: p.vessel, ref: p.ref.trim(), skipper: p.skipper, line, width_m: p.width_m, leave: p.leave, deadline: p.deadline, state: "planned", left: null, ended: null, crew: p.crew ?? [], passengers: 0, calls: [], told: [], reason: "", deadlines: [], over: false });
    return { ok: true, id };
  }

  /** What stands against leaving, for people to judge. */
  before(voyage: string): VoWarn[] {
    const v = this.voyage(voyage)!, b = this.vessel(v.vessel)!, today = voDay(this.now()), out = new Set<VoWarn>();
    for (const kind of b.needs) for (const person of new Set([v.skipper, ...v.crew])) {
      const mine = this.certificates.filter((c) => c.person === person && c.kind === kind);
      if (!mine.length) out.add("certificate_missing"); else if (mine.every((c) => c.ends < today)) out.add("certificate_expired");
    }
    if (b.capacity !== null && v.passengers > b.capacity) out.add("over_capacity");
    if ([v.skipper, ...v.crew].some((p) => this.restShort(p)?.length)) out.add("rest_short");
    const w = this.weather(voyage).answer;
    if (w === "return_to_port") out.add("weather_over_limits"); else if (w === "unknown") out.add("weather_unknown");
    return [...out];
  }

  depart(voyage: string, t: number, by: string, reason = ""): VoRes & { warns?: VoWarn[] } {
    const v = this.voyage(voyage);
    if (!v) return voNo("no_voyage");
    if (!this.commands(by, v)) return voNo("not_allowed");
    if (!voWhole(t) || t > this.now()) return voNo("times");
    if (this.voyages.some((x) => x !== v && x.vessel === v.vessel && (x.state === "under_way" || x.state === "in_port"))) return voNo("vessel_away");
    const warns = this.before(voyage), hard = warns.filter((w) => (VO.before.needs_reason as readonly string[]).includes(w));
    if (hard.length && !reason.trim()) return { ok: false, why: "needs_reason", warns };
    if (v.state !== "planned" || !this.move(v, "under_way")) return voNo("state");
    v.left = t; v.reason = reason.trim();
    this.write({ vessel: v.vessel, voyage, t, kind: "departure", note: v.reason ? `${hard.join(", ")}: ${v.reason}` : v.ref, by });
    return { ok: true, warns };
  }

  arrive(voyage: string, port: string, t: number, by: string, last = false): VoRes {
    const v = this.voyage(voyage);
    if (!v) return voNo("no_voyage");
    if (!this.commands(by, v)) return voNo("not_allowed");
    if (!port.trim()) return voNo("port_missing");
    if (v.state !== "under_way") return voNo("state");
    if (!voWhole(t) || t > this.now() || t < (v.calls.at(-1)?.left ?? v.left ?? 0)) return voNo("times");
    this.move(v, last ? "ended" : "in_port");
    v.calls.push({ port: port.trim(), came: t, left: null });
    if (last) v.ended = t;
    this.write({ vessel: v.vessel, voyage, t, kind: "arrival", note: port.trim(), by });
    return { ok: true };
  }
  leavePort(voyage: string, t: number, by: string): VoRes {
    const v = this.voyage(voyage), c = v?.calls.at(-1);
    if (!v || !c) return voNo("no_voyage");
    if (!this.commands(by, v)) return voNo("not_allowed");
    if (!voWhole(t) || t > this.now() || t < c.came) return voNo("times");
    if (v.state !== "in_port") return voNo("state");
    this.move(v, "under_way");
    c.left = t;
    this.write({ vessel: v.vessel, voyage, t, kind: "departure", note: c.port, by });
    return { ok: true };
  }
  cancel(voyage: string, by: string): VoRes {
    const v = this.voyage(voyage);
    if (!v) return voNo("no_voyage");
    if (!this.commands(by, v)) return voNo("not_allowed");
    return this.move(v, "cancelled") ? { ok: true } : voNo("state");
  }

  /** People on and off, counted as they are. More than the vessel may carry is kept and shown, never refused or hidden. */
  count(voyage: string, on: number, off: number, by: string): VoRes & { aboard?: number; over?: boolean } {
    const v = this.voyage(voyage);
    if (!v) return voNo("no_voyage");
    if (!this.aboard(by, v)) return voNo("not_allowed");
    if (!voWhole(on) || !voWhole(off)) return voNo("not_whole");
    if (v.passengers + on - off < 0) return voNo("fewer_than_nobody");
    v.passengers += on - off;
    const cap = this.vessel(v.vessel)!.capacity;
    v.over = cap !== null && v.passengers > cap;
    return { ok: true, aboard: v.passengers, over: v.over };
  }

  /** Each time the vessel left its planned way or came back to it. */
  offLine(voyage: string, kept: readonly LocKept[]): { t: number; what: "left" | "back" }[] {
    const v = this.voyage(voyage)!, zone: LocZone = { shape: "corridor", points: v.line, width_m: v.width_m };
    const mine = kept.filter((x) => v.left !== null && x.t >= v.left && (v.ended === null || x.t <= v.ended));
    return voSides(mine, (p) => locInZone(p, zone)).filter((s, i) => i > 0 || !s.inside).map((s) => ({ t: s.t, what: s.inside ? "back" : "left" }));
  }

  arrival(voyage: string, kept: readonly LocKept[]): VoArrival | null {
    const v = this.voyage(voyage)!, last = kept.filter(voGood).at(-1);
    if (v.state !== "under_way" || !last) return null;
    const from = Math.max(last.t - VO.arrival.window_s, v.calls.at(-1)?.left ?? v.left!), first = kept.find((x) => voGood(x) && x.t >= from) ?? last;
    const span = last.t - first.t, made = span >= VO.arrival.least_s ? Math.floor((voSailed(kept, first.t, last.t).distance_m * 1000) / span) : 0;
    const speed = made > 0 ? made : this.vessel(v.vessel)!.usual_mms, left_m = voLeft(voPos(last), v.line), at = last.t + Math.ceil((left_m * 1000) / speed);
    return { at, left_m, speed_mms: speed, source: made > 0 ? "speed_made_good" : "usual_speed", late_s: Math.max(0, at - v.deadline) };
  }

  extend(voyage: string, deadline: number, reason: string, by: string): VoRes {
    const v = this.voyage(voyage);
    if (!v) return voNo("no_voyage");
    if (!this.commands(by, v) && !this.may(by, "shore")) return voNo("not_allowed");
    if (!reason.trim()) return voNo("reason_missing");
    if (v.state === "ended" || v.state === "cancelled") return voNo("state");
    if (!voWhole(deadline) || deadline <= this.now()) return voNo("times");
    v.deadlines.push({ was: v.deadline, reason: reason.trim(), by });
    v.deadline = deadline; v.told = [];
    return { ok: true };
  }

  /** Vessels not back by their deadline, watched by the cloud with no word from on board. Each step is told once. */
  overdue(): { voyage: string; tell: VoTell; late_s: number }[] {
    const out: { voyage: string; tell: VoTell; late_s: number }[] = [];
    for (const v of this.voyages) {
      if (v.state !== "under_way") continue;
      const late = this.now() - v.deadline;
      VO.voyage.late_steps_s.forEach((s, i) => { if (late >= s && !v.told.includes(i)) { v.told.push(i); out.push({ voyage: v.id, tell: VO.voyage.late_tells[i]!, late_s: late }); } });
    }
    return out;
  }

  /** Own vessels under way that stopped reporting, with when and where they were last seen, for the shore office only. */
  silent(positions: ReadonlyMap<string, readonly LocKept[]>, every_s: number, by: string): { vessel: string; last: number | null; place: LocPlace | null; why: "silent" | "battery" }[] {
    if (!this.may(by, "shore")) return [];
    return this.voyages.filter((v) => v.state === "under_way").flatMap((v) => {
      const last = (positions.get(v.vessel) ?? []).filter(voGood).at(-1), says = locSilence(last?.t ?? v.left!, every_s, this.now());
      return says === "reporting" ? [] : [{ vessel: v.vessel, last: last?.t ?? null, place: last ? voPos(last) : null, why: says }];
    });
  }

  // ---- the logbook
  write(e: { vessel: string; voyage?: string | null; t: number; kind: VoLogKind; note: string; by: string; corrects?: string }): VoRes {
    if (!this.vessel(e.vessel)) return voNo("no_vessel");
    if (!this.may(e.by, "record")) return voNo("not_allowed");
    if (!(VO.logbook.kinds as readonly string[]).includes(e.kind) || !e.note.trim()) return voNo("note_missing");
    const wrote = this.now();
    if (!voWhole(e.t) || e.t > wrote) return voNo("times");
    const before = this.log.filter((x) => x.vessel === e.vessel).at(-1)?.seal ?? VO_START;
    const line = { id: this.id("l"), vessel: e.vessel, voyage: e.voyage ?? null, t: e.t, wrote, kind: e.kind, note: e.note.trim(), by: e.by, late: wrote - e.t > VO.logbook.late_s, corrects: e.corrects ?? null, before };
    this.log.push({ ...line, seal: voSeal(line) });
    return { ok: true, id: line.id };
  }
  correct(entry: string, note: string, reason: string, by: string): VoRes {
    const was = this.log.find((x) => x.id === entry);
    if (!was) return voNo("no_entry");
    if (!reason.trim()) return voNo("reason_missing");
    if (this.log.some((x) => x.corrects === entry)) return voNo("already_corrected");
    return this.write({ vessel: was.vessel, voyage: was.voyage, t: was.t, kind: was.kind, note: `${note.trim()} (${reason.trim()})`, by, corrects: entry });
  }
  /** The first line that no longer fits the one before it, or null when the whole logbook holds. */
  logBroken(vessel: string): number | null {
    let before = VO_START;
    const mine = this.log.filter((x) => x.vessel === vessel);
    for (let i = 0; i < mine.length; i++) { const { seal, ...x } = mine[i]!; if (x.before !== before || voSeal(x) !== seal) return i; before = seal; }
    return null;
  }

  // ---- anchor and mooring watch, on board
  startWatch(w: { vessel: string; kind: VoWatch["kind"]; place: LocPlace; radius_m: number; by: string }): VoRes {
    if (!this.vessel(w.vessel)) return voNo("no_vessel");
    if (!this.may(w.by, "record")) return voNo("not_allowed");
    if (!voWhole(w.radius_m) || w.radius_m < VO.watch.radius_m[0] || w.radius_m > VO.watch.radius_m[1] || locZoneProblems({ shape: "circle", lat: w.place[0], lon: w.place[1], radius_m: w.radius_m }).length) return voNo("circle");
    for (const x of this.watches) if (x.vessel === w.vessel && x.to === null) x.to = this.now();
    const id = this.id("w");
    this.watches.push({ ...w, id, from: this.now(), to: null, alarms: [] });
    return { ok: true, id };
  }
  stopWatch(watch: string, by: string): VoRes {
    const w = this.watches.find((x) => x.id === watch);
    if (!w || w.to !== null) return voNo("no_watch");
    if (!this.may(by, "record")) return voNo("not_allowed");
    if (w.alarms.some((a) => a.answer === null)) return voNo("alarm_open");
    w.to = this.now();
    return { ok: true };
  }
  /** Reads the positions of the watch and gives every alarm still unanswered, with who it has reached by now. */
  readWatch(watch: string, kept: readonly LocKept[]): { alarm: VoAlarm; reached: string[] }[] {
    const w = this.watches.find((x) => x.id === watch);
    if (!w) return [];
    const now = this.now(), zone: LocZone = { shape: "circle", lat: w.place[0], lon: w.place[1], radius_m: w.radius_m };
    if (w.to === null) {
      const mine = kept.filter((x) => x.t >= w.from), add = (what: VoAlarm["what"], t: number): void => { if (!w.alarms.some((a) => a.what === what && a.t === t)) w.alarms.push({ id: this.id("a"), what, t, answer: null, by: null, answered: null }); };
      const sides = voSides(mine, (p) => locInZone(p, zone)), answered = (what: VoAlarm["what"]): VoAlarm[] => w.alarms.filter((a) => a.what === what && a.answered !== null);
      for (const s of sides) if (!s.inside) add("outside", s.t);
      // Answered but still outside, or still without a position: it sounds again until the circle is set anew or the watch can see.
      const out = sides.at(-1), last = answered("outside").at(-1);
      if (out && !out.inside && last && last.answered! >= out.t && !w.alarms.some((a) => a.what === "outside" && a.answer === null) && now - last.answered! >= VO.watch.again_s) add("outside", last.answered! + VO.watch.again_s);
      const seen = Math.max(mine.filter(voGood).at(-1)?.t ?? w.from, answered("blind").at(-1)?.answered ?? 0);
      if (now - seen >= VO.watch.blind_s && !w.alarms.some((a) => a.what === "blind" && a.answer === null)) add("blind", seen + VO.watch.blind_s);
    }
    return w.alarms.filter((a) => a.answer === null).map((alarm) => ({ alarm, reached: VO.watch.ladder.filter((_, i) => now - alarm.t >= VO.watch.ladder_s[i]!) }));
  }
  answerAlarm(watch: string, alarm: string, answer: string, by: string): VoRes {
    const a = this.watches.find((x) => x.id === watch)?.alarms.find((x) => x.id === alarm);
    if (!a || a.answer !== null) return voNo("no_alarm");
    if (!this.may(by, "record")) return voNo("not_allowed");
    if (!(VO.watch.answers as readonly string[]).includes(answer)) return voNo("answer");
    a.answer = answer; a.by = by; a.answered = this.now();
    return { ok: true };
  }

  // ---- man overboard
  /** One press by anyone, never refused. A second press while one is open is counted: it may be a second person. */
  overboard(vessel: string, kept: readonly LocKept[]): VoRes & { tell?: readonly string[]; again?: boolean } {
    if (!this.vessel(vessel)) return voNo("no_vessel");
    const open = this.overboards.find((m) => m.vessel === vessel && m.closed === null);
    if (open) { open.presses++; return { ok: true, id: open.id, again: true, tell: VO.overboard.tells }; }
    const t = this.now(), last = kept.filter((x) => x.state === "ok" && x.t <= t).at(-1), age_s = last ? t - last.t : null, id = this.id("m");
    this.overboards.push({ id, vessel, t, presses: 1, place: last ? voPos(last) : null, age_s, old: age_s === null || age_s > VO.overboard.old_position_s, outcome: null, by: null, closed: null });
    return { ok: true, id, again: false, tell: VO.overboard.tells };
  }
  wayBack(overboard: string, here: LocPlace): { distance_m: number; bearing: number; since_s: number; repeats: number } | null {
    const m = this.overboards.find((x) => x.id === overboard);
    if (!m || !m.place || m.closed !== null) return null;
    const since_s = this.now() - m.t;
    return { distance_m: locDistanceM(here, m.place), bearing: voBearing(here, m.place), since_s, repeats: Math.floor(since_s / VO.overboard.remind_s) };
  }
  closeOverboard(overboard: string, outcome: string, by: string): VoRes {
    const m = this.overboards.find((x) => x.id === overboard);
    if (!m || m.closed !== null) return voNo("not_open");
    const v = this.voyages.find((x) => x.vessel === m.vessel && (x.state === "under_way" || x.state === "in_port"));
    if (v ? !this.commands(by, v) : !this.may(by, "command")) return voNo("not_allowed");
    if (!(VO.overboard.outcomes as readonly string[]).includes(outcome)) return voNo("outcome");
    m.outcome = outcome; m.by = by; m.closed = this.now();
    this.write({ vessel: m.vessel, voyage: v?.id ?? null, t: m.t, kind: "incident", note: `man overboard: ${outcome}`, by });
    return { ok: true };
  }

  // ---- fuel, weather, areas and catches
  readFuel(vessel: string, t: number, ml: number, by: string, taken = false): VoRes {
    if (!this.vessel(vessel)) return voNo("no_vessel");
    if (!this.may(by, "record")) return voNo("not_allowed");
    if (!voWhole(ml) || !voWhole(t) || t > this.now()) return voNo("not_whole");
    this.fuel.push({ vessel, t, ml, taken, by });
    this.fuel.sort((a, b) => a.t - b.t);
    return { ok: true };
  }
  /** Fuel used between the first and the last reading inside the time; null without two readings. */
  fuelUsed(vessel: string, from: number, to: number): { ml: number; check: boolean } | null {
    const reads = this.fuel.filter((f) => f.vessel === vessel && !f.taken && f.t >= from && f.t <= to), a = reads[0], b = reads.at(-1);
    if (!a || !b || a === b) return null;
    const ml = a.ml + this.fuel.filter((f) => f.vessel === vessel && f.taken && f.t > a.t && f.t <= b.t).reduce((s, f) => s + f.ml, 0) - b.ml;
    return { ml: Math.max(0, ml), check: ml < 0 };
  }

  /** The weather partner's forecast, handed in. */
  setForecast(f: VoForecast): VoRes {
    if (!this.voyage(f.voyage)) return voNo("no_voyage");
    if (!f.source.trim()) return voNo("source_missing");
    if (!voWhole(f.made) || !f.hours.every((h) => voWhole(h.t) && voWhole(h.wind_mms) && voWhole(h.wave_mm))) return voNo("not_whole");
    this.forecasts = this.forecasts.filter((x) => x.voyage !== f.voyage);
    this.forecasts.push({ ...f, hours: [...f.hours].sort((a, b) => a.t - b.t) });
    return { ok: true };
  }
  weather(voyage: string): { answer: (typeof VO.weather.answers)[number]; at: number | null; over: ("wind" | "wave")[]; source: string | null; made: number | null } {
    const v = this.voyage(voyage)!, b = this.vessel(v.vessel)!, f = this.forecasts.find((x) => x.voyage === voyage), now = this.now(), W = VO.weather;
    const head = { source: f?.source ?? null, made: f?.made ?? null }, ahead = f?.hours.filter((h) => h.t >= now && h.t <= now + W.ahead_s) ?? [];
    const over = (h: { wind_mms: number; wave_mm: number }): ("wind" | "wave")[] => [...(b.wind_mms !== null && h.wind_mms > b.wind_mms ? ["wind" as const] : []), ...(b.wave_mm !== null && h.wave_mm > b.wave_mm ? ["wave" as const] : [])];
    const fresh = !!f && now - f.made <= W.stale_s, bad = fresh ? ahead.find((h) => over(h).length) : undefined;
    if (bad) return { answer: "return_to_port", at: bad.t, over: over(bad), ...head };
    // Only a forecast that reaches the whole way ahead, read against limits that were set, may say within the limits.
    const whole = fresh && (f!.hours.at(-1)?.t ?? 0) >= now + W.ahead_s && (f!.hours[0]?.t ?? Infinity) <= now + 3_600 && b.wind_mms !== null && b.wave_mm !== null;
    return { answer: whole ? "within_limits" : "unknown", at: null, over: [], ...head };
  }

  addArea(a: { name: string; kind: VoAreaKind; zone: LocZone; stay_s?: number; source: string; by: string }): VoRes {
    if (!this.may(a.by, "manage")) return voNo("not_allowed");
    if (!a.name.trim() || !a.source.trim()) return voNo("source_missing");
    const bad = locZoneProblems(a.zone);
    if (bad.length) return voNo("area_broken");
    const id = this.id("z");
    this.areas.push({ id, name: a.name.trim(), kind: a.kind, zone: a.zone, stay_s: a.stay_s ?? null, source: a.source.trim() });
    return { ok: true, id };
  }
  dropArea(id: string, by: string): VoRes { if (!this.may(by, "manage")) return voNo("not_allowed"); const n = this.areas.length; this.areas = this.areas.filter((a) => a.id !== id); return n > this.areas.length ? { ok: true, id } : voNo("no_area"); }
  areaMoves(kept: readonly LocKept[]): (LocMove & { area: string; kind: VoAreaKind })[] {
    return this.areas.flatMap((a) => locZoneMoves(kept, a.zone, a.stay_s).map((m) => ({ ...m, area: a.name, kind: a.kind }))).sort((a, b) => a.t - b.t);
  }

  addCatch(c: { voyage: string; species: string; kept_g: number; returned_g: number; place?: LocPlace; by: string }): VoRes & { check?: boolean } {
    const v = this.voyage(c.voyage);
    if (!v) return voNo("no_voyage");
    if (!this.aboard(c.by, v)) return voNo("not_allowed");
    if (!c.species.trim() || !voWhole(c.kept_g) || !voWhole(c.returned_g) || c.kept_g + c.returned_g === 0) return voNo("not_whole");
    if (v.state !== "under_way" && v.state !== "in_port") return voNo("state");
    const id = this.id("c"), check = !!c.place && this.areas.some((a) => a.kind === "protected" && locInZone(c.place!, a.zone));
    this.catches.push({ id, voyage: c.voyage, species: c.species.trim().toLowerCase(), name: c.species.trim(), kept_g: c.kept_g, returned_g: c.returned_g, t: this.now(), check, by: c.by });
    return { ok: true, id, check };
  }
  land(voyage: string, species: string, g: number, by: string): VoRes {
    const v = this.voyage(voyage);
    if (!v) return voNo("no_voyage");
    if (!this.aboard(by, v)) return voNo("not_allowed");
    if (!voWhole(g) || !species.trim()) return voNo("not_whole");
    this.landed.push({ voyage, species: species.trim().toLowerCase(), g, by });
    return { ok: true };
  }
  catchReport(voyage: string): { species: string; kept_g: number; returned_g: number; landed_g: number; check: boolean }[] {
    const c = this.catches.filter((x) => x.voyage === voyage), l = this.landed.filter((x) => x.voyage === voyage);
    return [...new Set([...c, ...l].map((x) => x.species))].sort().map((species) => {
      const sum = <T extends { species: string }>(a: T[], f: (x: T) => number): number => a.filter((x) => x.species === species).reduce((s, x) => s + f(x), 0);
      const kept_g = sum(c, (x) => x.kept_g), landed_g = sum(l, (x) => x.g);
      return { species, kept_g, returned_g: sum(c, (x) => x.returned_g), landed_g, check: (landed_g > 0 && Math.abs(landed_g - kept_g) * 10_000 > kept_g * VO.catches.differs_bp) || c.some((x) => x.species === species && x.check) };
    });
  }

  // ---- reports
  /** The day's report, drafted from the record since the last one. The skipper confirms it, and then it never changes. */
  noon(voyage: string, to: number, kept: readonly LocKept[], by: string): VoRes & { report?: VoNoon } {
    const v = this.voyage(voyage);
    if (!v || v.left === null) return voNo("no_voyage");
    if (!this.may(by, "record")) return voNo("not_allowed");
    const from = this.noons.filter((n) => n.voyage === voyage && n.confirmed).at(-1)?.to ?? v.left;
    if (!voWhole(to) || to <= from || to > this.now()) return voNo("times");
    const s = voSailed(kept, from, to), fuel = this.fuelUsed(v.vessel, from, to), eta = this.arrival(voyage, kept.filter((x) => x.t <= to));
    const port = this.portSeconds(v, from, to), sailing = to - from - port;
    const report: VoNoon = { id: this.id("n"), voyage, from, to, distance_m: s.distance_m, speed_mms: sailing > 0 ? Math.floor((s.distance_m * 1000) / sailing) : 0, gaps: s.gaps, fuel_ml: fuel?.ml ?? null, fuel_check: fuel?.check ?? false, left_m: eta?.left_m ?? null, arrives: eta?.at ?? null, confirmed: null };
    this.noons = this.noons.filter((n) => n.voyage !== voyage || n.confirmed);
    this.noons.push(report);
    return { ok: true, id: report.id, report };
  }
  confirmNoon(id: string, by: string): VoRes {
    const n = this.noons.find((x) => x.id === id), v = n && this.voyage(n.voyage);
    if (!n || !v || n.confirmed) return voNo("no_report");
    if (by !== v.skipper) return voNo("skipper_confirms");
    n.confirmed = by;
    return { ok: true };
  }
  private portSeconds(v: VoVoyage, from: number, to: number): number {
    return v.calls.reduce((s, c) => s + Math.max(0, Math.min(c.left ?? to, to) - Math.max(c.came, from)), 0);
  }
  voyageReport(voyage: string, kept: readonly LocKept[]): { distance_m: number; sailing_s: number; port_s: number; speed_mms: number; fuel_ml: number | null; fuel_check: boolean; ports: string[]; late_s: number; off_line: number; gaps: number; alarms: number; overboards: number } | null {
    const v = this.voyage(voyage);
    if (!v || v.left === null || v.ended === null) return null;
    const s = voSailed(kept, v.left, v.ended), port_s = this.portSeconds(v, v.left, v.ended), sailing_s = v.ended - v.left - port_s, fuel = this.fuelUsed(v.vessel, v.left, v.ended);
    const inside = (t: number): boolean => t >= v.left! && t <= v.ended!;
    return {
      distance_m: s.distance_m, sailing_s, port_s, speed_mms: sailing_s > 0 ? Math.floor((s.distance_m * 1000) / sailing_s) : 0, fuel_ml: fuel?.ml ?? null, fuel_check: fuel?.check ?? false, ports: v.calls.map((c) => c.port),
      late_s: Math.max(0, v.ended - v.deadline), off_line: this.offLine(voyage, kept).filter((m) => m.what === "left").length, gaps: s.gaps,
      alarms: this.watches.filter((w) => w.vessel === v.vessel).flatMap((w) => w.alarms).filter((a) => inside(a.t)).length, overboards: this.overboards.filter((m) => m.vessel === v.vessel && inside(m.t)).length,
    };
  }
}

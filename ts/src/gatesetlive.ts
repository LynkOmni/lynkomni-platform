/** What an owner or a manager sets in LynkGate (GATE UPDATE, master blueprint 90; catalog/gate.v1.json "setting_up"; the owner's rule of
 *  29 December 2026, claude/lynkomni-options-lynkgate.md piece 1): the site, its lanes, prices tried before they start, opening hours,
 *  keeping a lane open, the people and companies with their vehicles, groups with the same rights, many at once from a file, vehicles to
 *  look out for, and who is told. It stands on LiveGate, whose answers at the lanes follow at once. */
import { GATE_RULES } from "./gate.generated.js";
import { gtInHours, gtLocal, gtParkingPrice, gtParkingProblem, gtTollPrice, type GtHours, type GtParking, type GtPassage, type GtToll } from "./gate.js";
import { gtMark, LiveGate, type GtAccount, type GtAccountKind, type GtRes, type GtSite } from "./gatelive.js";

const SU = GATE_RULES.setting_up, sNo = (why: string): GtRes => ({ ok: false, why }), sWhole = (n: unknown, most = Number.MAX_SAFE_INTEGER): n is number => typeof n === "number" && Number.isSafeInteger(n) && n >= 0 && n <= most;
export interface SuGroup { id: string; name: string; hours: GtHours[] | null; per_day: number | null; /** The lanes they may use; null is all. */ lanes: string[] | null }
export interface SuRow { row: number; name: string; plate: string; tag: string; group: string; problem: "name" | "plate" | "group" | "twice" | null; added: boolean }
export const suHours = (h: readonly GtHours[]): boolean => h.every((x) => x.days.length > 0 && x.days.every((d) => sWhole(d, 6)) && sWhole(x.from_min, 1_440) && sWhole(x.to_min, 1_440) && x.from_min !== x.to_min);

export class LiveGateSetup {
  groups: SuGroup[] = [];
  report: SuRow[] | null = null;
  /** Who is told about an alert of a site, in this order. */
  told: string[] = [];
  private n = 0;
  constructor(public g: LiveGate) { g.rights = (account, lane) => { const x = this.group(g.account(account)?.group ?? ""); if (!x) return null; if (x.lanes && !x.lanes.includes(lane)) return "not_this_lane"; return x.hours && !x.hours.some((h) => gtInHours(h, g.now(), g.offset)) ? "outside_hours" : null; }; }
  private may(by: string): boolean { const r = this.g.people.find((p) => p.id === by)?.role; return !!r && (GATE_RULES.roles.manage as readonly string[]).includes(r); }
  private note(what: "site_set" | "people_set" | "held_open", by: string, ref: string): GtRes { this.g.log.push({ t: this.g.now(), what, by, ref }); return { ok: true, id: ref }; }

  // ---- the site
  site(id: string, x: { name?: string; spaces?: number | null; exit_min?: number; own_cars?: number; hours?: GtHours[] | null; say?: string }, by: string): GtRes {
    const s = this.g.site(id); if (!s) return sNo("no_site"); if (!this.may(by)) return sNo("not_allowed"); if (x.name !== undefined && !x.name.trim()) return sNo("name_missing");
    if ((x.spaces != null && !sWhole(x.spaces, 100_000)) || (x.exit_min !== undefined && !sWhole(x.exit_min, 120)) || (x.own_cars !== undefined && !sWhole(x.own_cars, 20))) return sNo("not_whole"); if (x.hours && !suHours(x.hours)) return sNo("times");
    if (x.name !== undefined) s.name = x.name.trim().slice(0, 60); if (x.spaces === null) delete s.spaces; else if (x.spaces !== undefined) s.spaces = x.spaces; if (x.exit_min !== undefined) s.exit_s = x.exit_min * 60;
    if (x.own_cars !== undefined) s.own_cars = x.own_cars; if (x.hours === null) delete s.hours; else if (x.hours) s.hours = x.hours; if (x.say !== undefined) { const w = x.say.trim().slice(0, 60); if (w) s.say = w; else delete s.say; } return this.note("site_set", by, id);
  }
  /** The longest a visitor's pass of this kind lasts here, in days; only shorter than LynkGate's own limit. */
  passDays(site: string, kind: string, days: number, by: string): GtRes {
    const s = this.g.site(site), R = GATE_RULES.pass, most = kind === "weekly" ? R.weekly_days : kind === "family" ? R.family_days : (R.max_days as Record<string, number>)[kind]; if (!s || most === undefined) return sNo("no_site"); if (!this.may(by)) return sNo("not_allowed"); if (!sWhole(days, most) || (!days && kind !== "weekly" && kind !== "family")) return sNo("not_whole");
    s.pass_days = { ...(s.pass_days ?? {}), [kind]: days }; return this.note("site_set", by, site);
  }
  // ---- prices
  /** What a stay of so many minutes would cost, before anything is changed. */
  tryPrice(p: GtParking, minutes: number): number | null { return gtParkingProblem(p) || !sWhole(minutes) ? null : gtParkingPrice(p, 0, minutes * 60, 0); }
  private bad(p: GtParking): GtRes | null { const w = gtParkingProblem(p); return w ? sNo(w === "price" ? "price_not_right" : w === "steps" ? "price_steps" : "price_day_max") : null; }
  /** A new price from now (`from` null) or from a time to come. Who is already inside keeps the old one. */
  price(site: string, p: GtParking, from: number | null, by: string): GtRes {
    const s = this.g.site(site); if (!s?.parking) return sNo("no_site"); if (!this.may(by)) return sNo("not_allowed"); const b = this.bad(p); if (b) return b; const t = this.g.now(), at = from ?? t; if (at < t) return sNo("times");
    const l = (s.prices ?? []).filter((x) => x.from !== at); if (l.filter((x) => x.from > t).length >= SU.prices_ahead) return sNo("too_many"); s.prices = [...l, { from: at, parking: p }].sort((a, b2) => a.from - b2.from); return this.note("site_set", by, site);
  }
  /** A price that has not started yet is taken back. */
  unprice(site: string, from: number, by: string): GtRes { const s = this.g.site(site); if (!s || !this.may(by)) return sNo("not_allowed"); if (from <= this.g.now() || !s.prices?.some((x) => x.from === from)) return sNo("already"); s.prices = s.prices.filter((x) => x.from !== from); return this.note("site_set", by, site); }
  /** A price for some days of the week, or for a holiday or an event between two times. */
  special(site: string, x: { name: string; days: number[]; from: number | null; until: number | null; parking: GtParking }, by: string): GtRes {
    const s = this.g.site(site); if (!s?.parking) return sNo("no_site"); if (!this.may(by)) return sNo("not_allowed"); if (!x.name.trim()) return sNo("name_missing"); const b = this.bad(x.parking); if (b) return b;
    if (!x.days.every((d) => sWhole(d, 6)) || (!x.days.length && (x.from === null || x.until === null)) || (x.from !== null && x.until !== null && x.until <= x.from)) return sNo("times"); if ((s.special ?? []).length >= SU.specials) return sNo("too_many");
    const id = `su${++this.n}`; s.special = [...(s.special ?? []), { id, name: x.name.trim().slice(0, 40), days: [...new Set(x.days)].sort(), from: x.from, until: x.until, parking: x.parking }]; this.note("site_set", by, site); return { ok: true, id };
  }
  unspecial(site: string, id: string, by: string): GtRes { const s = this.g.site(site); if (!s || !this.may(by)) return sNo("not_allowed"); s.special = (s.special ?? []).filter((x) => x.id !== id); return this.note("site_set", by, site); }

  // ---- tolls, distance and zones
  /** Every price is whole and not below nothing, weights rise, and a percent stays inside the register's limit. */
  private tollBad(p: GtToll): string | null {
    const all = [...Object.values(p.classes), ...Object.values(p.per_km ?? {}), ...(p.weight ?? []).map((w) => w.price), ...(p.max == null ? [] : [p.max])], most = GATE_RULES.toll.max_factor_bp, bps = [...(p.times ?? []).map((x) => x.bp), ...(p.space ?? []).map((x) => x.bp), ...Object.values(p.emission ?? {}), ...(p.trailer_bp === undefined ? [] : [p.trailer_bp])];
    if (!Object.keys(p.classes).length || !all.every((n) => sWhole(n, 1_000_000_000)) || Object.keys({ ...p.classes, ...p.per_km }).some((c) => !(GATE_RULES.classes as readonly string[]).includes(c))) return "price_not_right"; if (!bps.every((b) => sWhole(b, most))) return "price_factor"; if (p.times?.length && !suHours(p.times)) return "times";
    const w = p.weight ?? []; return w.some((x, i) => (x.up_to_g === null) !== (i === w.length - 1) || (i > 0 && x.up_to_g !== null && x.up_to_g <= w[i - 1]!.up_to_g!)) ? "price_steps" : null;
  }
  private tollPlan(p: GtToll): boolean { return (!p.weight?.length || this.g.has("weight")) && (!(p.times?.length || p.space?.length) || this.g.has("dynamic")) && (!p.emission || this.g.has("emission")); }
  tryToll(p: GtToll, x: GtPassage): number | null { return this.tollBad(p) || !Object.hasOwn(p.classes, x.cls) ? null : gtTollPrice({ ...p, offset_s: this.g.offset }, x).price; }
  /** A new toll from now (`from` null) or from a time to come; a passage pays the price of its own moment. */
  toll(site: string, p: GtToll, from: number | null, by: string): GtRes {
    const s = this.g.site(site); if (!s?.toll) return sNo("no_site"); if (!this.may(by)) return sNo("not_allowed"); const b = this.tollBad(p); if (b) return sNo(b); if (!this.tollPlan(p)) return sNo("higher_plan"); const t = this.g.now(), at = from ?? t; if (at < t) return sNo("times");
    const l = (s.tolls ?? []).filter((x) => x.from !== at); if (l.filter((x) => x.from > t).length >= SU.prices_ahead) return sNo("too_many"); s.tolls = [...l, { from: at, toll: p }].sort((x, y) => x.from - y.from); return this.note("site_set", by, site);
  }
  untoll(site: string, from: number, by: string): GtRes { const s = this.g.site(site); if (!s || !this.may(by)) return sNo("not_allowed"); if (from <= this.g.now() || !s.tolls?.some((x) => x.from === from)) return sNo("already"); s.tolls = s.tolls.filter((x) => x.from !== from); return this.note("site_set", by, site); }
  /** When a zone costs money; without hours it would charge nobody, so one stays. */
  zone(site: string, hours: GtHours[], by: string): GtRes { const s = this.g.site(site); if (s?.kind !== "zone") return sNo("no_site"); if (!this.may(by)) return sNo("not_allowed"); if (!hours.length) return sNo("last_one"); if (!suHours(hours)) return sNo("times"); s.zone = hours; return this.note("site_set", by, site); }
  /** One more site; it opens nothing before it has lanes. */
  addSite(x: Omit<GtSite, "id">, by: string): GtRes { const b = x.toll ? this.tollBad(x.toll) : null; if (b) return sNo(b); if (x.spaces !== undefined && !sWhole(x.spaces, 100_000)) return sNo("not_whole"); if (x.zone && !suHours(x.zone)) return sNo("times"); const r = this.g.addSite({ ...x, name: x.name.trim().slice(0, 60) }, by); if (r.ok) this.note("site_set", by, r.id!); return r; }

  // ---- lanes
  lane(id: string, x: { name?: string; types?: string[] }, by: string): GtRes {
    const l = this.g.lane(id); if (!l) return sNo("no_lane"); if (!this.may(by)) return sNo("not_allowed"); if (x.name !== undefined && !x.name.trim()) return sNo("name_missing");
    if (x.types) { const all = Object.keys(GATE_RULES.types); if (!x.types.length || x.types.some((t) => !all.includes(t))) return sNo("types"); if (x.types.some((t) => !this.g.has(t as never))) return sNo("higher_plan"); l.types = [...new Set(x.types)] as typeof l.types; }
    if (x.name !== undefined) l.name = x.name.trim().slice(0, 30); return this.note("site_set", by, id);
  }
  /** A lane goes only while nobody stands at it, and never the site's last way out: somebody inside must always be able to leave. */
  dropLane(id: string, by: string): GtRes {
    const l = this.g.lane(id); if (!l) return sNo("no_lane"); if (!this.may(by)) return sNo("not_allowed"); if (this.g.waitingAt(id) || l.turn || l.urgent) return sNo("somebody"); if (l.dir === "out" && this.g.lanes.filter((q) => q.site === l.site && q.dir === "out" && q.people === l.people).length < 2) return sNo("last_way_out");
    this.g.lanes = this.g.lanes.filter((q) => q !== l); this.g.holds = this.g.holds.filter((h) => h.lane !== id); for (const x of this.groups) if (x.lanes) x.lanes = x.lanes.filter((q) => q !== id); return this.note("site_set", by, id);
  }
  /** Keeps a lane open: for some hours from now, or every week at the same time. */
  hold(lane: string, x: { hours?: number; weekly?: GtHours; note: string }, by: string): GtRes {
    if (!this.g.lane(lane)) return sNo("no_lane"); if (!this.may(by)) return sNo("not_allowed"); if (!x.note.trim()) return sNo("reason_missing"); if (x.weekly ? !suHours([x.weekly]) : !(SU.hold_hours as readonly number[]).includes(x.hours ?? 0)) return sNo("times");
    const id = `sh${++this.n}`, t = this.g.now(); this.g.holds.push({ id, lane, from: t, until: x.weekly ? null : t + x.hours! * 3_600, weekly: x.weekly ?? null, note: x.note.trim().slice(0, 100), by }); this.note("held_open", by, id); return { ok: true, id };
  }
  letGo(id: string, by: string): GtRes { if (!this.may(by)) return sNo("not_allowed"); if (!this.g.holds.some((h) => h.id === id)) return sNo("already"); this.g.holds = this.g.holds.filter((h) => h.id !== id); return this.note("held_open", by, id); }
  /** The holds of a site that run or come back; those that are over fall away. */
  holding(site: string): LiveGate["holds"] { const t = this.g.now(); this.g.holds = this.g.holds.filter((h) => h.until === null || h.until > t); return this.g.holds.filter((h) => this.g.lane(h.lane)?.site === site); }

  // ---- people and companies
  person(x: { site: string; name: string; kind: GtAccountKind; plate?: string; tag?: string; group?: string; until?: number }, by: string): GtRes {
    if (!x.name.trim()) return sNo("name_missing"); if (x.group && !this.group(x.group)) return sNo("no_group"); if (x.until !== undefined && x.until <= this.g.now()) return sNo("times");
    const r = this.g.addAccount({ name: x.name.trim().slice(0, 60), kind: x.kind, site: x.site, plates: x.plate?.trim() ? [x.plate] : [], tags: x.tag?.trim() ? [x.tag] : [], ...(x.until === undefined ? {} : { until: x.until }) }, by); if (r.ok) { this.g.account(r.id!)!.group = x.group || null; this.note("people_set", by, r.id!); } return r;
  }
  private acc(id: string, by: string): GtAccount | GtRes { const a = this.g.account(id); return !a || a.closed ? sNo("no_account") : !this.may(by) ? sNo("not_allowed") : a; }
  change(id: string, x: { name?: string; group?: string | null; until?: number | null; hours?: GtHours[] | null; per_day?: number | null }, by: string): GtRes {
    const a = this.acc(id, by); if ("ok" in a) return a; if (x.name !== undefined && !x.name.trim()) return sNo("name_missing"); if (x.group && !this.group(x.group)) return sNo("no_group"); if ((x.per_day != null && !sWhole(x.per_day, 1_000)) || (x.until != null && !sWhole(x.until))) return sNo("not_whole"); if (x.hours && !suHours(x.hours)) return sNo("times"); if ((x.hours || x.per_day != null) && !this.g.has("fleet")) return sNo("higher_plan");
    if (x.name !== undefined) a.name = x.name.trim().slice(0, 60); if (x.group !== undefined) a.group = x.group || null; if (x.until !== undefined) a.until = x.until; if (x.hours !== undefined) a.hours = x.hours; if (x.per_day !== undefined) a.per_day = x.per_day; return this.note("people_set", by, id);
  }
  /** Another vehicle or tag. The whole is never kept, only its one-way code and its last two signs. */
  vehicle(id: string, what: "plates" | "tags", text: string, by: string): GtRes {
    const a = this.acc(id, by); if ("ok" in a) return a; const c = this.g.codeOf(text); if (!c) return sNo("plate"); if (this.g.accounts.some((q) => !q.closed && (q.site === null || a.site === null || q.site === a.site) && q[what].includes(c))) return sNo("already_there");
    a[what].push(c); a.marks = { ...(a.marks ?? {}), [c]: gtMark(text) }; return this.note("people_set", by, id);
  }
  /** A vehicle was sold or a tag was lost: it opens nothing any more, from this moment. */
  gone(id: string, what: "plates" | "tags", i: number, by: string): GtRes { const a = this.acc(id, by); if ("ok" in a) return a; const c = a[what][i]; if (!c) return sNo("already"); a[what].splice(i, 1); if (a.marks) delete a.marks[c]; return this.note("people_set", by, id); }
  /** Somebody moves out: the account ends, and so does every pass they gave that is still to come. */
  leave(id: string, by: string): GtRes { const r = this.g.closeAccount(id, by); if (r.ok) this.note("people_set", by, id); return r; }
  find(site: string, text: string): GtAccount[] { const q = text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase().trim(), c = text.trim() ? this.g.codeOf(text) : null; return this.g.accounts.filter((a) => !a.closed && (a.site === null || a.site === site) && (!q || a.name.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase().includes(q) || (!!c && (a.plates.includes(c) || a.tags.includes(c))))); }
  group(id: string): SuGroup | undefined { return this.groups.find((x) => x.id === id); }
  /** A group is made or changed; the change counts for all its people at once. */
  setGroup(x: { id?: string; name: string; hours: GtHours[] | null; lanes: string[] | null }, by: string): GtRes {
    if (!this.may(by)) return sNo("not_allowed"); if (!x.name.trim()) return sNo("name_missing"); if (x.hours && !suHours(x.hours)) return sNo("times"); if (x.lanes && (!x.lanes.length || x.lanes.some((l) => !this.g.lane(l)))) return sNo("no_lane"); const was = x.id ? this.group(x.id) : undefined, name = x.name.trim().slice(0, 40);
    if (this.groups.some((q) => q !== was && q.name.toLowerCase() === name.toLowerCase())) return sNo("already_there"); if (was) { Object.assign(was, { name, hours: x.hours, lanes: x.lanes }); return this.note("people_set", by, was.id); }
    const id = `sg${++this.n}`; this.groups.push({ id, name, hours: x.hours, per_day: null, lanes: x.lanes }); return this.note("people_set", by, id);
  }
  dropGroup(id: string, by: string): GtRes { if (!this.may(by)) return sNo("not_allowed"); if (this.g.accounts.some((a) => !a.closed && a.group === id)) return sNo("in_use"); this.groups = this.groups.filter((x) => x.id !== id); return this.note("people_set", by, id); }

  // ---- many at once
  /** Rows of name, plate, tag and group, from a spreadsheet; the first row may be the headings. Nothing is added yet. */
  read(rows: readonly (readonly string[])[], site: string): SuRow[] {
    const seen = new Set<string>(), l = rows.slice(0, SU.rows + 1).filter((r) => r.some((c) => c.trim())), body = l.length && this.head(l[0]!) ? l.slice(1) : l;
    this.report = body.slice(0, SU.rows).map((r, i): SuRow => {
      const [name = "", plate = "", tag = "", group = ""] = r.map((c) => c.trim()), codes = [plate, tag].filter(Boolean).map((c) => this.g.codeOf(c)), g = group ? this.groups.find((x) => x.name.toLowerCase() === group.toLowerCase()) : undefined;
      const problem = !name ? "name" : !codes.length || codes.some((c) => !c) ? "plate" : group && !g ? "group" : codes.some((c) => seen.has(c!)) || this.g.accounts.some((a) => !a.closed && (a.site === null || a.site === site) && codes.some((c) => a.plates.includes(c!) || a.tags.includes(c!))) ? "twice" : null; for (const c of codes) if (c) seen.add(c);
      return { row: i + 1, name, plate, tag, group: g?.id ?? "", problem, added: false };
    }); return this.report;
  }
  private head(r: readonly string[]): boolean { return /plate|tag|name|matr|plaque|kenn|placa/i.test(r.join(" ")) && !/\d/.test(r.join("")); }
  /** Adds every good row; the others stay in the report with why. */
  join(site: string, by: string): GtRes & { added?: number } { if (!this.may(by)) return sNo("not_allowed"); if (!this.report) return sNo("already"); let n = 0; for (const r of this.report) if (!r.problem && !r.added) { const x = this.person({ site, name: r.name, kind: "allowed", plate: r.plate, tag: r.tag, ...(r.group ? { group: r.group } : {}) }, by); if (x.ok) { r.added = true; n++; r.plate = ""; r.tag = ""; } } return { ok: true, added: n }; }

  // ---- vehicles to look out for, and who is told
  unlook(code: string, by: string): GtRes { if (!this.may(by)) return sNo("not_allowed"); this.g.watch = this.g.watch.filter((w) => w.code !== code); return this.note("people_set", by, "watch"); }
  setTold(l: string[], by: string): GtRes { if (!this.may(by)) return sNo("not_allowed"); if (!l.length) return sNo("last_one"); if (l.some((p) => !this.g.people.some((q) => q.id === p)) || new Set(l).size !== l.length) return sNo("no_person"); this.told = [...l]; return { ok: true }; }
  /** Whether the site is open at a time, by its own opening hours. */
  openAt(s: GtSite, t: number): boolean { return !s.hours || s.hours.some((h) => gtInHours(h, t, this.g.offset)); }
  /** The day of the week (Monday is 0) and the minute at the place. */
  local(t: number): [number, number] { return gtLocal(t, this.g.offset); }
}

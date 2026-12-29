/** LynkMap's service (MAP, owner 24 December 2026; rules in catalog/map.v1.json): places and doors with no street name, search that
 *  forgives, areas with prices, links that end, sharing where I am, road news, corrections checked by a second person, claims,
 *  protected places and a person's own history. It works on its own; other services hand their places in as doors and read back only
 *  what they may. No customer's name or contact is kept here, and no event ever carries a position. Times are UTC seconds. */
import { MAP_REG } from "./map.generated.js";
import { locDistanceMm, locInZone, locZoneProblems } from "./location.js";
import type { LocPlace } from "./location.js";
import { mpAreaM2, mpFold, mpPlaceOk, mpPlus, mpRead } from "./mapgeo.js";
import { mpNews } from "./mapnet.js";
import type { MpReport, MpReportKind } from "./mapnet.js";

export type MpRole = (typeof MAP_REG.roles.look)[number];
export type MpTier = keyof typeof MAP_REG.plans;
export type MpPlaceKind = (typeof MAP_REG.places.kinds)[number];
export interface MpRes { ok: boolean; why?: string; id?: string }
/** Hours of one week day (0 is Sunday): minutes after local midnight; a close after midnight is above 1440. */
export interface MpHours { day: number; open: number; close: number }
/** What a business says about its place on the map for everyone (mapbiz.ts). off: closed from one day to another, both days included. */
export interface MpBiz { offers: string[]; phone?: string; books?: boolean; has?: (typeof MAP_REG.card.has)[number][]; off?: { from: string; to: string } }
export interface MpSpot { id: string; kind: MpPlaceKind; name: string; names: Record<string, string>; nicknames: string[]; at: LocPlace; gate: LocPlace | null; floor: string | null; landmark: string | null; note: string | null; photo: string | null; hours: MpHours[] | null; seen_at: number; public: boolean; by: string; v: number; from: string; biz?: MpBiz }
export interface MpArea { id: string; name: string; kind: (typeof MAP_REG.areas.kinds)[number]; points: LocPlace[]; price: { minor: number; currency: string } | null; m2: number }
export interface MpFix2 { id: string; kind: (typeof MAP_REG.corrections.kinds)[number]; target: string; say: string; change: Record<string, unknown> | null; by: string; t: number; state: (typeof MAP_REG.corrections.states)[number]; held: boolean; decided_by: string | null; decided_at: number | null; why: string | null; before: Record<string, unknown> | null }

const mpNo = (why: string): MpRes => ({ ok: false, why });
/** How many letters differ, giving up above the limit. */
export function mpDiffer(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i), before: number[] = [];
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      let v = Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, before[j - 2]! + 1);
      next.push(v);
    }
    if (Math.min(...next) > max) return max + 1;
    before = row; row = next;
  }
  return row[b.length]!;
}
export function mpOpen(h: readonly MpHours[] | null, t: number, offset_min: number): boolean | null {
  if (!h) return null;
  const local = Math.floor(t / 60) + offset_min, day = new Date(local * 60_000).getUTCDay(), min = ((local % 1440) + 1440) % 1440;
  return h.some((x) => (x.day === day && min >= x.open && min < x.close) || (x.day === (day + 6) % 7 && min + 1440 < x.close));
}

export class LiveMap {
  places: MpSpot[] = []; areas: MpArea[] = []; fixes: MpFix2[] = [];
  private raw: { road: string; kind: MpReportKind; t: number; by: string; gone?: boolean; checker?: boolean }[] = [];
  private links: { digest: string; place: string; ends: number; by: string; views: number; off: boolean }[] = [];
  private sharing: { id: string; who: string; ends: number; at: LocPlace | null; t: number; off: boolean; to: string[]; meet: string | null }[] = [];
  private meets: { id: string; asked: string[]; yes: Set<string>; ends: number; by: string }[] = [];
  readonly hidden = new Set<string>();
  readonly log: { t: number; by: string; did: string; what: string }[] = [];
  private n = 0;
  style: { choice: (typeof MAP_REG.styles)[number] | null } = { choice: null };

  /** digest: the one way of keeping a link's code; checked: LynkCheck's answer to a claim (null while it waits). */
  constructor(public people: { id: string; role: MpRole }[], public tier: MpTier, public now: () => number, private door: { digest: (s: string) => string; code: () => string; checked?: (place: string, business: string) => "passed" | "not_passed" | "please_check" | "waiting"; doorsOf?: () => readonly MpSpot[] }) {}

  private may(who: string, what: keyof typeof MAP_REG.roles): boolean { return (MAP_REG.roles[what] as readonly string[]).includes(this.people.find((p) => p.id === who)?.role ?? ""); }
  private note(by: string, did: string, what: string): void { this.log.push({ t: this.now(), by, did, what }); }
  private get plan(): { people: number; places: number; areas: number | null } { return MAP_REG.plans[this.tier]; }
  styleFor(darkDevice: boolean): (typeof MAP_REG.styles)[number] { return this.style.choice ?? (darkDevice ? "dark" : "standard"); }

  addPerson(id: string, role: MpRole, by: string): MpRes {
    if (!this.may(by, "people")) return mpNo("not_allowed");
    if (this.people.some((p) => p.id === id)) return mpNo("already_there");
    if (this.people.length >= this.plan.people) return mpNo("plan_people");
    this.people.push({ id, role }); this.note(by, "person_added", id);
    return { ok: true, id };
  }

  // ---- places and doors
  place(id: string): MpSpot | undefined { return this.places.find((p) => p.id === id); }
  add(x: { kind: MpPlaceKind; name: string; at: LocPlace; by: string; names?: Record<string, string>; nicknames?: string[]; gate?: LocPlace; floor?: string; landmark?: string; note?: string; photo?: string; hours?: MpHours[]; public?: boolean; from?: string }): MpRes {
    const r = MAP_REG.places, name = x.name.trim();
    if (!this.may(x.by, "edit")) return mpNo("not_allowed");
    if (this.places.length >= this.plan.places) return mpNo("plan_places");
    if (!mpPlaceOk(x.at) || (x.gate && !mpPlaceOk(x.gate))) return mpNo("place");
    if (!name || name.length > r.name_max || (x.note?.length ?? 0) > r.note_max || (x.nicknames?.length ?? 0) > r.nicknames_max) return mpNo("name");
    if (x.hours?.some((h) => !Number.isSafeInteger(h.open) || h.day < 0 || h.day > 6 || h.open < 0 || h.close <= h.open || h.close > 2880)) return mpNo("hours");
    if (this.places.some((p) => mpFold(p.name) === mpFold(name) && locDistanceMm(p.at, x.at) < 25_000)) return mpNo("already_there");
    const id = `p${++this.n}`;
    this.places.push({ id, kind: x.kind, name, names: x.names ?? {}, nicknames: x.nicknames ?? [], at: x.at, gate: x.gate ?? null, floor: x.floor ?? null, landmark: x.landmark?.trim() || null, note: x.note?.trim() || null, photo: x.photo ?? null, hours: x.hours ?? null, seen_at: this.now(), public: x.public ?? false, by: x.by, v: 1, from: x.from ?? "typed" });
    this.note(x.by, "place_added", id);
    return { ok: true, id };
  }
  change(id: string, x: Partial<Pick<MpSpot, "name" | "at" | "gate" | "floor" | "landmark" | "note" | "hours" | "nicknames" | "photo" | "public">>, by: string, v: number): MpRes {
    const p = this.place(id);
    if (!p) return mpNo("no_place");
    if (!this.may(by, "edit")) return mpNo("not_allowed");
    if (v !== p.v) return mpNo("changed_meanwhile");
    if ((x.at && !mpPlaceOk(x.at)) || (x.gate && !mpPlaceOk(x.gate))) return mpNo("place");
    if (x.name !== undefined && !x.name.trim()) return mpNo("name");
    Object.assign(p, x); p.v++; p.seen_at = this.now();
    this.note(by, "place_changed", id);
    return { ok: true, id };
  }
  /** A business says what people see of its place, and with that shows it on the map. */
  setBiz(id: string, biz: MpBiz, hours: MpHours[], by: string): MpRes { const p = this.place(id); if (!p) return mpNo("no_place"); const r = this.change(id, { hours: hours.length ? hours : null, public: true }, by, p.v); if (r.ok) p.biz = biz; return r; }
  remove(id: string, by: string): MpRes {
    if (!this.may(by, "edit")) return mpNo("not_allowed");
    const i = this.places.findIndex((p) => p.id === id);
    if (i < 0) return mpNo("no_place");
    this.places.splice(i, 1); this.links.forEach((l) => { if (l.place === id) l.off = true; });
    this.note(by, "place_removed", id);
    return { ok: true };
  }
  /** Everything a stranger needs to find the door: its code, the landmark, the gate and the last metres. Refused when only a pin is there. */
  doorway(id: string): { code: string; at: LocPlace; landmark: string | null; note: string | null; floor: string | null; photo: string | null; gate_m: number } | null {
    const p = this.place(id);
    if (!p || !(p.landmark || p.note || p.gate)) return null;
    const at = p.gate ?? p.at;
    return { code: mpPlus(at, 11), at, landmark: p.landmark, note: p.note, floor: p.floor, photo: p.photo, gate_m: Math.round(locDistanceMm(at, p.at) / 1000) };
  }
  /** The gate, learned from deliveries that were confirmed there, only with the business's yes. */
  learnGate(id: string, confirmed: readonly LocPlace[], yes: boolean): MpRes {
    const p = this.place(id), min = MAP_REG.learn.min_vehicles;
    if (!p) return mpNo("no_place");
    if (!yes) return mpNo("no_consent");
    const near = confirmed.filter((c) => locDistanceMm(c, p.at) <= 300_000);
    if (near.length < min) return mpNo("not_enough");
    const mid = (k: 0 | 1): number => { const s = near.map((c) => c[k]).sort((a, b) => a - b); return s[s.length >> 1]!; };
    p.gate = [mid(0), mid(1)]; p.v++; this.note("system", "gate_learned", id);
    return { ok: true, id };
  }

  /** Words, nicknames, landmarks, spelling mistakes, coordinates and codes; nearest first among equals. */
  search(text: string, near: LocPlace | null, limit = 10): { place: MpSpot | null; at: LocPlace; how: string; m: number | null; score: number }[] {
    const read = mpRead(text, near);
    if (read) return [{ place: null, at: read.place, how: read.how, m: near ? Math.round(locDistanceMm(near, read.place) / 1000) : null, score: 100 }];
    const q = mpFold(text).split(" ").filter(Boolean), out: { place: MpSpot; at: LocPlace; how: string; m: number | null; score: number }[] = [];
    if (!q.length) return [];
    for (const p of [...this.places, ...(this.door.doorsOf?.() ?? [])]) {
      if (this.hidden.has(p.id)) continue;
      let best = 0, how = "name";
      for (const [w, s] of [["name", p.name], ...Object.values(p.names).map((x) => ["name", x]), ...p.nicknames.map((x) => ["nickname", x]), ["landmark", p.landmark ?? ""], ["note", p.note ?? ""], ["kind", p.kind.replace("_", " ")]] as [string, string][]) {
        const words = mpFold(s).split(" ").filter(Boolean);
        if (!words.length) continue;
        let sum = 0;
        for (const x of q) { let one = 0; for (const y of words) { const max = x.length < 4 ? 0 : x.length < 8 ? 1 : 2; one = Math.max(one, x === y ? 100 : y.startsWith(x) && x.length > 1 ? 85 : max && mpDiffer(x, y, max) <= max ? 70 : 0); } if (!one) { sum = 0; break; } sum += one; }
        const score = Math.floor(sum / q.length) - (w === "name" || w === "nickname" ? 0 : 10);
        if (score > best) { best = score; how = w; }
      }
      if (best > 0) out.push({ place: p, at: p.gate ?? p.at, how, m: near ? Math.round(locDistanceMm(near, p.gate ?? p.at) / 1000) : null, score: best });
    }
    return out.sort((a, b) => b.score - a.score || (a.m ?? 0) - (b.m ?? 0) || (a.place.id < b.place.id ? -1 : 1)).slice(0, limit);
  }
  /** Nearest help. Open now first; unknown hours come after the open ones and say so. */
  help(kind: (typeof MAP_REG.places.help)[number], near: LocPlace, offset_min: number): { place: MpSpot; m: number; open: boolean | null; seen_days: number }[] {
    const rank = (o: boolean | null): number => (o ? 0 : o === null ? 1 : 2);
    return this.places.filter((p) => p.kind === kind && !this.hidden.has(p.id)).map((place) => ({ place, m: Math.round(locDistanceMm(near, place.at) / 1000), open: mpOpen(place.hours, this.now(), offset_min), seen_days: Math.floor((this.now() - place.seen_at) / 86_400) })).sort((a, b) => rank(a.open) - rank(b.open) || a.m - b.m);
  }

  // ---- links that end, and sharing where I am
  share(id: string, by: string, days: number = MAP_REG.address.share_default_days): MpRes & { code?: string; ends?: number } {
    const [lo, hi] = MAP_REG.address.share_days, p = this.place(id);
    if (!p) return mpNo("no_place");
    if (p.by !== by && !this.may(by, "edit")) return mpNo("not_allowed");
    if (!Number.isSafeInteger(days) || days < lo || days > hi) return mpNo("days");
    if (!this.doorway(id)) return mpNo("nothing_to_look_for");
    const code = this.door.code(), ends = this.now() + days * 86_400;
    this.links.push({ digest: this.door.digest(code), place: id, ends, by, views: 0, off: false });
    this.note(by, "place_shared", id);
    return { ok: true, id, code, ends };
  }
  openLink(code: string): { ok: true; door: NonNullable<ReturnType<LiveMap["doorway"]>>; name: string; ends: number } | { ok: false; why: "gone" } {
    const d = this.door.digest(code), l = this.links.find((x) => x.digest === d && !x.off && x.ends > this.now()), door = l && !this.hidden.has(l.place) ? this.doorway(l.place) : null;
    if (!l || !door) return { ok: false, why: "gone" };
    l.views++;
    return { ok: true, door, name: this.place(l.place)!.name, ends: l.ends };
  }
  stopLinks(id: string, by: string): number { const p = this.place(id); if (!p || (p.by !== by && !this.may(by, "edit"))) return 0; let k = 0; for (const l of this.links) if (l.place === id && !l.off && l.ends > this.now()) { l.off = true; k++; } if (k) this.note(by, "links_stopped", id); return k; }

  shareMe(who: string, seconds: number, meet: string | null = null, to: readonly string[] = []): MpRes {
    if (!Number.isSafeInteger(seconds) || seconds < 60 || seconds > MAP_REG.live_share.max_s) return mpNo("how_long");
    const id = `s${++this.n}`; this.sharing.push({ id, who, ends: this.now() + seconds, at: null, t: 0, off: false, meet, to: [...to] });
    return { ok: true, id };
  }
  iAm(id: string, who: string, at: LocPlace): MpRes { const s = this.sharing.find((x) => x.id === id); if (!s || s.who !== who || s.off || s.ends <= this.now()) return mpNo("ended"); if (!mpPlaceOk(at)) return mpNo("place"); s.at = at; s.t = this.now(); return { ok: true }; }
  whereIs(id: string): { at: LocPlace; age_s: number; ends: number } | null { const s = this.sharing.find((x) => x.id === id); if (!s) return null; if (s.off || s.ends <= this.now()) { s.at = null; return null; } return s.at ? { at: s.at, age_s: this.now() - s.t, ends: s.ends } : null; }
  stopMe(id: string, who: string): boolean { const s = this.sharing.find((x) => x.id === id && x.who === who); if (!s) return false; s.off = true; s.at = null; return true; }

  /** A meeting: nobody's place is used before every person said yes, and it ends by itself. */
  meet(by: string, people: readonly string[], seconds: number): MpRes {
    const all = [...new Set([by, ...people])], r = MAP_REG.live_share;
    if (all.length < 2 || all.length > r.meet_max) return mpNo("people");
    if (seconds < 300 || seconds > r.meet_max_s) return mpNo("how_long");
    const id = `m${++this.n}`; this.meets.push({ id, asked: all, yes: new Set([by]), ends: this.now() + seconds, by });
    return { ok: true, id };
  }
  meetYes(id: string, who: string, yes: boolean): MpRes { const m = this.meets.find((x) => x.id === id); if (!m || m.ends <= this.now() || !m.asked.includes(who)) return mpNo("ended"); if (yes) m.yes.add(who); else m.yes.delete(who); return { ok: true }; }
  /** The fairest place among those offered: the longest trip of anyone is the shortest it can be. */
  meetAt(id: string, spots: readonly { id: string; seconds: Readonly<Record<string, number>> }[]): MpRes & { longest_s?: number } {
    const m = this.meets.find((x) => x.id === id);
    if (!m || m.ends <= this.now()) return mpNo("ended");
    if (m.asked.some((p) => !m.yes.has(p))) return mpNo("waiting_for_yes");
    const can = spots.filter((s) => m.asked.every((p) => Number.isSafeInteger(s.seconds[p]))).map((s) => ({ id: s.id, longest: Math.max(...m.asked.map((p) => s.seconds[p]!)), all: m.asked.reduce((x, p) => x + s.seconds[p]!, 0) })).sort((a, b) => a.longest - b.longest || a.all - b.all);
    return can[0] ? { ok: true, id: can[0].id, longest_s: can[0].longest } : mpNo("no_way");
  }

  // ---- areas
  addArea(x: { name: string; kind: MpArea["kind"]; points: LocPlace[]; price?: { minor: number; currency: string }; by: string }): MpRes {
    if (!this.may(x.by, "areas")) return mpNo("not_allowed");
    if (this.plan.areas !== null && this.areas.length >= this.plan.areas) return mpNo("plan_areas");
    if (!x.name.trim()) return mpNo("name");
    const bad = locZoneProblems({ shape: "polygon", points: x.points });
    if (bad.length) return mpNo(bad[0]!);
    if (x.kind === "delivery" ? !x.price : !!x.price) return mpNo("price");
    if (x.price && (!Number.isSafeInteger(x.price.minor) || x.price.minor < 0 || !/^[A-Z]{3}$/.test(x.price.currency))) return mpNo("price");
    const id = `a${++this.n}`; this.areas.push({ id, name: x.name.trim(), kind: x.kind, points: x.points, price: x.price ?? null, m2: mpAreaM2(x.points) });
    this.note(x.by, "area_added", id);
    return { ok: true, id };
  }
  removeArea(id: string, by: string): MpRes {
    if (!this.may(by, "areas")) return mpNo("not_allowed"); const i = this.areas.findIndex((a) => a.id === id); if (i < 0) return mpNo("not_there");
    this.areas.splice(i, 1); this.note(by, "area_removed", id); return { ok: true, id };
  }
  /** What delivery to a door costs here: the cheaper of two that overlap, named; a no-go area wins; nothing is guessed outside. */
  deliverTo(at: LocPlace, currency: string): { ok: true; area: string; name: string; minor: number; currency: string } | { ok: false; why: "outside" | "no_go" } {
    const here = this.areas.filter((a) => locInZone(at, { shape: "polygon", points: a.points }));
    if (here.some((a) => a.kind === "no_go")) return { ok: false, why: "no_go" };
    const d = here.filter((a) => a.kind === "delivery" && a.price!.currency === currency).sort((a, b) => a.price!.minor - b.price!.minor || (a.id < b.id ? -1 : 1))[0];
    return d ? { ok: true, area: d.id, name: d.name, minor: d.price!.minor, currency } : { ok: false, why: "outside" };
  }

  // ---- road news
  report(x: { road: string; kind: MpReportKind; by: string; t?: number; gone?: boolean }): MpRes {
    const t = x.t ?? this.now();
    if (!MAP_REG.reports.kinds[x.kind]) return mpNo("kind");
    if (t > this.now() || !Number.isSafeInteger(t)) return mpNo("time");
    if (this.raw.some((r) => r.road === x.road && r.kind === x.kind && r.by === x.by && r.t === t)) return { ok: true };
    this.raw.push({ road: x.road, kind: x.kind, by: x.by, t, gone: x.gone, checker: this.may(x.by, "check") });
    return { ok: true };
  }
  news(): MpReport[] { return mpNews(this.raw, this.now()); }

  // ---- corrections, claims and safety
  correct(x: { kind: MpFix2["kind"]; target: string; say: string; change?: Record<string, unknown>; by: string }): MpRes {
    if (!x.say.trim()) return mpNo("say_what");
    const r = MAP_REG.corrections, mine = this.fixes.filter((f) => f.by === x.by && this.now() - f.t < r.mass.window_s);
    const id = `c${++this.n}`, burst = mine.length + 1 >= r.mass.count;
    if (burst) mine.forEach((f) => { if (f.state === "sent") f.held = true; });
    this.fixes.push({ id, kind: x.kind, target: x.target, say: x.say.trim(), change: x.change ?? null, by: x.by, t: this.now(), state: "sent", held: burst, decided_by: null, decided_at: null, why: null, before: null });
    return { ok: true, id };
  }
  decide(id: string, yes: boolean, by: string, why: (typeof MAP_REG.corrections.reasons_refused)[number] | null = null, release = false): MpRes {
    const f = this.fixes.find((x) => x.id === id);
    if (!f) return mpNo("no_correction");
    if (!this.may(by, "check")) return mpNo("not_allowed");
    if (f.by === by) return mpNo("own_correction");
    if (f.state !== "sent" && f.state !== "checking") return mpNo("decided");
    if (!yes && !why) return mpNo("reason_missing");
    if (yes && f.held && !release) return mpNo("held_burst");
    if (yes && f.change) { const p = this.place(f.target); if (p) { f.before = Object.fromEntries(Object.keys(f.change).map((k) => [k, (p as unknown as Record<string, unknown>)[k]])); Object.assign(p, f.change); p.v++; p.seen_at = this.now(); } }
    f.state = yes ? "accepted" : "refused"; f.decided_by = by; f.decided_at = this.now(); f.why = why;
    this.note(by, yes ? "correction_accepted" : "correction_refused", id);
    return { ok: true, id };
  }
  undo(id: string, by: string): MpRes {
    const f = this.fixes.find((x) => x.id === id);
    if (!f || f.state !== "accepted") return mpNo("nothing_to_undo");
    if (!this.may(by, "check")) return mpNo("not_allowed");
    const p = this.place(f.target);
    if (p && f.before) { Object.assign(p, f.before); p.v++; }
    f.state = "undone"; this.note(by, "correction_undone", id);
    return { ok: true };
  }
  claim(place: string, business: string, by: string): MpRes {
    const p = this.place(place), says = this.door.checked?.(place, business) ?? "waiting";
    if (!p) return mpNo("no_place");
    if (says !== "passed") return mpNo(says);
    p.from = `claimed:${business}`; p.v++; this.note(by, "place_claimed", place);
    return { ok: true, id: place };
  }
  /** Shelters and safe houses, and a home whose owner asked: never shown, searched or opened by a link. */
  hide(place: string, why: "shelter" | "safe_house" | "blur_home" | "remove_name", by: string): MpRes { if (why !== "blur_home" && why !== "remove_name" && !this.may(by, "check")) return mpNo("not_allowed"); this.hidden.add(place); this.note(by, "place_hidden", why); return { ok: true }; }
  shown(): MpSpot[] { return this.places.filter((p) => !this.hidden.has(p.id)); }

  /** What another service reads: how many places and areas, never who added them. */
  statusFor(): Readonly<{ places: number; areas: number; news: number; waiting: number }> { return Object.freeze({ places: this.places.length, areas: this.areas.length, news: this.news().length, waiting: this.fixes.filter((f) => f.state === "sent").length }); }
}

/** A person's own history: off until they ask, only on their phone. */
export class MpHistory {
  on = false; items: { t: number; place: string; at: LocPlace }[] = [];
  /** The person corrects where they were. */
  fix(t: number, place: string): boolean { const x = this.items.find((i) => i.t === t), n = place.trim().slice(0, MAP_REG.places.name_max); if (!x || !n) return false; x.place = n; return true; }
  keep(x: { t: number; place: string; at: LocPlace }): boolean { if (this.on) this.items.push(x); return this.on; }
  forget(x: { t: number } | { day: number } | "all"): number { const before = this.items.length; this.items = x === "all" ? [] : this.items.filter((i) => ("t" in x ? i.t !== x.t : Math.floor(i.t / 86_400) !== x.day)); return before - this.items.length; }
}

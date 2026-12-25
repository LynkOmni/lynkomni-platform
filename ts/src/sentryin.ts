/** What comes into LynkSentry from outside: an SOS from any device, online or not, and official warnings about an area (section 7B;
 *  rules in catalog/protection.v1.json sos and hazards), on LiveSentry. It brings in no other service. No place is kept here: who is
 *  where is handed in for a moment and only the answer stays. It never contacts a rescue service or the police by itself. */
import { GUARDING } from "./guarding.generated.js";
import { locDistanceMm, locInZone, locZoneProblems } from "./location.js";
import type { LocPlace, LocZone } from "./location.js";
import type { LiveSentry, SnRes } from "./sentrylive.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";

const SO = GUARDING.sos, HZ = GUARDING.hazards;
export type SoSource = (typeof SO.sources)[number];
export type SoWay = (typeof SO.ways)[number];
export interface SoPress { source: SoSource; /** The person, or for a tracker or button the device it was given out as. */ from: string; t: number; way: SoWay; quiet?: boolean; /** For somebody else: who needs help. */ about?: string }
export interface SoCall { id: string; about: string; source: SoSource; ways: SoWay[]; pressed: number; heard: number; late_s: number; quiet: boolean; incident: string; by: string | null; forced: boolean }
export interface HzWarning { id: string; event: (typeof HZ.events)[number]; severity: (typeof HZ.severities)[number]; title: string; advice: string; source: string; made: number; from: number; until: number; area: LocZone[] }
export interface HzHit { warning: string; what: string; how: "inside" | "near" }

const soNo = (why: string): SnRes => ({ ok: false, why });
const soFold = (s: string): string => s.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ");
const soDigest = (who: string, word: string): string => shaHex(sha256(shaUtf8(`${who}\n${soFold(word)}`)));

/** Whether what was done to a button is a call for help: held long enough, or three presses close together. A knock is not. */
export function soMeant(downs: readonly { at_ms: number; held_ms: number }[]): boolean {
  if (downs.some((d) => d.held_ms >= SO.hold_ms)) return true;
  return downs.some((_, i) => { const last = downs[i + SO.presses - 1]; return !!last && last.at_ms - downs[i]!.at_ms <= SO.presses_within_ms; });
}
/** The ways an SOS goes out: every way that works now, all at once, in the register's order. An empty list means it waits on the device. */
export function soWays(can: Readonly<Partial<Record<SoWay, boolean>>>): SoWay[] { return SO.ways.filter((w) => can[w]); }

export class LiveSos {
  calls: SoCall[] = [];
  devices: { device: string; person: string; by: string; agreed: number }[] = [];
  private words = new Map<string, string>();
  private n = 0;
  constructor(public desk: LiveSentry) {}
  private role(who: string): string { return this.desk.people.find((p) => p.id === who)?.role ?? ""; }

  /** A tracker or button is given to one adult who agreed. It answers for that person until it is given to somebody else. */
  give(device: string, person: string, by: string, adult: boolean, agreed: boolean): SnRes {
    if (!(SO.assign as readonly string[]).includes(this.role(by))) return soNo("not_allowed");
    if (!this.desk.people.some((p) => p.id === person)) return soNo("no_person");
    if (!adult) return soNo("adult_only");
    if (!agreed) return soNo("not_agreed");
    this.devices = [...this.devices.filter((d) => d.device !== device), { device, person, by, agreed: this.desk.now() }];
    return { ok: true };
  }
  /** The person's own quiet word for a basic phone, kept only as a digest. */
  quietWord(who: string, word: string): SnRes {
    const w = soFold(word), [lo, hi] = SO.quiet_word;
    if (!this.desk.people.some((p) => p.id === who)) return soNo("no_person");
    if ([...w].length < lo || [...w].length > hi || (SO.words as readonly string[]).includes(w)) return soNo("word");
    this.words.set(who, soDigest(who, w));
    return { ok: true };
  }
  /** What a text message from this person asks for: an SOS, a quiet one, or neither. */
  textAsks(who: string, text: string): "sos" | "quiet" | null {
    const w = soFold(text).replace(/[!.\s]+$/u, "");
    if ((SO.words as readonly string[]).includes(w.replace(/[^\p{L}]/gu, ""))) return "sos";
    return this.words.has(who) && this.words.get(who) === soDigest(who, w) ? "quiet" : null;
  }

  /** Takes a press in, by whatever way it came. The same press by a second way, or sent again, counts once; a late one is still raised. */
  press(p: SoPress): SnRes {
    const now = this.desk.now(), given = p.source === "tracker" || p.source === "button" ? this.devices.find((d) => d.device === p.from) : null;
    const who = given === undefined ? null : given ? given.person : p.source === "someone_else" ? p.about ?? null : p.from;
    if (!who || !this.desk.people.some((x) => x.id === who) || (p.source === "someone_else" && !this.desk.people.some((x) => x.id === p.from))) return soNo("no_person");
    if (!Number.isSafeInteger(p.t)) return soNo("time");
    const t = p.t > now + SO.future_s ? now : Math.min(p.t, now);                  // a device clock that runs ahead: the time it came in
    const had = this.calls.find((c) => c.about === who && Math.abs(c.pressed - t) <= SO.same_press_s);
    if (had) {
      if (!had.ways.includes(p.way)) had.ways.push(p.way);
      if (p.quiet) had.quiet = true;                                               // quiet wins: one loud answer could put the person in danger
      return { ok: true, id: had.id };
    }
    const id = `s${++this.n}`, r = this.desk.raise({ id: `sos:${who}:${t}`, about: who, alarm: "sos", level: "urgent", t });
    if (!r.id) return r;
    this.calls.push({ id, about: who, source: p.source, ways: [p.way], pressed: t, heard: now, late_s: now - t > SO.late_s ? now - t : 0, quiet: !!p.quiet, incident: r.id, by: p.source === "someone_else" ? p.from : null, forced: false });
    return { ok: true, id };
  }

  /** "I am safe", with the person's own PIN. The duress PIN gets the very same answer, while the SOS stays open and everyone is told again. */
  safe(who: string, pin: "own" | "duress" | "wrong"): SnRes {
    const open = this.calls.filter((c) => c.about === who && !this.desk.incident(c.incident)?.closed);
    if (pin === "wrong") return soNo("pin");
    if (!open.length) return soNo("no_incident");
    if (pin === "own") { for (const c of open) if (!c.forced) this.desk.safe(c.incident, who); return { ok: true }; }
    const c = open.at(-1)!, now = this.desk.now();
    c.quiet = true; c.forced = true;
    const i = this.desk.incident(c.incident)!; this.desk.release(i);
    this.desk.raise({ id: `duress:${who}:${now}`, about: who, alarm: "sos", level: "urgent", t: Math.min(now, i.alarms.at(-1)!.t + GUARDING.incidents.join_s) });
    return { ok: true };
  }

  /** What the person's own device may show: how far it got. A quiet one shows nothing at all. */
  seen(who: string): { told: number; has: boolean } | null {
    const c = this.calls.filter((x) => x.about === who).at(-1), i = c && this.desk.incident(c.incident);
    if (!c || !i || i.closed || c.quiet) return null;
    return { told: new Set(i.steps.filter((s) => s.what === "told").map((s) => s.text)).size, has: i.has !== null };
  }
  /** What the people helping need to know about an incident's SOS. */
  about(incident: string): SoCall | undefined { return this.calls.filter((c) => c.incident === incident).at(-1); }
}

export class LiveHazards {
  warnings: HzWarning[] = [];
  hits: HzHit[] = [];
  private heardAt: number | null = null;
  constructor(public now: () => number) {}

  /** Takes in what an official service or a licensed partner sent. A newer one with the same id takes the older one's place. */
  take(list: readonly HzWarning[], at = this.now()): { ok: number; refused: { id: string; why: string }[] } {
    const refused: { id: string; why: string }[] = []; let ok = 0;
    this.heardAt = at;
    for (const w of list) {
      const why = !w.source.trim() ? "source" : !(HZ.events as readonly string[]).includes(w.event) || !(HZ.severities as readonly string[]).includes(w.severity) ? "kind"
        : ![w.made, w.from, w.until].every((n) => Number.isSafeInteger(n)) || w.until <= w.from ? "time" : !w.title.trim() ? "title" : !w.area.length || w.area.some((z) => locZoneProblems(z).length) ? "area" : null;
      if (why) { refused.push({ id: w.id, why }); continue; }
      const had = this.warnings.find((x) => x.id === w.id);
      if (had && had.made >= w.made) continue;
      this.warnings = [...this.warnings.filter((x) => x.id !== w.id), { ...w, area: w.area.map((z) => ({ ...z })) }]; ok++;
    }
    return { ok, refused };
  }
  /** Its source took it back. */
  end(id: string, source: string): boolean { const n = this.warnings.length; this.warnings = this.warnings.filter((w) => w.id !== id || w.source !== source); return this.warnings.length < n; }
  /** The warnings that hold now, the worst first. */
  live(): HzWarning[] {
    const now = this.now(), rank = (w: HzWarning): number => (HZ.severities as readonly string[]).indexOf(w.severity);
    return this.warnings.filter((w) => w.until > now).sort((a, b) => rank(b) - rank(a) || a.from - b.from);
  }
  /** When nothing came for a while, the list may be old: that is said, never "no danger". */
  stale(): boolean { return this.heardAt === null || this.now() - this.heardAt > HZ.stale_s; }

  /** Which of the business's own places and things a warning touches. The places are read here and not kept. */
  touch(mine: readonly { what: string; place: LocPlace }[]): HzHit[] {
    const near = (p: LocPlace, z: LocZone): boolean => {
      if (z.shape === "circle") return locDistanceMm(p, [z.lat, z.lon]) <= (z.radius_m + HZ.near_m) * 1000;
      return z.points.some((q) => locDistanceMm(p, q) <= HZ.near_m * 1000);
    };
    this.hits = this.live().flatMap((w) => mine.flatMap((m): HzHit[] => (w.area.some((z) => locInZone(m.place, z)) ? [{ warning: w.id, what: m.what, how: "inside" }] : w.area.some((z) => near(m.place, z)) ? [{ warning: w.id, what: m.what, how: "near" }] : [])));
    return this.hits.map((h) => ({ ...h }));
  }
  /** The hits worth telling people about: severe and extreme warnings that hold already, for what is inside. */
  tell(): HzHit[] {
    const from = (HZ.severities as readonly string[]).indexOf(HZ.tell_from), now = this.now();
    return this.hits.filter((h) => { const w = this.warnings.find((x) => x.id === h.warning); return !!w && h.how === "inside" && w.from <= now && w.until > now && (HZ.severities as readonly string[]).indexOf(w.severity) >= from; });
  }
}

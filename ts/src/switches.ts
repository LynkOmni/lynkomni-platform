/** SWITCHES (owner, 29 December 2026): every service on, look only or off, and one master switch. The same engine as core/switches.py;
 *  the rules live only in catalog/switches.v1.json and both must agree with contract/vectors/switches.v1.json. Whole minutes since 1970. */
import { SWITCHES } from "./switches.generated.js";

export type SwPosition = (typeof SWITCHES.positions)[number];
export type SwOpen = (typeof SWITCHES.opens)[number];
export interface SwAsk { by: string; what: string; to: string; why: string; minutes: number; countries?: readonly string[]; emergency?: boolean }
export interface SwRow { what: string; to: SwPosition; why: string; from: number; until: number; by: string; second: string | null; countries: string[]; open: "" | SwOpen; open_country: string }
export interface SwLog { act: string; by: string; at: number; what: string; to: string; why: string; countries: string[] }
export type SwRes = { ok: true } | { ok: false; why: string[] };
export interface SwPage { what: string; position: SwPosition; why: string; back_at: number | null; late: boolean; try_again_s: number }

const swRank = (p: string): number => (SWITCHES.positions as readonly string[]).indexOf(p);
const swNo = (...why: string[]): SwRes => ({ ok: false, why });
export class LiveSwitches {
  /** What is not fully on, and what waits for a second person. */
  readonly now = new Map<string, SwRow>(); readonly asked = new Map<string, SwRow>(); readonly log: SwLog[] = [];
  constructor(private readonly staff: Readonly<Record<string, string>>, readonly services: readonly string[], private readonly running: (what: string) => number = () => 0) {}
  private can(who: string | undefined, right: string): boolean { return ((SWITCHES.roles as Readonly<Record<string, readonly string[]>>)[this.staff[who ?? ""] ?? ""] ?? []).includes(right); }
  /** Everything still to fill in or put right, all at once, in the order of the form. */
  missing(x: SwAsk): string[] {
    const out: string[] = [], master = (SWITCHES.masters as readonly string[]).includes(x.what);
    if (!this.services.includes(x.what) && !master) out.push("what");
    if (swRank(x.to) < 1) out.push("position");
    if (!x.why.trim()) out.push("why");
    if (!Number.isInteger(x.minutes) || x.minutes < 1) out.push("until"); else if (x.minutes > SWITCHES.longest_minutes) out.push("too_long");
    return [...out, ...this.stoppedBy(x.what)];
  }
  /** What is running now that this switch must not cut off. */
  private stoppedBy(what: string): string[] { return Object.entries(SWITCHES.never_while).filter(([service, thing]) => (what === service || what === "everything") && this.services.includes(service) && this.running(thing) > 0).map(([, thing]) => thing); }
  /** Asks for off or look only; it counts once a second person agreed, or at once in an emergency. */
  switch(x: SwAsk, at: number): SwRes {
    if (!this.can(x.by, "ask")) return swNo("right");
    const wrong = this.missing(x); if (wrong.length) return swNo(...wrong);
    const row: SwRow = { what: x.what, to: x.to as SwPosition, why: x.why.trim(), from: at, until: at + x.minutes, by: x.by, second: null, countries: [...(x.countries ?? [])].sort(), open: "", open_country: "" };
    if (x.emergency) { this.asked.delete(x.what); this.now.set(x.what, row); this.write("emergency", x.by, at, row); } else { this.asked.set(x.what, row); this.write("asked", x.by, at, row); } return { ok: true };
  }
  /** The requests a second person can still answer. */
  waiting(at: number): string[] { return [...this.asked.values()].filter((r) => at - r.from <= SWITCHES.ask_keeps_minutes).map((r) => r.what).sort(); }
  /** The second person agrees or declines, from their own sign-in. The minutes count from the moment it is switched. */
  answer(what: string, who: string, yes: boolean, at: number): SwRes {
    const row = this.waiting(at).includes(what) ? this.asked.get(what) : undefined; if (!row) return swNo("nothing");
    if (who === row.by && yes) return swNo("second_same"); if (who !== row.by && !this.can(who, "agree")) return swNo("second_right");
    if (yes) { const running = this.stoppedBy(what); if (running.length) return swNo(...running); row.until = at + row.until - row.from; row.from = at; row.second = who; this.now.set(what, row); }
    this.asked.delete(what); this.write(yes ? "switched" : "declined", who, at, row); return { ok: true };
  }
  /** The second person after an emergency. */
  confirm(what: string, who: string, at: number): SwRes {
    const row = this.now.get(what); if (!row || row.second !== null) return swNo("nothing");
    if (who === row.by) return swNo("second_same"); if (!this.can(who, "agree")) return swNo("second_right");
    row.second = who; this.write("confirmed", who, at, row); return { ok: true };
  }
  /** Emergencies nobody confirmed in time. Nothing is switched by this. */
  ownerToTell(at: number): string[] { return [...this.now.values()].filter((r) => r.second === null && at - r.from >= SWITCHES.confirm_minutes).map((r) => r.what).sort(); }
  /** On again, step by step; everyone ends it. */
  open(what: string, who: string, to: string, at: number, checksPassed: boolean, country = ""): SwRes {
    const row = this.now.get(what), steps = SWITCHES.opens as readonly string[]; if (!row) return swNo("nothing");
    if (!this.can(who, "open")) return swNo("right"); if (!checksPassed) return swNo("checks");
    if (!steps.includes(to) || (to === "country" && !country)) return swNo("step");
    if (steps.indexOf(to) > (row.open ? steps.indexOf(row.open) + 1 : 0) && !row.countries.length) return swNo("step");
    if (to === "everyone") this.now.delete(what); else { row.open = to as SwOpen; row.open_country = to === "country" ? country : ""; }
    this.write(`open_${to}`, who, at, row); return { ok: true };
  }
  private write(act: string, by: string, at: number, r: SwRow): void { this.log.push({ act, by, at, what: r.what, to: r.to, why: r.why, countries: [...r.countries] }); }
  private rows(service: string, country: string): SwRow[] { return [...this.now.values()].filter((r) => (r.what === service || r.what === "everything") && (!r.countries.length || r.countries.includes(country)) && !(r.open === "country" && r.open_country === country)); }
  /** What one person meets in one service now; "website" asks for the public site. */
  position(service: string, country: string, staff = false): SwPosition { return this.rows(service, country).filter((r) => !(r.open && staff)).reduce<SwPosition>((w, r) => (swRank(r.to) > swRank(w) ? r.to : w), "on"); }
  /** May this go on now? thing: one of stays_on, which no switch ever stops. */
  may(service: string, country: string, act: "see" | "change", thing = "", staff = false): boolean {
    if ((SWITCHES.stays_on as readonly string[]).includes(thing)) return true; const p = this.position(service, country, staff); return p === "on" || (p === "look" && act === "see");
  }
  /** What the maintenance page says, or null when there is nothing to say. */
  page(service: string, country: string, at: number): SwPage | null {
    let row: SwRow | null = null; for (const r of this.rows(service, country)) if (!row || swRank(r.to) > swRank(row.to) || (r.to === row.to && r.until > row.until)) row = r;
    if (!row) return null; const late = at > row.until;
    return { what: row.what, position: row.to, why: row.why, back_at: late ? null : row.until, late, try_again_s: Math.max(SWITCHES.page.look_again_s, late ? 0 : (row.until - at) * 60) };
  }
}
/** When the page looks again: about a minute, spread out. chance: 0 to 999. */
export const swLookAgain = (chance: number): number => SWITCHES.page.look_again_s + Math.floor((SWITCHES.page.spread_s * chance) / 1000);

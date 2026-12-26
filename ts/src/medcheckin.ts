/** Check-in by the person who arrives (MED, section 121.12), on a kiosk nobody signs in to. Three ways in: a code from the clinic's own
 *  message or paper, a name with a day of birth, or no name at all. The screen never says whether somebody is known here, never shows a name
 *  and never decides how ill anybody is: it asks for help or gives a number. Asking for help calls a person at once and never needs a form.
 *  Numbers are LynkQueue's own (ts/src/queue.ts), and the order is the clinic's (LiveMed.line). Rules in catalog/health.v1.json "check_in". */
import { alertMay, alertState } from "./alerts.js";
import type { AlertDo, AlertState, AlertStep } from "./alerts.js";
import { HEALTH_REG } from "./health.generated.js";
import type { LiveMed, MedR } from "./medcare.js";
import { medDayOk } from "./medreach.js";
import { nextCode, placeOf, ticketNumber, validCode, waitMinutes } from "./queue.js";

const CI = HEALTH_REG.check_in, ciNo = (why: string): { ok: false; why: string } => ({ ok: false, why });
export type MedNeed = (typeof CI.needs)[number];
export interface MedArrival { number: string; p: string; at: number; way: string; ask: "help" | "sign" | null; st: AlertState | null; needs: MedNeed[]; lang: string; known: boolean; visit_at: number | null }
export interface MedTicket { number: string; before: number; wait: number | null; again: boolean; visit_at: number | null }
/** Handed in: the queue's section and where this device's own block of numbers starts, minutes one person takes, open rooms, and the start of a day. */
export interface MedKioskRule { section: string; after: string | null; minutes: number; rooms: () => number; midnight: (at: number) => number }

export class LiveCheckIn {
  private tries = 0;
  constructor(readonly M: LiveMed, private readonly kiosk: string, private readonly rule: MedKioskRule) {}
  private today(at: number): boolean { return this.rule.midnight(at) === this.rule.midnight(this.M.clock()); }
  /** Midnight never drops somebody who is waiting: the line keeps today's people and everybody who came in the last 12 hours. */
  private still(at: number): boolean { return this.today(at) || this.M.clock() - at < 720; }
  private next(): string { const last = this.M.kinds("check_in").map((o) => String(o.d.code)).sort().at(-1) ?? this.rule.after; const c = nextCode(last); if (!c) throw new Error("no number left"); return c; }

  // ---- the clinic gives a code for one visit
  giveCode(by: string, p: string, at: number, code: string): MedR { if (!this.M.can(by, "register")) return ciNo("role"); if (!validCode(code) || this.M.kinds("visit_code").some((o) => o.d.code === code)) return ciNo("code"); this.M.put(by, p, "visit_code", { code, at }); return { ok: true }; }

  // ---- arriving
  private put(p: string, d: Record<string, unknown>, by = this.kiosk): MedTicket {
    const old = this.arrivals().find((a) => a.p === this.M.id(p)); if (old) return this.ticket(old.number, true)!;
    const code = this.next(), number = ticketNumber(this.rule.section, code); this.M.arrive(by, p); this.M.put(by, p, "check_in", { code, number, ...d }); return this.ticket(number, false)!;
  }
  /** A code works on its own day. A wrong one says nothing about why, and after a few the person is sent to the desk. */
  withCode(typed: string, o: { needs?: readonly string[]; lang: string; sign?: boolean }): MedR<{ ticket: MedTicket }> {
    if (this.tries >= CI.code_tries) return ciNo("desk"); const code = typed.trim().toUpperCase(), v = this.M.kinds("visit_code").find((x) => x.d.code === code && this.today(Number(x.d.at)));
    if (!v) { this.tries++; return ciNo(this.tries >= CI.code_tries ? "desk" : "code"); } this.tries = 0;
    return { ok: true, ticket: this.put(v.p, { way: "code", ask: o.sign ? "sign" : null, needs: this.needs(o.needs), lang: o.lang, known: true, visit_at: v.d.at }) };
  }
  codeOk(typed: string): MedR { if (this.tries >= CI.code_tries) return ciNo("desk"); const code = typed.trim().toUpperCase(); if (this.M.kinds("visit_code").some((x) => x.d.code === code && this.today(Number(x.d.at)))) return { ok: true }; this.tries++; return ciNo(this.tries >= CI.code_tries ? "desk" : "code"); }
  /** The same answer for somebody known, unknown or known twice: a number. Only the desk sees which it was. */
  withName(match: (name: string, born: string) => readonly string[], name: string, born: string, ref: string, o: { needs?: readonly string[]; lang: string; sign?: boolean }): MedR<{ ticket: MedTicket }> {
    if (!name.trim()) return ciNo("name"); const b = born.trim(); if (!this.bornOk(b)) return ciNo("born"); const hit = [...new Set(match(name, b).map((p) => this.M.id(p)))];
    const known = hit.length === 1; let p = hit[0] ?? ""; if (!known) { const r = this.M.register(this.kiosk, { ref }); if (!r.ok) return r; p = r.p; this.M.setField(this.kiosk, p, "born", b); }
    return { ok: true, ticket: this.put(p, { way: "name", ask: o.sign ? "sign" : null, needs: this.needs(o.needs), lang: o.lang, known, visit_at: null }) };
  }
  bornOk(b: string): boolean { const y = /^\d{4}$/.test(b); return (y || medDayOk(b)) && Date.parse(`${y ? `${b}-01-01` : b}T00:00:00Z`) / 60_000 <= this.M.clock(); }
  withoutName(o: { needs?: readonly string[]; lang: string; sign?: boolean }): MedR<{ ticket: MedTicket }> { const r = this.M.register(this.kiosk, { tag: ticketNumber(this.rule.section, this.next()) }); return r.ok ? { ok: true, ticket: this.put(r.p, { way: "none", ask: o.sign ? "sign" : null, needs: this.needs(o.needs), lang: o.lang, known: false, visit_at: null }) } : r; }
  /** Somebody who came to the desk gets a number too, so every person is called the same way. */
  atDesk(by: string, p: string, o: { needs?: readonly string[]; lang: string }): MedR<{ ticket: MedTicket }> { return this.M.can(by, "arrivals") ? { ok: true, ticket: this.put(p, { way: "desk", ask: null, needs: this.needs(o.needs), lang: o.lang, known: true, visit_at: null }, by) } : ciNo("role"); }
  /** One touch, no question asked: somebody is called and the person stands before everybody else until a person has come. */
  help(lang: string): MedR<{ ticket: MedTicket }> { const r = this.M.register(this.kiosk, { tag: ticketNumber(this.rule.section, this.next()) }); return r.ok ? { ok: true, ticket: this.put(r.p, { way: "help", ask: "help", needs: [], lang, known: false, visit_at: null }) } : r; }
  private needs(n: readonly string[] = []): MedNeed[] { return CI.needs.filter((x) => n.includes(x)); }

  // ---- the line
  /** Whoever came in by this screen today, or late last evening, and has not been seen yet. */
  arrivals(line: readonly string[] = []): MedArrival[] {
    const wait = new Set(this.M.line().map((l) => l.p)), said = new Map<string, AlertStep[]>(), out = new Map<string, MedArrival>();
    for (const o of this.M.kinds("check_in_answered")) said.set(String(o.d.number), [...(said.get(String(o.d.number)) ?? []), { t: o.at, by: o.by, what: o.d.what as AlertDo, ...(o.d.to ? { to: String(o.d.to) } : {}), ...(o.d.text ? { text: String(o.d.text) } : {}) }]);
    const rule = { step: CI.help_again_minutes, each: 1, round: true, quiet: CI.help_quiet_minutes };
    const st = (o: { at: number; d: Record<string, unknown> }): AlertState | null => (o.d.ask ? alertState(rule, [{ t: o.at, by: this.kiosk, what: "raised" }, ...(said.get(String(o.d.number)) ?? [])], line, this.M.clock(), o.d.ask === "help") : null);
    for (const o of this.M.kinds("check_in")) { const p = this.M.id(o.p); if (!wait.has(p) || (!this.still(o.at) && this.M.clock() - o.at >= CI.past_midnight_minutes)) continue;   /* whoever came before midnight still waits after it, and a call for help goes on */ out.set(p, { number: String(o.d.number), p, at: o.at, way: String(o.d.way), ask: o.d.ask as MedArrival["ask"], st: st(o), needs: o.d.needs as MedNeed[], lang: String(o.d.lang), known: o.d.known === true, visit_at: (o.d.visit_at as number | null) ?? null }); }
    return [...out.values()];
  }
  /** Asked for help first, then a sign of danger, then the clinic's own order. Whoever is being helped keeps the clinic's place; when the
   *  helper goes silent the call opens again and so does the first place. */
  order(): string[] { const a = new Map(this.arrivals().map((x) => [x.p, x])), rank = (p: string): number => { const x = a.get(p); return x?.st?.state !== "open" ? 2 : x.ask === "help" ? 0 : 1; }; return this.M.line().map((l, i) => ({ p: l.p, i })).sort((x, y) => rank(x.p) - rank(y.p) || x.i - y.i).map((x) => x.p); }
  ticket(number: string, again: boolean): MedTicket | null { const a = this.arrivals().find((x) => x.number === number); if (!a) return null; const before = placeOf(a.p, this.order()) - 1; return { number, before, wait: before ? waitMinutes(before, this.rule.minutes, this.rule.rooms()) : 0, again, visit_at: a.visit_at }; }
  /** For the staff: who asked for help and is not finished, by the shared rules of LIVE ALERTS (ts/src/alerts.ts). Looking never closes it. */
  calls(line: readonly string[] = []): MedArrival[] { return this.arrivals(line).filter((a) => a.st && a.st.state !== "done").sort((x, y) => Number(x.ask === "sign") - Number(y.ask === "sign") || x.at - y.at); }
  answer(by: string, number: string, what: AlertDo = "going", o: { to?: string; text?: string } = {}): MedR {
    if (!this.M.can(by, "arrivals")) return ciNo("role"); const a = this.calls().find((x) => x.number === number); if (!a) return ciNo("unknown");
    if (what === "pass" && !this.M.can(o.to ?? "", "arrivals")) return ciNo("no_person"); const why = alertMay(what, a.st!, by, o); if (why) return ciNo(why);
    this.M.put(by, a.p, "check_in_answered", { number, what, ...(o.to ? { to: o.to } : {}), ...(o.text?.trim() ? { text: o.text.trim() } : {}) }); return { ok: true };
  }
  /** Whom the cloud thinks somebody may be. It is only a question: a named person says whether it is the same person. */
  maybe(p: string): string[] {
    const said = new Set([...this.M.of(p, "not_same").map((o) => this.M.id(String(o.d.other))), ...this.M.partedFrom(p)]), me = this.M.id(p);
    return [...new Set(this.M.of(p, "maybe_same").flatMap((o) => o.d.with as string[]).map((q) => this.M.id(q)))].filter((q) => q !== me && !said.has(q) && this.M.patients().includes(q));
  }
  /** The same person: today's arrival goes on under the record that was here first, and everything of both stays. */
  same(by: string, p: string, known: string): MedR { return this.maybe(p).includes(this.M.id(known)) ? this.M.joinPatients(by, known, p, "check_in") : ciNo("unknown"); }
  other(by: string, p: string, known: string): MedR { if (!this.M.can(by, "join")) return ciNo("role"); if (!this.maybe(p).includes(this.M.id(known))) return ciNo("unknown"); this.M.put(by, p, "not_same", { other: this.M.id(known) }); return { ok: true }; }
  /** The screen starts again for the next person. */
  clear(): void { this.tries = 0; }
}

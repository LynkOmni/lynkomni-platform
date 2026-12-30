/** LynkSentry's phone call for everybody who answers (section 7B; catalog/protection.v1.json calls), on LiveSentry. The licensed call
 *  partner rings the phones (ledger svc_call_partner); LynkOmni uses no microphone and nothing is recorded. Only numbers are shown:
 *  whose phone gave an answer is known to nobody here. Who works where and who is on duty is handed in. */
import { GUARDING } from "./guarding.generated.js";
import type { LiveSentry, SnRes } from "./sentrylive.js";

const SFC = GUARDING.calls, sfcNo = (why: string): SnRes => ({ ok: false, why });
export type ScFor = "all" | "duty" | "places";
export interface ScCall { id: string; by: string; t: number; about: string; for: ScFor; places: string[]; practice: boolean; asked: number; rounds: number; last: number; most: number; ended: number | null; joined: number }
/** What the partner is asked to do with one phone. `leg` stands for this phone in its answers and says nothing about whose it is. */
export interface ScRing { call: string; leg: string; person: string; about: string; practice: boolean }

export class LiveSafetyCall {
  calls: ScCall[] = [];
  /** Phones by call: rung, in the call, or gone. The person is kept only to ring again, and all of it goes when the call ends. */
  private legs = new Map<string, Map<string, { person: string; state: "rings" | "in" | "left" | "missed" }>>(); private n = 0;
  constructor(readonly desk: LiveSentry, private who: (places: readonly string[]) => readonly string[], private duty: () => readonly string[], private ring: (r: ScRing) => boolean, private hangUp: (call: string) => void = () => undefined,
    private leg: () => string = () => { const b = new Uint8Array(16); globalThis.crypto.getRandomValues(b); return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join(""); }) {}
  private may(who: string): boolean { return (SFC.start as readonly string[]).includes(this.desk.people.find((p) => p.id === who)?.role ?? ""); }
  open(): ScCall | undefined { return this.calls.find((c) => c.ended === null); }
  /** One call at a time, so nobody has to choose between two. */
  start(by: string, d: { about: string; for: ScFor; places?: readonly string[]; practice?: boolean }): SnRes {
    if (!this.may(by)) return sfcNo("not_allowed"); const about = d.about.trim(); if (!about || about.length > SFC.about_max) return sfcNo("call_about"); if (this.open()) return sfcNo("call_open"); const places = [...(d.places ?? [])]; if (d.for === "places" && !places.length) return sfcNo("nobody");
    const people = [...new Set(d.for === "duty" ? this.duty() : this.who(d.for === "all" ? [] : places))]; if (!people.length) return sfcNo("nobody"); if (people.length > SFC.people_most) return sfcNo("call_many");
    const id = `c${++this.n}`, now = this.desk.now(); this.calls.push({ id, by, t: now, about, for: d.for, places, practice: d.practice === true, asked: people.length, rounds: 1, last: now, most: 0, ended: null, joined: 0 }); this.legs.set(id, new Map()); for (const p of people) this.dial(id, p); return { ok: true, id };
  }
  private dial(id: string, person: string): void { const c = this.calls.find((x) => x.id === id)!, leg = this.leg(), ok = this.ring({ call: id, leg, person, about: c.about, practice: c.practice }); this.legs.get(id)!.set(leg, { person, state: ok ? "rings" : "missed" }); }
  /** The partner's word on one phone, written by the cloud alone. Pressing 1 is the only way in. */
  back(id: string, leg: string, what: "pressed_1" | "no_answer" | "hung_up"): SnRes {
    const c = this.calls.find((x) => x.id === id), l = this.legs.get(id)?.get(leg); if (!c || c.ended !== null || !l) return sfcNo("not_open"); const next = what === "pressed_1" ? "in" : what === "no_answer" ? "missed" : l.state === "in" ? "left" : "missed"; if (l.state === next || (what === "no_answer" && l.state !== "rings") || (what === "pressed_1" && l.state !== "rings")) return { ok: true };
    l.state = next; if (next === "in") { c.joined++; c.most = Math.max(c.most, this.count(id)!.in); } else if (next === "left" && !this.count(id)!.in && !this.count(id)!.rings) this.close(c); return { ok: true };
  }
  count(id: string): { in: number; rings: number; out: number } | null { const m = this.legs.get(id); if (!m) return null; const s = [...m.values()].map((x) => x.state), n = (k: string): number => s.filter((x) => x === k).length; return { in: n("in"), rings: n("rings"), out: n("missed") + n("left") }; }
  /** Rings once more only the phones that are not in the call. */
  again(by: string, id: string): SnRes {
    const c = this.calls.find((x) => x.id === id), m = this.legs.get(id), now = this.desk.now(); if (!c || c.ended !== null || !m) return sfcNo("not_open"); if (!this.may(by)) return sfcNo("not_allowed"); if (c.rounds >= SFC.rounds_most) return sfcNo("often"); if (now - c.last < SFC.ring_s) return sfcNo("call_wait");
    const out = [...m].filter(([, l]) => l.state !== "in"); if (!out.length) return sfcNo("nobody"); c.rounds++; c.last = now; for (const [leg, l] of out) { m.delete(leg); this.dial(id, l.person); } return { ok: true, id };
  }
  end(by: string, id: string): SnRes { const c = this.calls.find((x) => x.id === id); if (!c || c.ended !== null) return sfcNo("not_open"); if (!this.may(by)) return sfcNo("not_allowed"); this.close(c); return { ok: true, id }; }
  private close(c: ScCall): void { c.ended = this.desk.now(); this.legs.delete(c.id); this.hangUp(c.id); }
  /** The clock: a phone that rang long enough is missed, a call never goes past its last hour, and old words go. */
  tick(): void {
    const now = this.desk.now(); for (const c of this.calls) { if (c.ended === null) { if (now - c.last >= SFC.ring_s) for (const l of this.legs.get(c.id)!.values()) if (l.state === "rings") l.state = "missed"; const n = this.count(c.id)!; if (now - c.t >= SFC.hours_most * 3600 || (!n.in && !n.rings && c.joined)) this.close(c); } else if (now - c.ended >= SFC.keep_days * 86_400) c.about = ""; }
  }
}

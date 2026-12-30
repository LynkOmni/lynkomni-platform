/** Help on the ground for a flight of LynkMotion Air: fuel, a place to stand, power, food and more (section 7B; catalog/flights.v1.json
 *  ground), on ts/src/airlive.ts. The company at the airfield is a door; only its own answer, written by the cloud, makes it certain. */
import { FLIGHTS } from "./flights.generated.js";
import type { AvFlight, LiveAir } from "./airlive.js";

const GDH = FLIGHTS.ground, gdhNo = (why: string): GhRes => ({ ok: false, why });
export type GhRes = { ok: boolean; why?: string; id?: string };
export type GhWant = (typeof GDH.wants)[number];
export interface GhAsk { id: string; flight: string; end: "from" | "to"; company: string; wants: GhWant[]; note: string; at: number; state: "asked" | "offered" | "confirmed" | "refused" | "off"; offer: { at: number; price: { minor: number; currency: string } | null } | null; by: string }

export class LiveGroundHelp {
  asks: GhAsk[] = []; private n = 0;
  constructor(private air: () => LiveAir, private send: (a: GhAsk) => void = () => undefined) {}
  private may(who: string): boolean { return (FLIGHTS.roles.operate as readonly string[]).includes(this.air().people.find((p) => p.id === who)?.role ?? ""); }
  /** When it is needed: the flight leaves here, or is expected on its stand there. */
  when(f: AvFlight, end: "from" | "to"): number { if (end === "from") return f.off ?? f.leave; const p = this.air().predict(f.id); return f.down ?? p?.on_stand ?? p?.landing ?? f.deadline; }
  /** The flight now needs it at another time than the company knows. A few minutes change nothing. */
  moved(a: GhAsk): boolean { const f = this.air().flight(a.flight); return !!f && f.state !== "cancelled" && ["asked", "offered", "confirmed"].includes(a.state) && Math.abs(this.when(f, a.end) - a.at) > 600; }
  gone(a: GhAsk): boolean { return this.air().flight(a.flight)?.state === "cancelled" && ["asked", "offered", "confirmed"].includes(a.state); }
  ask(by: string, d: { flight: string; end: "from" | "to"; company: string; wants: readonly GhWant[]; note?: string }): GhRes {
    if (!this.may(by)) return gdhNo("not_allowed"); const f = this.air().flight(d.flight); if (!f || f.state === "cancelled" || (d.end === "from" ? f.off !== null : f.down !== null)) return gdhNo("gh_flight"); if (!d.company.trim()) return gdhNo("gh_company"); const wants = [...new Set(d.wants)].filter((w) => (GDH.wants as readonly string[]).includes(w)); if (!wants.length) return gdhNo("gh_wants");
    const note = (d.note ?? "").trim(); if (note.length > GDH.note_max) return gdhNo("note_long"); if (this.asks.length >= GDH.asks_most) return gdhNo("gh_many"); if (this.asks.some((a) => a.flight === f.id && a.end === d.end && a.company.toLowerCase() === d.company.trim().toLowerCase() && ["asked", "offered", "confirmed"].includes(a.state))) return gdhNo("gh_twice");
    const a: GhAsk = { id: `h${++this.n}`, flight: f.id, end: d.end, company: d.company.trim(), wants, note, at: this.when(f, d.end), state: "asked", offer: null, by }; this.asks.push(a); this.send({ ...a }); return { ok: true, id: a.id };
  }
  /** The company's own answer: yes, no, or its price or another time. A repeated answer changes nothing. */
  answer(id: string, x: { ok: true } | { ok: false } | { at?: number; price?: { minor: number; currency: string } }): GhRes {
    const a = this.asks.find((y) => y.id === id); if (!a || a.state !== "asked") return gdhNo("state"); if ("ok" in x) { a.state = x.ok ? "confirmed" : "refused"; return { ok: true }; }
    const p = x.price ?? null; if ((x.at !== undefined && !Number.isSafeInteger(x.at)) || (p && (!Number.isSafeInteger(p.minor) || p.minor < 0 || p.minor > GDH.price_max_minor || !/^[A-Z]{3}$/.test(p.currency)))) return gdhNo("state"); a.offer = { at: x.at ?? a.at, price: p }; a.state = "offered"; return { ok: true };
  }
  agree(by: string, id: string): GhRes { const a = this.asks.find((y) => y.id === id); if (!this.may(by)) return gdhNo("not_allowed"); if (!a || a.state !== "offered") return gdhNo("state"); a.state = "confirmed"; return { ok: true }; }
  /** After the flight moved: the same company is asked for the new time, and its old yes or price no longer counts. */
  again(by: string, id: string): GhRes { const a = this.asks.find((y) => y.id === id); if (!this.may(by)) return gdhNo("not_allowed"); if (!a || !this.moved(a)) return gdhNo("state"); a.at = this.when(this.air().flight(a.flight)!, a.end); a.state = "asked"; a.offer = null; this.send({ ...a }); return { ok: true, id }; }
  callOff(by: string, id: string): GhRes { const a = this.asks.find((y) => y.id === id); if (!this.may(by)) return gdhNo("not_allowed"); if (!a || !["asked", "offered", "confirmed"].includes(a.state)) return gdhNo("state"); a.state = "off"; this.send({ ...a }); return { ok: true }; }
}

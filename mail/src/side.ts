/** A sealed line to another service of the same business. Each question carries its time and a seal made with a key only the two know. */
import { mayAsk } from "./outside.js"; import { sealedHead, type Poster } from "./ticket.js"; import type { StopChange, StopHouse } from "./stops.js"; import { RECORD_STATES, WORKS, type Work, type WorkRecord, type WorkDraft, type WorkHouse } from "./work.js";
export interface SideOptions { url: string; key: string; post: Poster; now: () => number }
class Side {
  constructor(private o: SideOptions, private name: string) { if (!/^https:/.test(o.url) || !mayAsk(o.url) || o.key.length < 32) throw new Error(`${name}_wrong`); }
  protected away(): Error { return new Error(`${this.name}_away`); }
  /** One question. Anything but a proper answer is an error, never an empty one. */
  protected async ask(m: object): Promise<Record<string, unknown>> {
    const body = JSON.stringify(m), r = await this.o.post(this.o.url, { "content-type": "application/json", ...await sealedHead(this.o.key, body, this.o.now()) }, body).catch(() => null); if (!r || r.status !== 200) throw this.away();
    let a: unknown; try { a = JSON.parse(r.text); } catch { throw this.away(); } if (!a || typeof a !== "object" || Array.isArray(a)) throw this.away(); return a as Record<string, unknown>;
  }
}
/** The list of everybody who stopped the offers of a business, where another service keeps it. */
export class StopLine extends Side implements StopHouse {
  constructor(o: SideOptions) { super(o, "stops"); }
  async trade(m: { company: string; since: string; changes: StopChange[] }): Promise<{ changes: StopChange[]; next: string; more: boolean }> { const a = await this.ask(m); if (!Array.isArray(a["changes"]) || typeof a["next"] !== "string") throw this.away(); return { changes: a["changes"] as StopChange[], next: a["next"], more: a["more"] === true }; }
}
/** The services that take orders, bills, bookings, tickets and tasks. A link is only kept when it opens at the one host named for them. */
export class WorkLine extends Side implements WorkHouse {
  constructor(o: SideOptions, private opens: string) { super(o, "work"); }
  async kinds(company: string): Promise<{ kinds: Work[]; currency: string }> { const a = await this.ask({ ask: "kinds", company }), l = a["kinds"]; if (!Array.isArray(l)) throw this.away(); return { kinds: WORKS.filter((w) => l.includes(w)), currency: typeof a["currency"] === "string" && /^[A-Z]{3}$/.test(a["currency"]) ? a["currency"] : "" }; }
  /** Only a door to the one host named for it. */
  private safe(link: unknown): string { try { const u = new URL(String(link)); if (u.protocol === "https:" && u.hostname === this.opens && !u.username) return u.href; } catch { /* no way to open it is no fault */ } return ""; }
  async about(company: string, addresses: string[]): Promise<WorkRecord[]> {
    const l = (await this.ask({ ask: "about", company, addresses }))["records"]; if (!Array.isArray(l)) throw this.away();
    return l.slice(0, 50).flatMap((x: Partial<WorkRecord>) => { const whole = Number.isSafeInteger(x.amount) && (x.amount as number) >= 0 && /^[A-Z]{3}$/.test(x.currency ?? ""); return WORKS.includes(x.kind as Work) && RECORD_STATES.includes(x.state as "open") && typeof x.number === "string" && x.number && x.number.length <= 60 && !/[\x00-\x1f<>]/.test(x.number) && Number.isSafeInteger(x.at) ? [{ kind: x.kind!, number: x.number, link: this.safe(x.link), at: x.at!, state: x.state!, amount: whole ? x.amount! : null, currency: whole ? x.currency! : "" }] : []; });
  }
  async make(m: { key: string; company: string; mailbox: string; by: { name: string; address: string }; at: number; draft: WorkDraft }): Promise<{ number: string; link: string }> {
    const a = await this.ask({ ask: "make", ...m }), n = a["number"], link = a["link"]; if (typeof n !== "string" || !n || n.length > 60 || /[\x00-\x1f<>]/.test(n)) throw this.away(); return { number: n, link: this.safe(link) };
  }
}

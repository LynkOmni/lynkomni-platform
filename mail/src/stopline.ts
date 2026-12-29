/** The way to the list of everybody who stopped the offers of a business, where another service keeps it. */
import { mayAsk } from "./outside.js"; import { sealedHead, type Poster } from "./ticket.js"; import type { StopChange, StopHouse } from "./stops.js";
/** The list somewhere else, reached by one address over a line only the two can use. */
export class StopLine implements StopHouse {
  constructor(private o: { url: string; key: string; post: Poster; now: () => number }) { if (!/^https:/.test(o.url) || !mayAsk(o.url) || o.key.length < 32) throw new Error("stops_wrong"); }
  async trade(m: { company: string; since: string; changes: StopChange[] }): Promise<{ changes: StopChange[]; next: string; more: boolean }> {
    const body = JSON.stringify(m), r = await this.o.post(this.o.url, { "content-type": "application/json", ...await sealedHead(this.o.key, body, this.o.now()) }, body).catch(() => null); if (!r || r.status !== 200) throw new Error("stops_away");
    let a: { changes?: unknown; next?: unknown; more?: unknown }; try { a = JSON.parse(r.text) as typeof a; } catch { throw new Error("stops_away"); } if (!a || !Array.isArray(a.changes) || typeof a.next !== "string") throw new Error("stops_away"); return { changes: a.changes as StopChange[], next: a.next, more: a.more === true };
  }
}

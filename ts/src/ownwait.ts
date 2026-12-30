/** Working without the internet on a business's own help desk (SUPPORT, 2026-12-29): what a person writes waits on their device and goes by itself, once and in order, when
 *  the internet is back. Shown as queued until then, never as sent. What no longer fits, because somebody else answered or the ticket moved on, is never sent over it: it comes
 *  back to the person to read again. Everything else on the desk needs the internet and says so. */
import type { OhRes, OhWhy, OwnHelpDesk } from "./ownhelp.js";

export interface OwWait { key: string; by: string; ticket: string; what: "say" | "note" | "wait" | "solve" | "write"; text: string; at: number; read: number; lang: string; ready: string; names: string[]; /** Why it could not go. */ why?: OhWhy; /** Waits until this moment (milliseconds) so that it can be taken back. */ until?: number }
export class OwnWaiting {
  list: OwWait[] = []; private n = 0;
  add(x: Partial<OwWait> & Pick<OwWait, "by" | "ticket" | "what" | "at">): OwWait {
    const same = this.list.find((y) => y.by === x.by && y.ticket === x.ticket && y.what === x.what && !y.why && (x.what === "wait" || x.what === "solve")); if (same) return same;
    const w: OwWait = { text: "", read: 0, lang: "", ready: "", names: [], ...x, key: `wait:${x.by}:${x.at}:${this.n += 1}` }; this.list.push(w); return w;
  }
  on(by: string, ticket: string): OwWait[] { return this.list.filter((x) => x.by === by && x.ticket === ticket); }
  /** Taken back before it went, or thrown away after it could not go. */
  drop(key: string): OwWait | undefined { const x = this.list.find((y) => y.key === key); this.list = this.list.filter((y) => y !== x); return x; }
  /** The internet is back. A step after an answer that could not go waits with it, so nothing is solved without its answer. */
  send(D: OwnHelpDesk, now: number, /** Only what has waited long enough by this moment; absent: everything. */ clock = Infinity): { sent: OwWait[]; back: OwWait[] } {
    const sent: OwWait[] = [], back: OwWait[] = [], stuck = new Set(this.list.filter((x) => x.why).map((x) => x.ticket));
    for (const x of this.list.filter((y) => !y.why && (y.until ?? 0) <= clock)) {
      const moved = (x.what === "wait" || x.what === "solve") && D.find(x.ticket)?.messages.slice(x.read).some((m) => m.from === "customer"), r: OhRes = moved || stuck.has(x.ticket) && x.what !== "note" ? { ok: false, why: "answered_since" } : x.what === "note" ? D.note(x.by, x.ticket, x.text, now, x.names) : x.what === "wait" ? D.waitFor(x.by, x.ticket, now) : x.what === "solve" ? D.solve(x.by, x.ticket, now) : x.what === "write" ? D.write(x.by, x.ticket, x.text, now, x.key)
        : x.ready ? D.sayReady(x.by, x.ticket, x.ready, x.text, now, x.read, x.key) : D.say(x.by, x.ticket, x.text, now, x.read, x.key, x.lang);
      if (r.ok) { sent.push(x); this.list = this.list.filter((y) => y !== x); } else { x.why = r.why ?? "step"; back.push(x); if (x.what !== "note") stuck.add(x.ticket); }
    }
    return { sent, back };
  }
}

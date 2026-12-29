/** For the desktop app only (section 14); no page in the browser carries it, because none may reach an address outside itself. */
import type { RnOwnPlace, RnOwnState, RnOwnTicket } from "./rianownview.js";

/** The page's side of the door to the program on this very computer (services/rian_door.py), on the desktop app's own page. post: one question to the
 *  door, with this start's key; null when the program does not answer. What the page shows is always the last thing the program said. */
export class RnOwnDoor implements RnOwnPlace {
  private last: RnOwnState = { on: false, weak: false, used: 0, devices: [], computers: [], hours: null }; private timer: ReturnType<typeof setInterval> | null = null;
  constructor(private readonly post: (body: { person: string; do: string; args: Record<string, unknown> }) => Promise<Record<string, unknown> | null>, private readonly person: string, private readonly changed: () => void) {}
  state(): RnOwnState { return this.last; }
  /** Asks the program how things stand, and again every two seconds while something downloads. */
  async refresh(): Promise<boolean> { const r = await this.say("state"); this.changed(); return r?.["ok"] === true; }
  private async say(what: string, args: Record<string, unknown> = {}): Promise<Record<string, unknown> | null> {
    const r = await this.post({ person: this.person, do: what, args }).catch(() => null), s = r?.["state"] as RnOwnState | undefined; if (s) this.last = s;
    const busy = this.last.extras?.some((e) => e.busy) === true; if (busy && !this.timer) this.timer = setInterval(() => void this.refresh(), 2000); else if (!busy) this.stop(); return r;
  }
  /** While the app is open it reads the records for the phones' questions: read() gets the role and the person who asks, and gives only what they may see (rqPassages). Ends with stopped(). */
  async serve(read: (ask: { role: string; branch: string; person: string; question: string; before?: string }) => readonly { name: string; text: string }[], stopped: () => boolean, rest: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms))): Promise<void> {
    while (!stopped()) {
      const r = await this.post({ person: this.person, do: "asked", args: {} }).catch(() => null); if (r?.["ok"] !== true) { if (!stopped()) await rest(5000); continue; }   // the program is not there now
      const ask = r["ask"] as { id: number; role: string; branch: string; person: string; question: string; before?: string } | null; if (!ask) continue;
      let rows: readonly { name: string; text: string }[] = []; try { rows = read(ask); } catch { /* the question goes on without records */ }
      await this.post({ person: this.person, do: "tell", args: { id: ask.id, rows } }).catch(() => null);
    }
  }
  stop(): void { if (this.timer) clearInterval(this.timer); this.timer = null; }
  async turn(on: boolean): Promise<boolean> { return (await this.say("turn", { on }))?.["ok"] === true; }
  private async ticket(what: string, args: Record<string, unknown>): Promise<RnOwnTicket> { const r = await this.say(what, args); return r?.["ok"] === true ? { ok: true, ticket: String(r["ticket"]) } : { ok: false, why: r?.["why"] === "plan" ? "plan" : "off" }; }
  device(name: string, people: readonly string[]): Promise<RnOwnTicket> { return this.ticket("device", { name, people }); }
  computer(name: string): Promise<RnOwnTicket> { return this.ticket("computer", { name }); }
  remove(key: string): void { void this.say("remove", { key }).then(() => this.changed()); }
  hours(h: readonly [string, string] | null): void { void this.say("hours", { hours: h }).then(() => this.changed()); }
  async extra(model: string, what: "get" | "stop" | "remove"): Promise<boolean> { const r = await this.say("extra", { model, what }); return r?.["why"] !== "no_room"; }
}
/** post() over the computer's own address; nothing else ever answers there. */
export const rnOwnPost = (port: number, key: string, call: typeof fetch = fetch) => async (body: object): Promise<Record<string, unknown> | null> => {
  const r = await call(`http://127.0.0.1:${port}/own`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` }, body: JSON.stringify(body) }); return r.ok ? (await r.json()) as Record<string, unknown> : null;
};

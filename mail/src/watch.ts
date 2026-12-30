/** Our own watch. Once a minute it tries every part of the system as an email would need it, and every part that breaks in the middle of its work tells it so at once. What repairs itself is only written down.
 * What is still broken after three minutes calls a person, again every hour while it lasts, and says when it is over. It knows parts and times only, never whose mail it was. */
import type { Sql } from "./store.js";
export const PARTS = ["register", "company", "mailbox", "write", "read", "database", "clock", "time", "way_out", "sign_in"] as const; export type Part = typeof PARTS[number];
export interface Fault { part: Part; since: number; last: number; n: number; /** The first words of what broke, for whoever repairs it. */ words: string; told: number; over: number }
/** What the watch can touch. Each try throws when the part doesn't do its work. */
export interface Watched { tries: Partial<Record<Part, () => Promise<void>>>; /** Reaches a person, by every way there is. True as soon as one of them worked. */ call(subject: string, text: string): Promise<boolean>; /** How long a try may take. */ patience?: number }
const MIN = 60_000, HOUR = 60 * MIN; export const WATCH = { round: MIN, call: 3 * MIN, again: HOUR, quiet: HOUR, keep: 400 * 24 * HOUR, patience: 10_000 };
const SAYS: Record<Part, [string, string]> = {
  register: ["The register can't be reached", "Emails are not taken in at this moment. The senders' servers keep them and come again by themselves."], company: ["A company's settings can't be reached", "Emails for it are not taken in at this moment. The senders' servers keep them and come again by themselves."], mailbox: ["A mailbox can't be reached", "Whoever uses it sees an error. Emails for it come again by themselves."],
  write: ["Emails can't be stored", "The storage takes nothing. New emails wait at the senders' servers."], read: ["Stored emails can't be read", "People see their lists, but emails don't open."], database: ["A database takes nothing", "Nothing can be changed or taken in there."], clock: ["The clocks can't be set", "What is planned waits: forwarding, answers, reminders and sending later."], time: ["The clock is wrong", "The time here differs from the time outside by more than a minute."], way_out: ["Emails don't leave", "They wait here and go out by themselves as soon as the way is open."], sign_in: ["Nobody can sign in", "People who are signed in can go on working."] };
const time = (at: number): string => new Date(at).toISOString().slice(11, 16) + " UTC", long = (ms: number): string => { const m = Math.max(1, Math.round(ms / MIN)); return m < 120 ? `${m} ${m === 1 ? "minute" : "minutes"}` : `${Math.round(m / 60)} hours`; };
export class Watch {
  /** What is broken now is known here as well, because the watch's own database can be what is broken. */
  private open = new Map<Part, Fault>(); private ready = false; private fine = new Map<Part, number>(); private at = 0; private unsaved: Fault[] = [];
  constructor(private s: Sql) {}
  private start(): void { if (this.ready) return; this.s.run("CREATE TABLE IF NOT EXISTS faults (part TEXT NOT NULL, since INTEGER NOT NULL, last INTEGER NOT NULL, n INTEGER NOT NULL, words TEXT NOT NULL, told INTEGER NOT NULL, over INTEGER NOT NULL, PRIMARY KEY (part, since))"); for (const f of this.s.all<Fault>("SELECT * FROM faults WHERE over = 0")) { const had = this.open.get(f.part); if (!had || had.since > f.since) this.open.set(f.part, { ...f, n: f.n + (had?.n ?? 0), last: Math.max(f.last, had?.last ?? 0) }); } this.ready = true; }
  private save(f: Fault): void { if (!this.unsaved.includes(f)) this.unsaved.push(f); try { this.start(); for (const x of this.unsaved) this.s.run("INSERT INTO faults (part, since, last, n, words, told, over) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (part, since) DO UPDATE SET last = excluded.last, n = excluded.n, told = excluded.told, over = excluded.over", x.part, x.since, x.last, x.n, x.words, x.told, x.over); this.unsaved = []; } catch { this.unsaved = this.unsaved.slice(-1000); } }
  private begin(): void { try { this.start(); } catch { /* its own database is broken: what it knows by heart is enough for now */ } }
  /** When the clock itself jumps back, everything known moves with it: what has been broken for two minutes stays broken for two minutes. */
  private sane(now: number): void { const jump = this.at - now; this.at = now; if (jump < 1000) return; for (const f of this.open.values()) { this.save({ ...f, over: f.last }); f.since -= jump; f.last -= jump; if (f.told) f.told -= jump; } for (const [p, at] of this.fine) this.fine.set(p, at - jump); }
  /** Something broke in the middle of its work. */
  hear(part: Part, words: string, now: number, n = 1): void {
    if (!PARTS.includes(part)) return; this.begin(); this.sane(now); this.fine.delete(part); const f = this.open.get(part) ?? { part, since: now, last: now, n: 0, words: String(words).replace(/[^\x20-\x7e]+/g, " ").replace(/[^\s<>]+@[^\s<>]+/g, "(address)").slice(0, 160), told: 0, over: 0 }; f.n += Math.max(1, Math.min(1e6, Math.trunc(n))); f.last = Math.max(f.last, now); this.open.set(part, f); this.save(f);
  }
  /** A part that can't be tried did its work again. */
  well(part: Part, now: number): void { this.begin(); this.sane(now); const f = this.open.get(part); if (f && now >= f.last) this.fine.set(part, now); }
  /** One round: every part is tried at the same time, and none is waited for longer than ten seconds. */
  async round(w: Watched, now: () => number): Promise<void> {
    this.begin(); const at = now(); this.sane(at); const bad = new Set<Part>(), most = w.patience ?? WATCH.patience;
    await Promise.all(Object.entries(w.tries).map(async ([k, f]) => { const part = k as Part; let stop: ReturnType<typeof setTimeout> | undefined; try { await Promise.race([f(), new Promise<never>((_ok, no) => { stop = setTimeout(() => { no(new Error("too_slow")); }, most); })]); } catch (e) { bad.add(part); this.hear(part, e instanceof Error ? e.message : String(e), at); } finally { clearTimeout(stop as unknown as number); } }));
    // a part is well again when its try works and nothing was heard of it for a round; one that can't be tried, when somebody says that it worked, or after a quiet hour
    for (const f of [...this.open.values()]) if (!bad.has(f.part) && (w.tries[f.part] ? f.last < at - WATCH.round + 1000 : (this.fine.get(f.part) ?? 0) >= f.last || f.last < at - WATCH.quiet)) { this.open.delete(f.part); f.over = at; this.save(f); if (f.told) await this.say(w, [f], true); }
    const due = [...this.open.values()].filter((f) => at - f.since >= WATCH.call - 1000 && (!f.told || at - f.told >= WATCH.again)); if (due.length && await this.say(w, due, false)) for (const f of due) { f.told = at; this.save(f); }
    try { this.s.run("DELETE FROM faults WHERE over > 0 AND over < ?", at - WATCH.keep); } catch { /* another time */ }
  }
  private async say(w: Watched, l: Fault[], over: boolean): Promise<boolean> {
    const f = l[0]!, more = l.length > 1 ? ` and ${l.length - 1} more` : "", subject = over ? `Works again: ${SAYS[f.part][0]}` : `${SAYS[f.part][0]}${more}, since ${time(f.since)}`, text = over ? `This is over after ${long(f.over - f.since)}. Nothing has to be done.` : l.map((x) => `${SAYS[x.part][0]}, since ${time(x.since)}, seen ${x.n} ${x.n === 1 ? "time" : "times"}.\n${SAYS[x.part][1]}\nWhat it says: ${x.words}`).join("\n\n");
    try { return await w.call(subject, text); } catch { return false; }
  }
  /** What was broken in the last days, newest first. */
  faults(from: number): Fault[] { this.begin(); const had = [...this.open.values(), ...this.unsaved.filter((f) => f.over)]; let l: Fault[] = []; try { l = this.s.all<Fault>("SELECT * FROM faults WHERE last >= ? ORDER BY since DESC LIMIT 5000", from); } catch { /* what it knows by heart */ } return [...had, ...l.filter((f) => !had.some((h) => h.part === f.part && h.since === f.since))].sort((a, b) => b.since - a.since); }
}

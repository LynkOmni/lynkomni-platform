/** A health device and the cloud (MED, section 121; services/health.py is the other side). The device works for days alone: everything it
 *  writes stands in its own log first. When there is internet it brings what the cloud does not have, then takes what the others wrote.
 *  An entry leaves the queue only when the cloud names it. One that the cloud set aside is shown with its reason and stays in the log.
 *  Sending again never writes anything twice, and a failed round loses nothing: it waits a little longer each time and tries again. */
import { HEALTH_CLOUD } from "./healthcloud.generated.js";
import type { LiveMed, MedOp } from "./medcare.js";

export interface MedCloudDoor {
  take(entries: readonly MedOp[]): Promise<{ got: string[]; aside: { id: string | null; why: string }[]; clock_ahead: boolean }>;
  give(after: number): Promise<{ entries: MedOp[]; at: number; more: boolean }>;
}
export interface MedSyncKept { got: string[]; aside: [string, string][]; at: number }
/** Only these words are ever shown (owner rule): queued, sent, accepted, confirmed, failed. */
export type MedSyncState = "queued" | "sent" | "accepted" | "failed";

export class LiveMedSync {
  private readonly got: Set<string>;
  private readonly aside: Map<string, string>;
  private away = new Set<string>();
  private at: number;
  private busy: Promise<boolean> | null = null;
  private fails = 0;
  private nextTry = 0;
  clockAhead = false;
  constructor(private readonly M: LiveMed, private readonly door: MedCloudDoor, private readonly now: () => number, kept: MedSyncKept = { got: [], aside: [], at: 0 }) { this.got = new Set(kept.got); this.aside = new Map(kept.aside); this.at = kept.at; }

  /** What the device writes down beside its log, so a restart goes on from here. */
  keep(): MedSyncKept { return { got: [...this.got], aside: [...this.aside], at: this.at }; }
  queue(): MedOp[] { return this.M.log.all().filter((o) => !this.got.has(o.id) && !this.aside.has(o.id)); }
  setAside(): { id: string; why: string }[] { return [...this.aside].map(([id, why]) => ({ id, why })); }
  state(id: string): MedSyncState { return this.got.has(id) ? "accepted" : this.aside.has(id) ? "failed" : this.away.has(id) ? "sent" : "queued"; }
  due(): boolean { return this.now() >= this.nextTry; }

  /** One round. Two rounds never run at once. False when the internet went away; nothing is lost and the next one starts where this ended. */
  round(): Promise<boolean> { return (this.busy ??= this.go().finally(() => { this.busy = null; })); }
  private async go(): Promise<boolean> {
    try {
      for (let q = this.queue(); q.length; q = this.queue()) {
        const l = q.slice(0, HEALTH_CLOUD.most_in_a_batch); this.away = new Set(l.map((o) => o.id));
        const r = await this.door.take(l); this.clockAhead = r.clock_ahead; let moved = 0;
        for (const id of r.got) if (this.away.has(id)) { this.got.add(id); moved++; }
        for (const x of r.aside) if (x.id && this.away.has(x.id)) { this.aside.set(x.id, x.why); moved++; }
        this.away = new Set(); if (!moved) throw new Error("the cloud named nothing");
      }
      for (let more = true; more;) { const r = await this.door.give(this.at); this.M.join(r.entries); for (const o of r.entries) { this.got.add(o.id); this.aside.delete(o.id); } more = r.more && r.at > this.at; this.at = Math.max(this.at, r.at); }
      this.fails = 0; this.nextTry = 0; return true;
    } catch { this.away = new Set(); this.nextTry = this.now() + Math.min(300_000, 5_000 * 2 ** this.fails++); return false; }
  }
}

/** Names travel beside the record, never in it (services/health.py hand_name, names). A kiosk hands a name in once the cloud has the arrival,
 *  forgets it as soon as the cloud has it, and always hears the same answer. Only staff devices get names back. */
export interface MedNamesDoor { handName(p: string, name: string, born: string): Promise<void>; names(): Promise<Record<string, string>> }
export class LiveMedNames {
  private busy = false;
  constructor(private readonly S: LiveMedSync, private readonly M: LiveMed, private readonly door: MedNamesDoor, private wait: { p: string; name: string; born: string }[] = []) {}
  hand(p: string, name: string, born: string): void { this.wait.push({ p, name: name.trim(), born }); }
  /** What a restart needs; on a real device it stands in its encrypted database. */
  waiting(): readonly { p: string; name: string; born: string }[] { return this.wait; }
  async flush(): Promise<boolean> {
    if (this.busy) return false; this.busy = true;
    try { for (const x of [...this.wait]) { const o = this.M.of(x.p, "patient")[0]; if (!o || this.S.state(o.id) !== "accepted") continue; await this.door.handName(x.p, x.name, x.born); this.wait = this.wait.filter((y) => y !== x); } return true; }
    catch { return false; } finally { this.busy = false; }
  }
}

/** What staff ask the cloud for one moment (services/health.py: set_aside, settle_aside, person_code, from_elsewhere, emergency). */
export interface MedAside { ref: string; why: string; entry: MedOp }
export interface MedElsewhere { place: string; entries: MedOp[] }
export interface MedCardFacts { allergies: string[]; medicines: string[]; blood_group?: string[]; conditions?: string[]; contact?: string[] }
export interface MedDeskDoor extends MedCloudDoor {
  asides(by: string): Promise<MedAside[]>;
  settle(by: string, ref: string, takeIn: boolean): Promise<void>;
  personCode(by: string, p: string): Promise<string>;
  elsewhere(by: string, p: string): Promise<MedElsewhere[]>;
  emergency(by: string, code: string, why: string): Promise<MedCardFacts>;
}
export type MedShown = { kind: "code"; p: string; code: string } | { kind: "elsewhere"; p: string; places: MedElsewhere[] } | { kind: "card"; p: ""; facts: MedCardFacts };
/** The cloud's lists on a staff tablet. Nothing asked here is written down on the device: it is held for the person who asked, and gone at
 *  Lock, at the next person's record and when another member of staff signs in. The cloud checks every right again. */
export class LiveMedDesk {
  list: MedAside[] = [];
  private held: { by: string; what: MedShown } | null = null;
  private turn = 0;
  constructor(private readonly M: LiveMed, private readonly door: MedDeskDoor, private readonly online: () => boolean, private readonly after: () => Promise<unknown> = async () => undefined) {}
  shown(by: string, p = ""): MedShown | null { return this.held?.by === by && this.held.what.p === p ? this.held.what : null; }
  clear(): void { this.turn++; this.held = null; this.list = []; }
  private async ask<T>(f: () => Promise<T>, keep: (v: T) => void): Promise<{ ok: true } | { ok: false; why: string }> {
    if (!this.online()) return { ok: false, why: "offline" };
    const turn = this.turn;
    try { const v = await f(); if (turn === this.turn) keep(v); return { ok: true }; }
    catch (e) { const w = e instanceof Error ? e.message : ""; return { ok: false, why: ["role", "not_shared", "unknown", "reason", "wait"].includes(w) ? w : "offline" }; }
  }
  /** Only the clinical lead and the owner see what did not fit, and only the clinical lead settles it. */
  leads(by: string): boolean { return ["clinical_lead", "owner"].includes(this.M.roleOf(by) ?? ""); }
  load(by: string) { return this.leads(by) ? this.ask(() => this.door.asides(by), (l) => { this.list = l; }) : Promise.resolve({ ok: false as const, why: "role" }); }
  /** A changed entry, a wrong device or something unreadable is never taken in over what is there. */
  mayTake(a: MedAside): boolean { return a.why === "role" || a.why === "person_unknown"; }
  async settle(by: string, ref: string, takeIn: boolean): Promise<{ ok: true } | { ok: false; why: string }> {
    const a = this.list.find((x) => x.ref === ref); if (this.M.roleOf(by) !== "clinical_lead") return { ok: false, why: "role" };
    if (!a || (takeIn && !this.mayTake(a))) return { ok: false, why: "unknown" };
    const r = await this.ask(() => this.door.settle(by, ref, takeIn), () => { this.list = this.list.filter((x) => x.ref !== ref); }); if (r.ok) await this.after(); return r;
  }
  code(by: string, p: string) { return this.M.can(by, "register") ? this.ask(() => this.door.personCode(by, p), (code) => { this.held = { by, what: { kind: "code", p, code } }; }) : Promise.resolve({ ok: false as const, why: "role" }); }
  elsewhere(by: string, p: string) { return this.ask(() => this.door.elsewhere(by, p), (places) => { this.held = { by, what: { kind: "elsewhere", p, places } }; }); }
  card(by: string, code: string, why: string): Promise<{ ok: true } | { ok: false; why: string }> {
    if (!this.M.can(by, "break_glass")) return Promise.resolve({ ok: false, why: "role" }); if (!why.trim()) return Promise.resolve({ ok: false, why: "reason" });
    return this.ask(() => this.door.emergency(by, code.replace(/[\s-]/g, "").toUpperCase(), why.trim()), (facts) => { this.held = { by, what: { kind: "card", p: "", facts } }; });
  }
}
/** An allergy another place wrote that nobody wrote here yet. */
export const medNewAllergies = (places: readonly MedElsewhere[], here: readonly string[]): string[] => [...new Set(places.flatMap((x) => x.entries.filter((o) => o.kind === "allergy").map((o) => String(o.d.to).toLowerCase())))].filter((a) => !here.some((h) => h.toLowerCase() === a)).sort();

/** A stand-in for the cloud in demos and tests: the same answers as services/health.py for one place, kept in memory only. */
export class MedSandCloud implements MedDeskDoor {
  readonly log: MedOp[] = [];
  readonly shared = new Map<string, MedElsewhere[]>();
  readonly cards = new Map<string, MedCardFacts>();
  readonly looks: { by: string; why: string | null }[] = [];
  aside: MedAside[] = [];
  constructor(private readonly newCode: () => string, public online: () => boolean = () => true) {}
  private net(): void { if (!this.online()) throw new Error("offline"); }
  async take(l: readonly MedOp[]) { this.net(); for (const o of l) if (!this.log.some((x) => x.id === o.id)) this.log.push(o); return { got: l.map((o) => o.id), aside: [], clock_ahead: false }; }
  async give(after: number) { this.net(); return { entries: this.log.slice(after), at: this.log.length, more: false }; }
  async asides() { this.net(); return [...this.aside]; }
  async settle(_by: string, ref: string, takeIn: boolean) { this.net(); const a = this.aside.find((x) => x.ref === ref); if (!a) throw new Error("unknown"); if (takeIn) this.log.push(a.entry); this.aside = this.aside.filter((x) => x !== a); }
  async personCode(_by: string, _p: string) { this.net(); return this.newCode(); }
  async elsewhere(by: string, p: string) { this.net(); const l = this.shared.get(p); if (!l) throw new Error("not_shared"); this.looks.push({ by, why: null }); return l; }
  async emergency(by: string, code: string, why: string) { this.net(); const c = this.cards.get(code); if (!c) throw new Error("unknown"); this.looks.push({ by, why }); return c; }
}

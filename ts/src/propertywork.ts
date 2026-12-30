/** LynkProperty: an outside worker's own page for one job, opened by a link, and who changed what (build section 9B; rules in
 *  catalog/property.v1.json many.work_link and many.trail). The code travels only after the # and is kept only as a fingerprint. */
import { PROPERTY } from "./property.generated.js";
import type { LcJob, LiveUpkeep } from "./propertycare.js";
import type { LetRes } from "./propertylive.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";

const PW = PROPERTY.many.work_link, PW_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", pwNo = (why: string): LetRes => ({ ok: false, why }), pwPrint = (code: string): string => shaHex(sha256(shaUtf8(`work:${code}`)));
export interface PwLink { id: string; job: string; worker: string; print: string; by: string; until: number; ended: boolean }
export interface PwPage { place: string; home: string; what: string; kind: LcJob["kind"]; urgent: boolean; photos: readonly string[]; entry: string; state: LcJob["state"]; visit: { from: number; to: number; yes: boolean } | null; may_enter: boolean; quote: { amount: number; agreed: boolean } | null; done: { note: string; cost: number; bill: string } | null; again: string; currency: string }

export class LiveWorkLinks {
  links: PwLink[] = []; bills: Record<string, string> = {}; private n = 0;
  constructor(readonly care: LiveUpkeep, private now: () => number, private random: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))) {}
  private live(l: PwLink): LcJob | null { const j = this.care.jobs.find((x) => x.id === l.job); return !l.ended && this.now() < l.until && j && j.worker === l.worker && j.state !== "closed" ? j : null; }
  /** A new link ends the one before it. Only an outside worker gets one: staff have their own phone. */
  make(by: string, job: string): LetRes & { code?: string } {
    const j = this.care.jobs.find((x) => x.id === job); if (!this.care.h.can(by, PROPERTY.upkeep.set)) return pwNo("not_allowed"); if (!j || j.state === "closed") return pwNo("closed"); if (!j.worker || !this.care.workers.some((w) => w.id === j.worker)) return pwNo("worker");
    this.end(by, job); const code = Array.from(this.random(PW.letters), (b) => PW_LETTERS[b % PW_LETTERS.length]!).join(""), id = `wl${++this.n}`; this.links.push({ id, job, worker: j.worker, print: pwPrint(code), by, until: this.now() + PW.days * 86_400, ended: false }); return { ok: true, id, code };
  }
  end(by: string, job: string): LetRes { const l = this.links.filter((x) => x.job === job && !x.ended); if (!this.care.h.can(by, PROPERTY.upkeep.set)) return pwNo("not_allowed"); if (!l.length) return pwNo("nothing_waiting"); for (const x of l) x.ended = true; return { ok: true }; }
  open(job: string): PwLink | null { return this.links.find((l) => l.job === job && this.live(l)) ?? null; }
  private by(code: string): { j: LcJob; l: PwLink } | null { const l = this.links.find((x) => x.print === pwPrint(code)), j = l && this.live(l); return l && j ? { j, l } : null; }
  see(code: string): PwPage | null {
    const x = this.by(code); if (!x) return null; const { j } = x, p = this.care.h.place(j.place)!;
    return { place: p.name, home: j.unit ? this.care.h.unit(j.unit)!.name : "", what: j.what, kind: j.kind, urgent: j.haste === "urgent", photos: j.photos, entry: j.entry ?? "", state: j.state, visit: j.visit ? { from: j.visit.from, to: j.visit.to, yes: !!j.visit.yes } : null, may_enter: this.care.mayEnter(j.id), quote: j.quote ? { amount: j.quote.amount, agreed: !!j.quote.ok } : null, done: j.done ? { note: j.done.note, cost: j.done.cost, bill: this.bills[j.id] ?? "" } : null, again: j.again.at(-1)?.note ?? "", currency: p.currency };
  }
  time(code: string, from: number, to: number): LetRes { const x = this.by(code); return x ? this.care.visit(x.j.id, x.l.worker, from, to) : pwNo("ended"); }
  price(code: string, amount: number): LetRes { const x = this.by(code); return x ? this.care.quote(x.j.id, x.l.worker, amount) : pwNo("ended"); }
  /** Done, with the bill: its amount and the worker's own number for it. The same number twice from one worker is refused. */
  done(code: string, d: { note: string; cost: number; bill: string; photos?: string[] }): LetRes {
    const x = this.by(code), bill = d.bill.trim(); if (!x) return pwNo("ended"); if (d.cost > 0 && (!bill || bill.length > 40)) return pwNo("bill"); if (d.cost > 0 && this.care.jobs.some((j) => j.id !== x.j.id && j.worker === x.l.worker && this.bills[j.id] === bill)) return pwNo("already");
    const r = this.care.finish(x.j.id, x.l.worker, { note: d.note, cost: d.cost, ...(d.photos ? { photos: d.photos } : {}) }); if (r.ok && d.cost > 0) this.bills[x.j.id] = bill; return r;
  }
}

export type PwDid = "add" | "ok" | "change" | "end";
export interface PwLine { t: number; who: string; did: PwDid; area: string; about: string }
/** What each accepted change is: the kind of act and the page it belongs to. What is not named here is no change by the office. */
const PW_ACTS: Record<string, readonly [PwDid, string]> = {
  addPlace: ["add", "places"], setShares: ["change", "owners"], addUnit: ["add", "places"], offUse: ["end", "places"], backInUse: ["change", "places"], write: ["add", "leases"], agree: ["ok", "leases"], drop: ["end", "leases"], addPage: ["add", "leases"], agreePage: ["ok", "leases"], prepareRise: ["add", "rent"], approveRise: ["ok", "rent"], dropRise: ["end", "rent"], notice: ["end", "leases"],
  billAll: ["add", "rent"], charge: ["add", "rent"], pay: ["add", "rent"], lateFees: ["add", "rent"], askLetGo: ["add", "rent"], letItGo: ["ok", "rent"], takeDeposit: ["add", "deposits"], keepBack: ["add", "deposits"], okKeep: ["ok", "deposits"], noKeep: ["end", "deposits"], decided: ["change", "deposits"], giveBack: ["ok", "deposits"], cost: ["add", "owners"], okCost: ["ok", "owners"], rebill: ["add", "rent"], preparePayout: ["add", "owners"], approvePayout: ["ok", "owners"], setAsks: ["change", "apply"], decide: ["ok", "apply"],
  setHaste: ["change", "repairs"], addWorker: ["add", "repairs"], give: ["change", "repairs"], visit: ["change", "repairs"], quote: ["add", "repairs"], okQuote: ["ok", "repairs"], finish: ["ok", "repairs"], toCosts: ["add", "owners"], paper: ["add", "repairs"], look: ["add", "keys"], addMeter: ["add", "upkeep"], read: ["add", "upkeep"], chargeUse: ["add", "rent"], addKey: ["add", "keys"], keyOut: ["change", "keys"], keyBack: ["change", "keys"], startReady: ["add", "keys"], step: ["change", "keys"],
};
export class PropertyTrail {
  lines: readonly PwLine[] = []; private deep = 0;
  constructor(private now: () => number, private staff: () => readonly { id: string }[], private name: (id: string) => string) {}
  /** The same engine, with every accepted change by the office written down. A change made inside another one counts once. */
  watch<T extends object>(engine: T): T {
    return new Proxy(engine, { get: (o, k, me) => {
      const f = Reflect.get(o, k, me) as unknown, a = typeof k === "string" && Object.hasOwn(PW_ACTS, k) ? PW_ACTS[k] : undefined; if (typeof f !== "function" || !a) return f;
      return (...args: unknown[]): unknown => { const who = args.slice(0, 3).find((x) => this.staff().some((s) => s.id === x)) as string | undefined; this.deep += 1; let r: unknown; try { r = (f as (...x: unknown[]) => unknown).apply(me, args); } finally { this.deep -= 1; }
        if (!this.deep && who && (r as LetRes | null)?.ok) this.lines = [...this.lines, Object.freeze({ t: this.now(), who, did: a[0], area: a[1], about: this.about(args, r as LetRes) })].slice(-PROPERTY.many.trail.most); return r; };
    } });
  }
  private about(args: unknown[], r: LetRes): string { const ids = args.flatMap((x) => (typeof x === "string" ? [x] : x && typeof x === "object" ? ["lease", "unit", "place"].map((k) => (x as Record<string, unknown>)[k]) : [])); for (const id of [r.id, ...ids]) if (typeof id === "string") { const n = this.name(id); if (n) return n; } return ""; }
}

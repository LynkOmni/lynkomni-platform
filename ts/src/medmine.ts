/** My health on the person's own phone, through the cloud (MED, blueprint section 121; services/health.py mine, looks, shares, share, stop).
 *  The last copy stays on the phone, encrypted, and says from when it is. Stopping somebody, or letting a place read, waits here without the
 *  internet and is shown as waiting, never as done. Signed out means that nothing stays. A dangerous result never shows its value before a
 *  person has talked about it: the cloud does not send it. */
import type { MedOp } from "./medcare.js";
import { LiveMed } from "./medcare.js";
import type { MedMyDoor, MedMyLook, MedMyRecord } from "./meddoor.js";
import { MP_NO } from "./medpost.js";

export type MedMineDoor = Pick<MedMyDoor, "mine" | "looks" | "shares" | "share" | "stop" | "link" | "newCard" | "askWhy">;
export type MedMyStep = { do: "share"; place: string; until: number } | { do: "stop"; place: string } | { do: "why"; place: string; by: string; at: number };
export interface MedMineKept { records: MedMyRecord[]; looks: MedMyLook[]; shares: { place: string; until: number; topics: string[] }[]; at: number; out: MedMyStep[]; asked: string[] }
const mnEmpty = (): MedMineKept => ({ records: [], looks: [], shares: [], at: 0, out: [], asked: [] });
const lookKey = (x: { place: string; by: string; at: number }): string => `${x.place}|${x.by}|${x.at}`;
export interface MedMyPart { place: string; p: string; M: LiveMed; called: ReadonlySet<string> }

export class LiveMedMine {
  private k: MedMineKept; private busy = false; private parts: MedMyPart[] | null = null;
  /** What the cloud did not take: the place and the reason. */
  readonly no = new Map<string, string>();
  /** now: seconds. */
  constructor(private readonly door: MedMineDoor, private readonly online: () => boolean, private readonly now: () => number, kept: MedMineKept = mnEmpty()) { this.k = structuredClone(kept); }
  keep(): MedMineKept { return structuredClone(this.k); }
  forget(): void { this.k = mnEmpty(); this.parts = null; this.no.clear(); }
  /** When the copy on this phone was read, in seconds; 0 when nothing was read yet. */
  get at(): number { return this.k.at; }
  /** One record for each place that is linked, with the same engine as the clinic's own tablet. */
  records(): readonly MedMyPart[] {
    return (this.parts ??= this.k.records.map((r) => { const M = new LiveMed("my", [], () => Math.floor(this.now() / 60)), called = new Set<string>(); for (const o of r.entries) if (o.d["a_person_will_call"] === true) called.add(String(o.d["order"])); M.log.join(r.entries.filter((o: MedOp) => o.d["a_person_will_call"] !== true)); return { place: r.place, p: r.p, M, called }; }));
  }
  looks(): readonly MedMyLook[] { return this.k.looks; }
  askedWhy(x: { place: string; by: string; at: number }): boolean { return this.k.asked.includes(lookKey(x)); }
  waits(place: string): "share" | "stop" | null { const x = this.k.out.find((y) => y.do !== "why" && y.place === place); return x ? (x.do as "share" | "stop") : null; }
  /** Who can read now, as the cloud has it: a stop that still waits is no stop yet. */
  shares(): { place: string; until: number; stopping: boolean }[] { return this.k.shares.filter((s) => s.until > this.now()).map((s) => ({ place: s.place, until: s.until, stopping: this.waits(s.place) === "stop" })); }
  private put(x: MedMyStep): void { this.k.out = this.k.out.filter((y) => x.do === "why" ? y.do !== "why" || lookKey(y) !== lookKey(x) : y.do === "why" || y.place !== x.place); this.k.out.push(x); }
  share(place: string, until: number): void { this.no.delete(place); this.put({ do: "share", place, until }); }
  /** A yes that never left the phone is simply taken back. */
  stop(place: string): void { this.no.delete(place); if (!this.k.shares.some((s) => s.place === place)) this.k.out = this.k.out.filter((y) => y.do !== "share" || y.place !== place); else this.put({ do: "stop", place }); }
  why(x: { place: string; by: string; at: number }): void { if (this.askedWhy(x)) return; this.k.asked.push(lookKey(x)); this.put({ do: "why", place: x.place, by: x.by, at: x.at }); }
  /** What waits goes in its order, then everything is read anew. True when the page has something new. */
  async round(): Promise<boolean> {
    if (this.busy || !this.online()) return false; this.busy = true; const was = JSON.stringify([this.k.records, this.k.looks, this.k.shares, this.k.out]);
    try {
      while (this.k.out.length) {
        const x = this.k.out[0]!, gone = (): void => { this.k.out = this.k.out.filter((y) => y !== x); };
        if (x.do === "share" && x.until <= this.now()) { gone(); continue; }
        try { await (x.do === "share" ? this.door.share(x.place, x.until) : x.do === "stop" ? this.door.stop(x.place) : this.door.askWhy(x.place, x.by, x.at)); gone(); }
        catch (e) { const w = e instanceof Error ? e.message : ""; if (!MP_NO.has(w) && w !== "not_right") throw e; gone(); if (x.do !== "why") this.no.set(x.place, w); }
      }
      const [records, looks, shares] = [await this.door.mine(), await this.door.looks(), await this.door.shares()]; Object.assign(this.k, { records, looks, shares, at: this.now() }); this.parts = null;
    } catch (e) { if (e instanceof Error && e.message === "signed_out") { this.forget(); return true; } } finally { this.busy = false; }
    return was !== JSON.stringify([this.k.records, this.k.looks, this.k.shares, this.k.out]);
  }
  /** The code from the clinic's desk: once, with the internet, and never kept here. */
  async link(code: string): Promise<{ ok: true } | { ok: false; why: string }> { return this.now1(async () => { await this.door.link(code.replace(/[\s-]/g, "").toUpperCase()); await this.round(); }); }
  /** A new code for the paper card. It is shown now and kept nowhere. */
  async card(): Promise<{ ok: true; code: string } | { ok: false; why: string }> { let code = ""; const r = await this.now1(async () => { code = await this.door.newCard(); }); return r.ok ? { ok: true, code } : r; }
  private async now1(f: () => Promise<void>): Promise<{ ok: true } | { ok: false; why: string }> { if (!this.online()) return { ok: false, why: "offline" }; try { await f(); return { ok: true }; } catch (e) { const w = e instanceof Error ? e.message : ""; return { ok: false, why: MP_NO.has(w) || w === "wait" || w === "signed_out" ? w : "offline" }; } }
}

/** A stand-in for the cloud in demos and tests, in memory only: the same answers as services/health.py. */
export class MedSandMine implements MedMineDoor {
  records: MedMyRecord[] = []; seen: MedMyLook[] = []; on: { place: string; until: number; topics: string[] }[] = []; asked: string[] = [];
  /** Codes a clinic gave, with the record each one brings. */
  readonly codes = new Map<string, MedMyRecord>(); readonly no = new Map<string, string>(); private n = 0;
  constructor(private readonly online: () => boolean, private readonly now: () => number, private readonly make: () => string) {}
  private net(place = ""): void { if (!this.online()) throw new Error("offline"); const w = this.no.get(place); if (w) throw new Error(w); }
  async mine() { this.net(); return structuredClone(this.records); }
  async looks() { this.net(); return structuredClone(this.seen); }
  async shares() { this.net(); return structuredClone(this.on.filter((x) => x.until > this.now())); }
  async share(to: string, until: number) { this.net(to); this.on = [...this.on.filter((x) => x.place !== to), { place: to, until, topics: [] }]; }
  async stop(to: string) { this.net(); this.on = this.on.filter((x) => x.place !== to); }
  async askWhy(place: string, by: string, at: number) { this.net(); this.asked.push(lookKey({ place, by, at })); }
  async link(code: string) { this.net(); if (this.n >= 5) throw new Error("wait"); const r = this.codes.get(code); if (!r) { this.n++; throw new Error("unknown"); } this.codes.delete(code); this.records.push(r); return r.place; }
  async newCard() { this.net(); return this.make(); }
}

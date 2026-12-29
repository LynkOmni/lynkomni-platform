/** My health on the person's own phone, through the cloud (MED, blueprint section 121; services/health.py mine, looks, shares, share, stop, my_cover, ask_look).
 *  The last copy stays on the phone, encrypted, and says from when it is. Stopping somebody, or letting a place read, waits here without the
 *  internet and is shown as waiting, never as done. Signed out means that nothing stays. A dangerous result never shows its value before a
 *  person has talked about it: the cloud does not send it. */
import type { MedOp } from "./medcare.js";
import { LiveMed } from "./medcare.js";
import type { MedMyCover, MedMyDoor, MedMyLook, MedMyRecord } from "./meddoor.js";
import { MP_NO } from "./medpost.js";

export type MedMineDoor = Pick<MedMyDoor, "mine" | "looks" | "shares" | "share" | "stop" | "link" | "newCard" | "askWhy" | "cover" | "askLook">;
export type MedMyStep = { do: "share"; place: string; until: number } | { do: "stop"; place: string } | { do: "why"; place: string; by: string; at: number } | { do: "look"; place: string; claim: string };
export interface MedMineKept { cover: MedMyCover; records: MedMyRecord[]; looks: MedMyLook[]; shares: { place: string; until: number; topics: string[] }[]; at: number; out: MedMyStep[]; asked: string[] }
const mnEmpty = (): MedMineKept => ({ cover: { covers: [], claims: [] }, records: [], looks: [], shares: [], at: 0, out: [], asked: [] });
const lookKey = (x: { place: string; by: string; at: number }): string => `${x.place}|${x.by}|${x.at}`;
/** Two steps about the same thing: only the last one counts. */
const mnAbout = (x: MedMyStep): string => (x.do === "why" ? `why|${lookKey(x)}` : x.do === "look" ? mnClaim(x.place, x.claim) : x.place);
const mnClaim = (place: string, claim: string): string => `look|${place}|${claim}`;
export interface MedMyPart { place: string; p: string; M: LiveMed; called: ReadonlySet<string> }

export class LiveMedMine {
  private k: MedMineKept; private busy = false; private parts: MedMyPart[] | null = null;
  /** What the cloud did not take, and the reason: by the place, or by the claim. */
  readonly no = new Map<string, string>();
  /** now: seconds. */
  constructor(private readonly door: MedMineDoor, private readonly online: () => boolean, private readonly now: () => number, kept: MedMineKept = mnEmpty()) { this.k = { ...mnEmpty(), ...structuredClone(kept) }; }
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
  waits(place: string): "share" | "stop" | null { const x = this.k.out.find((y) => mnAbout(y) === place); return x ? (x.do as "share" | "stop") : null; }
  /** Who can read now, as the cloud has it: a stop that still waits is no stop yet. */
  shares(): { place: string; until: number; stopping: boolean }[] { return this.k.shares.filter((s) => s.until > this.now()).map((s) => ({ place: s.place, until: s.until, stopping: this.waits(s.place) === "stop" })); }
  private put(x: MedMyStep): void { this.k.out = [...this.k.out.filter((y) => mnAbout(y) !== mnAbout(x)), x]; }
  /** The cover and the claims as the insurer has them, from the last time this phone read. */
  cover(): MedMyCover { return this.k.cover; }
  /** Please look again: "waits" until the cloud has it, "asked" once the place's billing has it. */
  looksAgain(place: string, claim: string): "waits" | "asked" | "no" | null { const k = mnClaim(place, claim); return this.k.out.some((y) => mnAbout(y) === k) ? "waits" : this.no.has(k) ? "no" : this.k.cover.claims.some((c) => c.place === place && c.id === claim && c.asked) ? "asked" : null; }
  lookAgain(place: string, claim: string): void { if (!this.k.cover.claims.some((c) => c.place === place && c.id === claim && c.state === "refused" && !c.asked)) return; this.no.delete(mnClaim(place, claim)); this.put({ do: "look", place, claim }); }
  share(place: string, until: number): void { this.no.delete(place); this.put({ do: "share", place, until }); }
  /** A yes that never left the phone is simply taken back. */
  stop(place: string): void { this.no.delete(place); if (!this.k.shares.some((s) => s.place === place)) this.k.out = this.k.out.filter((y) => mnAbout(y) !== place); else this.put({ do: "stop", place }); }
  why(x: { place: string; by: string; at: number }): void { if (this.askedWhy(x)) return; this.k.asked.push(lookKey(x)); this.put({ do: "why", place: x.place, by: x.by, at: x.at }); }
  private seen(): string { return JSON.stringify([this.k.records, this.k.looks, this.k.shares, this.k.cover, this.k.out]); }
  /** What waits goes in its order, then everything is read anew. True when the page has something new. */
  async round(): Promise<boolean> {
    if (this.busy || !this.online()) return false; this.busy = true; const was = this.seen();
    try {
      while (this.k.out.length) {
        const x = this.k.out[0]!, gone = (): void => { this.k.out = this.k.out.filter((y) => y !== x); };
        if (x.do === "share" && x.until <= this.now()) { gone(); continue; }
        try { await (x.do === "share" ? this.door.share(x.place, x.until) : x.do === "stop" ? this.door.stop(x.place) : x.do === "look" ? this.door.askLook(x.place, x.claim) : this.door.askWhy(x.place, x.by, x.at)); gone(); }
        catch (e) { const w = e instanceof Error ? e.message : ""; if (!MP_NO.has(w) && w !== "not_right") throw e; gone(); if (x.do !== "why" && !(x.do === "look" && w === "state")) this.no.set(mnAbout(x), w); }   // "state": the claim moved on meanwhile, and the page shows how
      }
      const [records, looks, shares, cover] = [await this.door.mine(), await this.door.looks(), await this.door.shares(), await this.door.cover()]; Object.assign(this.k, { cover, records, looks, shares, at: this.now() }); this.parts = null;
    } catch (e) { if (e instanceof Error && e.message === "signed_out") { this.forget(); return true; } } finally { this.busy = false; }
    return was !== this.seen();
  }
  /** The code from the clinic's desk: once, with the internet, and never kept here. */
  async link(code: string): Promise<{ ok: true } | { ok: false; why: string }> { return this.now1(async () => { await this.door.link(code.replace(/[\s-]/g, "").toUpperCase()); await this.round(); }); }
  /** A new code for the paper card. It is shown now and kept nowhere. */
  async card(): Promise<{ ok: true; code: string } | { ok: false; why: string }> { let code = ""; const r = await this.now1(async () => { code = await this.door.newCard(); }); return r.ok ? { ok: true, code } : r; }
  private async now1(f: () => Promise<void>): Promise<{ ok: true } | { ok: false; why: string }> { if (!this.online()) return { ok: false, why: "offline" }; try { await f(); return { ok: true }; } catch (e) { const w = e instanceof Error ? e.message : ""; return { ok: false, why: MP_NO.has(w) || w === "wait" || w === "signed_out" ? w : "offline" }; } }
}

/** A stand-in for the cloud in demos and tests, in memory only: the same answers as services/health.py. */
export class MedSandMine implements MedMineDoor {
  records: MedMyRecord[] = []; seen: MedMyLook[] = []; on: { place: string; until: number; topics: string[] }[] = []; asked: string[] = []; sure: MedMyCover = { covers: [], claims: [] };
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
  async cover() { this.net(); return structuredClone(this.sure); }
  async askLook(place: string, claim: string) { this.net(claim); const c = this.sure.claims.find((x) => x.place === place && x.id === claim); if (!c) throw new Error("unknown"); if (c.state !== "refused") throw new Error("state"); c.asked = true; }
  async link(code: string) { this.net(); if (this.n >= 5) throw new Error("wait"); const r = this.codes.get(code); if (!r) { this.n++; throw new Error("unknown"); } this.codes.delete(code); this.records.push(r); return r.place; }
  async newCard() { this.net(); return this.make(); }
}

/** My health on the person's own phone, through the cloud (MED, blueprint section 121; services/health.py mine, looks, shares, share, stop, my_cover, ask_look).
 *  The last copy stays on the phone, encrypted, and says from when it is. Stopping somebody, or letting a place read, waits here without the
 *  internet and is shown as waiting, never as done. Signed out means that nothing stays. A dangerous result never shows its value before a
 *  person has talked about it: the cloud does not send it. */
import type { MedOp, MedOrder } from "./medcare.js";
import { LiveMed } from "./medcare.js";
import type { MedFound, MedMyAll, MedMyCover, MedMyDoor, MedMyLook, MedMyRecord, MedChild  } from "./meddoor.js";
import { medBills } from "./medbill.js";
import type { MedBill } from "./medbill.js";
import { MP_NO } from "./medalert.js";

/** The three ways in which something in a record can be wrong (catalog/health-cloud.v1.json person.wrong). */
export const MED_WRONG = ["somebody_else", "day", "words"] as const;
export type MedWrong = (typeof MED_WRONG)[number];
export type MedMineDoor = Pick<MedMyDoor, "all" | "find" | "share" | "stop" | "link" | "newCard" | "askWhy" | "askLook" | "more" | "mend" | "pay">;
export type MedMyStep = { do: "share"; place: string; until: number } | { do: "stop"; place: string } | { do: "why"; place: string; by: string; at: number } | { do: "look"; place: string; claim: string } | { do: "more"; place: string; rx: string } | { do: "mend"; place: string; entry: string; wrong: MedWrong };
export interface MedMineKept extends MedMyAll { at: number; out: MedMyStep[]; asked: string[] }
const mnEmpty = (): MedMineKept => ({ cover: { covers: [], claims: [] }, records: [], looks: [], shares: [], coming: [], names: {}, people: {}, family: [], at: 0, out: [], asked: [] });
const lookKey = (x: { place: string; by: string; at: number }): string => `${x.place}|${x.by}|${x.at}`;
/** Two steps about the same thing: only the last one counts. */
const mnAbout = (x: MedMyStep): string => (x.do === "why" ? `why|${lookKey(x)}` : x.do === "look" ? mnClaim(x.place, x.claim) : x.do === "more" ? `more|${x.place}|${x.rx}` : x.do === "mend" ? `mend|${x.place}|${x.entry}` : x.place);
const mnClaim = (place: string, claim: string): string => `look|${place}|${claim}`;
/** One visit, put together from what was written that day at that place. */
export interface MedMyVisit { id: string; entry: string; place: string; at: number; people: { name: string | null; role: string | null }[]; signs: Record<string, number> | null; notes: { text: string; by: string | null }[]; medicines: { item: string; qty: number; how: string | null }[]; tests: MedMyTest[]; vaccines: string[]; referrals: string[] }
export interface MedMyMedicine { id: string; place: string; at: number; item: string; qty: number; how: string | null; more: "may" | "waits" | "asked" | "yes" | "no" | "not_taken" | null; why: string | null }
export interface MedMyTest { id: string; test: string; place: string; at: number; value: number | null; range: MedOrder["range"]; called: boolean }
/** Below, above or inside what this laboratory calls usual. It is their range, and it never says what a value means. */
export const medUsual = (x: Pick<MedMyTest, "value" | "range">): "below" | "above" | "inside" | null => (x.value === null || !x.range ? null : x.value < x.range.low ? "below" : x.value > x.range.high ? "above" : "inside");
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
  /** How a place, an insurer or a colleague calls itself; null when it gave no name. */
  nameOf(id: string): string | null { return this.k.names[id] ?? null; }
  private who(place: string, by: string): { name: string | null; role: string | null } { return this.k.people[`${place}|${by}`] ?? { name: null, role: null }; }
  coming(): { place: string; at: number }[] { return this.k.coming.filter((x) => x.at > this.now()); }
  /** Every test of every place, the newest first. */
  tests(): MedMyTest[] { return this.records().flatMap((r) => r.M.orders(r.p).map((o) => ({ id: `${r.place}/${o.id}`, test: o.test, place: r.place, at: o.released ?? o.at, value: r.called.has(o.id) ? null : o.result, range: o.range, called: r.called.has(o.id) }))).sort((a, b) => b.at - a.at); }
  /** The same test over time, the oldest first: only results in the same unit, because others cannot be compared. */
  overTime(x: MedMyTest): MedMyTest[] { return x.range ? this.tests().filter((y) => y.test === x.test && y.value !== null && y.range?.unit === x.range!.unit && y.range.places === x.range!.places).reverse() : []; }
  /** The children this person holds; each has a record, a card and shares of their own. */
  family(): readonly MedChild[] { return this.k.family; }
  /** The medicines of every place, the newest first. `more`: may the person ask for more, or where that question stands now. */
  medicines(): MedMyMedicine[] {
    return this.records().flatMap((r) => r.M.rx(r.p).map((x): MedMyMedicine => { const key = `more|${r.place}|${x.id}`, a = r.M.of(r.p, "again_answer").find((o) => o.d.rx === x.id), asked = r.M.of(r.p, "again").some((o) => o.d.rx === x.id);
      const more = a ? (a.d.yes === true ? "yes" : "no") : this.k.out.some((y) => mnAbout(y) === key) ? "waits" : asked ? "asked" : this.no.has(key) ? "not_taken" : !x.stopped && x.given.length > 0 ? "may" : null;
      return { id: x.id, place: r.place, at: x.at, item: x.item, qty: x.qty, how: x.how ?? null, more, why: a && typeof a.d.why === "string" ? a.d.why : null }; })).sort((a, b) => b.at - a.at);
  }
  askMore(place: string, rx: string): void { const m = this.medicines().find((x) => x.place === place && x.id === rx); if (m?.more !== "may" && m?.more !== "not_taken") return; this.no.delete(`more|${place}|${rx}`); this.put({ do: "more", place, rx }); }
  /** Something at this entry is wrong. "waits" until the cloud has it, then "asked"; the old entry stays. */
  mending(place: string, entry: string): "waits" | "asked" | "not_taken" | null { const k = `mend|${place}|${entry}`; return this.k.out.some((y) => mnAbout(y) === k) ? "waits" : this.no.has(k) ? "not_taken" : this.k.asked.includes(k) ? "asked" : null; }
  mend(place: string, entry: string, wrong: MedWrong): void { const k = `mend|${place}|${entry}`; this.no.delete(k); this.k.asked = [...this.k.asked.filter((x) => x !== k), k]; this.put({ do: "mend", place, entry, wrong }); }
  /** What the person owes and paid, at every place, the newest first. A page to pay counts only for the amount it was made for. */
  private toPay = new Map<string, { url: string; cents: number; ready: boolean }>();
  bills(): { key: string; place: string; bill: MedBill; page: { url: string; ready: boolean } | null }[] { return this.records().flatMap((r) => medBills(r.M, r.p).map((bill) => { const key = `${r.place}/${bill.id}`, x = this.toPay.get(key); return { key, place: r.place, bill, page: x && x.cents === bill.left && bill.left > 0 ? { url: x.url, ready: x.ready } : null }; })).sort((a, b) => b.bill.at - a.bill.at); }
  /** The page where the person pays the place, through its payment partner. Never queued: with no internet nothing is asked. */
  async pay(key: string): Promise<{ ok: true } | { ok: false; why: string }> { const b = this.bills().find((x) => x.key === key); if (!b || b.bill.left <= 0) return { ok: false, why: "unknown" }; return this.now1(async () => { const r = await this.door.pay(b.place, b.bill.id); this.toPay.set(key, { url: r.url, cents: r.cents, ready: r.ready !== false }); }); }
  problems(): { what: string; place: string; since: number; over: number | null }[] { return this.records().flatMap((r) => r.M.problems(r.p).map((x) => ({ what: x.what, place: r.place, since: x.since, over: x.over }))).sort((a, b) => Number(a.over !== null) - Number(b.over !== null) || b.since - a.since); }
  /** Past visits, the newest first. `day` tells the person's own day of a minute. */
  visits(day: (minute: number) => number = (m) => Math.floor(m / 1440)): MedMyVisit[] {
    const kinds = new Set(["arrived", "signs", "note", "seen", "order", "rx", "vaccine", "referral"]), out: MedMyVisit[] = [], tests = this.tests();
    for (const r of this.records()) {
      const days = new Map<number, MedOp[]>(); for (const o of r.M.of(r.p)) if (kinds.has(o.kind)) days.set(day(o.at), [...(days.get(day(o.at)) ?? []), o]);
      for (const [d, l] of days) { const on = (x: { at: number }): boolean => day(x.at) === d, asked = new Set(l.filter((o) => o.kind === "order").map((o) => `${r.place}/${o.id}`)), seen = new Map(l.filter((o) => !o.by.startsWith("person:") && o.by !== "machine").map((o) => [o.by, this.who(r.place, o.by)]));
        out.push({ id: `${r.place}/${d}`, entry: (l.find((o) => o.kind !== "arrived") ?? l[0]!).id, place: r.place, at: l[0]!.at, people: [...seen.values()].filter((x) => x.name || x.role), signs: (l.filter((o) => o.kind === "signs").at(-1)?.d.s as Record<string, number> | undefined) ?? null, notes: r.M.notes(r.p).filter(on).map((n) => ({ text: n.text, by: this.who(r.place, n.by).name })),
          medicines: r.M.rx(r.p).filter(on).map((x) => ({ item: x.item, qty: x.qty, how: x.how ?? null })), tests: tests.filter((x) => asked.has(x.id)), vaccines: l.filter((o) => o.kind === "vaccine").map((o) => String(o.d.vaccine)), referrals: l.filter((o) => o.kind === "referral").map((o) => String(o.d.to)) }); }
    }
    return out.sort((a, b) => b.at - a.at);
  }
  /** Looks for a health place by name: with the internet only, and what was typed is kept nowhere. */
  async find(name: string): Promise<{ ok: true; places: MedFound[] } | { ok: false; why: string }> { let l: MedFound[] = []; const r = await this.now1(async () => { l = await this.door.find(name); }); if (!r.ok) return r; const own = new Set(this.k.records.map((x) => x.place)); l = l.filter((x) => !own.has(x.place)); for (const x of l) this.k.names[x.place] ??= x.name; return { ok: true, places: l }; }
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
  private seen(): string { return JSON.stringify([this.k.records, this.k.looks, this.k.shares, this.k.cover, this.k.coming, this.k.names, this.k.family, this.k.out]); }
  /** What waits goes in its order, then everything is read anew. True when the page has something new. */
  async round(): Promise<boolean> {
    if (this.busy || !this.online()) return false; this.busy = true; const was = this.seen();
    try {
      while (this.k.out.length) {
        const x = this.k.out[0]!, gone = (): void => { this.k.out = this.k.out.filter((y) => y !== x); };
        if (x.do === "share" && x.until <= this.now()) { gone(); continue; }
        try { await (x.do === "share" ? this.door.share(x.place, x.until) : x.do === "stop" ? this.door.stop(x.place) : x.do === "look" ? this.door.askLook(x.place, x.claim) : x.do === "more" ? this.door.more(x.place, x.rx) : x.do === "mend" ? this.door.mend(x.place, x.entry, x.wrong) : this.door.askWhy(x.place, x.by, x.at)); gone(); }
        catch (e) { const w = e instanceof Error ? e.message : ""; if (!MP_NO.has(w) && w !== "not_right") throw e; gone(); if (x.do !== "why" && !(x.do === "look" && w === "state")) this.no.set(mnAbout(x), w); }   // "state": the claim moved on meanwhile, and the page shows how
      }
      const names = this.k.names, a = await this.door.all(); Object.assign(this.k, a, { names: { ...names, ...a.names }, at: this.now() }); this.parts = null;
    } catch (e) { if (e instanceof Error && e.message === "signed_out") { this.forget(); return true; } } finally { this.busy = false; }
    return was !== this.seen();
  }
  /** The code from the clinic's desk: once, with the internet, and never kept here. */
  async link(code: string, child = false): Promise<{ ok: true } | { ok: false; why: string }> { return this.now1(async () => { await this.door.link(code.replace(/[\s-]/g, "").toUpperCase(), child); await this.round(); }); }
  /** A new code for the paper card. It is shown now and kept nowhere. */
  async card(): Promise<{ ok: true; code: string } | { ok: false; why: string }> { let code = ""; const r = await this.now1(async () => { code = await this.door.newCard(); }); return r.ok ? { ok: true, code } : r; }
  private async now1(f: () => Promise<void>): Promise<{ ok: true } | { ok: false; why: string }> { if (!this.online()) return { ok: false, why: "offline" }; try { await f(); return { ok: true }; } catch (e) { const w = e instanceof Error ? e.message : ""; return { ok: false, why: MP_NO.has(w) || w === "wait" || w === "name" || w === "signed_out" ? w : "offline" }; } }
}

/** Small letters, no marks (core/health_cloud.py plain_name). */
const medPlain = (x: string): string => x.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
/** A stand-in for the cloud in demos and tests, in memory only: the same answers as services/health.py. */
export class MedSandMine implements MedMineDoor {
  records: MedMyRecord[] = []; seen: MedMyLook[] = []; on: { place: string; until: number; topics: string[] }[] = []; asked: string[] = []; next: { place: string; at: number }[] = []; names: Record<string, string> = {}; people: MedMyAll["people"] = {}; sure: MedMyCover = { covers: [], claims: [] };
  /** Codes a clinic gave, with the record each one brings. */
  readonly codes = new Map<string, MedMyRecord>(); kids: { who: string; name: string; sand: MedSandMine }[] = []; mended: string[] = []; codeName = "";
  of(who: string): MedMineDoor { return this.kids.find((c) => c.who === who)!.sand; }
  async more(place: string, rx: string) { this.net(rx); const r = this.records.find((x) => x.place === place && x.entries.some((o) => o.id === rx)); if (!r) throw new Error("unknown"); r.entries.push({ id: `cl:${++this.seq}`, at: Math.floor(this.now() / 60), by: `person:${r.p}`, p: r.p, kind: "again", d: { rx } } as MedOp); }
  async mend(place: string, entry: string, why: string) { this.net(entry); this.mended.push(`${place}|${entry}|${why}`); } readonly no = new Map<string, string>(); private n = 0; private seq = 0;
  constructor(private readonly online: () => boolean, private readonly now: () => number, private readonly make: () => string) {}
  private net(place = ""): void { if (!this.online()) throw new Error("offline"); const w = this.no.get(place); if (w) throw new Error(w); }
  /** The payment partner, played here: it says yes a few seconds later, and only then the bill counts as paid. */
  private asks: { place: string; bill: string; cents: number; at: number }[] = [];
  async pay(place: string, bill: string) { this.net(`pay|${bill}`); const r = this.records.find((x) => x.place === place); if (!r) throw new Error("unknown"); const M = new LiveMed("s", [], () => 0); M.log.join(r.entries); const cents = M.owed(bill); if (cents <= 0) throw new Error("nothing"); this.asks = [...this.asks.filter((x) => x.bill !== bill), { place, bill, cents, at: this.now() }]; return { url: `https://pay.lynkomni.com/link#SAMPLE${++this.seq}`, cents, ready: true }; }
  private partner(): void { for (const x of this.asks.filter((y) => this.now() - y.at >= 8)) this.records.find((r) => r.place === x.place)!.entries.push({ id: `cl:${++this.seq}`, at: Math.floor(this.now() / 60), by: "cloud", p: this.records.find((r) => r.place === x.place)!.p, kind: "paid", d: { bill: x.bill, cents: x.cents, ref: "SAMPLE" } }); this.asks = this.asks.filter((y) => this.now() - y.at < 8); }
  async all() { this.net(); this.partner(); return structuredClone({ records: this.records, looks: this.seen, shares: this.on.filter((x) => x.until > this.now()), cover: this.sure, coming: this.next, names: this.names, people: this.people, family: this.kids.map((c) => ({ who: c.who, name: c.name })) }); }
  async find(name: string) { this.net(); const w = medPlain(name); if (w.replace(/ /g, "").length < 3) throw new Error("name"); return Object.entries(this.names).filter(([, n]) => w.split(" ").every((q) => medPlain(n).split(" ").some((x) => x.startsWith(q)))).map(([place, n]) => ({ place, name: n, country: "" })); }
  async share(to: string, until: number) { this.net(to); this.on = [...this.on.filter((x) => x.place !== to), { place: to, until, topics: [] }]; }
  async stop(to: string) { this.net(); this.on = this.on.filter((x) => x.place !== to); }
  async askWhy(place: string, by: string, at: number) { this.net(); this.asked.push(lookKey({ place, by, at })); }
  async askLook(place: string, claim: string) { this.net(claim); const c = this.sure.claims.find((x) => x.place === place && x.id === claim); if (!c) throw new Error("unknown"); if (c.state !== "refused") throw new Error("state"); c.asked = true; }
  async link(code: string, child = false) { this.net(); if (this.n >= 5) throw new Error("wait"); const r = this.codes.get(code); if (!r) { this.n++; throw new Error("unknown"); } this.codes.delete(code); if (child) { const sand = new MedSandMine(this.online, this.now, this.make); sand.records = [r]; sand.names = this.names; sand.people = this.people; this.kids.push({ who: `c${this.kids.length + 1}`, name: this.codeName, sand }); } else this.records.push(r); return r.place; }
  async newCard() { this.net(); return this.make(); }
}

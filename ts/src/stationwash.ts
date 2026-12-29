/** LynkStation's car wash (STATION UPDATE, master blueprint 88.7; catalog/station.v1.json wash), on the station's one record
 *  (ts/src/stationlive.ts): codes sold at the till or on the phone, washes bought at the wash itself, memberships, and the bays. A code
 *  works once and is kept only as a one-way mark; a wash that breaks down gives it back. Works without the internet, except buying. */
import { STATION_RULES } from "./station.generated.js";
import { fuNo } from "./stationlive.js";
import type { FuEntry, FuRes, LiveStation } from "./stationlive.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";

export interface FuProgramme { id: string; name: string; price: number; minutes: number }
interface FwCode { mark: string; prog: string; until: number; used: string | null }
interface FwMember { mark: string; prog: string; until: number; days: number[] }
export interface FwBay { id: string; state: "free" | "drive_in" | "washing" | "broken"; prog: string; mark: string; since: number }
export interface FwBuy { id: string; prog: string; price: number; bay: string; state: "waiting" | "paid" | "failed" | "refund_due" | "refunded"; begun: boolean }
const FW_ROUNDS = 2_000;

export class FuWash {
  codes: FwCode[] = []; members: FwMember[] = []; bays: FwBay[]; buys: FwBuy[] = []; private wrong: Record<string, number[]> = {};
  constructor(readonly s: LiveStation, readonly programmes: readonly FuProgramme[], bays: readonly string[]) { this.bays = bays.map((id) => ({ id, state: "free", prog: "", mark: "", since: 0 })); s.attach("wash.", (e) => this.take(e)); }
  /** Made slowly on purpose, so the codes cannot be tried out from the record. */
  private mark(code: string): string { let x = sha256(shaUtf8(`station-wash/${this.s.s.id}/${code}`)); for (let i = 0; i < FW_ROUNDS; i++) x = sha256(x); return shaHex(x); }
  bay(id: string): FwBay | undefined { return this.bays.find((b) => b.id === id); }
  programme(id: string): FuProgramme | undefined { return this.programmes.find((p) => p.id === id); }
  private good(code: string): boolean { return new RegExp(`^[0-9]{${STATION_RULES.wash.code_digits}}$`).test(code); }
  /** A code for one wash, made by the till or the cloud and given to the customer once. */
  sell(code: string, prog: string, by: string): FuRes {
    if (!this.s.allowed(by, "sell")) return fuNo("fu_why_role"); if (!this.programme(prog)) return fuNo("fu_why_amount"); if (!this.good(code)) return fuNo("fu_why_code"); const mark = this.mark(code); if (this.codes.some((c) => c.mark === mark) || this.members.some((m) => m.mark === mark)) return fuNo("fu_why_twice");
    this.s.write("wash.sold", { mark, prog, until: this.s.clock() + STATION_RULES.wash.valid_days * 86_400 }, by, `wash:${mark}`); return { ok: true };
  }
  member(code: string, prog: string, until: number, by: string): FuRes { if (!this.s.allowed(by, "sell")) return fuNo("fu_why_role"); if (!this.programme(prog) || until <= this.s.clock()) return fuNo("fu_why_amount"); if (!this.good(code)) return fuNo("fu_why_code"); const mark = this.mark(code); if (this.codes.some((c) => c.mark === mark)) return fuNo("fu_why_twice"); this.s.write("wash.member", { mark, prog, until }, by); return { ok: true }; }
  /** Seconds this bay still waits after too many wrong codes. */
  waits(bay: string): number { const R = STATION_RULES.wash, w = this.wrong[bay] ?? [], last = w.at(-1) ?? 0; return w.filter((t) => t > last - R.tries_wait_s).length >= R.tries ? Math.max(0, last + R.tries_wait_s - this.s.clock()) : 0; }
  private free(bay: string): FuRes { const b = this.bay(bay); return !b ? fuNo("fu_why_bay") : b.state === "broken" ? fuNo("fu_why_bay_broken") : b.state !== "free" ? fuNo("fu_why_busy") : { ok: true }; }
  /** The code is typed at the bay. The answer is the same for a used, an old and a wrong code. */
  enter(bay: string, code: string): FuRes {
    const f = this.free(bay); if (!f.ok) return f; if (this.waits(bay)) return fuNo("fu_why_code_wait"); const t = this.s.clock(), mark = this.good(code) ? this.mark(code) : "", c = this.codes.find((x) => x.mark === mark), m = this.members.find((x) => x.mark === mark), day = Math.floor((t + this.s.s.offset) / 86_400);
    if (c && !c.used && t < c.until) { this.s.write("wash.begin", { bay, mark, prog: c.prog }, ""); return { ok: true }; }
    if (m && t < m.until) { if (m.days.filter((d) => d === day).length >= STATION_RULES.wash.member_per_day) return fuNo("fu_why_member_day"); this.s.write("wash.begin", { bay, mark, prog: m.prog, day }, ""); return { ok: true }; }
    this.s.write("wash.wrong", { bay }, ""); return fuNo(this.waits(bay) ? "fu_why_code_wait" : "fu_why_wash_code");
  }
  buy(id: string, bay: string, prog: string): FuRes { const f = this.free(bay), p = this.programme(prog); if (!f.ok) return f; if (!p) return fuNo("fu_why_amount"); if (this.buys.some((x) => x.id === id)) return fuNo("fu_why_twice"); if (this.buys.some((x) => x.bay === bay && x.state === "waiting")) return fuNo("fu_why_busy"); this.s.write("wash.buy", { id, bay, prog, price: p.price }, "", `washbuy:${id}`); return { ok: true, id }; }
  /** The provider's answer: to the payment, or to the money going back. */
  answered(id: string, ok: boolean): void { const x = this.buys.find((y) => y.id === id); if (x?.state === "waiting") { this.s.write("wash.paid", { id, ok }, "provider", `washbuy:${id}/paid`); this.follow(); } else if (x?.state === "refund_due" && ok) this.s.write("wash.back", { id }, "provider", `washbuy:${id}/back`); }
  /** Paid at the wash: it opens now, or the money goes back when the bay was taken meanwhile. The device that keeps the bay asks this
   *  after every answer that arrives; two devices never open it twice. */
  follow(): void { for (const x of this.buys) if (x.state === "paid" && !x.begun) { if (this.free(x.bay).ok) this.s.write("wash.begin", { bay: x.bay, mark: `buy:${x.id}`, prog: x.prog }, "", `washbuy:${x.id}/begin`); else this.s.write("wash.owed", { id: x.id }, "", `washbuy:${x.id}/owed`); } }
  /** What the wash machine says: the car is in, the wash has ended, it broke down, it works again. */
  said(bay: string, what: "in" | "done" | "broke" | "works"): void { const b = this.bay(bay); if (!b) return; const from = { in: ["drive_in"], done: ["washing"], broke: ["free", "drive_in", "washing"], works: ["broken"] }[what]; if (from.includes(b.state)) this.s.write(`wash.${what}`, { bay }, ""); }
  left(bay: string): number { const b = this.bay(bay), p = b && this.programme(b.prog); return b?.state === "washing" && p ? Math.max(1, Math.ceil((b.since + p.minutes * 60 - this.s.clock()) / 60)) : 0; }
  private take(e: FuEntry): void {
    const d = e.d as { mark: string; prog: string; until: number; bay: string; day?: number; id: string; price: number; ok: boolean }, b = this.bays.find((x) => x.id === d.bay), x = this.buys.find((y) => y.id === d.id);
    switch (e.kind) {
      case "wash.sold": this.codes.push({ mark: d.mark, prog: d.prog, until: d.until, used: null }); break;
      case "wash.member": this.members = [...this.members.filter((m) => m.mark !== d.mark), { mark: d.mark, prog: d.prog, until: d.until, days: this.members.find((m) => m.mark === d.mark)?.days ?? [] }]; break;
      case "wash.wrong": this.wrong[d.bay] = [...(this.wrong[d.bay] ?? []), e.t]; break;
      case "wash.begin": { if (!b) break; Object.assign(b, { state: "drive_in", prog: d.prog, mark: d.mark, since: e.t }); this.wrong[d.bay] = []; const c = this.codes.find((y) => y.mark === d.mark); const own = this.buys.find((y) => `buy:${y.id}` === d.mark); if (own) own.begun = true; if (c) c.used = d.bay; if (d.day !== undefined) this.members.find((m) => m.mark === d.mark)?.days.push(d.day); break; }
      case "wash.in": if (b) { b.state = "washing"; b.since = e.t; } break;
      case "wash.done": if (b) Object.assign(b, { state: "free", prog: "", mark: "" }); break;
      case "wash.broke": if (b) { const c = this.codes.find((y) => y.mark === b.mark), m = this.members.find((y) => y.mark === b.mark), y = this.buys.find((z) => `buy:${z.id}` === b.mark); if (c && b.mark) c.used = null; if (m && b.mark) m.days.pop(); if (y?.state === "paid") y.state = "refund_due"; Object.assign(b, { state: "broken", prog: "", mark: "" }); } break;
      case "wash.works": if (b) b.state = "free"; break;
      case "wash.buy": this.buys.push({ id: d.id, prog: d.prog, price: d.price, bay: d.bay, state: "waiting", begun: false }); break;
      case "wash.paid": if (x) x.state = d.ok ? "paid" : "failed"; break; case "wash.owed": if (x) x.state = "refund_due"; break; case "wash.back": if (x) x.state = "refunded"; break;
    }
  }
}

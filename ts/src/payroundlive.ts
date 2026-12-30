/** LynkHR's pay bands and pay rounds (EVERY OPTION, piece 2; rules in catalog/payroll.v1.json rounds): the pay of many people changed
 *  from one day within a budget, prepared by one person and approved by others, on the pay records of ts/src/paylive.ts. */
import type { LivePay } from "./paylive.js";
import type { LiveWorkforce, WfRes } from "./workforcelive.js";
import { PAYROLL } from "./payroll.generated.js";
import { payChangeOk } from "./hr.js";
import { mulDiv } from "./books.js";

export interface PayBand { id: string; name: string; low: number; high: number; currency: string }
export interface RoundLine { person: string; was: number; next: number; reason: string }
export interface PayRound { id: string; name: string; from: string; budget: number; currency: string; by: string; state: (typeof PAYROLL.rounds.states)[number]; lines: RoundLine[]; first: string; second: string; reason: string }
const prNo = (why: string): WfRes => ({ ok: false, why });

export class LivePayRounds {
  bands: PayBand[] = []; /** Position code to band. */ gradeOf: Record<string, string> = {}; rounds: PayRound[] = []; private n = 1000;
  constructor(readonly w: LiveWorkforce, readonly pay: LivePay) {}
  private boss(id: string): boolean { return this.w.user(id) !== undefined && this.w.user(id)!.role !== "staff"; }
  private covers(by: string, person: string): boolean { return this.w.covers(by, this.w.placed(person)?.country ?? ""); }
  setBand(b: { name: string; low: number; high: number; currency: string }, by: string): WfRes {
    if (!this.boss(by)) return prNo("wf_why_role"); if (!b.name.trim()) return prNo("crl_why_name"); if (!Number.isSafeInteger(b.low) || !Number.isSafeInteger(b.high) || b.low <= 0 || b.high < b.low) return prNo("lr_why_band"); if (!/^[A-Z]{3}$/.test(b.currency)) return prNo("wf_why_currency");
    const old = this.bands.find((x) => x.name.toLowerCase() === b.name.trim().toLowerCase()); if (old) { Object.assign(old, { low: b.low, high: b.high, currency: b.currency }); return { ok: true, id: old.id }; }
    const id = `BAND-${++this.n}`; this.bands.push({ id, ...b, name: b.name.trim() }); return { ok: true, id };
  }
  grade(position: string, band: string, by: string): WfRes { if (!this.boss(by)) return prNo("wf_why_role"); if (!this.w.position(position)) return prNo("wf_why_position"); if (band && !this.bands.some((b) => b.id === band)) return prNo("wf_why_state"); if (band) this.gradeOf[position] = band; else delete this.gradeOf[position]; return { ok: true }; }
  bandOf(position: string): PayBand | null { return this.bands.find((b) => b.id === this.gradeOf[position]) ?? null; }
  /** Where a yearly pay stands against the band of the person's position: "" inside it or without a band. */
  against(person: string, yearly: number, currency: string): "" | "below" | "above" { const b = this.bandOf(this.w.placed(person)?.position ?? ""); return !b || b.currency !== currency ? "" : yearly < b.low ? "below" : yearly > b.high ? "above" : ""; }

  round(id: string): PayRound | undefined { return this.rounds.find((r) => r.id === id); }
  open(r: { name: string; from: string; budget: number; currency: string }, by: string): WfRes {
    if (!this.boss(by)) return prNo("wf_why_role"); if (!r.name.trim()) return prNo("crl_why_name"); if (!/^\d{4}-\d{2}-\d{2}$/.test(r.from) || r.from < this.w.today()) return prNo("lr_why_from"); if (!Number.isSafeInteger(r.budget) || r.budget <= 0) return prNo("pay_why_amount"); if (!/^[A-Z]{3}$/.test(r.currency)) return prNo("wf_why_currency");
    const id = `RND-${++this.n}`; this.rounds.push({ id, ...r, name: r.name.trim(), by, state: "open", lines: [], first: "", second: "", reason: "" }); return { ok: true, id };
  }
  setLine(id: string, l: { person: string; next: number; reason: string }, by: string): WfRes {
    const r = this.round(id); if (!r || r.state !== "open") return prNo("wf_why_state"); if (!this.boss(by)) return prNo("wf_why_role"); if (by === l.person) return prNo("wf_why_own"); if (!this.w.placed(l.person, r.from) || !this.covers(by, l.person)) return prNo("wf_why_scope");
    const now = this.pay.payOn(l.person, r.from); if (!now) return prNo("pay_why_no_pay"); if (now.currency !== r.currency) return prNo("lr_why_round_currency"); if (!Number.isSafeInteger(l.next) || l.next <= 0) return prNo("pay_why_amount"); if (!l.reason.trim()) return prNo("wf_why_reason");
    r.lines = [...r.lines.filter((x) => x.person !== l.person), { person: l.person, was: now.yearly, next: l.next, reason: l.reason.trim() }]; return { ok: true };
  }
  dropLine(id: string, person: string, by: string): WfRes { const r = this.round(id); if (!r || r.state !== "open") return prNo("wf_why_state"); if (!this.boss(by)) return prNo("wf_why_role"); r.lines = r.lines.filter((x) => x.person !== person); return { ok: true }; }
  /** What the round adds to a year's pay: each rise times the person's share of full time. */
  cost(r: PayRound): number { return r.lines.reduce((a, l) => a + mulDiv(l.next - l.was, this.w.placed(l.person, r.from)?.fte ?? 10000, 10000), 0); }
  send(id: string, by: string): WfRes { const r = this.round(id); if (!r || r.state !== "open") return prNo("wf_why_state"); if (!this.boss(by)) return prNo("wf_why_role"); if (!r.lines.length) return prNo("lr_why_round_empty"); r.state = "sent"; r.by = by; return { ok: true }; }
  refuse(id: string, by: string, reason: string): WfRes { const r = this.round(id), no = this.mayAnswer(r, by); if (no) return prNo(no); if (!reason.trim()) return prNo("wf_why_reason"); r!.state = "refused"; r!.reason = reason.trim(); return { ok: true }; }
  private mayAnswer(r: PayRound | undefined, by: string): string | null { if (!r || r.state !== "sent") return "wf_why_state"; if (!this.boss(by)) return "wf_why_role"; if (r.by === by || r.first === by || r.lines.some((l) => l.person === by)) return "wf_why_own"; return r.lines.every((l) => this.covers(by, l.person)) ? null : "wf_why_scope"; }
  /** The first yes is enough inside the budget; above it a second person is asked. Then every line becomes a pay record. */
  approve(id: string, by: string): WfRes {
    const r = this.round(id), no = this.mayAnswer(r, by); if (no) return prNo(no);
    if (r!.lines.some((l) => this.pay.payOn(l.person, r!.from)?.yearly !== l.was || !this.w.placed(l.person, r!.from))) return prNo("lr_why_round_changed");
    if (!r!.first) r!.first = by; else r!.second = by;
    if (!payChangeOk(r!.by, r!.first, this.cost(r!), r!.budget, r!.second || null)) return { ok: true, value: 1 };
    for (const l of r!.lines) if (l.next !== l.was) this.pay.fromRound({ person: l.person, from: r!.from, yearly: l.next, currency: r!.currency, reason: l.reason }, r!.by, r!.second || r!.first);
    r!.state = "approved"; return { ok: true, value: 0 };
  }
}

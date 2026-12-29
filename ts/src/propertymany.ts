/** LynkProperty's office work for several homes at once (build section 9B; catalog/property.v1.json many): agreement texts kept for
 *  re-use, a new year offered to many tenants, and the week of whoever repairs. Works on LiveProperty and LiveUpkeep only. A new year is
 *  a page of the agreement like any other: it counts only once somebody else approved it and every tenant signed. */
import { PROPERTY } from "./property.generated.js";
import { letAdd, letDays, letMonths, letRound } from "./propertylive.js";
import type { LetLease, LetRes, LiveProperty } from "./propertylive.js";
import type { LcJob, LiveUpkeep } from "./propertycare.js";

const PMR = PROPERTY.many, pmNo = (why: string): LetRes => ({ ok: false, why });
export interface PmText { id: string; name: string; kind: "home" | "business"; words: string; version: number; by: string; ok: string | null; day: string; lawyer: string }
export interface PmYear { id: string; place: string; months: number; bp: number; words: string; by: string; ok: string | null; list: { lease: string; to: string; from: string; rent: number; page: number | null; why: string }[] }
/** The gaps a text may hold; each is filled from the agreement itself. */
export const PM_GAPS = ["home", "tenants", "rent", "from", "notice"] as const;

export class LivePropertyMany {
  texts: PmText[] = []; years: PmYear[] = []; private n = 0;
  constructor(readonly h: LiveProperty, readonly care: LiveUpkeep) {}

  // ---- texts for re-use ----
  /** A changed text is a new version that waits for its own yes; the one in use stays until then. */
  setText(by: string, d: { name: string; kind: PmText["kind"]; words: string; lawyer: string }): LetRes {
    if (!this.h.can(by, PMR.set)) return pmNo("not_allowed"); const name = d.name.trim(), words = d.words.trim(); if (!name || !words || words.length > PMR.text_most) return pmNo("what"); if ([...words.matchAll(/\{(\w+)\}/g)].some((m) => !(PM_GAPS as readonly string[]).includes(m[1]!))) return pmNo("gap");
    const old = this.texts.filter((t) => t.name === name && t.kind === d.kind); this.texts = this.texts.filter((t) => !(t.name === name && t.kind === d.kind && !t.ok)); const id = `t${++this.n}`; this.texts.push({ id, name, kind: d.kind, words, version: Math.max(0, ...old.filter((t) => t.ok).map((t) => t.version)) + 1, by, ok: null, day: this.h.today(), lawyer: d.lawyer.trim() }); return { ok: true, id };
  }
  okText(id: string, by: string): LetRes { const t = this.texts.find((x) => x.id === id); if (!this.h.can(by, PMR.approve)) return pmNo("not_allowed"); if (!t || t.ok) return pmNo("nothing_waiting"); if (t.by === by) return pmNo("own_work"); t.ok = by; t.day = this.h.today(); return { ok: true }; }
  /** The newest approved version of each text. */
  ready(kind: PmText["kind"]): PmText[] { const last = new Map<string, PmText>(); for (const t of this.texts) if (t.ok && t.kind === kind && (last.get(t.name)?.version ?? 0) < t.version) last.set(t.name, t); return [...last.values()]; }
  fill(id: string, gaps: Record<(typeof PM_GAPS)[number], string>): string | null { const t = this.texts.find((x) => x.id === id && x.ok); return t ? t.words.replace(/\{(\w+)\}/g, (_, k: string) => gaps[k as (typeof PM_GAPS)[number]] ?? "") : null; }

  // ---- a new year for many ----
  /** Agreements of a place that end within the days asked, with nothing waiting for them yet. */
  ending(place: string, days: number): { lease: LetLease; ends: string }[] {
    const day = this.h.today(); return this.h.leases.flatMap((l) => { const e = this.h.ends(l); return this.h.unit(l.unit)!.place === place && this.h.state(l) === "running" && !l.notice && e !== null && letDays(day, e) <= days && !this.busy(l) ? [{ lease: l, ends: e }] : []; }).sort((a, b) => a.ends.localeCompare(b.ends));
  }
  private busy(l: LetLease): boolean { return l.pages.some((p) => !p.ok || l.tenants.some((t) => !p.signed[t])) || this.years.some((y) => !y.ok && y.list.some((x) => x.lease === l.id)); }
  /** The list with each new rent, for a second person to look at. A rise above what the agreement allows is refused, never cut quietly. */
  prepare(by: string, d: { place: string; leases: string[]; months: number; bp: number; words: string }): LetRes {
    if (!this.h.can(by, PMR.set)) return pmNo("not_allowed"); if (!d.leases.length || new Set(d.leases).size !== d.leases.length || !d.words.trim()) return pmNo("what"); if (!Number.isInteger(d.months) || d.months < 1 || d.months > PMR.months_most || !Number.isInteger(d.bp) || d.bp < 0 || d.bp > 10_000) return pmNo("amount");
    const can = this.ending(d.place, PMR.ahead_days), list: PmYear["list"] = [];
    for (const id of d.leases) { const c = can.find((x) => x.lease.id === id); if (!c) return pmNo("changed"); const cap = c.lease.rise?.cap_bp ?? null; if (d.bp > 0 && cap !== null && d.bp > cap) return pmNo("not_in_agreement"); const now = this.h.rentOn(c.lease, c.ends), from = letAdd(c.ends, 1); list.push({ lease: id, from, to: letAdd(letMonths(from, d.months), -1), rent: now + letRound(BigInt(now) * BigInt(d.bp), 10_000n), page: null, why: "" }); }
    const id = `r${++this.n}`; this.years.push({ id, place: d.place, months: d.months, bp: d.bp, words: d.words.trim(), by, ok: null, list }); return { ok: true, id };
  }
  /** Approved by somebody else: each agreement gets its page, which the tenant signs on their own phone. One that changed meanwhile is left out and says so. */
  approve(id: string, by: string): LetRes & { made: number; left: number } {
    const y = this.years.find((x) => x.id === id), none = { made: 0, left: 0 }; if (!this.h.can(by, PMR.approve)) return { ...pmNo("not_allowed"), ...none }; if (!y || y.ok) return { ...pmNo("nothing_waiting"), ...none }; if (y.by === by) return { ...pmNo("own_work"), ...none };
    y.ok = by; let made = 0; for (const x of y.list) { const l = this.h.lease(x.lease)!; if (this.h.state(l) !== "running" || l.notice || this.busy(l) || letAdd(this.h.ends(l) ?? "2000-01-01", 1) !== x.from) { x.why = "changed"; continue; } const r = this.h.addPage(y.by, x.lease, { from: x.from, rent: x.rent, to: x.to, words: y.words }); if (!r.ok) { x.why = r.why ?? "changed"; continue; } x.page = l.pages.length - 1; const a = this.h.agreePage(x.lease, x.page, by); if (a.ok) made += 1; else x.why = a.why ?? ""; } return { ok: true, made, left: y.list.length - made };
  }
  drop(id: string, by: string): LetRes { const y = this.years.find((x) => x.id === id); if (!this.h.can(by, PMR.set)) return pmNo("not_allowed"); if (!y || y.ok) return pmNo("nothing_waiting"); this.years = this.years.filter((x) => x !== y); return { ok: true }; }
  /** How many said yes so far. */
  signed(id: string): { yes: number; of: number } { const y = this.years.find((x) => x.id === id)!, on = y.list.filter((x) => x.page !== null); return { yes: on.filter((x) => { const l = this.h.lease(x.lease)!, p = l.pages[x.page!]!; return l.tenants.every((t) => p.signed[t]); }).length, of: on.length }; }

  // ---- the week of whoever repairs ----
  /** Seven days from a day: who goes where and when. What has no time yet is shown apart, danger first. Two visits at the same time are marked. */
  week(by: string, place: string, start: number): { visits: { job: LcJob; who: string; day: number; from: number; to: number; yes: boolean; clash: boolean }[]; none: LcJob[] } {
    if (!this.h.can(by, PROPERTY.upkeep.set)) return { visits: [], none: [] }; const open = this.care.jobs.filter((j) => j.place === place && (j.state === "new" || j.state === "given")), all = this.care.jobs.filter((j) => j.state === "given" && j.visit && j.worker);
    const visits = open.flatMap((j) => { const v = j.state === "given" ? j.visit : null; if (!v || v.from < start || v.from >= start + 7 * 86_400) return []; return [{ job: j, who: j.worker!, day: Math.floor((v.from - start) / 86_400), from: v.from, to: v.to, yes: !!v.yes, clash: all.some((o) => o !== j && o.worker === j.worker && o.visit!.from < v.to && o.visit!.to > v.from) }]; }).sort((a, b) => a.from - b.from);
    const rank = { urgent: 0, soon: 1, normal: 2 } as const; return { visits, none: open.filter((j) => !(j.state === "given" && j.visit)).sort((a, b) => rank[a.haste] - rank[b.haste] || a.t - b.t) };
  }
}

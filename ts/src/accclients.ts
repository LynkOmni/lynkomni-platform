/** Businesses an accountant looks after, in one list (claude/lynkomni-options-lynkacc.md piece 3), without a screen. A business lets a
 *  person in, for a time it chooses, and ends it whenever it likes; the list then shows nothing of it any more. Every look at a business
 *  is written in that business's own trail. Reads LiveBooks; the only thing it writes is who may look. */
import { sampleBooks } from "./acclive.js";
import type { Helper, LiveBooks, Person, Result } from "./acclive.js";

const cqNo = (why: string): Result => ({ ok: false, why, id: null }) as Result, cqYes = (id: string): Result => ({ ok: true, why: null, id }) as Result;
const cqDayOk = (d: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;
/** Lets a person outside the business look after its books. Only the owner does, and it always ends on a day. */
export function cqInvite(B: LiveBooks, o: { name: string; handle: string; from: string; until: string; by: string }): Result {
  const h = o.handle.trim().replace(/^@/, "").toLowerCase(); if (B.people.find((p) => p.id === o.by)?.role !== "owner") return cqNo("cq_why_owner"); if (!o.name.trim() || !/^[a-z0-9._]{3,30}$/.test(h)) return cqNo("cq_why_helper"); if (!cqDayOk(o.from) || !cqDayOk(o.until) || o.until <= o.from) return cqNo("acl_why_date");
  if (B.helpers.some((x) => x.handle === h && x.state !== "ended")) return cqNo("cq_why_helper_in"); B.helpers.push({ name: o.name.trim(), handle: h, from: o.from, until: o.until, state: "asked", by: o.by }); B.told("cq_t_helper", { name: o.name.trim() }); return cqYes(h);
}
export function cqAnswer(B: LiveBooks, handle: string, yes: boolean): Result { const x = B.helpers.find((h) => h.handle === handle && h.state === "asked"); if (!x) return cqNo("acl_why_state"); x.state = yes ? "on" : "ended"; B.told(yes ? "cq_t_helper_on" : "cq_t_helper_no", { name: x.name }); return cqYes(handle); }
export function cqEnd(B: LiveBooks, handle: string): Result { const x = B.helpers.find((h) => h.handle === handle && h.state !== "ended"); if (!x) return cqNo("acl_why_state"); x.state = "ended"; B.told("cq_t_helper_end", { name: x.name }); return cqYes(handle); }
/** Whether this person may look on this day. */
export const cqMay = (B: LiveBooks, handle: string, today: string): Helper | null => B.helpers.find((h) => h.handle === handle && h.state === "on" && h.from <= today && today <= h.until) ?? null;

export interface CqClient { id: string; name: string; books: LiveBooks }
export interface CqRow { id: string; name: string; ok: boolean; until: string; bank: number; approve: number; reconciled: string; locked: string; last: string; owedLate: number; payLate: number; suspense: boolean; waits: number }
/** One line for each business that let this person in: what waits there, never one customer, supplier or amount of somebody else. */
export function cqRows(clients: readonly CqClient[], handle: string, today: string): CqRow[] {
  return clients.flatMap(({ id, name, books: B }) => {
    const h = cqMay(B, handle, today); if (!h) return B.helpers.some((x) => x.handle === handle && x.state === "asked") ? [{ id, name, ok: false, until: "", bank: 0, approve: 0, reconciled: "", locked: "", last: "", owedLate: 0, payLate: 0, suspense: false, waits: 0 }] : [];
    const bank = B.bank.filter((l) => B.lineOpen(l)).length, approve = B.pending.length + B.bills.filter((b) => b.state === "awaiting_approval").length + B.claims.filter((c) => c.state === "submitted").length + B.cheques.filter((c) => c.state === "to_sign").length, late = (s: "customers" | "suppliers"): number => B.openItems(s, today).items.filter((i) => i.late > 0).length, owedLate = late("customers"), payLate = late("suppliers"), suspense = B.balance("1900") !== 0;
    return [{ id, name, ok: true, until: h.until, bank, approve, reconciled: B.recs.filter((r) => r.approvedBy).map((r) => r.to).sort().pop() ?? "", locked: B.lock ?? "", last: B.entries.reduce((d, e) => (e.date > d ? e.date : d), ""), owedLate, payLate, suspense, waits: bank + approve + owedLate + payLate + (suspense ? 1 : 0) }];
  }).sort((a, b) => Number(b.ok) - Number(a.ok) || b.waits - a.waits || a.name.localeCompare(b.name));
}
/** Opens a business from the list; the business sees that it was opened, by whom and when. */
export function cqOpen(c: CqClient, handle: string, today: string): Result { const h = cqMay(c.books, handle, today); if (!h) return cqNo("cq_why_not_in"); c.books.told("cq_t_looked", { name: h.name }); return cqYes(c.id); }
/** Two sample businesses for the page to try: one that let the person in, one that asks. Always named as samples. */
export function cqSamples(people: readonly Person[], taxBp: number, t: (k: string, v?: Record<string, string | number>) => string): CqClient[] {
  return [1, 2].map((n) => { const books = sampleBooks(people, taxBp); books.helpers.push({ name: "Yaa", handle: "yaa.books", from: "2026-11-01", until: "2027-10-31", state: n === 1 ? "on" : "asked", by: "u-owner" }); return { id: `s${n}`, name: t("cq_sample", { n }), books }; });
}

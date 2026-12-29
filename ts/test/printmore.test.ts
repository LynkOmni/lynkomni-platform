/** More ways to print (ts/src/printmore.ts): files, email and guests, another site, the code, reports by themselves, scans and copies. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveDriverFleet } from "../src/driverfleet.js";
import { LivePrintMore, pmBefore, pmPages, pmSniff } from "../src/printmore.js";

const T = Date.parse("2026-11-20T09:00:00Z") / 1000, D = 86400, bytes = (s: string): Uint8Array => Uint8Array.from([...s].map((c) => c.charCodeAt(0))), PDF = (n: number): Uint8Array => bytes(`%PDF-1.7 ${"<</Type /Page>>".repeat(n)}<</Type /Pages /Count ${n}>>`), PNG = bytes("\x89PNG\r\n\x1a\n");
const W = { id: "ana", team: "office", place: "office", site: "main" }, O = { copies: 1, color: false, both: false, wait: false, site: "main", printer: "" };
function world() { const at = { t: T }, F = new LiveDriverFleet(() => at.t); for (const [id, site] of [["p1", "main"], ["p2", "main"], ["p3", "north"]] as const) F.put({ id, name: id, site, place: "office", role: "office_printer", model: "M", color: false, works: true, cost: { mono: 10_000, color: 50_000 } }, "jo", "owner"); let k = 0; return { at, F, M: new LivePrintMore(F, (n) => `code${++k}`.padEnd(n, "x")) }; }
const why = (r: { ok: boolean; why?: string }): string => (r.ok ? "ok" : r.why ?? ""), out = (F: LiveDriverFleet, n: number, p?: number): void => { F.answer(n, "accepted"); F.answer(n, "confirmed", p); };

test("a file is judged by its bytes, its pages are counted, and it comes out where the person chose", () => {
  assert.deepEqual([pmSniff(PDF(1)), pmSniff(PNG), pmSniff(bytes("MZ")), pmSniff(bytes("hello")), pmSniff(new Uint8Array([0xff, 0xd8, 0xff])), pmSniff(bytes("RIFF1234WEBP")), pmSniff(bytes("RIFF1234WAVE"))], ["pdf", "png", null, null, "jpeg", "webp", null]);
  assert.deepEqual([pmPages(PDF(12), "pdf"), pmPages(bytes("%PDF-1.7 <</Type/Pages/Kids[1 0 R]/Count 7>>"), "pdf"), pmPages(bytes("%PDF-1.7 packed"), "pdf"), pmPages(PNG, "png")], [12, 7, null, 1]);
  const { F, M } = world(), r = M.print(W, PDF(3), { ...O, copies: 2, printer: "p2" }); assert.ok(r.ok); assert.deepEqual([r.job.printer, r.job.state, r.job.pages, r.job.cost], ["p2", "sent", 3, 60]);                                    // 6 pages of 10
  assert.equal(why(M.print(W, bytes("MZ"), O)), "file"); assert.equal(why(M.print(W, bytes("%PDF-1.7 packed"), O)), "too_many", "it does not say how many: the person writes it"); assert.equal(why(M.print(W, bytes("%PDF-1.7 packed"), { ...O, pages: 4 })), "ok"); assert.equal(why(M.print(W, PNG, { ...O, printer: "gone" })), "not_found");
  F.works("p2", false); const b = M.print(W, PDF(1), { ...O, printer: "p2" }); assert.ok(b.ok); assert.equal(b.job.printer, "p1", "another takes over"); const c = M.print(W, PDF(1), { ...O, wait: true }); assert.ok(c.ok); assert.equal(c.job.waits, "owner");
  const n = M.print(W, PDF(2), { ...O, site: "north" }); assert.ok(n.ok); assert.equal(n.job.printer, "p3", "at the other site"); out(F, n.job.n, 5); assert.deepEqual([n.job.pages, n.job.cost], [5, 50], "the printer's own count is what counts");
});
test("by email: my own address, a guest until the time ends, nobody else", () => {
  const { at, F, M } = world(), who = (e: string) => (e === "ana@example.org" ? W : null); assert.equal(M.arrived("ana@example.org", [PDF(1)], who).papers.length, 0, "off until it is switched on"); assert.equal(why(M.invite(W, "g@example.org", 1)), "off"); assert.equal(why(M.switchMail(true, "staff")), "not_allowed"); assert.equal(why(M.switchMail(true, "owner")), "ok");
  const a = M.arrived("Ana@Example.org", [PDF(2), bytes("MZ")], who); assert.deepEqual([a.papers.map((j) => [j.by, j.waits, j.pages, j.guest]), a.refused], [[["ana", "owner", 2, ""]], 1]);
  assert.deepEqual([why(M.invite(W, "nobody", 1)), why(M.invite(W, "g@example.org", 2)), why(M.invite(W, "G@example.org", 1)), why(M.invite(W, "g@example.org", 7))], ["person", "too_many", "ok", "already"]); const g = M.arrived("g@example.org", [PNG], who); assert.deepEqual(g.papers.map((j) => [j.by, j.guest]), [["ana", "g@example.org"]]);
  assert.equal(M.invited("ben", "staff").length, 0); assert.equal(M.invited("ben", "owner").length, 1); at.t += D; assert.equal(M.arrived("g@example.org", [PNG], who).papers.length, 0); assert.equal(M.refused, 2); assert.equal(F.jobs.length, 2); assert.equal(why(M.uninvite("g@example.org", "ana", "staff")), "not_found");
});
test("the code on a printer says nothing about it and opens only that one", () => { const { M } = world(), c = M.code("p2"); assert.equal(c.length, 12); assert.equal(M.code("p2"), c); assert.notEqual(M.code("p1"), c); assert.equal(M.opened(c)!.id, "p2"); assert.equal(M.opened("x"), null); assert.equal(M.opened(""), null); assert.equal(M.code("none"), ""); });
test("reports by themselves: once for each time that is over, only to who may see them, never for a quiet one", () => {
  assert.deepEqual([pmBefore(T, "month"), pmBefore(T, "week"), pmBefore(Date.parse("2026-01-04T00:00:00Z") / 1000, "month"), pmBefore(Date.parse("2026-11-16T00:00:00Z") / 1000, "week")], ["2026-10", "2026-11-09", "2025-12", "2026-11-09"]);   // 20 November is a Friday: this week began on the 16th
  const { at, F, M } = world(); assert.equal(why(M.plan("jo", "staff", ["jo"], "month")), "not_allowed"); assert.equal(why(M.plan("jo", "owner", ["no one"], "month")), "person"); assert.equal(why(M.plan("jo", "owner", ["@Joe", "ben"], "month")), "ok"); const j = M.print(W, PDF(1), O); assert.ok(j.ok); out(F, j.job.n); const may = (p: string): boolean => p === "joe";
  assert.equal(M.due(may).length, 0, "October was quiet"); at.t += 14 * D; const l = M.due(may); assert.deepEqual(l.map((s) => [s.to, s.period, s.state]), [["joe", "2026-11", "queued"]]); assert.equal(M.due(may).length, 0); M.cloud(l[0]!.id, "confirmed"); M.cloud(l[0]!.id, "failed"); assert.equal(l[0]!.state, "confirmed"); assert.equal(why(M.unplan(M.plans[0]!.id, "owner")), "ok");
});
test("scans keep only their number of pages, and a copy counts against the limit", () => {
  const { F, M } = world(); assert.equal(why(M.scan(W, 0, "email", true)), "too_many"); const s = M.scan(W, 4, "email", true), q = M.scan(W, 6, "files", false); assert.ok(s.ok && q.ok); assert.deepEqual([s.scan.state, q.scan.state], ["sent", "queued"]); assert.equal(M.scanned("2026-11"), 10); M.cloud(q.scan.id, "failed"); assert.equal(M.scanned("2026-11"), 4);
  F.cap({ kind: "person", id: "ana", by: "pages", every: "month", most: 5 }, true, "jo", "owner"); const a = M.copy(W, 2, 2, "p1"), b = M.copy(W, 1, 2, "p1"); assert.ok(a.ok && b.ok); assert.deepEqual([a.job.state, b.job.waits], ["sent", "yes"]);   // 4 pages, then 6
});

/** Johnny's tasks for LynkDriver (catalog/requirements.v1.json DRV-01 to DRV-20; the beat the leader rule), on LynkDriver alone. Johnny looks after
 *  the printers and devices of a chain with many sites. All names and figures are invented; every expected figure is worked by hand beside it. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { FltFetch, FltUpdates, LiveDriverFleet, fltCost, fltDocs, fltPack, fltRings, fltTakes, type FltAsk, type FltPrinter, type FltUnit } from "../src/driverfleet.js";
import { DRIVER_FLEET as R } from "../src/driverfleet.generated.js";
import { LiveHardware, PracticeBus } from "../src/hwlive.js";
import { mkReadLine, mkPassed, mkSelfTest } from "../src/makerkit.js";

const T0 = Date.UTC(2026, 10, 2, 9) / 1000, H = 3600, bytes = (s: string): Uint8Array => new TextEncoder().encode(s);
const shop = (at = { t: T0 }): { F: LiveDriverFleet; at: { t: number } } => ({ F: new LiveDriverFleet(() => at.t), at });
const P = (id: string, x: Partial<FltPrinter> = {}): FltPrinter => ({ id, name: id, site: "north", place: "office", role: "office_printer", model: "M1", color: false, works: true, cost: { mono: 12_500, color: 87_500 }, ...x });
let k = 0; const A = (x: Partial<FltAsk> = {}): FltAsk => ({ key: `k${++k}`, by: "ama", team: "sales", site: "north", role: "office_printer", doc: "report", pages: 1, copies: 1, color: false, data: bytes(`paper ${k}`), source: "lynkomni", ...x });
const print = (F: LiveDriverFleet, x: Partial<FltAsk> = {}) => { const r = F.print(A(x)); assert.ok(r.ok, JSON.stringify(r)); return r.job; };
const out = (F: LiveDriverFleet, n: number): void => { F.answer(n, "accepted"); F.answer(n, "confirmed"); };

test("DRV-01 1,200 printers of 300 sites move in from the old print server, and a second reading adds nothing", () => {
  const { F } = shop(), rows = Array.from({ length: 1200 }, (_, i) => ({ name: `Printer ${i}`, address: `10.${Math.floor(i / 250)}.${i % 250}.7`, model: "M1", site: `s${i % 300}`, role: "receipt_printer" }));
  const bad = [{ ...rows[0]!, address: "10.0.999.7" }, { ...rows[1]!, name: " " }, rows[2]!, rows[2]!]; assert.deepEqual(F.moveIn(bad, "jo", "manager"), { ok: false, why: "rows", rows: [{ row: 1, what: "address" }, { row: 2, what: "missing" }, { row: 4, what: "twice" }] }); assert.equal(F.printers.length, 0);
  assert.deepEqual(F.moveIn(rows, "jo", "staff"), { ok: false, why: "not_allowed" }); assert.deepEqual(F.moveIn(rows, "jo", "manager"), { ok: true, added: 1200, there: 0 }); assert.deepEqual(F.moveIn(rows, "jo", "manager"), { ok: true, added: 0, there: 1200 });
  assert.equal(F.printers.filter((p) => p.site === "s7").length, 4);                                     // 1,200 / 300 = 4 a site
});
test("DRV-02 A payslip waits for its owner, comes out at any site, and is then kept nowhere", () => {
  const { F } = shop(); F.put(P("n1"), "jo", "owner"); F.put(P("s1", { site: "south" }), "jo", "owner"); const j = print(F, { doc: "payslip" });
  assert.deepEqual([j.state, j.waits, j.printer], ["queued", "owner", ""]); assert.ok(F.holds(j.n)); assert.deepEqual(F.release("kofi", true, "s1"), { ok: false, why: "nothing" });
  assert.ok(F.release("ama", true, "s1").ok); assert.deepEqual([j.state, j.printer], ["sent", "s1"]); out(F, j.n); assert.equal(j.state, "confirmed"); assert.ok(!F.holds(j.n)); assert.ok(!JSON.stringify([F.jobs, F.log]).includes("paper "));
});
test("DRV-03 Guessing somebody's PIN at a printer is locked out, for ten minutes and not longer", () => {
  const { F, at } = shop(); F.put(P("n1"), "jo", "owner"); print(F, { doc: "contract" }); for (let i = 0; i < 5; i++) assert.deepEqual(F.release("ama", false, "n1"), { ok: false, why: "pin" });
  assert.deepEqual(F.release("ama", true, "n1"), { ok: false, why: "locked" }); at.t += 599; assert.deepEqual(F.release("ama", true, "n1"), { ok: false, why: "locked" }); at.t += 1; assert.ok(F.release("ama", true, "n1").ok);   // 10 minutes = 600 seconds
});
test("DRV-04 Papers nobody fetches are deleted after 24 hours and counted as paper saved", () => {
  const { F, at } = shop(); F.put(P("n1"), "jo", "owner"); const a = print(F, { doc: "contract", pages: 30, copies: 2 }), b = print(F, { doc: "identity", pages: 2 }); at.t += 24 * H - 1; assert.equal(F.tick(), 0);
  F.release("ama", true, "n1", [b.n]); out(F, b.n); at.t += 1; assert.equal(F.tick(), 1); assert.deepEqual([a.state, a.why, F.holds(a.n)], ["failed", "not_fetched", false]); const r = F.report("2026-11"); assert.deepEqual([r.sheets, r.saved], [2, 60]);   // 30 × 2 = 60 never printed
});
test("DRV-05 A receipt printer dies in the middle: nothing is lost and no receipt comes out twice", () => {
  const { F } = shop(); for (const id of ["r1", "r2"]) F.put(P(id, { role: "receipt_printer", place: "front" }), "jo", "owner"); const l = Array.from({ length: 6 }, () => print(F, { doc: "receipt", role: "receipt_printer", place: "front" }));
  assert.deepEqual(l.map((j) => j.printer), ["r1", "r2", "r1", "r2", "r1", "r2"]); F.answer(l[0]!.n, "accepted"); F.works("r1", false);
  assert.deepEqual([l[0]!.state, l[0]!.waits], ["accepted", "look"]); assert.deepEqual([l[2]!.printer, l[4]!.printer], ["r2", "r2"]);                  // begun: a person looks; not begun: moved
  F.answer(l[0]!.n, "confirmed"); assert.equal(l[0]!.waits, "look"); assert.ok(F.looked(l[0]!.n, true, "kofi").ok); assert.equal(l[0]!.state, "confirmed"); for (const j of l.slice(1)) out(F, j.n); assert.equal(l.filter((j) => j.state === "confirmed").length, 6);
});
test("DRV-06 The same paper sent again by a nervous screen is printed once, and a changed one is refused", () => {
  const { F } = shop(); F.put(P("n1"), "jo", "owner"); const a = A({ key: "sale-1", doc: "receipt" }); for (let i = 0; i < 50; i++) assert.ok(F.print(a).ok); assert.equal(F.jobs.length, 1); assert.deepEqual(F.print({ ...a, data: bytes("other") }), { ok: false, why: "changed" }); out(F, 1); for (let i = 0; i < 5; i++) F.answer(1, "confirmed"); assert.equal(F.report("2026-11").sheets, 1);
});
test("DRV-07 Only what the owner allowed may print: a web page that tries by itself is refused and written down", () => {
  const { F } = shop(); F.put(P("n1"), "jo", "owner"); assert.deepEqual(F.print(A({ source: "app:stock" })), { ok: false, why: "source" }); assert.deepEqual(F.allow("app:stock", true, "ama", "staff"), { ok: false, why: "not_allowed" }); assert.ok(F.allow("app:stock", true, "jo", "owner").ok); assert.ok(F.print(A({ source: "app:stock" })).ok);
  F.allow("app:stock", false, "jo", "owner"); assert.deepEqual(F.print(A({ source: "app:stock" })), { ok: false, why: "source" }); assert.equal(F.log.filter((l) => l.what === "source_refused").length, 2); assert.deepEqual(F.allow("lynkomni", false, "jo", "owner"), { ok: false, why: "already" });
});
test("DRV-08 A page limit for a team that never stops a sale, a label, pay or health", () => {
  const { F, at } = shop(); F.put(P("n1"), "jo", "owner"); F.limit("sales", 100, "jo", "manager"); const a = print(F, { pages: 45, copies: 2 }); out(F, a.n); assert.equal(F.used("sales"), 90);                                    // 45 × 2
  const b = print(F, { pages: 11 }); assert.deepEqual([b.state, b.waits], ["queued", "yes"]); const c = print(F, { pages: 10 }); assert.equal(c.state, "sent");                                                        // 90 + 11 = 101; 90 + 10 = 100
  for (const doc of fltDocs().filter((d) => !R.documents[d].limited && !R.documents[d].private)) assert.equal(print(F, { doc, pages: 40 }).state, "sent", doc);
  assert.deepEqual(F.say(b.n, true, "ama", "manager"), { ok: false, why: "same_person" }); assert.deepEqual(F.say(b.n, true, "kofi", "staff"), { ok: false, why: "not_allowed" }); assert.ok(F.say(b.n, true, "jo", "manager").ok); assert.equal(b.state, "sent"); out(F, b.n); out(F, c.n); assert.equal(F.used("sales"), 111); at.t += 30 * 24 * H; assert.equal(F.used("sales"), 0);   // 90 + 11 + 10; December starts at 0
});
test("DRV-09 What printing costs, to the last cent, for a month of 10,000 papers", () => {
  const p = P("n1", { color: true }); assert.equal(fltCost(p, { pages: 1, copies: 1, color: false }), 13); assert.equal(fltCost(p, { pages: 3, copies: 1, color: false }), 38); assert.equal(fltCost(p, { pages: 4, copies: 5, color: true }), 1750); assert.equal(fltCost(P("x"), { pages: 2, copies: 1, color: true }), 25);   // 12.5→13; 37.5→38; 20 × 87.5; no colour there: 2 × 12.5
  const { F } = shop(); F.put(p, "jo", "owner"); for (let i = 0; i < 10_000; i++) { const j = print(F, { by: `p${i % 50}`, team: "sales", pages: 2, key: `m${i}` }); out(F, j.n); } const r = F.report("2026-11"); assert.deepEqual([r.sheets, r.cost, r.every_cost_known], [20_000, 250_000, true]);   // 2 × 12.5 = 25 each, × 10,000
});
test("DRV-10 Who printed what stays private: a small team shows no figures, and cannot be worked out either", () => {
  const { F } = shop(); F.put(P("n1"), "jo", "owner"); const team = (name: string, people: number, pages: number): void => { for (let i = 0; i < people; i++) out(F, print(F, { by: `${name}${i}`, team: name, pages }).n); }; team("sales", 12, 4); team("stock", 6, 5); team("legal", 2, 9);
  const r = F.report("2026-11"); assert.deepEqual(r.teams.map((x) => [x.team, x.sheets]), [["legal", null], ["sales", 48], ["stock", null]]); assert.equal(r.sheets, 96);                                     // 48 + 30 + 18; 96 − 48 leaves two teams together
});
test("DRV-11 An update that breaks one kind of till stops after a few devices and every one goes back", () => {
  const at = { t: T0 }, U = new FltUpdates(() => at.t); U.units = Array.from({ length: 400 }, (_, i): FltUnit => ({ id: `u${i}`, version: "1.4.0", busy: "", open: false, battery: null, charging: true, metered: false })); assert.deepEqual(U.start("1.5.0", "normal", false, "lk"), { ok: false, why: "not_allowed" }); assert.ok(U.start("1.5.0", "normal", true, "lk").ok);
  assert.deepEqual(U.rings().map((r) => r.length), [20, 80, 300]); const first = U.due(); assert.equal(first.length, 20); first.slice(0, 19).forEach((u) => U.told(u.id, true)); assert.equal(U.roll!.state, "going"); U.told(first[19]!.id, false);                 // 5 % = 20, 25 % = 100, 100 % = 400; 1 of 20 = 5 %
  assert.equal(U.roll!.state, "stopped"); assert.ok(U.units.every((u) => u.version === "1.4.0")); assert.equal(U.due().length, 0); assert.deepEqual(U.start("1.5.0", "normal", true, "lk"), { ok: false, why: "changed" }); assert.ok(U.start("1.5.1", "normal", true, "lk").ok);
});
test("DRV-12 A good update reaches 400 devices in two days, never in the middle of a payment", () => {
  const at = { t: T0 }, U = new FltUpdates(() => at.t); U.units = Array.from({ length: 400 }, (_, i): FltUnit => ({ id: `u${i}`, version: "1.4.0", busy: i % 10 ? "" : "payment", open: false, battery: null, charging: true, metered: false })); U.start("1.5.0", "normal", true, "lk");
  const go = (): number => { const d = U.due(); d.forEach((u) => U.told(u.id, true)); return d.length; }; const a = go(); assert.ok(U.due().length === 0 && a <= 20); at.t += 24 * H - 1; U.step(); assert.equal(U.roll!.ring, 0); at.t += 1; U.step(); assert.equal(U.roll!.ring, 1); go(); at.t += 24 * H; U.step(); assert.equal(U.roll!.ring, 2); go(); assert.equal(U.units.filter((u) => u.version === "1.5.0").length, 360); assert.equal(U.roll!.state, "going");   // 40 of 400 are paying
  U.units.forEach((u) => { u.busy = ""; }); assert.equal(go(), 40); assert.equal(U.roll!.state, "done"); assert.equal(at.t - T0, 48 * H);
});
test("DRV-13 A security update goes to an open shop, but not on a weak battery and not into a cash count", () => {
  const u = (x: Partial<FltUnit>): FltUnit => ({ id: "u", version: "1", busy: "", open: true, battery: null, charging: false, metered: false, ...x }); assert.deepEqual(fltTakes(u({}), "normal"), { now: false, why: "open" }); assert.ok(fltTakes(u({}), "security").now); assert.ok(fltTakes(u({ metered: true }), "security").now); assert.equal(fltTakes(u({ metered: true, open: false }), "normal").why, "metered");
  assert.equal(fltTakes(u({ battery: 29 }), "security").why, "battery"); assert.ok(fltTakes(u({ battery: 30 }), "security").now); assert.ok(fltTakes(u({ battery: 5, charging: true }), "security").now); for (const b of ["payment", "cash_count", "signature", "printing"]) assert.equal(fltTakes(u({ busy: b }), "security").why, "busy", b);
  const a = fltRings(Array.from({ length: 100 }, (_, i) => `u${i}`), "1"), b = fltRings(Array.from({ length: 100 }, (_, i) => `u${i}`), "2"); assert.notDeepEqual(a[0], b[0]); assert.equal(new Set(a.flat()).size, 100);
});
test("DRV-14 A pack over a line that breaks forty times, taking only what changed", () => {
  const old = new Uint8Array(40 * 65_536 + 100).map((_, i) => (i * 7 + (i >> 16)) & 255), next = old.slice(); next[65_536 * 3 + 5]! ^= 1; next[65_536 * 40 + 9]! ^= 1; const pack = fltPack("1.5.0", next); assert.equal(pack.pieces.length, 41);            // 40 whole pieces and one of 100 bytes
  const f = new FltFetch(pack, old); assert.deepEqual(f.missing(), [3, 40]); assert.equal(f.whole(), null); for (const i of f.missing()) assert.ok(f.take(i, next.slice(i * 65_536, (i + 1) * 65_536))); assert.deepEqual(f.whole(), next);
  const g = new FltFetch(pack); let went = 0; while (g.missing().length) { const i = g.missing()[0]!; g.take(i, next.slice(i * 65_536, (i + 1) * 65_536)); went++; } assert.equal(went, 41);                                     // broken after every piece: none is fetched twice
});
test("DRV-15 A shop without internet takes the pack from the till beside it, and a bad neighbour gives nothing", () => {
  const data = new Uint8Array(200_000).map((_, i) => i % 251), pack = fltPack("1.5.0", data), f = new FltFetch(pack), piece = (d: Uint8Array, i: number): Uint8Array => d.slice(i * 65_536, (i + 1) * 65_536), evil = data.slice(); evil[70_000]! ^= 255;            // 200,000 / 65,536 = 4 pieces; byte 70,000 is in the second
  for (let i = 0; i < 4; i++) f.take(i, piece(evil, i)); assert.equal(f.refused, 1); assert.deepEqual(f.missing(), [1]); assert.equal(f.whole(), null); f.take(1, piece(data, 1)); assert.deepEqual(f.whole(), data);
  const lied = new FltFetch({ ...pack, whole: "0".repeat(64) }); for (let i = 0; i < 4; i++) lied.take(i, piece(data, i)); assert.equal(lied.whole(), null);
});
test("DRV-16 A new shop is set up like the best one in one step, without a serial number crossing over", () => {
  const { F } = shop(); F.put(P("n1", { role: "receipt_printer", place: "front", address: "10.0.0.7" }), "jo", "owner"); F.put(P("n2", { role: "kitchen_printer", place: "kitchen", model: "K9" }), "jo", "owner"); F.put(P("n3", { role: "receipt_printer", place: "entrance" }), "jo", "owner");
  const r = F.copySite("north", "west", "jo", "manager"); assert.ok(r.ok); assert.ok(!/n1|n2|n3|10\.0\.0\.7/.test(JSON.stringify(r.wanted.map((w) => ({ ...w, name: "" }))))); const m = LiveDriverFleet.match(r.wanted, [{ id: "w1", model: "M1" }, { id: "w2", model: "Z" }, { id: "w3", model: "K9" }]);
  assert.deepEqual(m.ready.map((p) => [p.id, p.role, p.place, p.site]), [["w1", "receipt_printer", "front", "west"], ["w3", "kitchen_printer", "kitchen", "west"]]); assert.deepEqual([m.open.map((p) => p.place), m.spare], [["entrance"], ["w2"]]); for (const p of m.ready) F.put(p, "jo", "manager"); assert.deepEqual(F.copySite("north", "west", "jo", "manager"), { ok: false, why: "already" });
});
test("DRV-17 A whole site loses its printers: papers wait, and come out by themselves when one is back", () => {
  const { F } = shop(); F.put(P("n1"), "jo", "owner"); F.put(P("s1", { site: "south" }), "jo", "owner"); F.works("n1", false); const l = Array.from({ length: 200 }, () => print(F)); assert.ok(l.every((j) => j.state === "queued" && j.waits === "printer")); assert.equal(F.jobs.filter((j) => j.printer === "s1").length, 0);   // never by itself at another site
  F.works("n1", true); assert.ok(l.every((j) => j.state === "sent" && j.printer === "n1")); l.forEach((j) => out(F, j.n)); assert.equal(F.report("2026-11").sheets, 200);
});
test("DRV-18 A printer that refuses a paper hands it on, and a private paper never goes on by itself", () => {
  const { F } = shop(); for (const id of ["n1", "n2", "n3"]) F.put(P(id), "jo", "owner"); const j = print(F); assert.equal(j.printer, "n1"); F.answer(j.n, "refused"); assert.equal(j.printer, "n2"); F.answer(j.n, "refused"); assert.equal(j.printer, "n3"); F.answer(j.n, "refused"); assert.deepEqual([j.state, j.waits], ["queued", "printer"]);
  const s = print(F, { doc: "health" }); F.release("ama", true, "n1"); F.answer(s.n, "accepted"); F.works("n1", false); assert.equal(s.waits, "look"); assert.deepEqual(F.looked(s.n, false, "kofi"), { ok: false, why: "not_yours" }); assert.ok(F.looked(s.n, false, "ama").ok); assert.deepEqual([s.state, s.waits, s.printer], ["queued", "owner", ""]);
});
test("DRV-19 A scale nobody ever heard of works in the browser from its maker's own description", () => {
  const p = { maker: "Acme", model: "W-9", kind: "scale", ways: ["serial"], standard: "scale_output", read: { from: 3, length: 7, decimals: 2, unit: "lb" as const }, samples: [{ line: "GS   1.00", grams: 454 }, { line: "GS   2.50", grams: 1134 }, { line: "GS  10.00", grams: 4536 }] };
  assert.ok(mkPassed(mkSelfTest(p, []))); assert.equal(mkReadLine(p.read, "GS   0.75"), 340); assert.equal(mkReadLine(p.read, "GS  ERROR"), null);                                                                     // 0.75 × 453.59237 = 340.19
});
test("DRV-20 A printer is swapped at 18:55 on a Friday: same place, same rules, and the stolen one never comes back", () => {
  const bus = new PracticeBus(), at = { t: T0 }, L = new LiveHardware(bus, "main", () => at.t), f = L.find().find((x) => x.kind === "receipt_printer")!; assert.ok(L.add(f.serial, "front", "owner").ok); const d = L.get(f.serial)!; d.rules["copies"] = "2"; bus.around.push({ ...f, serial: "NEW-1" });
  try { const r = L.replace(f.serial, "NEW-1", "manager"); assert.ok(r.ok, JSON.stringify(r)); const n = L.get("NEW-1")!; assert.deepEqual([n.place, n.role, n.rules["copies"]], ["front", d.role, "2"]); assert.ok(L.remove("NEW-1", "stolen", "owner").ok); assert.deepEqual(L.add("NEW-1", "front", "owner"), { ok: false, why: "blocked" }); assert.ok(!L.allowAgain("NEW-1", "manager")); } finally { bus.around.pop(); }
});
test("Limits for a person or a team, in pages, money or one paper, by month, quarter or year; what is left; and a small team's use stays hidden", () => {
  const { F, at } = shop(); F.put(P("n1", { color: true }), "jo", "owner"); const cap = (c: object, on = true): string => { const r = F.cap({ kind: "person", id: "ama", by: "pages", every: "quarter", most: 10, ...c } as never, on, "jo", "owner"); return r.ok ? "ok" : r.why; }; assert.equal(cap({}), "ok"); assert.equal(cap({ most: 1.5 }), "too_many"); assert.equal(cap({ id: " " }), "person"); assert.equal(F.cap(F.caps[0]!, false, "ama", "staff").ok, false);
  const a = print(F, { pages: 6 }); out(F, a.n); const W = { id: "ama", team: "sales", place: "", site: "north" }; assert.deepEqual(F.left(W).map((x) => [x.used, x.left]), [[6, 4]]); assert.equal(print(F, { pages: 5 }).waits, "yes"); assert.equal(print(F, { pages: 5, by: "ben" }).state, "sent");     // 6 + 5 = 11
  assert.equal(cap({ by: "paper", most: 3 }), "ok"); assert.equal(print(F, { pages: 2, copies: 2 }).waits, "yes"); assert.equal(print(F, { pages: 3 }).state, "sent"); assert.equal(cap({ by: "paper" }, false), "ok"); at.t += 31 * 24 * H; assert.equal(F.left(W)[0]!.used >= 6, true, "December is in the same quarter as November"); at.t += 31 * 24 * H; assert.equal(F.left(W)[0]!.used, 3, "January: only the paper still on its way");
  const G = shop().F; G.put(P("n1", { color: true }), "jo", "owner"); G.cap({ kind: "team", id: "sales", by: "money", every: "year", most: 100 }, true, "jo", "owner"); out(G, print(G, { pages: 4 }).n); assert.equal(G.spent(G.caps[0]!), 50); assert.equal(print(G, { pages: 1, color: true }).waits, "yes"); assert.equal(print(G, { pages: 4 }).state, "sent"); assert.equal(G.left(W).length, 0, "one person printed: the team's use is not shown");   // 4 × 12.5 = 50; 50 + 88 is above 100; 50 + 50 is not
});
test("My printers: given by place, team or person, my own first choice, never a hidden one, and what I took off stays off", () => {
  const { F } = shop(); for (const [id, x] of [["n1", {}], ["n2", {}], ["n3", { hidden: true }], ["n4", {}]] as const) F.put(P(id, x), "jo", "owner"); const W = { id: "ama", team: "sales", place: "front", site: "north" }, l = (): string => F.mine(W).map((x) => x.p.id + (x.first ? "*" : "")).join();
  const give = (printer: string, kind: "all" | "team" | "place" | "person", to: string, first = false): boolean => F.give({ printer, kind, to, first }, true, "jo", "manager").ok; assert.equal(l(), ""); give("n1", "all", "", true); assert.equal(l(), "n1*"); give("n2", "team", "sales", true); assert.equal(l(), "n2*,n1"); give("n3", "person", "ama"); assert.equal(l(), "n2*,n1,n3"); assert.equal(give("n9", "all", ""), false); assert.equal(F.give({ printer: "n1", kind: "all", to: "", first: true }, true, "ama", "staff").ok, false);
  assert.deepEqual(F.offered(W).map((p) => p.id), ["n4"]); assert.ok(F.add(W, "n4").ok); assert.ok(F.first(W, "n4").ok); assert.equal(l(), "n4*,n1,n2,n3"); assert.equal(print(F, { pages: 1 }).printer, "n4", "my first choice is used"); F.works("n4", false); assert.notEqual(print(F, { pages: 1 }).printer, "n4"); assert.ok(F.takeOff(W, "n1").ok); assert.equal(l(), "n4*,n2,n3"); assert.equal(F.takeOff(W, "n1").ok, false); assert.equal(F.drop("n2", "jo", "owner").ok, F.jobs.every((j) => j.printer !== "n2" || j.state !== "sent"));
});
test("A colleague fetches a paper its owner names, with their own PIN; pay, health and ID papers never", () => {
  const { F } = shop(); F.put(P("n1"), "jo", "owner"); const c = print(F, { doc: "contract", pages: 2 }), p = print(F, { doc: "payslip", pages: 1 }); assert.deepEqual(F.release("ben", true, "n1"), { ok: false, why: "nothing" }); assert.equal(F.help(c.n, "ben", "ben").ok, false); assert.deepEqual(F.help(p.n, "ben", "ama"), { ok: false, why: "self_only" }); assert.deepEqual(F.help(c.n, "ama", "ama"), { ok: false, why: "person" }); assert.ok(F.help(c.n, "@Ben", "ama").ok);
  assert.deepEqual(F.release("ben", false, "n1"), { ok: false, why: "pin" }); const r = F.release("ben", true, "n1"); assert.ok(r.ok); assert.deepEqual(r.jobs.map((j) => j.n), [c.n]); assert.equal(p.waits, "owner"); const d = print(F, { doc: "contract", pages: 2 }); F.help(d.n, "ben", "ama"); F.help(d.n, "", "ama"); assert.deepEqual(F.release("ben", true, "n1"), { ok: false, why: "nothing" });
});

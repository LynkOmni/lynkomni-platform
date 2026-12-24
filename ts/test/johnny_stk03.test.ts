/** Johnny's task STK-03 (catalog/requirements.v1.json when handed over): "The supplier account", at Microsoft with invented sample
 *  suppliers and figures. A supplier uploads its catalogue, ships an order and turns it into an invoice, and two suppliers bid in a
 *  live reverse auction. Proven first on LynkStock alone, then joined with LynkAcc's incoming bills. Every expected figure is worked
 *  out by hand beside it (TST-001). Closes LynkStock's gaps catalog_upload, invoice_flip and auctions. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveSourcing } from "../src/sourcelive.js";
import { LiveSupplierPortal } from "../src/supportal.js";
import { LiveSupplierAccount, acAddMinutes } from "../src/supacclive.js";
import type { AcAuctionView, AcRow } from "../src/supacclive.js";
import { LiveBooks } from "../src/acclive.js";
import { LiveSuppliers } from "../src/suplive.js";
import { LiveAP } from "../src/aplive.js";
import { LiveBillsIn, SandboxDocReader } from "../src/billsinlive.js";

const PEOPLE = [{ id: "johnny", role: "manager" }, { id: "owner", role: "owner" }, { id: "ana", role: "staff" }];
const company = (name: string, tax: string) => ({ name, legal_name: `${name} Sample Ltd`, tax_id: tax, country: "GB", currency: "USD", terms: 30, bank: { iban: "GB33 BUKB 2020 1555 5555 55", holder: `${name} Sample Ltd` }, categories: [] });
const row = (item: string, price: number, more: Partial<AcRow> = {}): AcRow => ({ item, name: `${item} sample`, unit: "each", price, lead_days: 5, min_qty: 1000, ...more });
const why = (r: { ok: boolean; why?: string }): string => { assert.equal(r.ok, false); return r.why ?? ""; };

function setup(sups: LiveSuppliers | null = null) {
  const clock = { t: "2026-12-01T09:00" }, today = (): string => clock.t.slice(0, 10);
  const s = new LiveSourcing(today); s.people = PEOPLE; s.sups = sups;
  const P = new LiveSupplierPortal(s), A = new LiveSupplierAccount(s, P, () => clock.t);
  const add = (name: string, tax: string): { reg: string; who: string } => {
    const reg = s.register(company(name, tax), "ana").id!;
    s.tick(reg, "tax_registration", "LODOC-1", "ana"); s.tick(reg, "bank_letter", "LODOC-2", "ana");
    assert.ok(s.screeningAnswer(s.screen(reg).id!, "clear").ok); assert.deepEqual(s.approve(reg, "johnny").ok, true);
    const who = P.invite("johnny", `acct-${name}`, reg, "supplier_admin").id!; assert.ok(P.join(who, `acct-${name}`).ok); return { reg, who };
  };
  const con = add("Contoso", "TX70001"), fab = add("Fabrikam", "TX80001");
  const agr = s.directAgreement({ kind: "framework", reg: con.reg, lines: [{ sku: "DOCK", price: 12000, unit: "each" }, { sku: "CABLE", price: 900, unit: "each" }], from: "2026-12-01", to: "2027-11-30", cap: 5_000_000 }, "ana", "johnny").id!;
  return { clock, s, P, A, con, fab, agr };
}

test("STK-03 1: a catalogue joins only when every row is right and someone at the business accepts it", () => {
  const { s, A, con, fab, agr } = setup();
  // Four wrong rows: DOCK above the agreed 120.00, CABLE in another unit, DOCK again, and a price of nothing. Nothing is kept.
  const bad = A.upload(con.who, con.reg, agr, [row("DOCK", 12001), row("CABLE", 900, { unit: "box" }), row("DOCK", 12000), row("MOUSE", 0)]);
  assert.equal(why(bad), "su_why_catalogue");
  assert.deepEqual(bad.problems!.map((p) => [p.row, p.why]), [[1, "su_why_row_above"], [2, "su_why_row_unit"], [3, "su_why_row_twice"], [4, "su_why_row_price"]]);
  assert.equal(A.catalogues.length, 0);
  assert.equal(why(A.upload(fab.who, fab.reg, agr, [row("DOCK", 11000)])), "su_why_not_yours");
  assert.equal(why(A.upload(fab.who, con.reg, agr, [row("DOCK", 11000)])), "su_why_not_yours");
  const c1 = A.upload(con.who, con.reg, agr, [row("DOCK", 12000), row("CABLE", 900), row("MOUSE", 2500)]).id!;
  assert.deepEqual(A.search("dock"), []);                                              // waiting: nobody finds it yet
  assert.equal(why(A.decideCatalogue("ana", c1, true)), "su_why_staff");
  assert.ok(A.decideCatalogue("johnny", c1, true).ok);
  assert.deepEqual(A.search("sample").map((x) => [x.item, x.orderable]), [["CABLE", true], ["DOCK", true], ["MOUSE", false]]);
  // The next upload: DOCK 120.00 to 108.00 is 12/120 = 10% down (1,000 basis points, flagged over 500); CABLE goes, HUB comes.
  const c2 = A.upload(con.who, con.reg, agr, [row("DOCK", 10800), row("MOUSE", 2500), row("HUB", 4000)]).id!;
  assert.deepEqual(A.diff(c2), { added: ["HUB"], removed: ["CABLE"], changed: [{ item: "DOCK", from: 12000, to: 10800, change: -1000, flagged: true }], outside: ["MOUSE", "HUB"] });
  const ok = A.decideCatalogue("johnny", c2, true); assert.equal(ok.changes!.length, 1);
  assert.equal(A.catalogues.find((c) => c.id === c1)!.state, "replaced");
  assert.equal(A.search("dock")[0]!.price, 12000);                                     // the agreed price stands until someone else approves
  assert.equal(why(s.decideChange(ok.changes![0]!, true, "johnny")), "so_why_own");
  assert.ok(s.decideChange(ok.changes![0]!, true, "owner").ok);
  assert.equal(A.search("dock")[0]!.price, 10800);
});

test("STK-03 2: a basket from the supplier's shop comes back once, in time, and orders only agreed items at the agreed price", () => {
  const { clock, s, A, con, agr } = setup();
  const v = A.startVisit(agr, "ana").id!;
  assert.equal(why(A.startVisit(agr, con.who)), "so_why_role");
  assert.equal(A.basketBack(v, [{ item: "DOCK", qty: 3000, price: 11900 }, { item: "CABLE", qty: 1000, price: 950 }, { item: "MOUSE", qty: 1000, price: 2500 }]).value, 1);
  assert.deepEqual(A.visits[0]!.lines.map((l) => l.why), ["", "su_why_row_above", "sr_why_not_agreed"]);
  assert.equal(why(A.basketBack(v, [])), "su_why_state");
  assert.equal(A.orderBasket(v, "2026-12-10", "ana").value, 36000);                    // 3 docks at the agreed 120.00 = 360.00
  assert.equal(s.releases.length, 1); assert.equal(why(A.orderBasket(v, "2026-12-10", "ana")), "su_why_state");
  const late = A.startVisit(agr, "ana").id!; clock.t = "2026-12-01T10:01";             // 61 minutes later
  assert.equal(why(A.basketBack(late, [{ item: "DOCK", qty: 1000, price: 12000 }])), "su_why_visit_old");
});

/** 10 docks at 120.00 and 20 cables at 9.00: 1,200.00 + 180.00 = 1,380.00. */
function order(x: ReturnType<typeof setup>): string { const r = x.s.release(x.agr, [{ sku: "DOCK", qty: 10_000 }, { sku: "CABLE", qty: 20_000 }], "2026-12-10", "ana"); assert.equal(r.value, 138_000); return r.id!; }

test("STK-03 3: an order becomes an invoice: never more than shipped, held until the goods are accepted, never one number twice", () => {
  const x = setup(), { clock, s, A, con, fab } = x, rel = order(x);
  const ship = (lines: { sku: string; qty: number }[]) => A.shipNotice(con.who, con.reg, rel, { day: "2026-12-03", arrives: "2026-12-05", ref: "TRK-1", lines });
  assert.equal(why(A.invoice(con.who, con.reg, rel, { number: "INV-1", date: "2026-12-01", taxBp: 2000 })), "su_why_nothing_shipped");
  assert.equal(why(ship([{ sku: "DOCK", qty: 10_001 }])), "su_why_ship_more");
  assert.equal(why(A.shipNotice(fab.who, fab.reg, rel, { day: "2026-12-03", arrives: "2026-12-05", ref: "", lines: [{ sku: "DOCK", qty: 1000 }] })), "su_why_not_yours");
  assert.ok(ship([{ sku: "DOCK", qty: 6000 }, { sku: "CABLE", qty: 20_000 }]).ok);
  assert.equal(why(ship([{ sku: "DOCK", qty: 4001 }])), "su_why_ship_more");
  clock.t = "2026-12-05T12:00";
  assert.equal(why(A.invoice(con.who, con.reg, rel, { number: "INV-1", date: "2026-12-05", taxBp: 2000, qty: { DOCK: 6001 } })), "su_why_invoice_more");
  // 6 x 120.00 + 20 x 9.00 = 720.00 + 180.00 = 900.00; tax 20% = 180.00; total 1,080.00.
  const i = A.invoice(con.who, con.reg, rel, { number: "INV-1", date: "2026-12-05", taxBp: 2000 }); assert.equal(i.value, 90_000);
  const inv = A.invoices[0]!; assert.deepEqual([inv.net, inv.total, inv.state], [90_000, 108_000, "held"]);
  assert.deepEqual(A.receive(), []);                                                   // no goods in: nothing reaches the books
  assert.ok(s.receiveRelease(rel, "2026-12-05", 25_000, 1000).ok); assert.deepEqual(A.receive(), []);   // 25 good, 26 invoiced
  assert.ok(s.receiveRelease(rel, "2026-12-06", 1000, 0).ok);
  const got = A.receive(); assert.deepEqual([got.length, got[0]!.net, got[0]!.total, got[0]!.lines.length], [1, 90_000, 108_000, 2]);
  assert.deepEqual(A.receive(), []);                                                   // handed over once
  assert.ok(ship([{ sku: "DOCK", qty: 4000 }]).ok);
  assert.equal(why(A.invoice(con.who, con.reg, rel, { number: "inv-1", date: "2026-12-05", taxBp: 2000 })), "su_why_number_twice");
  const j = A.invoice(con.who, con.reg, rel, { number: "INV-2", date: "2026-12-05", taxBp: 2000 }); assert.equal(j.value, 48_000);   // 4 x 120.00
  assert.equal(why(A.turnDownInvoice("johnny", j.id!, "")), "su_why_reason"); assert.equal(why(A.turnDownInvoice("ana", j.id!, "Wrong tax")), "su_why_staff");
  assert.ok(A.turnDownInvoice("johnny", j.id!, "Wrong tax").ok);
  assert.equal(A.invoice(con.who, con.reg, rel, { number: "INV-2", date: "2026-12-05", taxBp: 0 }).value, 48_000);                   // its quantities are free again
});

const AUCTION = { title: "Docks 2027", lines: [{ sku: "DOCK", qty: 100_000, unit: "each" }], starts: "2026-12-02T10:00", ends: "2026-12-02T10:30", ceiling: 1_200_000, step: 10_000, target: 1_050_000, shows: "rank" as const, near: 5, extend: 5, maxExtensions: 1 };

test("STK-03 4: a live reverse auction: lower each time, a rank and never a name, more time once, then the ordinary approval", () => {
  const { clock, s, P, A, con, fab } = setup();
  assert.equal(why(A.createAuction({ ...AUCTION, invited: [con.reg] }, "ana")), "sr_why_invite_more");
  assert.equal(why(A.createAuction({ ...AUCTION, ends: "2026-13-45T10:30", invited: [con.reg, fab.reg] }, "ana")), "sr_why_auction_times");
  const id = A.createAuction({ ...AUCTION, invited: [con.reg, fab.reg] }, "ana").id!, bid = (w: { who: string; reg: string }, p: number) => A.auctionBid(w.who, w.reg, id, [p]);
  assert.equal(why(bid(con, 11500)), "sr_why_auction_not_live");
  clock.t = "2026-12-02T10:00";
  assert.equal(why(bid(con, 12001)), "sr_why_auction_ceiling");                        // 100 x 120.01 = 12,001.00 over 12,000.00
  assert.deepEqual([bid(con, 11500).rank, bid(fab, 11500).rank], [1, 2]);              // equal totals: who bid first
  assert.equal(why(bid(fab, 11401)), "sr_why_auction_step");                           // 11,401.00 is not 100.00 below 11,500.00
  assert.equal(bid(fab, 11400).rank, 1);
  const v = A.auctionFor(con.who, con.reg, id) as AcAuctionView;
  assert.deepEqual([v.rank, v.best, v.mine!.total, v.next], [2, null, 1_150_000, 1_140_000]);
  assert.ok(!JSON.stringify(v).includes(fab.reg) && !JSON.stringify(v).includes("Fabrikam"));
  clock.t = "2026-12-02T10:26";                                                        // 4 minutes left: taking the lead adds 5
  assert.equal(bid(con, 11000).ends, "2026-12-02T10:35");
  clock.t = "2026-12-02T10:33"; assert.equal(bid(fab, 10800).ends, "2026-12-02T10:35");   // the one extension is used
  assert.equal(why(A.closeAuction(id, "johnny")), "sr_why_auction_running");
  clock.t = "2026-12-02T10:35"; assert.equal(why(bid(con, 10000)), "sr_why_auction_not_live");
  assert.equal(why(A.closeAuction(id, "ana")), "so_why_role");
  assert.equal(why(A.closeAuction(id, "johnny")), "sr_why_auction_target");            // best 10,800.00 over the target of 10,500.00
  const ev = A.closeAuction(id, "johnny", "Still 10% under last year").id!;
  assert.deepEqual(s.rank(ev).map((r) => [r.reg, r.total]), [[fab.reg, 1_080_000], [con.reg, 1_100_000]]);
  assert.ok(s.recommend(ev, fab.reg, "johnny").ok);
  assert.equal(why(s.award(ev, "johnny", { kind: "contract", from: "2027-01-01", to: "2027-12-31", cap: null })), "so_why_own");
  const ag = s.award(ev, "owner", { kind: "contract", from: "2027-01-01", to: "2027-12-31", cap: null }).id!;
  assert.deepEqual(s.agreement(ag)!.lines, [{ sku: "DOCK", unit: "each", price: 10800 }]);
  assert.ok(P.log.some((l) => l.what === "auction_bid"));
  assert.equal(acAddMinutes("2026-12-31T23:58", 5), "2027-01-01T00:03");
});

test("STK-03 5: joined with LynkAcc: the supplier's invoice arrives as a draft bill, once, and is approved into the books", () => {
  const day = (): string => "2026-12-05", books = new LiveBooks(PEOPLE as never), sups = new LiveSuppliers(PEOPLE, books, day), ap = new LiveAP(PEOPLE, books, sups, day);
  const x = setup(sups), { clock, s, A, con } = x, rel = order(x); clock.t = "2026-12-05T12:00";
  assert.ok(A.shipNotice(con.who, con.reg, rel, { day: "2026-12-03", arrives: "2026-12-05", ref: "", lines: [{ sku: "DOCK", qty: 6000 }] }).ok);
  assert.ok(A.invoice(con.who, con.reg, rel, { number: "INV-1", date: "2026-12-05", taxBp: 2000 }).ok); assert.ok(s.receiveRelease(rel, "2026-12-05", 6000, 0).ok);
  const bi = new LiveBillsIn(PEOPLE, ap, sups, new SandboxDocReader(), A, () => "2026-12-05");
  const c = bi.collect(); assert.equal(c.taken.length, 1);
  const d = bi.draft(c.taken[0]!)!;
  assert.deepEqual([d.fields.supplier, d.fields.net, d.fields.total, d.state], ["Contoso", 72_000, 86_400, "to_check"]);   // 6 x 120.00 = 720.00, + 20% = 864.00
  assert.equal(bi.problem(d), null); assert.equal(bi.collect().taken.length, 0);
  const b = bi.confirm(d.id, "5000", "ana"); assert.ok(b.ok, b.why);
  assert.equal(ap.bill(b.id!)!.state, "awaiting_approval"); assert.equal(ap.approveBill(b.id!, "ana").ok, false);   // never the person who confirmed it
  assert.ok(ap.approveBill(b.id!, "owner").ok); assert.deepEqual([ap.bill(b.id!)!.state, ap.bill(b.id!)!.hold], ["approved", null]);
  // Dr 5000 720.00, Dr 1400 144.00, Cr 2000 864.00.
  const e = books.entries.find((x) => x.id === ap.bill(b.id!)!.entry)!;
  assert.deepEqual(e.lines.map((l) => l.slice(0, 3)), [["5000", 72_000, 0], ["1400", 14_400, 0], ["2000", 0, 86_400]]);
});

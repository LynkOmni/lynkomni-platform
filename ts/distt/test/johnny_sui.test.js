/** Johnny's tasks for LynkSuite (catalog/requirements.v1.json SUI-01 to SUI-11; the other nine are in tests/test_johnny_sui.py): Fabrikam (sample) makes,
 *  stocks, sells, bills, wins back and counts with the nine services together. TST-001: every expected figure is worked by hand beside it. Amounts are US
 *  cents, quantities thousandths. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveBooks } from "../src/acclive.js";
import { LiveBoard, bdBooksDoor } from "../src/boardlive.js";
import { reportFigures } from "../src/glreport.js";
import { LiveGrow, grDomainCheck, grOutbox, grCrmDoor } from "../src/growlive.js";
import { LiveCRM } from "../src/crmlive.js";
import { LiveInbox } from "../src/inboxlive.js";
import { LiveInvoices } from "../src/invlive.js";
import { LiveMaking } from "../src/makinglive.js";
import { LiveSales } from "../src/saleslive.js";
import { LiveStock } from "../src/stocklive.js";
import { LiveStudio } from "../src/studiolive.js";
import { TaxBook } from "../src/taxlive.js";
const TEAM = [{ id: "omar", role: "owner" }, { id: "ana", role: "manager" }, { id: "kofi", role: "accountant" }, { id: "johnny", role: "staff" }, { id: "mei", role: "staff" }], why = (r) => (r.ok ? "ok" : String(r.why)), yes = (r) => { assert.ok(r.ok, String(r.why)); };
const of = (f, m) => f.find((x) => x.metric === m).value;
function shop(limit = 100_000_000) {
    const clock = { day: "2027-01-04" }, today = () => clock.day, B = new LiveBooks(TEAM), S = new LiveStock(), tax = new TaxBook(), O = new LiveSales(TEAM, B, S, tax, today), L = new LiveInvoices(TEAM, today);
    B.now = () => `${clock.day} 10:00`;
    S.people = TEAM;
    L.link(B);
    O.numbers = L;
    O.ledger = L;
    O.seller = { country: "US", business: true };
    yes(tax.setCode({ code: "STD", kind: "standard", rates: [{ from: "2026-01-01", rate_bp: 1000 }], compound: false, account: "2100", box: "1" }));
    const buy = (sku, units, cost, o = {}) => { const ref = o.ref ?? `GRN-${sku}-${o.lot ?? ""}${o.wh ?? ""}`, r = S.receive({ sku, wh: o.wh ?? "MAIN", qty: units * 1000, unitCost: cost, ref, day: clock.day, ...(o.lot ? { lot: o.lot } : {}) }); yes(r); yes(B.stockIn({ date: clock.day, ref, amount: r.cost, way: "bank", by: "kofi" })); if (r.costDiff)
        yes(B.stockCost({ date: clock.day, ref: `${ref} settled`, amount: r.costDiff, by: "kofi" })); };
    const item = (sku, price, o = {}) => { yes(S.addItem(sku, sku, o)); yes(O.setPrice({ sku, price, taxCode: "STD", goods: true, wh: "MAIN" })); };
    const client = (name) => yes(O.setProfile({ name, limit, terms: 30, shipTo: name, billTo: name, payer: name, country: "US" }));
    const order = (customer, sku, units, discBp = 0) => { const r = O.order({ customer, lines: [{ sku, qty: units * 1000, price: O.price(sku).price, discBp }], by: "johnny" }); yes(r); return r.id; };
    const agree = () => { const v = S.stockList().reduce((n, x) => n + x.value, 0); assert.equal(B.balance("1200"), v, "the stock in the books is the stock on the shelves"); assert.equal(B.report().balanced, true); };
    return { clock, B, S, O, L, buy, item, client, order, agree };
}
test("SUI-01 one order through sales, stock, invoice and books to the board", () => {
    const x = shop();
    x.item("DOCK", 10_000);
    x.buy("DOCK", 100, 6_000);
    x.client("Northwind");
    const so = x.order("Northwind", "DOCK", 30, 1000);
    yes(x.O.deliver(so, "johnny"));
    const inv = x.O.invoice(so, "johnny");
    yes(inv);
    // 30 x 100.00 = 3,000.00 less 10 % = 2,700.00; tax 10 % = 270.00; to pay 2,970.00. Cost 30 x 60.00 = 1,800.00; margin 900.00 = 33.33 %. Left on the shelf: 70 x 60.00 = 4,200.00.
    assert.deepEqual([x.B.balance("1100"), x.L.owed(x.L.customers.find((c) => c.name === "Northwind").id, "USD"), x.B.balance("1200")], [297_000, 297_000, 420_000]);
    x.agree();
    const S = new LiveBoard(TEAM);
    S.join(bdBooksDoor(x.B, reportFigures));
    const f = S.pack(S.prepare({ period: "2027-01", compare: "previous_period", currency: "USD", sections: ["revenue", "margin"] }, "ana").id).figures;
    assert.deepEqual([of(f, "revenue"), of(f, "cost_of_sales"), of(f, "gross_margin"), of(f, "gross_margin_bp")], [270_000, 180_000, 90_000, 3_333]);
    assert.ok(f.every((y) => y.agrees));
});
test("SUI-02 made here, sold here: the margin counts what it really cost to make", () => {
    const x = shop();
    x.item("KIT", 1_500);
    yes(x.S.addItem("PART", "Part"));
    x.buy("PART", 500, 310);
    const M = new LiveMaking(TEAM, x.S, { post: (o) => x.B.production(o), writeOff: (o) => x.B.stockDifference(o), late: (o) => x.B.stockCost(o) }, () => x.clock.day);
    yes(M.setCentre({ code: "BENCH", name: "Bench", rate: 2_000 }, "ana"));
    yes(M.setPrice({ sku: "PART", price: 300, source: "Contract" }, "johnny"));
    const b = M.addBom({ product: "KIT", lot: 10_000, comps: [{ sku: "PART", qty: 20_000, lossBp: 0 }], steps: [{ centre: "BENCH", setup: 0, run: 1_000 }] }, "johnny");
    yes(b);
    yes(M.releaseBom(b.id, "ana"));
    // Standard for 10 kits: 20 parts x 3.00 = 60.00 and 1 hour = 20.00: 80.00, so 8.00 each.
    const c = M.rollUp("KIT", "johnny");
    yes(c);
    assert.equal(c.value, 800);
    yes(M.releaseCost(c.id, "ana"));
    const m = M.plan({ product: "KIT", qty: 100_000, wh: "MAIN", due: "2027-01-20" }, "johnny");
    yes(m);
    yes(M.release(m.id, "ana"));
    yes(M.issueAll(m.id, "johnny"));
    yes(M.time(m.id, "BENCH", 10_000, "johnny"));
    // Used: 200 parts x 3.10 = 620.00 and 10 hours = 200.00: 820.00. In at 100 x 8.00 = 800.00, so 20.00 more than planned.
    assert.equal(x.B.balance("1220"), 82_000);
    yes(M.output(m.id, 100_000, 0, "johnny"));
    yes(M.finish(m.id, "johnny"));
    yes(M.close(m.id, "ana"));
    assert.equal(x.B.balance("1220"), 0);
    assert.equal(M.variances(m.id).total, 2_000);
    x.client("Contoso");
    const so = x.order("Contoso", "KIT", 40);
    yes(x.O.deliver(so, "johnny"));
    yes(x.O.invoice(so, "johnny"));
    // Left: 300 parts x 3.10 = 930.00 and 60 kits x 8.00 = 480.00. Sold 40 x 15.00 = 600.00.
    assert.equal(x.B.balance("1200"), 141_000);
    assert.equal(x.B.balance("4000"), 60_000);
    x.agree();
});
test("SUI-03 the till sells what the shelf no longer has, and the books settle it once", () => {
    const x = shop();
    x.item("TEA", 900);
    x.buy("TEA", 100, 500);
    let flags = 0;
    for (let i = 0; i < 120; i++) {
        const r = x.S.sell({ sku: "TEA", wh: "MAIN", qty: 1000, ref: `S${i}`, day: x.clock.day });
        yes(r);
        if (r.flagged)
            flags++;
        yes(x.B.stockCost({ date: x.clock.day, ref: `S${i}`, amount: r.cost, by: "johnny" }));
    }
    assert.equal(flags, 20);
    const r = x.S.receive({ sku: "TEA", wh: "MAIN", qty: 50_000, unitCost: 600, ref: "G2", day: x.clock.day });
    yes(r);
    yes(x.B.stockIn({ date: x.clock.day, ref: "G2", amount: 30_000, way: "bank", by: "kofi" }));
    // 20 were sold at the old 5.00 before they came in at 6.00: 20 x 1.00 = 20.00 more cost, once. Left 30 x 6.00 = 180.00. Cost of all 120: 100 x 5.00 + 20 x 6.00 = 620.00.
    assert.equal(r.costDiff, 2_000);
    yes(x.B.stockCost({ date: x.clock.day, ref: "G2 settled", amount: r.costDiff, by: "kofi" }));
    assert.deepEqual([x.B.balance("1200"), x.B.balance("5000")], [18_000, 62_000]);
    x.agree();
});
test("SUI-04 a return: the money, the goods, the tax and the customer all go back together", () => {
    const x = shop();
    x.item("LAMP", 5_000);
    x.buy("LAMP", 50, 2_000);
    x.client("Northwind");
    const so = x.order("Northwind", "LAMP", 20);
    yes(x.O.deliver(so, "johnny"));
    const inv = x.O.invoice(so, "johnny");
    yes(inv);
    yes(x.O.returnGoods(inv.id, [{ line: 0, qty: 6_000, condition: "good", reason: "wrong_item" }], "johnny"));
    assert.equal(why(x.O.returnGoods(inv.id, [{ line: 0, qty: 15_000, condition: "good", reason: "wrong_item" }], "johnny")), "so_why_more_than_invoiced");
    // 20 x 50.00 + 10 % = 1,100.00; 6 back = 300.00 + 30.00: 770.00 left to pay, 70.00 tax. On the shelf 50 - 20 + 6 = 36 x 20.00 = 720.00. Cost 14 x 20.00 = 280.00.
    assert.deepEqual([x.B.balance("1100"), x.B.balance("2100"), x.B.balance("1200"), x.B.balance("5000"), x.L.owed(x.L.customers[0].id, "USD")], [77_000, 7_000, 72_000, 28_000, 77_000]);
    x.agree();
    // They pay the 770.00, then send 2 more back: 110.00 is theirs, to use or to have back, and only what they paid. The provider confirms: nothing is owed either way.
    const c = x.L.customers[0].id;
    yes(x.L.receive({ customer: c, currency: "USD", amount: 77_000, way: "cash", ref: "R1" }, "johnny"));
    yes(x.O.returnGoods(inv.id, [{ line: 0, qty: 2_000, condition: "good", reason: "wrong_item" }], "johnny"));
    assert.deepEqual([x.B.balance("1100"), x.B.balance("2510"), x.L.creditOf(c, "USD")], [0, 11_000, 11_000]);
    x.agree();
    const f = x.L.refund(c, "USD", 11_000, "cash");
    yes(f);
    assert.equal(x.L.creditOf(c, "USD"), 11_000);
    yes(x.L.confirmRefund(f.id, true, "johnny"));
    assert.deepEqual([x.B.balance("2510"), x.L.creditOf(c, "USD"), x.B.balance("1000")], [0, 0, 66_000]);
});
test("SUI-05 a bad lot is found in every place within one step, and none of it leaves again", () => {
    const x = shop();
    x.item("MILK", 300, { tracking: "lot" });
    for (const wh of ["NORTH", "SOUTH"])
        yes(x.S.addWarehouse(wh, wh));
    x.buy("MILK", 400, 100, { lot: "L7" });
    x.buy("MILK", 100, 100, { lot: "L7", wh: "NORTH" });
    x.buy("MILK", 200, 100, { lot: "L8" });
    for (const c of ["A", "B", "C"])
        x.client(c);
    const sent = ["A", "B", "C"].map((c, i) => { const so = x.order(c, "MILK", 50 * (i + 1)); yes(x.O.deliver(so, "johnny", [{ line: 0, qty: 50_000 * (i + 1), lot: i === 2 ? "L8" : "L7" }])); return so; });
    assert.equal(why(x.S.recallLot({ sku: "MILK", lot: "L7", why: "Sour", day: x.clock.day }, "johnny")), "so_why_role");
    yes(x.S.recallLot({ sku: "MILK", lot: "L7", why: "Sour", day: x.clock.day }, "ana"));
    // L7: 500 came; A took 50 and B 100; 250 are in MAIN and 100 in NORTH. C got L8 and is not called.
    const w = x.S.whereLot("MILK", "L7");
    assert.deepEqual([w.came, w.here.map((h) => [h.wh, h.qty]), w.out, w.balance], [500_000, [["MAIN", 250_000], ["NORTH", 100_000]], [{ kind: "deliver", qty: 150_000 }], 0]);
    const call = x.O.deliveries.filter((d) => x.S.trace("L7").some((m) => m.ref === d.no)).map((d) => x.O.so(d.order).customer);
    assert.deepEqual(call, ["A", "B"]);
    assert.equal(sent.length, 3);
    const more = x.order("A", "MILK", 100);
    assert.equal(why(x.O.deliver(more, "johnny", [{ line: 0, qty: 60_000, lot: "L7" }])) === "ok", false);
    assert.equal(x.O.backorders(x.O.so(more)), 50_000); // 50 of L8 are left for the 100 asked
});
test("SUI-06 a late payer waits, and the same customer goes on the day they pay", () => {
    const x = shop(500_000);
    x.item("DOCK", 10_000);
    x.buy("DOCK", 200, 6_000);
    x.client("Northwind");
    const a = x.order("Northwind", "DOCK", 30);
    yes(x.O.deliver(a, "johnny"));
    yes(x.O.invoice(a, "johnny"));
    x.clock.day = "2027-03-20"; // 3,300.00, due 3 February, 45 days late
    const b = x.order("Northwind", "DOCK", 10);
    assert.deepEqual([x.O.so(b).state, x.O.so(b).holdWhy], ["credit_hold", ["overdue"]]);
    assert.equal(why(x.O.deliver(b, "johnny")), "so_why_on_hold");
    assert.equal(why(x.O.releaseHold(b, "johnny", "please")), "so_why_own");
    assert.equal(why(x.O.releaseHold(b, "mei", "please")), "so_why_role");
    assert.equal(x.S.held("DOCK", "MAIN"), 10_000);
    const c = x.L.customers[0];
    yes(x.L.receive({ customer: c.id, currency: "USD", amount: 330_000, way: "cash", ref: "R1" }, "johnny"));
    assert.equal(x.B.balance("1100"), 0);
    yes(x.O.releaseHold(b, "ana", "paid today"));
    yes(x.O.deliver(b, "johnny"));
    const n = x.order("Northwind", "DOCK", 5);
    assert.equal(x.O.so(n).state, "confirmed");
    x.agree();
});
test("SUI-07 five warehouses counted on one evening: the shelves, the list and the books say the same", () => {
    const x = shop();
    x.item("BOLT", 100);
    const W = ["W1", "W2", "W3", "W4", "W5"];
    W.forEach((w, i) => { yes(x.S.addWarehouse(w, w)); x.buy("BOLT", 100 * (i + 1), 20, { wh: w }); });
    // 100, 200, 300, 400, 500 bolts at 0.20. W2 has 3 too few, W4 has 5 too many: +2 bolts = 0.40 more. 1,502 x 0.20 = 300.40.
    for (const [i, w] of W.entries()) {
        const c = x.S.startCount({ wh: w, day: x.clock.day }, "mei");
        yes(c);
        yes(x.S.enterCount(c.id, 0, (100 * (i + 1) + (w === "W2" ? -3 : w === "W4" ? 5 : 0)) * 1000, "mei"));
        yes(x.S.submitCount(c.id, "mei"));
        assert.equal(why(x.S.approveCount(c.id, "mei")) === "ok", false);
        const a = x.S.approveCount(c.id, "ana");
        yes(a);
        if (a.value)
            yes(x.B.stockDifference({ date: x.clock.day, ref: c.id, amount: a.value, by: "mei", approvedBy: "ana" }));
    }
    assert.equal(x.S.stockList().reduce((n, y) => n + y.onHand, 0), 1_502_000);
    assert.equal(x.B.balance("1200"), 30_040);
    x.agree();
});
test("SUI-08 a person who said stop is never written to again, whichever service brings them back", () => {
    let t = 1440;
    const people = TEAM.map((p) => ({ id: p.id, name: p.id, role: p.role, business: "f" })), box = grOutbox(), ok = new Set(["mail.f.example"]), C = new LiveCRM(TEAM, () => "2027-01-04"), G = new LiveGrow(people, "f", () => t, box, grDomainCheck(ok));
    const acc = C.addAccount({ name: "Contoso", country: "US" }, "ana").id;
    const ids = Array.from({ length: 40 }, (_, i) => { const r = C.addContact({ name: `P${i}`, email: `p${i}@sample.example`, accounts: [{ account: acc, role: "" }] }, "ana"); yes(r); if (i % 4)
        yes(C.consent(r.id, "email", true, "ana")); return r.id; });
    G.crm = grCrmDoor(C);
    const rows = ids.map((key, i) => ({ key, name: `P${i}`, email: `p${i}@sample.example`, consent: (i % 4 ? { email: "asked" } : {}) }));
    yes(G.addContacts(rows, "ana"));
    yes(G.addDomain("mail.f.example", "ana"));
    yes(G.verifyDomain("mail.f.example", "ana"));
    yes(G.setSeeds([{ name: "Ana", email: "ana.test@f.example" }], "ana"));
    const send = (n) => { const seg = G.addSegment(n, "static", { keys: ids }, "ana").id, c = G.create({ name: n, segment: seg, steps: [{ kind: "send", channel: "email", message: n }], domain: "mail.f.example" }, "ana"); yes(c); G.simulate(c.id, "ana"); yes(G.test(c.id, "ana")); yes(G.submit(c.id, "ana")); yes(G.approve(c.id, "omar")); yes(G.launch(c.id, "ana")); return c.id; };
    // 40 people; every fourth (10) never said yes: 30 get the first one. Three stop: 27 get the second, also after the old list is brought in again.
    assert.equal(G.sentBy(send("One"), "email"), 30);
    for (const i of [1, 2, 3])
        yes(G.unsubscribe(ids[i], "email"));
    G.addContacts(rows, "ana");
    t += 8 * 1440;
    const two = send("Two");
    assert.equal(G.sentBy(two, "email"), 27);
    assert.ok(G.sends.filter((s) => s.campaign === two && !s.test).every((s) => !ids.slice(1, 4).includes(s.key)));
});
test("SUI-09 three hundred customers write on six channels at once, and each question gets one answer", () => {
    const I = new LiveInbox(), at = 29_600_000;
    I.addAgent({ id: "lea", name: "Lea", role: "lead", groups: ["help"] });
    for (let i = 0; i < 10; i++) {
        I.addAgent({ id: `a${i}`, name: `A${i}`, role: "agent", groups: ["help"] });
        yes(I.setStatus(`a${i}`, "online", at));
    }
    const conv = Array.from({ length: 300 }, (_, i) => { const r = I.open(["chat", "email", "portal", "phone", "text", "in_app"][i % 6], `c${i}`, "f", "en", `Order ${i}`, at); return r.ok ? r.id : ""; });
    assert.ok(conv.every(Boolean));
    for (const c of conv)
        assert.ok(I.fromCustomer(c, "Where is it?", at).ok);
    const first = conv.map((c, i) => I.write(c, `a${i % 10}`, "public", "It leaves today.", at + 1));
    assert.ok(first.every((r) => r.ok));
    // Another person answers the same 300: every one is held, not sent.
    const second = conv.map((c, i) => I.write(c, `a${(i + 1) % 10}`, "public", "It leaves tomorrow.", at + 2));
    assert.equal(second.filter((r) => r.ok).length, 0);
    assert.equal(conv.reduce((n, c) => n + I.of(c).filter((m) => !m.fromCustomer && m.kind === "public").length, 0), 300);
    assert.equal(conv.filter((c) => I.unanswered(c).length).length, 0);
});
test("SUI-10 an own app on top of the nine reads their records and never writes in them", () => {
    const x = shop();
    x.item("PUMP", 20_000);
    x.buy("PUMP", 5, 12_000);
    x.client("Northwind");
    const so = x.order("Northwind", "PUMP", 2);
    yes(x.O.deliver(so, "johnny"));
    const inv = x.O.invoice(so, "johnny").id;
    const before = JSON.stringify([x.B.entries, x.S.stockList(), x.O.invoices]);
    const A = new LiveStudio({ list: (k) => (k === "item" ? x.S.items.map((i) => ({ id: i.sku, name: i.name })) : k === "invoice" ? x.O.invoices.map((i) => ({ id: i.no, name: i.no })) : []) });
    A.people = TEAM.map((p) => ({ id: p.id, name: p.id, role: p.role, teams: [] }));
    const see = { owner: "all", manager: "all", accountant: "all", staff: "all" };
    const m = A.make("ana", "Repairs", "", { tables: [{ id: "jobs", name: "Jobs", steps: [], see, edit: ["owner", "manager", "staff"], fields: [{ id: "item", name: "Item", kind: "link", to: "item", required: true }, { id: "invoice", name: "Invoice", kind: "link", to: "invoice" }, { id: "hours", name: "Hours", kind: "number", places: 1 }, { id: "cost", name: "Cost", kind: "formula", expr: "{hours} * 35", money: true }] }] });
    assert.ok(m.ok);
    const id = m.ok ? m.app.id : "";
    A.digits = 2;
    assert.ok(A.tryOut(id, "ana").ok && A.send(id, "ana").ok && A.approve(id, "omar").ok);
    const r = A.add(id, "jobs", "johnny", { item: "PUMP", invoice: inv, hours: 25 });
    assert.ok(r.ok);
    assert.equal(A.list(id, "jobs", "ana")[0].v["cost"], 8_750); // 2.5 h x 35.00
    for (const bad of [{ item: "MOON" }, { item: "PUMP", invoice: "INV-9999" }])
        assert.equal(why(A.add(id, "jobs", "johnny", bad)), "needs");
    assert.equal(JSON.stringify([x.B.entries, x.S.stockList(), x.O.invoices]), before);
});
test("SUI-11 a month of six hundred mixed steps, and every list still agrees with the books", () => {
    const x = shop();
    let seed = 11;
    const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 65536) % n; };
    const K = ["P1", "P2", "P3"];
    K.forEach((k, i) => { x.item(k, 1000 * (i + 2)); x.buy(k, 500, 600 * (i + 1)); });
    for (const c of ["A", "B", "C", "D"])
        x.client(c);
    let did = 0;
    const invs = [];
    for (let n = 0; n < 600; n++) {
        x.clock.day = `2027-01-${String(4 + Math.floor(n / 25)).padStart(2, "0")}`;
        const k = K[rnd(3)], c = "ABCD"[rnd(4)], what = rnd(10);
        if (what < 4) {
            const so = x.order(c, k, 1 + rnd(5), rnd(3) * 500);
            if (x.O.deliver(so, "johnny").ok) {
                const i = x.O.invoice(so, "johnny");
                if (i.ok) {
                    invs.push(i.id);
                    did++;
                }
            }
        }
        else if (what < 6) {
            const r = x.S.sell({ sku: k, wh: "MAIN", qty: 1000 * (1 + rnd(3)), ref: `T${n}`, day: x.clock.day });
            yes(r);
            yes(x.B.stockCost({ date: x.clock.day, ref: `T${n}`, amount: r.cost, by: "johnny" }));
            did++;
        }
        else if (what < 7) {
            x.buy(k, 5 + rnd(20), 500 + rnd(900), { ref: `G${n}` });
            did++;
        }
        else if (what < 9 && invs.length) {
            const l = x.L.invoices.filter((i) => i.kind === "invoice" && x.L.open(i) > 0);
            if (l.length) {
                const i = l[rnd(l.length)];
                yes(x.L.receive({ customer: i.customer, currency: "USD", amount: 1 + rnd(x.L.open(i)), way: "cash", ref: `R${n}`, invoices: [i.no] }, "johnny"));
                did++;
            }
        }
        else if (invs.length && x.O.returnGoods(invs[rnd(invs.length)], [{ line: 0, qty: 1000, condition: "good", reason: "wrong_item" }], "johnny").ok)
            did++;
    }
    assert.ok(did > 500, String(did));
    x.agree();
    const owed = x.L.customers.reduce((n, c) => n + x.L.owed(c.id, "USD") - x.L.creditOf(c.id, "USD"), 0);
    assert.equal(owed, x.B.balance("1100") - x.B.balance("2510"), "what customers owe less what they are owed");
    assert.equal(new Set(x.L.numbers("INV")).size, invs.length);
});

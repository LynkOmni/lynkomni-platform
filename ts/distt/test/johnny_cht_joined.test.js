/** Johnny's CHAT tasks again, joined with LynkOmni's real services (rule 3 of claude/lynkomni-support-chat-leader-tasks.md): CHT-24 on
 *  LynkStock, CHT-27 on LynkInv, CHT-32 and CHT-37 on LynkCRM. Every expected figure is worked out by hand beside it (TST-001). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveStock } from "../src/stocklive.js";
import { LiveInvoices } from "../src/invlive.js";
import { LiveCRM } from "../src/crmlive.js";
import { Agreements, RefundMirror, SharedBaskets, ShopRequests } from "../src/chatdeal.js";
import { MyData, Senders } from "../src/chattrust.js";
import { LiveShared } from "../src/chatgroup.js";
import { cdAgreed, cdCrmPlace, cdOffer, cdRefund, cdShared, cdStock, cdYes } from "../src/chatdoors.js";
const DAY = "2026-12-14", D = Date.parse(`${DAY}T09:00:00Z`) / 60_000, PEOPLE = [{ id: "johnny", role: "manager" }, { id: "owner", role: "owner" }];
test("CHT-24 joined: 200 baskets on LynkStock while the last 30 coats also sell at the counter, online and by phone", () => {
    const st = new LiveStock();
    st.people = PEOPLE;
    assert.ok(st.addWarehouse("KGL", "Kigali").ok);
    for (const [sku, n] of [["COAT", 30], ["HAT", 5_000]]) {
        assert.ok(st.addItem(sku, sku).ok);
        assert.ok(st.receive({ sku, wh: "KGL", qty: n * 1000, unitCost: 100, ref: `G-${sku}`, day: DAY }).ok);
    }
    const S = cdStock(st, "KGL", (s) => ({ COAT: 4_999, HAT: 725 })[s] ?? null, () => DAY), B = new SharedBaskets(S), ids = Array.from({ length: 200 }, () => B.open());
    for (const id of ids) {
        B.change(id, "customer", "1", { sku: "COAT", add: 1 });
        B.change(id, "seller", "2", { sku: "HAT", add: 3 });
    }
    // before every third basket one coat is sold in another place, turn by turn: 1 elsewhere for 3 baskets. After 21 baskets 7 + 21 = 28; then the 8th elsewhere is 29, and basket 22 takes the 30th.
    let elsewhere = 0, sold = 0;
    for (const [i, id] of ids.entries()) {
        if (i % 3 === 0 && S.free("COAT") > 0) {
            const where = ["counter", "online", "phone"][elsewhere % 3];
            assert.ok(st.sell({ sku: "COAT", wh: "KGL", qty: 1000, ref: `${where}-${i}`, day: DAY }).ok);
            elsewhere++;
        }
        if (B.agree(id, B.see(id).rev).ok)
            sold++;
    }
    assert.deepEqual([elsewhere, sold], [8, 22]);
    assert.equal(S.free("COAT"), 0);
    assert.equal(st.flags.length, 0, "nothing sold that does not exist");
    assert.equal(st.usable("HAT", "KGL", DAY), (5_000 - 66) * 1000);
    B.cancel(ids.find((x) => B.all.get(x).state === "agreed"));
    assert.equal(S.free("COAT"), 1);
    assert.equal(S.free("HAT"), 5_000 - 63);
});
test("CHT-27 joined: 1,200 refunds of LynkInv in 6 currencies, 40 refused: the chat says exactly what LynkInv says", () => {
    const L = new LiveInvoices(PEOPLE, () => DAY), M = new RefundMirror(), R = cdRefund(L, M), cur = ["USD", "EUR", "GBP", "JPY", "RWF", "XAF"], cust = cur.map((c) => L.addCustomer({ name: `Traveller ${c}`, currency: c }).id);
    for (const [i, c] of cur.entries())
        assert.ok(L.confirmReceipt(L.receive({ customer: cust[i], currency: c, amount: 2_100_000, way: "card", ref: "fares" }, "johnny").id, true, "johnny").ok); // 200 fares of about 10,000 each held as credit
    const ids = Array.from({ length: 1_200 }, (_, i) => { const r = R.ask(cust[i % 6], cur[i % 6], 9_900 + (i % 50), "card", D + i); assert.ok(r.ok, r.why); return r.id; });
    assert.ok(ids.every((id) => M.state(id) === "with_partner" && !M.maySayReturned(id, 1)));
    for (const [i, id] of ids.entries())
        assert.ok(R.confirm(id, i >= 40, "johnny", D + 2_000 + i).ok);
    assert.equal(R.confirm(ids[0], true, "johnny", D + 9_000).ok, false);
    for (const id of ids)
        assert.equal(M.state(id) === "returned", L.refunds.find((f) => f.id === id).state === "confirmed");
    const t = Object.values(M.totals());
    assert.equal(t.length, 6);
    // asked: 1,200 x 9,900 + 24 x (0 + ... + 49 = 1,225) = 11,880,000 + 29,400; refused: the first 40, 40 x 9,900 + (0 + ... + 39 = 780)
    assert.deepEqual([t.reduce((s, x) => s + x.asked, 0), t.reduce((s, x) => s + x.refused, 0), t.reduce((s, x) => s + x.returned, 0)], [11_909_400, 396_780, 11_512_620]);
    assert.equal(cust.reduce((s, c, i) => s + L.creditOf(c, cur[i]), 0), 6 * 2_100_000 - 11_512_620);
});
const crmWith = (n) => { const crm = new LiveCRM(PEOPLE, () => DAY); return { crm, ids: Array.from({ length: n }, (_, i) => crm.addContact({ name: `Person ${i} Sample`, email: `p${i}@example.com`, tz: i % 2 ? "Asia/Tokyo" : "Africa/Kigali" }, "johnny").id) }; };
test("CHT-32 joined: LynkCRM's yes and no decide who gets the offer", () => {
    const { crm, ids } = crmWith(1_200), S = new Senders();
    S.add("shop", [], D - 200_000);
    for (const [i, id] of ids.entries())
        if (i % 4 !== 0)
            assert.ok(crm.consent(id, "chat", true, "johnny").ok);
    for (const [i, id] of ids.entries())
        if (i % 12 === 1)
            assert.ok(crm.consent(id, "chat", false, "johnny").ok);
    // 1,200 people: 300 never said yes, 100 took it back: 800 left
    assert.equal(cdYes(crm, S, "shop", (z) => z, D), 800);
    const r = S.offer("shop", "o1", "max", D);
    assert.equal(r.send.length, 800);
    assert.ok(r.send.every((x) => crm.mayContact(x.person, "chat", true)));
    crm.consent(r.send[0].person, "chat", false, "johnny");
    cdYes(crm, S, "shop", (z) => z, D + 9_000);
    assert.equal(S.offer("shop", "o2", "max", D + 11_520).send.length, 799);
});
test("CHT-37 joined: a person is deleted in LynkCRM too, by LynkCRM's own rule", () => {
    const { crm, ids } = crmWith(3), M = new MyData();
    let open = true;
    M.places.push(cdCrmPlace(crm, "shop", "johnny", (id) => (open && id === ids[1] ? "open_order" : null)));
    assert.equal(M.know(ids[0]).length, 1);
    assert.deepEqual(M.forget(ids[0]), { removed: 1, kept: [], left: 0 });
    assert.equal(M.know(ids[0]).length, 0);
    assert.ok(!JSON.stringify([crm.contacts, crm.log]).includes("p0@example.com"));
    assert.equal(M.forget(ids[1]).kept[0].why, "open_order");
    assert.ok(JSON.stringify(crm.contacts).includes("p1@example.com"));
    open = false;
    assert.equal(M.later(), 1);
    assert.ok(!JSON.stringify([crm.contacts, crm.log]).includes("p1@example.com"));
    assert.ok(JSON.stringify(crm.contacts).includes("p2@example.com"));
});
const usd = () => { const L = new LiveInvoices(PEOPLE, () => DAY); return { L, add: (n, c = "USD") => L.addCustomer({ name: n, currency: c }).id }; };
test("CHT-25 joined: LynkInv bills only the prices agreed before midnight, each once and to the cent", () => {
    const { L, add } = usd(), A = new Agreements(), bill = cdAgreed(L, A), zones = ["Pacific/Auckland", "Asia/Tokyo", "Asia/Kolkata", "Asia/Kathmandu", "Asia/Dubai", "Africa/Nairobi", "Africa/Kigali", "Europe/Paris", "Africa/Accra", "America/Sao_Paulo", "America/New_York"];
    let billed = 0, refused = 0;
    for (let i = 0; i < 90; i++) {
        const c = add(`Buyer ${i}`), id = A.propose("wholesale", c, { what: `Lot ${i} (sample)`, price: 10_000 + i, currency: "USD", quantity: 10, date: null, notes: "" }, { day: "2026-12-31", zone: zones[i % 11] }, D).id, end = A.all.get(id).ends;
        assert.equal(bill(id, c, "johnny", D + 1).why, "not_agreed");
        A.sayYes(id, c, 1, i < 60 ? end - 1 : end);
        const r = bill(id, c, "johnny", end + 5_000);
        if (r.ok) {
            billed++;
            assert.equal(bill(id, c, "johnny", end + 9_000).id, r.id);
        }
        else {
            assert.equal(r.why, "not_agreed");
            refused++;
        }
    }
    // 60 agreed: 60 x 10,000 + (0 + 1 + ... + 59 = 1,770) = 601,770
    assert.deepEqual([billed, refused, L.invoices.length], [60, 30, 60]);
    assert.equal(L.invoices.reduce((s, i) => s + i.total, 0), 601_770);
    assert.ok(L.invoices.every((i) => i.state === "issued" && i.no && i.currency === "USD"));
    assert.equal(new Set(L.invoices.map((i) => i.no)).size, 60);
});
test("CHT-26 joined: each shop offers only what its own LynkStock shelf holds, and the choice takes it there", () => {
    const items = Array.from({ length: 48 }, (_, i) => ({ sku: `i${i}`, quantity: 10 })), shop = (have, price) => { const st = new LiveStock(); st.people = PEOPLE; st.addWarehouse("W", "Shop"); for (const [i, x] of items.entries()) {
        st.addItem(x.sku, x.sku);
        if (have(i))
            assert.ok(st.receive({ sku: x.sku, wh: "W", qty: have(i) * 1000, unitCost: 50, ref: `G${i}`, day: DAY }).ok);
    } return cdStock(st, "W", (s) => price(Number(s.slice(1))), () => DAY); };
    // full has 12 of each; part has 20 of the first 30 only; thin has 4 of each
    const S = { full: shop(() => 12, (i) => 100 + i), part: shop((i) => (i < 30 ? 20 : 0), () => 90), thin: shop(() => 4, () => 80) }, Q = new ShopRequests(), id = Q.ask("builder", items, Object.keys(S), "EUR", D).id;
    for (const [n, st] of Object.entries(S))
        assert.ok(Q.offer(id, n, cdOffer(st, items), D + 1).ok);
    // full: 10 x (100 + ... + 147 = 5,928) = 59,280; part: 30 x 10 x 90 = 27,000; thin: 48 x 4 x 80 = 15,360, six short on every item
    const c = Q.compare(id, "builder");
    assert.deepEqual(c.offers.map((o) => [o.shop, o.total, o.missing.length]), [["full", 59_280, 0], ["part", 27_000, 18], ["thin", 15_360, 48]]);
    assert.deepEqual(c.offers[2].missing[0], { sku: "i0", quantity: 6 });
    assert.ok(!JSON.stringify(Q.shopView(id, "thin", D + 2)).match(/builder|full|part/));
    assert.ok(Q.choose(id, "builder", "full").ok);
    const lines = [...Q.all.get(id).offers.get("full").lines].map(([sku, l]) => ({ sku, quantity: l.quantity }));
    assert.ok(S.full.take(id, lines));
    assert.ok(S.full.take(id, lines), "asked twice, taken once");
    assert.equal(S.full.free("i0"), 2);
    assert.equal(S.part.free("i0"), 20);
    assert.equal(cdOffer(S.full, items)[0].quantity, 2);
});
test("CHT-40 joined: twenty people, one LynkInv invoice, and a part counts only when the provider says yes", () => {
    const { L, add } = usd(), S = new LiveShared("pro"), J = cdShared(L, S), c = add("Table of twenty"), id = S.open({ about: "order", record: "order-1", by: "p0", name: "Ana", currency: "USD" }, D).id, code = S.invite(id, "p0", D).code;
    for (let i = 1; i < 20; i++)
        S.join(code, { id: `p${i}`, name: `P${i}` }, true, D);
    for (let i = 0; i < 20; i++)
        S.order(id, `p${i}`, i % 2 ? "rice" : "stew", 1, i % 2 ? 850 : 1_200);
    S.order(id, "p1", "rice", 0, 850);
    S.order(id, "p1", "stew", 1, 1_200);
    S.order(id, "p2", "stew", 2, 1_200);
    S.order(id, "p3", "rice", 0, 850);
    assert.equal(J.bill(id, c, "johnny").why, "not_agreed");
    assert.ok(S.agree(id, "p0", 1_010).ok);
    // rice 8 x 850 = 6,800; stew 12 x 1,200 = 14,400; delivery 1,010: 22,210
    const no = J.bill(id, c, "johnny").id, inv = () => L.invoices.find((i) => i.no === no);
    assert.equal(inv().total, 22_210);
    assert.equal(J.bill(id, c, "johnny").id, no);
    assert.equal(L.invoices.length, 1);
    for (let i = 0; i < 18; i++) {
        const r = J.pay(id, `p${i}`, "card", "johnny");
        assert.ok(r.ok, r.why);
        assert.equal(J.pay(id, `p${i}`, "card", "johnny").why, "waiting");
        assert.ok(S.stillOwed(id).some((x) => x.person === `p${i}`), "not paid before the provider says so");
        if (i === 4) {
            assert.ok(J.answer(r.id, false, "johnny").ok);
            assert.ok(S.stillOwed(id).some((x) => x.person === "p4"));
            const again = J.pay(id, "p4", "card", "johnny");
            assert.ok(J.answer(again.id, true, "johnny").ok);
        }
        else
            assert.ok(J.answer(r.id, true, "johnny").ok);
        assert.equal(J.answer(r.id, true, "johnny").why, "missing");
    }
    // the two late ones: p18 owes 1,250 and p19 owes 900
    assert.equal(L.owed(c, "USD"), 2_150);
    assert.equal(S.stillOwed(id).reduce((s, x) => s + x.owes, 0), 2_150);
    assert.equal(S.end(id, "p0", D + 60).why, "money");
    assert.ok(J.pay(id, "p18", "cash", "johnny").ok);
    assert.ok(J.answer(J.pay(id, "p19", "card", "johnny").id, true, "johnny").ok);
    assert.deepEqual([L.owed(c, "USD"), inv().state, inv().paid, L.creditOf(c, "USD")], [0, "paid", 22_210, 0]);
    assert.ok(S.end(id, "p0", D + 90).ok);
});
test("CHT-46 joined: the card, LynkInv's invoice, its payment and the money back tell one story", () => {
    const { L, add } = usd(), A = new Agreements(), M = new RefundMirror(), bill = cdAgreed(L, A), R = cdRefund(L, M), ana = add("Ana"), t = (price) => ({ what: "Sofa (sample)", price, currency: "USD", quantity: 1, date: "2026-12-18", notes: "" }), id = A.propose("shop", ana, t(80_000), { day: "2026-12-16", zone: "Europe/Paris" }, D).id;
    A.counter(id, ana, t(72_000), D + 10);
    assert.ok(A.sayYes(id, "shop", 2, D + 20).ok);
    const made = bill(id, ana, "johnny", D + 30).id, inv = L.invoices.find((i) => i.id === made);
    assert.equal(inv.total, 72_000, "the shop's first price of 80,000 is never billed");
    assert.ok(L.dispute(inv.no, true, "price", "johnny").ok);
    assert.ok(inv.disputed);
    assert.equal(A.history(id, ana).at(-1).terms.price, inv.total);
    assert.ok(L.dispute(inv.no, false, "", "johnny").ok);
    assert.ok(L.confirmReceipt(L.receive({ customer: ana, currency: "USD", amount: 72_000, way: "card", ref: "sofa", invoices: [inv.no] }, "johnny").id, true, "johnny").ok);
    assert.equal(inv.state, "paid");
    assert.equal(R.ask(ana, "USD", 7_200, "card", D + 100).ok, false, "nothing to give back before the shop agrees");
    assert.ok(L.receive({ customer: ana, currency: "USD", amount: 7_200, way: "cash", ref: "goodwill" }, "johnny").ok);
    const back = R.ask(ana, "USD", 7_200, "card", D + 101).id;
    assert.equal(M.maySayReturned(back, 7_200), false);
    assert.ok(R.confirm(back, true, "johnny", D + 200).ok);
    assert.ok(M.maySayReturned(back, 7_200));
    assert.equal(L.creditOf(ana, "USD"), 0);
});
test("CHT-31 joined: a bought list loaded into LynkCRM first still reaches nobody, and a person decides", () => {
    const crm = new LiveCRM(PEOPLE, () => DAY), yes = Array.from({ length: 40 }, (_, i) => crm.addContact({ name: `Friend ${i} Sample`, email: `f${i}@example.com`, tz: "Africa/Kigali" }, "johnny").id);
    for (const id of yes)
        assert.ok(crm.consent(id, "chat", true, "johnny").ok);
    const list = Array.from({ length: 50_000 }, (_, i) => ({ name: `Bought ${i} Sample`, email: `b${i}@example.com`, tz: "Africa/Kigali" }));
    assert.equal(crm.importContacts(list, "johnny", false).good, 50_000);
    const all = crm.liveContacts().map((c) => c.id);
    assert.equal(all.length, 50_040);
    // three accounts of one owner, all reading the same LynkCRM: 40 people said yes, 50,000 did not
    const S = new Senders();
    for (const id of ["a", "b", "c"]) {
        S.add(id, ["owner1"], D);
        assert.equal(cdYes(crm, S, id, (z) => z, D), 40);
    }
    S.add("neighbour", ["owner7"], D);
    const friends = new Set(yes);
    assert.ok(all.every((x) => friends.has(x) || S.mayStart("a", x, D).why === "no_yes"));
    assert.deepEqual(S.bringList("a", all), { may: [], refused: 50_000, held: true });
    for (const id of ["a", "b", "c"])
        assert.deepEqual(S.offer(id, "x", "max", D).send, []);
    assert.equal(S.all.get("neighbour").state, "ok");
    assert.ok(S.decide("a", "noor", false).ok, "a person lets it go again");
    const sent = S.offer("b", "y", "max", D).send.map((x) => x.person).sort();
    assert.deepEqual(sent, [...yes].sort());
    assert.equal(crm.consent(all.at(-1), "chat", false, "johnny").ok, true);
});

/** Johnny's task STK-01 (catalog/requirements.v1.json): "Sourcing to award", at Microsoft with invented sample suppliers and figures.
 *  Supplier registrations with due diligence, screening and certificates; an RFQ to 5 suppliers with sealed bids (one replaced, one
 *  late), opening by two people, evaluation with a declared conflict, a recommendation and an award approved by a second person; a
 *  framework agreement and a direct contract; release orders under the cap; a change order; the catalogue; renewal alerts;
 *  revalidation and an expired certificate; spend, concentration and scorecards. LynkStock on its own: no books are used, and
 *  LynkAcc's supplier list is joined only because this business keeps one. Every expected figure is worked out by hand beside it
 *  (TST-001). Proves PRC-002, PRC-003 and PRC-005. Registration, due diligence and certificates (PRC-001) are exercised here; PRC-001
 *  is proved with the supplier portal in step 7 (task STK-01B), when suppliers sign in themselves. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveSourcing, SandboxScreening, srcAddMonths } from "../src/sourcelive.js";
import { LiveSuppliers } from "../src/suplive.js";
const PEOPLE = [{ id: "johnny", role: "manager" }, { id: "owner", role: "owner" }, { id: "ana", role: "staff" }, { id: "li", role: "staff" }];
const IBAN = "GB33 BUKB 2020 1555 5555 55";
test("STK-01: sourcing to award, sealed until opening, a second person for every decision, on its own", () => {
    const clock = { day: "2026-12-01" }, today = () => clock.day;
    const s = new LiveSourcing(today);
    s.people = PEOPLE;
    const sandbox = new SandboxScreening();
    s.screening = sandbox;
    s.sups = new LiveSuppliers(PEOPLE, null, today); // the business keeps LynkAcc's supplier list (no books needed)
    // 1. Registration and due diligence (PRC-001): Ana registers six suppliers; tax and bank letters are ticked with their evidence;
    //    each is screened by the partner. Approving before screening is refused; Ana cannot approve her own; Johnny approves.
    const names = ["Contoso", "Fabrikam", "Northwind", "Litware", "Adventure Works", "Tailspin"];
    for (const n of names) {
        assert.ok(s.register({ name: n, legal_name: `${n} Sample Ltd`, tax_id: `TX${n.length}0001`, country: "GB", currency: "USD", terms: 30, bank: { iban: IBAN, holder: `${n} Sample Ltd` }, categories: ["hardware"] }, "ana").ok);
        assert.ok(s.tick(n, "tax_registration", `LODOC-${n}-tax`, "ana").ok);
        assert.ok(s.tick(n, "bank_letter", `LODOC-${n}-bank`, "ana").ok);
    }
    assert.equal(s.register({ name: "Contoso", legal_name: "Again", tax_id: "TX10001", country: "GB", currency: "USD", terms: 30, bank: null, categories: [] }, "ana").why, "sp_why_twice");
    assert.equal(s.tick("Contoso", "screening", "by hand", "ana").why, "sr_why_check", "screening is never ticked by hand");
    assert.equal(s.approve("Contoso", "johnny").why, "sr_why_checks", "screening not done yet");
    for (const n of names)
        assert.ok(s.screen(n).ok);
    assert.equal(sandbox.asked.length, 6);
    for (const n of names.slice(0, 5))
        assert.ok(s.screeningAnswer(s.reg(n).screeningTicket, "clear").ok);
    assert.ok(s.screeningAnswer(s.reg("Tailspin").screeningTicket, "possible_match").ok);
    assert.equal(s.standing(s.reg("Tailspin")), "review");
    assert.equal(s.reviewMatch("Tailspin", true, "Different company, other country", "johnny").why, "sr_why_owner", "only an owner reviews a possible match");
    assert.ok(s.reviewMatch("Tailspin", true, "Different company, other country", "owner").ok);
    //    Litware's quality certificate expired on 30 November: it cannot be approved until the renewed one is added.
    assert.ok(s.addCertificate("Litware", { kind: "quality", number: "Q-17", expires: "2026-11-30" }).ok);
    assert.equal(s.approve("Litware", "johnny").why, "sr_why_cert_expired");
    assert.ok(s.addCertificate("Litware", { kind: "quality", number: "Q-18", expires: "2028-11-30" }).ok);
    assert.ok(s.addCertificate("Contoso", { kind: "quality", number: "C-9", expires: "2027-03-31" }).ok);
    assert.equal(s.approve("Contoso", "ana").why, "so_why_own");
    assert.equal(s.approve("Contoso", "li").why, "so_why_role");
    s.reg("Litware").certs = s.reg("Litware").certs.filter((c) => c.number !== "Q-17"); // the expired one is set aside
    for (const n of names)
        assert.ok(s.approve(n, "johnny").ok, n);
    //    Approved suppliers joined LynkAcc's list, approved by the same person; revalidation is due in 12 months.
    assert.equal(s.sups.find("Contoso").state, "approved");
    assert.equal(s.sups.find("Contoso").approvedBy, "johnny");
    assert.equal(s.reg("Contoso").validUntil, "2027-12-01");
    assert.ok(s.register({ name: "Wingtip", legal_name: "Wingtip Sample Ltd", tax_id: "TX60001", country: "GB", currency: "USD", terms: 30, bank: null, categories: [] }, "ana").ok);
    // 2. RFQ-1001 (PRC-002): 500 docks and 1,000 cables, closing 10 December; price 60%, quality 25%, delivery 15% (6,000 + 2,500 +
    //    1,500 = 10,000). Wingtip (not approved) cannot be invited; five suppliers are; weights that do not add up are refused.
    const lines = [{ sku: "DOCK-1", qty: 500_000, unit: "each" }, { sku: "CABLE-1M", qty: 1_000_000, unit: "each" }];
    assert.equal(s.createEvent({ title: "Docks 2027", kind: "rfq", lines, closes: "2026-12-10", priceWeight: 6000, criteria: [{ key: "quality", weight: 2500 }, { key: "delivery", weight: 1000 }] }, "ana").why, "sr_why_weights");
    const ev = s.createEvent({ title: "Docks 2027", kind: "rfq", lines, closes: "2026-12-10", priceWeight: 6000, criteria: [{ key: "quality", weight: 2500 }, { key: "delivery", weight: 1500 }] }, "ana");
    assert.equal(ev.id, "RFQ-1001");
    assert.equal(s.invite("RFQ-1001", "Wingtip").why, "sr_why_not_eligible");
    assert.ok(s.invite("RFQ-1001", "Contoso").ok);
    assert.equal(s.publish("RFQ-1001", "ana").why, "sr_why_invite_more", "at least two suppliers");
    for (const n of ["Fabrikam", "Northwind", "Litware", "Adventure Works"])
        assert.ok(s.invite("RFQ-1001", n).ok);
    assert.ok(s.publish("RFQ-1001", "ana").ok);
    assert.equal(s.bid("RFQ-1001", "Tailspin", [{ price: 1 }, { price: 1 }]).why, "sr_why_not_invited");
    // 3. Sealed bids (price a unit, in cents). Totals: 500 x price + 1,000 x price
    //    Contoso 120.00 and 5.00 = 60,000.00 + 5,000.00 = 65,000.00; replaced on 9 December with 119.00 and 5.00 = 64,500.00
    //    Fabrikam 115.00 and 6.00 = 57,500.00 + 6,000.00 = 63,500.00
    //    Northwind 125.00 and 4.00 = 62,500.00 + 4,000.00 = 66,500.00
    //    Litware 118.00 and 4.50 = 59,000.00 + 4,500.00 = 63,500.00
    //    Adventure Works sends nothing in time; its bid on 11 December is refused.
    clock.day = "2026-12-05";
    assert.ok(s.bid("RFQ-1001", "Contoso", [{ price: 12_000 }, { price: 500 }]).ok);
    assert.ok(s.bid("RFQ-1001", "Fabrikam", [{ price: 11_500 }, { price: 600 }]).ok);
    assert.ok(s.bid("RFQ-1001", "Northwind", [{ price: 12_500 }, { price: 400 }]).ok);
    assert.ok(s.bid("RFQ-1001", "Litware", [{ price: 11_800 }, { price: 450 }]).ok);
    clock.day = "2026-12-09";
    assert.ok(s.bid("RFQ-1001", "Contoso", [{ price: 11_900 }, { price: 500 }]).ok);
    clock.day = "2026-12-11";
    assert.equal(s.bid("RFQ-1001", "Adventure Works", [{ price: 10_000 }, { price: 300 }]).why, "sr_why_late");
    //    Before opening nobody, the owner included, sees a price: four receipts with fingerprints, Contoso's as version 2.
    assert.equal(s.bids("RFQ-1001"), null);
    const seen = s.received("RFQ-1001");
    assert.equal(seen.length, 4);
    assert.equal(seen.find((x) => x.reg === s.reg("Contoso").id).version, 2);
    assert.ok(seen.every((x) => !("price" in x) && !("lines" in x)));
    assert.equal(s.rank("RFQ-1001").length, 0, "nothing to rank before opening");
    // 4. Opening (two people, after the closing day): not on 10 December; not with Ana as her own witness; Ana and Johnny on 11 December.
    assert.equal(s.open("RFQ-1001", "ana", "johnny", "2026-12-10").why, "sr_why_not_closed");
    assert.equal(s.open("RFQ-1001", "ana", "ana").why, "sr_why_witness");
    assert.equal(s.open("RFQ-1001", "ana", "johnny").value, 4);
    assert.deepEqual(s.bids("RFQ-1001").map((b) => b.total), [6_350_000, 6_650_000, 6_350_000, 6_450_000], "Fabrikam, Northwind, Litware, Contoso (64,500.00)");
    // 5. Evaluation: Li declares a conflict with Northwind and never scores it; Ana must declare before scoring.
    //    Scores out of 10 (quality, delivery): Contoso Ana 8, 7 and Li 8, 9; Fabrikam Ana 6, 6 and Li 7, 5; Northwind Ana 9, 9;
    //    Litware Ana 9, 8 and Li 9, 8.
    assert.equal(s.score("RFQ-1001", "ana", "Contoso", "quality", 8).why, "sr_why_declare");
    assert.ok(s.declare("RFQ-1001", "ana", []).ok);
    assert.ok(s.declare("RFQ-1001", "li", ["Northwind"]).ok);
    assert.equal(s.score("RFQ-1001", "li", "Northwind", "quality", 3).why, "sr_why_conflict");
    assert.equal(s.score("RFQ-1001", "ana", "Contoso", "quality", 11).why, "sr_why_score");
    const sc = [["ana", "Contoso", 8, 7], ["li", "Contoso", 8, 9], ["ana", "Fabrikam", 6, 6], ["li", "Fabrikam", 7, 5], ["ana", "Northwind", 9, 9], ["ana", "Litware", 9, 8], ["li", "Litware", 9, 8]];
    for (const [who, n, q, d] of sc) {
        assert.ok(s.score("RFQ-1001", who, n, "quality", q).ok);
        assert.ok(s.score("RFQ-1001", who, n, "delivery", d).ok);
    }
    //    Lowest total 63,500.00. Price points 6,000 x 63,500 / own total, rounded: Fabrikam and Litware 6,000;
    //    Contoso 6,000 x 63,500 / 64,500 = 5,906.98 -> 5,907; Northwind 6,000 x 63,500 / 66,500 = 5,729.32 -> 5,729.
    //    Quality 2,500 x scores / (evaluators x 10): Contoso 16/20 = 2,000; Fabrikam 13/20 = 1,625; Northwind 9/10 = 2,250; Litware 18/20 = 2,250.
    //    Delivery 1,500 x the same: Contoso 16/20 = 1,200; Fabrikam 11/20 = 825; Northwind 9/10 = 1,350; Litware 16/20 = 1,200.
    //    Totals: Litware 6,000 + 2,250 + 1,200 = 9,450; Northwind 5,729 + 2,250 + 1,350 = 9,329; Contoso 5,907 + 2,000 + 1,200 = 9,107;
    //    Fabrikam 6,000 + 1,625 + 825 = 8,450.
    const rk = s.rank("RFQ-1001");
    assert.deepEqual(rk.map((r) => [s.reg(r.reg).name, r.points]), [["Litware", 9450], ["Northwind", 9329], ["Contoso", 9107], ["Fabrikam", 8450]]);
    assert.equal(rk.find((r) => s.reg(r.reg).name === "Contoso").pricePoints, 5907);
    // 6. Award: recommending Northwind (second) needs a reason; Ana recommends Litware (best). Ana cannot approve her own
    //    recommendation, Li is not a manager; Johnny approves a framework for 2027 capped at 150,000.00.
    assert.equal(s.recommend("RFQ-1001", "Northwind", "ana").why, "sr_why_reason_not_best");
    assert.ok(s.recommend("RFQ-1001", "Litware", "ana").ok);
    const frame = { kind: "framework", from: "2027-01-01", to: "2027-12-31", cap: 15_000_000 };
    assert.equal(s.award("RFQ-1001", "ana", frame).why, "so_why_own");
    assert.equal(s.award("RFQ-1001", "li", frame).why, "so_why_role");
    const aw = s.award("RFQ-1001", "johnny", frame);
    assert.equal(aw.id, "AGR-1001");
    assert.equal(s.event("RFQ-1001").state, "awarded");
    assert.deepEqual(s.agreement("AGR-1001").lines.map((l) => l.price), [11_800, 450], "the bid's prices");
    // 7. A direct contract (PRC-003) with Contoso for cables at 4.80 from 1 January to 30 June 2027, asked by Ana, approved by Johnny.
    const ct = s.directAgreement({ kind: "contract", reg: "Contoso", lines: [{ sku: "CABLE-1M", price: 480, unit: "each" }], from: "2027-01-01", to: "2027-06-30", cap: null }, "ana", "johnny");
    assert.equal(ct.id, "AGR-1002");
    //    The catalogue on 5 January: docks only from Litware at 118.00; cables cheapest from Litware at 4.50, then Contoso at 4.80.
    clock.day = "2027-01-05";
    assert.deepEqual(s.priceFor("DOCK-1"), { price: 11_800, agreement: "AGR-1001", reg: s.reg("Litware").id });
    assert.deepEqual(s.catalogue().filter((l) => l.sku === "CABLE-1M").map((l) => l.price), [450, 480]);
    // 8. Release orders, at the agreed prices only:
    //    REL-1001 (5 Jan, due 20 Jan) on AGR-1001: 200 docks x 118.00 + 400 cables x 4.50 = 23,600.00 + 1,800.00 = 25,400.00
    //    REL-1002 (10 Jan, due 25 Jan) on AGR-1002: 300 cables x 4.80 = 1,440.00
    //    1,100 more docks (129,800.00) would take AGR-1001 to 155,200.00, over its 150,000.00 cap: refused. An item not agreed: refused.
    assert.equal(s.release("AGR-1001", [{ sku: "DOCK-1", qty: 1_000 }], "2027-01-10", "ana", "2026-12-20").why, "sr_why_not_in_force");
    assert.equal(s.release("AGR-1001", [{ sku: "DOCK-1", qty: 200_000 }, { sku: "CABLE-1M", qty: 400_000 }], "2027-01-20", "ana").value, 2_540_000);
    assert.equal(s.release("AGR-1001", [{ sku: "DOCK-1", qty: 1_100_000 }], "2027-01-30", "ana").why, "sr_why_over_cap");
    assert.equal(s.release("AGR-1001", [{ sku: "MOUSE-1", qty: 1_000 }], "2027-01-30", "ana").why, "sr_why_not_agreed");
    clock.day = "2027-01-10";
    assert.equal(s.release("AGR-1002", [{ sku: "CABLE-1M", qty: 300_000 }], "2027-01-25", "ana").value, 144_000);
    // 9. A change order: docks at 115.00 from February (volume), asked by Ana, approved by Johnny: version 2. REL-1003 (1 Feb, due
    //    15 Feb) for 300 docks x 115.00 = 34,500.00; REL-1001 keeps 118.00 on version 1. Used on AGR-1001: 25,400.00 + 34,500.00 = 59,900.00.
    const chg = s.askChange("AGR-1001", "price", 11_500, "ana", "Volume discount from February", "DOCK-1");
    assert.equal(s.decideChange(chg.id, true, "ana").why, "so_why_own");
    assert.ok(s.decideChange(chg.id, true, "johnny").ok);
    assert.equal(s.agreement("AGR-1001").version, 2);
    clock.day = "2027-02-01";
    assert.equal(s.release("AGR-1001", [{ sku: "DOCK-1", qty: 300_000 }], "2027-02-15", "ana").value, 3_450_000);
    assert.equal(s.releases[0].lines[0].price, 11_800);
    assert.equal(s.releases[0].version, 1);
    assert.equal(s.agreement("AGR-1001").used, 5_990_000);
    // 10. Goods in: REL-1001 on 18 Jan (on time), 590 accepted and 10 refused of 600; REL-1003 on 17 Feb (two days late), all 300
    //     accepted; REL-1002 on 24 Jan (on time), all 300 accepted. More than ordered is refused.
    assert.ok(s.receiveRelease("REL-1001", "2027-01-18", 590_000, 10_000).ok);
    assert.equal(s.receiveRelease("REL-1001", "2027-01-19", 1_000, 0).why, "sr_why_more_in");
    assert.ok(s.receiveRelease("REL-1003", "2027-02-17", 300_000, 0).ok);
    assert.ok(s.receiveRelease("REL-1002", "2027-01-24", 300_000, 0).ok);
    // 11. Scorecards (PRC-005), out of 10,000, weighed 40% on time, 40% quality, 20% response:
    //     Litware: on time 1 of 2 = 5,000; quality 890 of 900 = 9,888.9 -> 9,889; answered 1 of 1 = 10,000;
    //              5,000 x 40% = 2,000 + 9,889 x 40% = 3,955.6 -> 3,956 + 10,000 x 20% = 2,000 -> 7,956
    //     Contoso: 10,000, 10,000, 10,000 -> 10,000. Adventure Works: no deliveries and no bid -> 0.
    assert.deepEqual(s.scorecard("Litware"), { on_time: 5000, quality: 9889, response: 10000, overall: 7956, deliveries: 2 });
    assert.equal(s.scorecard("Contoso").overall, 10000);
    assert.equal(s.scorecard("Adventure Works").overall, 0);
    // 12. Spend for 2027: 25,400.00 + 1,440.00 + 34,500.00 = 61,340.00. Litware 59,900.00 is 9,765.2 -> 9,765 of 10,000 (above 4,000:
    //     flagged); Contoso 1,440.00 is 234.8 -> 235. Docks 23,600.00 + 34,500.00 = 58,100.00 from one supplier only (flagged);
    //     cables 1,800.00 + 1,440.00 = 3,240.00 from two.
    const sp = s.spend("2027-01-01", "2027-12-31");
    assert.equal(sp.total, 6_134_000);
    assert.deepEqual(sp.bySupplier.map((x) => [s.reg(x.reg).name, x.value, x.share, x.flagged]), [["Litware", 5_990_000, 9765, true], ["Contoso", 144_000, 235, false]]);
    assert.deepEqual(sp.byItem.map((x) => [x.sku, x.value, x.suppliers, x.singleSource]), [["DOCK-1", 5_810_000, 1, true], ["CABLE-1M", 324_000, 2, false]]);
    // 13. Renewal alert on 15 May: the Contoso contract ends 30 June (46 days, within 60); the framework (31 December) does not.
    clock.day = "2027-05-15";
    assert.deepEqual(s.renewals().map((a) => a.id), ["AGR-1002"]);
    //     Contoso's certificate expired on 31 March: from 1 April it is held, so no release order, until the renewed one is added.
    clock.day = "2027-04-01";
    assert.equal(s.standing(s.reg("Contoso")), "certificate_expired");
    assert.equal(s.release("AGR-1002", [{ sku: "CABLE-1M", qty: 1_000 }], "2027-04-10", "ana").why, "sr_why_not_eligible");
    assert.ok(s.addCertificate("Contoso", { kind: "quality", number: "C-10", expires: "2028-03-31" }).ok);
    s.reg("Contoso").certs = s.reg("Contoso").certs.filter((c) => c.number !== "C-9");
    assert.equal(s.release("AGR-1002", [{ sku: "CABLE-1M", qty: 1_000 }], "2027-04-10", "ana").value, 480);
    //     Revalidation: on 2 December 2027 Litware's year has lapsed; release orders stop until Johnny revalidates (to 2 December 2028).
    clock.day = "2027-12-02";
    assert.equal(s.standing(s.reg("Litware")), "revalidate");
    assert.equal(s.release("AGR-1001", [{ sku: "DOCK-1", qty: 1_000 }], "2027-12-20", "ana").why, "sr_why_not_eligible");
    assert.equal(s.revalidate("Litware", "li").why, "so_why_role");
    assert.ok(s.revalidate("Litware", "johnny").ok);
    assert.equal(s.reg("Litware").validUntil, "2028-12-02");
    assert.equal(s.release("AGR-1001", [{ sku: "DOCK-1", qty: 1_000 }], "2027-12-20", "ana").value, 11_500, "at version 2's price");
    assert.equal(srcAddMonths("2027-01-31", 1), "2027-02-28");
});

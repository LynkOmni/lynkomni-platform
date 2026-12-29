/** Johnny's task ERP-12 (catalog/requirements.v1.json): "Tax and expenses", the expenses part (EXP-001 and EXP-002), at
 *  Microsoft with invented sample people and figures. The VAT returns of the task need a supported filing integration (TAX-003,
 *  step 11) and are task ERP-12B. Here: the organisation's own expense policy; 300 claims with mileage, per diem and receipts split
 *  across projects and customers; a detailed claim with a hotel over the limit, a company card line and a recharge; duplicates
 *  refused and held; a lost receipt; a foreign receipt; personal card spending netted from a payout; repayment through the
 *  payment partner and with wages through LynkHR's payroll; one journal per claim approved by a second person in LynkAcc; the
 *  frozen copies for LynkProj, LynkCRM and LynkInv. Every expected figure is worked out by hand beside it (TST-001). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveWorkforce } from "../src/workforcelive.js";
import { LivePay } from "../src/paylive.js";
import { LiveBooks } from "../src/acclive.js";
import { LiveExpenses, peopleFromWorkforce, expSplit, SandboxPayoutRail } from "../src/explive.js";
test("ERP-12: expenses, policy checks, duplicates caught, allocations exact, repaid only on confirmation", () => {
    const clock = { day: "2026-12-20" };
    const w = new LiveWorkforce(() => clock.day);
    w.users = [{ id: "owner", role: "owner" }, { id: "johnny", role: "hr" }];
    const books = new LiveBooks([{ id: "fin", role: "manager" }, { id: "owner", role: "owner" }, { id: "acc", role: "manager" }]);
    const ex = new LiveExpenses(peopleFromWorkforce(w, ["permanent", "part_time", "intern", "seasonal", "casual", "household_staff"]), () => clock.day);
    ex.users = [{ id: "owner", role: "owner" }, { id: "fin", role: "finance" }];
    const rail = new SandboxPayoutRail();
    ex.rail = rail;
    // 1. The organisation: engineering (CC-ENG) under Ava and sales (CC-SAL) under Sam; 10 engineers and 10 sales reps for the
    //    300 claims, and Ben, Cara (engineers) and Dan (sales) for the detailed cases.
    w.addUnit({ id: "MS", name: "Microsoft (sample)", kind: "company", parent: null }, "owner");
    w.addUnit({ id: "ENG", name: "Engineering", kind: "department", parent: "MS", costCentre: "CC-ENG" }, "owner");
    w.addUnit({ id: "SAL", name: "Sales", kind: "department", parent: "MS", costCentre: "CC-SAL" }, "owner");
    w.addPosition({ id: "ENG-L", title: "Engineering lead", unit: "ENG", reportsTo: null, budget: 0, currency: "EUR" }, "owner");
    w.addPosition({ id: "SAL-L", title: "Sales lead", unit: "SAL", reportsTo: null, budget: 0, currency: "EUR" }, "owner");
    const hire = (ref, pos, unit, lead) => {
        if (pos !== lead)
            w.addPosition({ id: pos, title: "Staff", unit, reportsTo: lead, budget: 0, currency: "EUR" }, "owner");
        const r = w.hire({ ref, name: `${ref} (sample)`, kind: "permanent", day: "2026-12-01", position: pos, country: "IE", reason: "Started before the paperwork was entered" }, "johnny");
        assert.ok(r.ok, `${ref} ${r.why}`);
        return r.id;
    };
    const ava = hire("AVA", "ENG-L", "ENG", "ENG-L"), sam = hire("SAM", "SAL-L", "SAL", "SAL-L");
    const eng = Array.from({ length: 10 }, (_, i) => hire(`E${i + 1}`, `ENG-${i + 1}`, "ENG", "ENG-L"));
    const reps = Array.from({ length: 10 }, (_, i) => hire(`R${i + 1}`, `SAL-${i + 1}`, "SAL", "SAL-L"));
    const ben = hire("BEN", "ENG-B", "ENG", "ENG-L"), cara = hire("CARA", "ENG-C", "ENG", "ENG-L"), dan = hire("DAN", "SAL-D", "SAL", "SAL-L");
    // 2. The organisation's own policy from 1 January 2027 (never a statutory rate): receipts above 25.00, limits per line,
    //    0.30 a kilometre by car, per diem 56.00 / 60.00 / 75.00 a day by destination, travel days at 75%, meals provided
    //    take 20% / 30% / 40% off, finance approves above 1,000.00 or when a line is flagged, late after 60 days.
    assert.equal(ex.setPolicy({ from: "2027-01-01", currency: "EUR", receiptOver: 2500, limits: {}, mileage: {}, perDiem: {}, travelDayBp: 7500, mealBp: { breakfast: 2000, lunch: 3000, dinner: 4000 }, financeOver: 100_000, lateDays: 60 }, ava).why, "wf_why_role", "only the owner or finance sets the policy");
    assert.ok(ex.setPolicy({ from: "2027-01-01", currency: "EUR", receiptOver: 2500, limits: { meals: 6000, lodging: 25_000, taxi: 8000, entertainment: 15_000 }, mileage: { car: 30, motorbike: 20 }, perDiem: { DE: 5600, FR: 6000, US: 7500 }, travelDayBp: 7500, mealBp: { breakfast: 2000, lunch: 3000, dinner: 4000 }, financeOver: 100_000, lateDays: 60 }, "fin").ok);
    for (const [c, n] of [["P-AZURE", "Azure migration"], ["P-TEAMS", "Teams rollout"]])
        assert.ok(ex.addProject(c, n, "fin").ok);
    for (const [c, n] of [["C-CONTOSO", "Contoso (sample)"], ["C-FABRIKAM", "Fabrikam (sample)"]])
        assert.ok(ex.addCustomer(c, n, "fin").ok);
    clock.day = "2027-02-10";
    // 3. 300 claims. Each: 10,000 m by car = 10,000 × 30 ÷ 1,000 = 300; one travel day in FR = 6,000 × 75% = 4,500; a meal of 15.00
    //    (below 25.00, so no receipt needed) = 1,500. 300 + 4,500 + 1,500 = 6,300 a claim; 300 × 6,300 = 1,890,000.
    //    Engineers split every line 50/50 to P-AZURE and P-TEAMS (300 → 150/150, 4,500 → 2,250/2,250, 1,500 → 750/750);
    //    sales reps put every line on C-CONTOSO to recharge. Each claim is approved by the lead alone (no flag, under 1,000.00).
    const bulk = [];
    for (let i = 0; i < 300; i++) {
        const engineer = i < 150, who = engineer ? eng[i % 10] : reps[i % 10], lead = engineer ? ava : sam;
        const day = `2027-01-${String(1 + (i % 28)).padStart(2, "0")}`;
        const split = engineer ? [{ project: "P-AZURE", bp: 5000 }, { project: "P-TEAMS", bp: 5000 }] : [{ customer: "C-CONTOSO", bp: 10000, recharge: true }];
        const c = ex.newClaim(who, `Trip ${i + 1}`, who);
        assert.ok(c.ok);
        assert.equal(ex.addLine(c.id, { kind: "mileage", day, metres: 10_000, vehicle: "car", split }, who).value, 300);
        assert.equal(ex.addLine(c.id, { kind: "per_diem", day, dest: "FR", days: { from: day, to: day }, split }, who).value, 4500);
        const meal = ex.addLine(c.id, { kind: "receipt", category: "meals", day, amount: 1500, merchant: `Bistro ${i + 1}`, split }, who);
        assert.ok(meal.ok && !meal.held, `claim ${i}: ${meal.why}`);
        assert.ok(ex.submit(c.id, who).ok);
        assert.equal(ex.approve(c.id, who).why, "wf_why_own", "nobody approves their own claim");
        assert.equal(ex.approve(c.id, engineer ? sam : ava).why, "wf_why_approver", "another department's lead is not above them");
        assert.equal(ex.approve(c.id, lead).value, 1, "the manager's step is enough");
        bulk.push(c.id);
    }
    assert.equal(bulk.reduce((a, id) => a + ex.total(ex.claim(id)), 0), 1_890_000);
    // 4. Ben's detailed claim (EXP-001). Card: the issuer sends a taxi of 45.60 on 12 January.
    const card = ex.addCard(ben, "Ben's company card", "fin");
    assert.ok(card.ok);
    assert.deepEqual(ex.cardIn([{ card: card.id, srcId: "ISS-1", day: "2027-01-12", merchant: "Taxi Berlin", amount: 4560 }], "issuer"), { added: 1, twice: 0, bad: 0 });
    assert.deepEqual(ex.cardIn([{ card: card.id, srcId: "ISS-1", day: "2027-01-12", merchant: "Taxi Berlin", amount: 4560 }], "file"), { added: 0, twice: 1, bad: 0 }, "the same card line by file joins once");
    const bc = ex.newClaim(ben, "Berlin customer visit", ben).id;
    //    a. Mileage 123,456 m by car: 123,456 × 30 ÷ 1,000 = 3,703.68 → 3,704; split 60% P-AZURE and 40% C-CONTOSO to recharge:
    //       3,704 × 6,000 ÷ 10,000 = 2,222.4 → 2,222, the last part 3,704 − 2,222 = 1,482.
    assert.equal(ex.addLine(bc, { kind: "mileage", day: "2027-01-11", metres: 123_456, vehicle: "bicycle" }, ben).why, "ex_why_vehicle", "a vehicle without a rate in the policy");
    assert.equal(ex.addLine(bc, { kind: "mileage", day: "2027-01-11", metres: 123_456, vehicle: "car", split: [{ project: "P-AZURE", bp: 6000 }, { customer: "C-CONTOSO", bp: 3000, recharge: true }] }, ben).why, "ex_why_split", "splits add up to 100%");
    assert.equal(ex.addLine(bc, { kind: "mileage", day: "2027-01-11", metres: 123_456, vehicle: "car", split: [{ project: "P-AZURE", bp: 6000, recharge: true }, { customer: "C-CONTOSO", bp: 4000 }] }, ben).why, "ex_why_split_to", "only a customer's part is recharged");
    assert.equal(ex.addLine(bc, { kind: "mileage", day: "2027-01-11", metres: 123_456, vehicle: "car", split: [{ project: "P-AZURE", bp: 6000 }, { customer: "C-CONTOSO", bp: 4000, recharge: true }] }, ben).value, 3704);
    assert.deepEqual(expSplit(3704, [6000, 4000]), [2222, 1482]);
    //    b. Per diem in DE, 11 to 13 January, lunch provided on the 12th: 5,600 × 75% = 4,200; 5,600 × (100% − 30%) = 3,920;
    //       5,600 × 75% = 4,200. Total 12,320.
    assert.equal(ex.addLine(bc, { kind: "per_diem", day: "2027-01-11", dest: "ES", days: { from: "2027-01-11", to: "2027-01-13" } }, ben).why, "ex_why_destination");
    assert.equal(ex.addLine(bc, { kind: "per_diem", day: "2027-01-11", dest: "DE", days: { from: "2027-01-11", to: "2027-01-13", meals: { "2027-01-12": ["lunch"] } } }, ben).value, 12_320);
    //    c. Hotel 360.00 with tax 32.73 on its receipt (file fingerprint fp-hotel-1): over the lodging limit of 250.00, flagged.
    assert.equal(ex.addLine(bc, { kind: "receipt", category: "lodging", day: "2027-01-12", amount: 36_000, tax: 3273, merchant: "Hotel Mitte" }, ben).why, "ex_why_receipt", "above 25.00 a receipt or a lost-receipt note");
    const hotel = ex.addLine(bc, { kind: "receipt", category: "lodging", day: "2027-01-12", amount: 36_000, tax: 3273, merchant: "Hotel Mitte", file: "fp-hotel-1" }, ben);
    assert.ok(hotel.ok);
    assert.deepEqual(ex.claim(bc).lines.find((l) => l.id === hotel.id).flags, ["over_limit"]);
    //    d. The taxi on the card: the card line of the same amount within 3 days; a card line never becomes money owed to Ben.
    assert.equal(ex.addLine(bc, { kind: "card", category: "taxi", day: "2027-01-12", amount: 4500, merchant: "Taxi Berlin", card: "CL-1001" }, ben).why, "ex_why_card_match");
    assert.deepEqual(ex.cardCandidates(ben, 4560, "2027-01-13").map((c) => c.id), ["CL-1001"]);
    assert.ok(ex.addLine(bc, { kind: "card", category: "taxi", day: "2027-01-12", amount: 4560, merchant: "Taxi Berlin", receiptNo: "T-77", card: "CL-1001" }, ben).ok);
    //    Total 3,704 + 12,320 + 36,000 + 4,560 = 56,584; owed to Ben 56,584 − 4,560 = 52,024. The hotel's flag sends it to finance.
    const B = ex.claim(bc);
    assert.equal(ex.total(B), 56_584);
    assert.equal(ex.owed(B), 52_024);
    assert.deepEqual(ex.financeWhy(B), ["over_limit"]);
    assert.ok(ex.submit(bc, ben).ok);
    assert.equal(ex.approve(bc, cara).why, "wf_why_approver", "a peer is not above Ben");
    assert.equal(ex.approve(bc, "fin").why, "wf_why_approver", "the manager's step comes first");
    assert.equal(ex.approve(bc, ava).value, 0, "Ava's step, and it waits for finance");
    assert.equal(ex.approve(bc, ava).why, "ex_why_same_person", "the same person never takes both steps");
    assert.equal(ex.approve(bc, "fin").value, 1);
    // 5. Duplicates (EXP-002). Cara sends the same hotel file: refused. Cara's taxi of 45.60 at "TAXI berlin" on the 13th, one day
    //    after Ben's: held as a possible duplicate, never called fraud; finance releases it with a reason before the last step.
    const cc = ex.newClaim(cara, "Berlin, same week", cara).id;
    assert.equal(ex.addLine(cc, { kind: "receipt", category: "lodging", day: "2027-01-12", amount: 36_000, merchant: "Another hotel", file: "fp-hotel-1" }, cara).why, "ex_why_duplicate");
    assert.equal(ex.addLine(cc, { kind: "receipt", category: "taxi", day: "2027-01-14", amount: 1800, merchant: "Taxi Berlin", receiptNo: "T-77" }, cara).why, "ex_why_duplicate", "the same merchant's receipt number");
    const held = ex.addLine(cc, { kind: "receipt", category: "taxi", day: "2027-01-13", amount: 4560, merchant: "TAXI  berlin", receiptNo: "T-78", split: [{ project: "P-TEAMS", bp: 10000 }] }, cara);
    assert.ok(held.ok && held.held);
    assert.equal(ex.addLine(cc, { kind: "receipt", category: "meals", day: "2027-01-13", amount: 1200, merchant: "Kantine" }, cara).value, 1200);
    assert.ok(ex.submit(cc, cara).ok);
    assert.equal(ex.approve(cc, ava).why, "ex_why_held", "a held line waits, even when the manager's step would be enough");
    assert.equal(ex.release(cc, held.id, "Two different rides, receipts T-77 and T-78", ava).why, "wf_why_role", "only finance releases");
    assert.equal(ex.release(cc, held.id, "", "fin").why, "wf_why_reason");
    assert.ok(ex.release(cc, held.id, "Two different rides, receipts T-77 and T-78", "fin").ok);
    assert.equal(ex.approve(cc, ava).value, 1);
    assert.equal(ex.total(ex.claim(cc)), 5760);
    // 6. Dan: a dinner of 50.00 with no receipt, written off as lost (flagged, finance), and a hotel line returned once for its
    //    project. Finance returns the claim; Dan fixes it and sends again.
    const dc = ex.newClaim(dan, "Customer dinner", dan).id;
    assert.ok(ex.addLine(dc, { kind: "receipt", category: "meals", day: "2027-01-20", amount: 5000, merchant: "Trattoria", lostReceipt: "The paper receipt was lost on the train", split: [{ customer: "C-FABRIKAM", bp: 10000 }] }, dan).ok);
    assert.ok(ex.submit(dc, dan).ok);
    assert.ok(ex.approve(dc, sam).ok);
    assert.equal(ex.returnClaim(dc, "", "fin").why, "wf_why_reason");
    assert.ok(ex.returnClaim(dc, "Add who attended the dinner", "fin").ok);
    assert.equal(ex.claim(dc).state, "returned");
    assert.ok(ex.submit(dc, dan).ok);
    assert.ok(ex.approve(dc, sam).ok);
    assert.ok(ex.approve(dc, "fin").ok);
    // 7. Sam: a dinner in the US of 120.00 USD at 0.92 (92/100): 12,000 × 92 ÷ 100 = 11,040 EUR, recharged to C-FABRIKAM; a foreign
    //    receipt never reclaims tax. Sam's card: a café of 20.00 he marks personal; finance sends it to LynkAcc (owed back by Sam).
    const sc = ex.newClaim(sam, "New York dinner", sam).id;
    assert.equal(ex.addLine(sc, { kind: "receipt", category: "entertainment", day: "2027-01-22", merchant: "Steakhouse", receiptNo: "NY-9", tax: 900, original: { amount: 12_000, currency: "USD", rate: [92, 100] } }, sam).why, "ex_why_foreign_tax");
    assert.equal(ex.addLine(sc, { kind: "receipt", category: "entertainment", day: "2027-01-22", merchant: "Steakhouse", receiptNo: "NY-9", original: { amount: 12_000, currency: "USD", rate: [92, 100] }, split: [{ customer: "C-FABRIKAM", bp: 10000, recharge: true }] }, sam).value, 11_040);
    const scard = ex.addCard(sam, "Sam's company card", "fin").id;
    ex.cardIn([{ card: scard, srcId: "ISS-2", day: "2027-01-23", merchant: "Café", amount: 2000 }], "issuer");
    assert.equal(ex.markPersonal("CL-1002", ben).why, "wf_why_own_only");
    assert.ok(ex.markPersonal("CL-1002", sam).ok);
    assert.equal(ex.sendPersonal("CL-1002", books, sam).why, "wf_why_role");
    const pp = ex.sendPersonal("CL-1002", books, "fin");
    assert.ok(pp.ok);
    assert.ok(books.approvePending(pp.id, "acc").ok);
    assert.equal(ex.owedBack(sam), 2000);
    assert.ok(ex.submit(sc, sam).ok);
    assert.equal(ex.approve(sc, "fin").value, 1, "Sam has no manager: finance takes the manager's step; 110.40 needs nothing more");
    // 8. Every approved claim goes to LynkAcc as one journal under its key, approved there by a second person.
    const all = [...bulk, bc, cc, dc, sc];
    for (const id of all) {
        const r = ex.post(id, books, "fin");
        assert.ok(r.ok, id);
        assert.equal(books.approvePending(r.id, "fin").why, "acl_why_own");
        assert.ok(books.approvePending(r.id, "acc").ok);
    }
    assert.equal(ex.post(bc, books, "fin").why, "wf_why_state", "posted once");
    //    Ben's journal: 6350 CC-ENG P-AZURE 2,222 and C-CONTOSO 1,482; 6330 CC-ENG 12,320 + (36,000 − 3,273) + 4,560 = 49,607;
    //    1400 tax 3,273; Cr 2800 52,024 and 2440 4,560. Debits 2,222 + 1,482 + 49,607 + 3,273 = 56,584 = credits 52,024 + 4,560.
    const bj = ex.journalLines(ex.claim(bc));
    assert.deepEqual(bj.lines, [["6330", 49_607, 0], ["6350", 2222, 0], ["6350", 1482, 0], ["1400", 3273, 0], ["2800", 0, 52_024], ["2440", 0, 4560]]);
    assert.deepEqual(bj.dims.slice(0, 3), [{ cost_centre: "CC-ENG" }, { cost_centre: "CC-ENG", project: "P-AZURE" }, { cost_centre: "CC-ENG", customer: "C-CONTOSO" }]);
    //    Ledger: 6350 = 150 × 300 (engineers) + 150 × 300 (reps) + 3,704 = 93,704.
    //    6330 = 300 × 4,500 + 49,607 + Cara's taxi 4,560 = 1,404,167.  6340 = 300 × 1,500 + Cara 1,200 + Dan 5,000 + Sam 11,040 = 467,240.
    //    2800 = 300 × 6,300 + 52,024 + 5,760 + 5,000 + 11,040 = 1,963,824 owed to staff. 2440 = 4,560 + 2,000 = 6,560 card. 1330 = 2,000.
    assert.equal(books.balance("6350"), 93_704);
    assert.equal(books.balance("6330"), 1_404_167);
    assert.equal(books.balance("6340"), 467_240);
    assert.equal(books.balance("1400"), 3273);
    assert.equal(books.balance("2800"), 1_963_824);
    assert.equal(books.balance("2440"), 6560);
    assert.equal(books.balance("1330"), 2000);
    // 9. Allocations exact (EXP-002): P-AZURE = 150 × 3,150 + Ben 2,222 = 474,722; P-TEAMS = 150 × 3,150 + Cara 4,560 = 477,060;
    //    C-CONTOSO = 150 × 6,300 + 1,482 = 946,482; C-FABRIKAM = 5,000 + 11,040 = 16,040. The doors' frozen copies agree with the books.
    //    Mileage (6350) by project: P-AZURE 150 × 150 + 2,222 = 24,722; P-TEAMS 150 × 150 = 22,500; no project 150 × 300 + 1,482 = 46,482.
    assert.deepEqual(books.byDimension("6350", "project"), { "P-AZURE": 24_722, "P-TEAMS": 22_500, "": 46_482 });
    const proj = ex.spendBy("project"), cust = ex.spendBy("customer");
    assert.equal(proj["P-AZURE"], 474_722);
    assert.equal(proj["P-TEAMS"], 477_060);
    assert.equal(cust["C-CONTOSO"], 946_482);
    assert.equal(cust["C-FABRIKAM"], 16_040);
    assert.equal(ex.forProject("P-AZURE").reduce((a, x) => a + x.amount, 0), 474_722);
    const sumDim = (kind, code) => ["6330", "6340", "6350"].reduce((a, acc) => a + (books.byDimension(acc, kind)[code] ?? 0), 0);
    assert.equal(sumDim("project", "P-AZURE"), 474_722);
    assert.equal(sumDim("project", "P-TEAMS"), 477_060);
    assert.equal(sumDim("customer", "C-CONTOSO"), 946_482);
    assert.equal(sumDim("customer", "C-FABRIKAM"), 16_040);
    assert.equal(sumDim("cost_centre", "CC-ENG") + sumDim("cost_centre", "CC-SAL"), 1_404_167 + 467_240 + 93_704);
    //    Recharges for LynkInv: C-CONTOSO 150 × 3 lines + Ben's mileage = 451 parts, 946,482; billed once.
    const rc = ex.recharges("C-CONTOSO");
    assert.equal(rc.length, 451);
    assert.equal(rc.reduce((a, x) => a + x.amount, 0), 946_482);
    assert.ok(ex.recharged(rc.map((x) => x.key), "INV-2001").ok);
    assert.equal(ex.recharged([rc[0].key], "INV-2002").why, "wf_why_twice", "a recharge is billed once");
    assert.equal(ex.recharges("C-FABRIKAM").reduce((a, x) => a + x.amount, 0), 11_040, "Dan's dinner was not marked to recharge");
    // 10. Repayment. Engineers' claims, Ben's, Cara's and Sam's through the payment partner; sales reps' and Dan's with February wages.
    //     Sam is owed 11,040 and owes back 2,000: the partner pays 9,040 and LynkAcc clears 1330.
    const payoutClaims = [...bulk.slice(0, 150), bc, cc, sc];
    assert.equal(ex.sendPayout(payoutClaims, books, ava).why, "wf_why_role");
    const po = ex.sendPayout(payoutClaims, books, "fin");
    assert.ok(po.ok);
    const file = rail.sent[0];
    //     each engineer 15 × 6,300 = 94,500; Ben 52,024; Cara 5,760; Sam 11,040 − 2,000 = 9,040.
    assert.equal(file.items.find((i) => i.person === eng[0]).amount, 94_500);
    assert.equal(file.items.find((i) => i.person === ben).amount, 52_024);
    assert.equal(file.items.find((i) => i.person === sam).amount, 9040);
    assert.equal(file.items.reduce((a, i) => a + i.amount, 0), 10 * 94_500 + 52_024 + 5760 + 9040);
    assert.equal(ex.claim(bc).state, "posted", "nothing counts as paid before the partner confirms");
    assert.ok(ex.payoutConfirmed(po.id, books, "2027-02-12").ok);
    assert.equal(ex.payoutConfirmed(po.id, books, "2027-02-12").why, "wf_why_state", "a repeated answer changes nothing");
    assert.equal(ex.claim(bc).state, "paid");
    assert.equal(books.balance("1330"), 0);
    assert.equal(ex.owedBack(sam), 0);
    //     2800 left: 1,963,824 − (945,000 + 52,024 + 5,760 + 11,040) = 950,000 = 150 × 6,300 + Dan's 5,000.
    assert.equal(books.balance("2800"), 950_000);
    //     With wages: LynkHR's February run carries the 151 claims untaxed and clears 2800.
    const pay = new LivePay(w);
    const wg = ex.forWages([...bulk.slice(150), dc], books, "fin");
    assert.ok(wg.ok);
    for (const i of wg.items)
        assert.ok(pay.addReimbursement({ person: i.person, period: "2027-02", amount: i.amount, ref: i.ref }, "johnny").ok);
    assert.equal(pay.addReimbursement({ person: dan, period: "2027-02", amount: 5000, ref: dc }, "johnny").why, "wf_why_twice");
    const run = pay.calculate("2027-02", "johnny");
    assert.ok(run.ok);
    const R = pay.run(run.id);
    assert.equal(R.total.reimbursed, 950_000);
    assert.equal(R.total.gross, 0, "repayments are never taxed pay");
    assert.equal(R.slips.find((s) => s.person === reps[0]).net, 15 * 6300);
    assert.ok(pay.approveRun(R.id, "owner").ok);
    const pj = pay.post(R.id, books, "johnny");
    assert.ok(pj.ok);
    assert.ok(books.approvePending(pj.id, "acc").ok);
    assert.equal(books.balance("2800"), 0, "everything owed to staff is cleared");
    assert.equal(books.balance("2400"), 950_000, "and is owed as net wages until the wages are paid");
    assert.ok(ex.wagesPaid([...bulk.slice(150), dc], R.id).ok);
    assert.equal(ex.claims.filter((c) => c.state === "paid").length, 304);
    // 11. The card issuer's statement: 4,560 + 2,000 = 6,560 paid from the bank clears 2440.
    assert.ok(books.cardSettled({ date: "2027-02-15", ref: "Card statement January", amount: 6560, by: "fin" }).ok);
    assert.equal(books.cardSettled({ date: "2027-02-15", ref: "Card statement January", amount: 6560, by: "fin" }).why, "acl_why_twice");
    assert.equal(books.balance("2440"), 0);
    // 12. A card line nobody explained is flagged after the late days (60): an issuer line of 1 January seen on 10 March.
    ex.cardIn([{ card: card.id, srcId: "ISS-3", day: "2027-01-01", merchant: "Parking", amount: 900 }], "issuer");
    clock.day = "2027-03-10";
    assert.deepEqual(ex.unexplained().map((c) => c.srcId), ["ISS-3"]);
});

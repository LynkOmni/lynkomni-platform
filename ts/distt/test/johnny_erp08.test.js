/** Johnny's task ERP-08 (catalog/requirements.v1.json): "Assets and leases", at Microsoft with invented sample suppliers, places and
 *  figures. A data centre built as a project (construction in progress from two supplier bills and the company's own engineers),
 *  settled into four components, depreciated, impairment-tested as a group, one component's method changed, the building revalued,
 *  counted, insured and maintained; and an office lease with a later change. The register, its schedules and the ledger must agree,
 *  and the lease liability must match the independent schedule worked out beside it (TST-001). Proves FA-001 to FA-004, LSE-001 and
 *  the construction-in-progress part of PRJ-003. Amounts in US cents. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveBooks } from "../src/acclive.js";
import { LiveFixed, fxPresentValue, fxSchedule } from "../src/fixlive.js";
test("ERP-08: a data centre from construction to the register, and an office lease with a later change", () => {
    const clock = { day: "2027-01-02" };
    const books = new LiveBooks([{ id: "u-acc", role: "manager" }, { id: "u-fin", role: "manager" }, { id: "owner", role: "owner" }]);
    books.now = () => `${clock.day} 10:00`;
    const fx = new LiveFixed(books, () => clock.day);
    fx.users = [{ id: "u-acc", role: "accountant" }, { id: "u-fin", role: "finance" }, { id: "u-am", role: "asset_manager" }, { id: "u-pm", role: "project_manager" }, { id: "owner", role: "owner" }];
    const ok = (r, m = "") => assert.ok(r.ok, `${m} ${r.why ?? ""}`);
    const approve = (id) => { assert.equal(books.approvePending(id, books.pending.find((p) => p.id === id).by).why, "acl_why_own"); ok(books.approvePending(id, "u-fin"), id); };
    // ---- 1. The office lease (LSE-001): Redmond office (sample) from Fabrikam Properties (sample), from 1 January 2027 for 36 months
    //         at 50,000.00 a month in arrears; Microsoft's incremental borrowing rate 6% (600 basis points). An extension of 24 months is
    //         not reasonably certain, so the term is 36 months.
    assert.equal(fx.addLease({ code: "L-RED", lessor: "Fabrikam Properties (sample)", asset: "Redmond office (sample)", start: "2027-01-15", months: 36, pay: 5_000_000, timing: "arrears", rateBp: 600 }, "u-acc").why, "fa_why_start");
    assert.equal(fx.addLease({ code: "L-RED", lessor: "Fabrikam Properties (sample)", asset: "Redmond office (sample)", start: "2027-01-01", months: 36, pay: 5_000_000, timing: "arrears", rateBp: 600 }, "u-fin").why, "fa_why_role");
    const lease = fx.addLease({ code: "L-RED", lessor: "Fabrikam Properties (sample)", asset: "Redmond office (sample)", location: "Redmond", start: "2027-01-01", months: 36, pay: 5_000_000, timing: "arrears", rateBp: 600,
        options: [{ kind: "extend", months: 24, certain: false }] }, "u-acc");
    ok(lease);
    assert.equal(fx.lease(lease.id).term, 36);
    //    The liability is the present value of 36 payments at 0.5% a month: 5,000,000 × (1 − 1.005^−36) / 0.005 = 5,000,000 × 32.87101624…
    //    = 164,355,081.2 → 164,355,081. The right-of-use asset is the same (payments in arrears, nothing paid before).
    assert.equal(fxPresentValue(5_000_000, 36, 600, 1), 164_355_081);
    assert.equal(fx.approveLease(lease.id, "u-acc").why, "fa_why_own");
    ok(fx.approveLease(lease.id, "u-fin"));
    const L = fx.lease(lease.id);
    approve(L.journal);
    assert.equal(books.balance("1540"), 164_355_081);
    assert.equal(books.balance("2610"), 164_355_081);
    //    A short-term storage lease (6 months from July at 2,000.00) is exempt: no asset, its payment is charged each month.
    assert.equal(fx.addLease({ code: "L-STORE", lessor: "Fabrikam Properties (sample)", asset: "Storage unit (sample)", start: "2027-07-01", months: 18, pay: 200_000, timing: "arrears", rateBp: 0, exempt: "short_term" }, "u-acc").why, "fa_why_short_term");
    const store = fx.addLease({ code: "L-STORE", lessor: "Fabrikam Properties (sample)", asset: "Storage unit (sample)", start: "2027-07-01", months: 6, pay: 200_000, timing: "arrears", rateBp: 0, exempt: "short_term" }, "u-acc");
    ok(store);
    ok(fx.approveLease(store.id, "owner"));
    //    The independent schedule (interest = opening × 600 / 120,000, rounded half away from zero):
    //    Jan 164,355,081 × 0.005 = 821,775.4 → 821,775, closing 164,355,081 + 821,775 − 5,000,000 = 160,176,856
    //    Feb 800,884.28 → 800,884 → 155,977,740; Mar 779,888.70 → 779,889 → 151,757,629; Apr 758,788.15 → 758,788 → 147,516,417;
    //    May 737,582.09 → 737,582 → 143,253,999; Jun 716,270.00 → 716,270 → 138,970,269. Interest Jan to Jun 4,615,188.
    //    The right-of-use asset loses 164,355,081 × months / 36: January 4,565,419; to June 27,392,514.
    const H1 = [[821_775, 160_176_856], [800_884, 155_977_740], [779_889, 151_757_629], [758_788, 147_516_417], [737_582, 143_253_999], [716_270, 138_970_269]];
    assert.deepEqual(L.rows.slice(0, 6).map((r) => [r.interest, r.closing]), H1);
    const runMonth = (m) => {
        clock.day = `${m === "2027-12" ? "2028-01" : `${m.slice(0, 5)}${String(Number(m.slice(5)) + 1).padStart(2, "0")}`}-02`;
        const r = fx.run(m, "u-acc");
        ok(r, m);
        const run = fx.runs.find((x) => x.month === m);
        if (run.journal)
            approve(run.journal);
    };
    clock.day = "2027-01-20";
    assert.equal(fx.run("2027-01", "u-acc").why, "fa_why_month_open", "a month is run once it is over");
    assert.equal(fx.run("2027-02", "u-acc").why, "fa_why_order");
    runMonth("2027-01");
    //    January's journal: interest 821,775 and the right-of-use charge 4,565,419; the liability falls by 5,000,000 − 821,775 = 4,178,225;
    //    the payment of 5,000,000 falls due to the lessor. Debits 9,565,419 = credits 9,565,419.
    assert.deepEqual(fx.runs[0].lines, [["6610", 821_775, 0], ["6510", 4_565_419, 0], ["2610", 4_178_225, 0], ["1545", 0, 4_565_419], ["2620", 0, 5_000_000]]);
    assert.equal(fx.run("2027-01", "u-acc").why, "fa_why_twice");
    for (const m of ["2027-02", "2027-03", "2027-04", "2027-05", "2027-06"])
        runMonth(m);
    assert.equal(L.liability, 138_970_269);
    assert.equal(books.balance("2610"), 138_970_269);
    assert.equal(-books.balance("1545"), 27_392_514);
    assert.equal(books.balance("6610"), 4_615_188);
    // ---- 2. The later change (1 July 2027): Microsoft becomes reasonably certain to take the extension, and the rent rises to 52,000.00.
    //         54 months are left (30 + 24), discounted at the revised rate of 7% (700 basis points):
    //         5,200,000 × (1 − (1 + 700/120,000)^−54) / (700/120,000) = 240,278,262. The liability rises by 240,278,262 − 138,970,269 =
    //         101,307,993, and the right-of-use asset by the same.
    assert.equal(fx.changeLease(L.id, { day: "2027-08-01", months: 53, pay: 5_200_000, rateBp: 700, reason: "Extension now reasonably certain" }, "u-acc").why, "fa_why_change_month");
    const ch = fx.changeLease(L.id, { day: "2027-07-01", months: 54, pay: 5_200_000, rateBp: 700, reason: "Extension now reasonably certain" }, "u-acc");
    ok(ch);
    clock.day = "2027-08-02";
    assert.equal(fx.run("2027-07", "u-acc").why, "fa_why_change_waiting", "a change waiting for approval holds its month");
    assert.equal(fx.approveChange(ch.id, "u-acc").why, "fa_why_own");
    const chg = fx.approveChange(ch.id, "u-fin");
    ok(chg);
    assert.equal(chg.value, 101_307_993);
    approve(fx.changes[0].journal);
    assert.equal(L.liability, 240_278_262);
    assert.equal(L.term, 60);
    //    The right-of-use asset carried 164,355,081 − 27,392,514 + 101,307,993 = 238,270,560, now spread over the 54 months left.
    //    July to December at 7%: interest 1,401,623; 1,379,466; 1,357,180; 1,334,763; 1,312,216; 1,289,537 (8,074,785), closing in December
    //    at 217,153,047; the right-of-use charge to December 238,270,560 × 6 / 54 = 26,474,506.7 → 26,474,507.
    const H2 = [[1_401_623, 236_479_885], [1_379_466, 232_659_351], [1_357_180, 228_816_531], [1_334_763, 224_951_294], [1_312_216, 221_063_510], [1_289_537, 217_153_047]];
    assert.deepEqual(L.rows.slice(6, 12).map((r) => [r.interest, r.closing]), H2);
    for (const m of ["2027-07", "2027-08", "2027-09", "2027-10", "2027-11", "2027-12"])
        runMonth(m);
    assert.equal(L.liability, 217_153_047);
    assert.equal(books.balance("2610"), 217_153_047);
    assert.equal(books.balance("1540"), 265_663_074); // 164,355,081 + 101,307,993
    assert.equal(-books.balance("1545"), 53_867_021); // 27,392,514 + 26,474,507
    assert.equal(books.balance("6610"), 4_615_188 + 8_074_785);
    assert.equal(books.balance("6130"), 1_200_000, "the storage unit: six months of 200,000 charged");
    assert.equal(books.balance("2620"), 6 * 5_000_000 + 6 * 5_200_000 + 6 * 200_000, "payments due to the lessors");
    //    The part due within twelve months: the next twelve payments less their interest, 48,743,432; the rest 168,409,615 is non-current.
    assert.deepEqual(fx.split(L), { current: 48_743_432, nonCurrent: 168_409_615 });
    // ---- 3. The data centre DC-1 built as project P-DC1 (PRJ-003, FA-002): two supplier bills coded to construction in progress and the
    //         engineers' own time.
    clock.day = "2027-03-31";
    const cip = fx.openCip({ code: "CIP-DC1", name: "Data centre DC-1 (sample)", project: "P-DC1", parent: "DC-1" }, "u-acc");
    ok(cip);
    const b1 = books.enterBill({ date: "2027-01-31", supplier: "Contoso Construction (sample)", number: "CC-1001", account: "1530", net: 150_000_000, taxBp: 0, by: "u-acc" });
    ok(b1);
    const b2 = books.enterBill({ date: "2027-02-28", supplier: "Contoso Construction (sample)", number: "CC-1002", account: "1530", net: 60_000_000, taxBp: 0, by: "u-acc" });
    ok(b2);
    assert.equal(fx.takeBill(cip.id, b1.id, "u-acc").why, "fa_why_bill", "only an approved bill counts");
    ok(books.approveBill(b1.id, "owner"));
    ok(books.approveBill(b2.id, "owner"));
    ok(fx.takeBill(cip.id, b1.id, "u-acc"));
    ok(fx.takeBill(cip.id, b2.id, "u-acc"));
    assert.equal(fx.takeBill(cip.id, b1.id, "u-acc").why, "fa_why_twice");
    const own = fx.ownWork(cip.id, { date: "2027-03-31", amount: 12_000_000, note: "Engineers' time on DC-1 (sample)" }, "u-acc");
    ok(own);
    const C = fx.cip(cip.id);
    assert.equal(fx.cipTotals(C).costs, 210_000_000, "own work counts once it is approved");
    approve(books.pending.find((p) => p.env?.key === C.costs[2].key || p.ref.startsWith("CIP-DC1")).id);
    assert.equal(fx.cipTotals(C).costs, 222_000_000);
    assert.equal(books.balance("1530"), 222_000_000);
    assert.equal(books.balance("4600"), 12_000_000);
    assert.deepEqual(fx.projectCopies("P-DC1").map((x) => [x.code, x.costs, x.state]), [["CIP-DC1", 222_000_000, "open"]]);
    //    Settled on 31 March, ready for use on 1 April: four components of DC-1 whose costs add up to the 2,220,000.00 held.
    const part = (code, name, cost, years) => ({ code, name, category: "Data centre", location: "Data centre DC-1", useFrom: "2027-04-01", cost, residual: 0, years, method: "straight_line", rateBp: 0, custodian: "Ava (sample)", costCentre: "CC-INFRA" });
    const parts = [part("DC1-BLD", "Building shell", 126_000_000, 30), part("DC1-COOL", "Cooling", 33_000_000, 15), part("DC1-PWR", "Power and backup", 48_000_000, 10), part("DC1-RACK", "Racks", 15_000_000, 5)];
    assert.equal(fx.settle(cip.id, [...parts, part("DC1-X", "Extra", 8_000_000, 5)], "2027-03-31", "u-acc").why, "fa_why_more_than_cip");
    const st = fx.settle(cip.id, parts, "2027-03-31", "u-acc");
    ok(st);
    approve(C.settlements[0].pending);
    assert.equal(fx.cipState(C), "settled");
    assert.equal(books.balance("1530"), 0);
    assert.equal(books.balance("1500"), 222_000_000);
    const g = fx.group("DC-1");
    assert.equal(g.parts.length, 4);
    assert.equal(g.cost, 222_000_000);
    //    A spare UPS bought on its own on 1 June at 20,000.00 (5 years), kept at the same place and not part of DC-1.
    clock.day = "2027-06-01";
    ok(books.buyAsset({ date: "2027-06-01", code: "UPS-07", name: "Spare UPS", category: "Data centre", location: "Data centre DC-1", cost: 2_000_000, residual: 0, years: 5, method: "straight_line", rateBp: 0, way: "bank", by: "u-acc" }));
    // ---- 4. Depreciation to 31 December 2027 (FA-003): straight line by month from April (the convention counts April in full):
    //         building 126,000,000 × 9 / 360 = 3,150,000; cooling 33,000,000 × 9 / 180 = 1,650,000; power 48,000,000 × 9 / 120 = 3,600,000;
    //         racks 15,000,000 × 9 / 60 = 2,250,000; the UPS from June, 2,000,000 × 7 / 60 = 233,333.3 → 233,333. Total 10,883,333.
    clock.day = "2028-01-05";
    const due = Object.fromEntries(books.depreciationDue("2027-12-31").map((x) => [x.asset.code, x.amount]));
    assert.deepEqual(due, { "DC1-BLD": 3_150_000, "DC1-COOL": 1_650_000, "DC1-PWR": 3_600_000, "DC1-RACK": 2_250_000, "UPS-07": 233_333 });
    ok(books.prepareAdjustment("depreciation", { date: "2027-12-31", amount: 0, by: "u-acc" }));
    approve(books.pending[books.pending.length - 1].id);
    //    The schedule ahead of the cooling: 33,000,000 × n / 180 each month; January 2028 is 183,333 and the months end exactly at nothing.
    const ahead = fx.scheduleAhead(books.assets.find((a) => a.code === "DC1-COOL").id, "2027-12-31");
    assert.equal(ahead.length, 171);
    assert.equal(ahead[0].amount, 183_333);
    assert.equal(ahead.reduce((s, x) => s + x.amount, 0), 31_350_000);
    assert.equal(ahead[ahead.length - 1].left, 0);
    // ---- 5. Impairment test of DC-1 as a whole on 31 December 2027 (FA-002): carrying 222,000,000 − 10,650,000 = 211,350,000; the
    //         recoverable amount (value in use) is 200,000,000, so the loss is 11,350,000, shared by carrying amount:
    //         building 11,350,000 × 122,850,000 / 211,350,000 = 6,597,338.5 → 6,597,339; cooling × 31,350,000 / … = 1,683,570.1 → 1,683,570;
    //         power × 44,400,000 / … = 2,384,386.1 → 2,384,386; racks take the rest, 684,705.
    const imp = fx.impairGroup("DC-1", { date: "2027-12-31", recoverable: 200_000_000, basis: "value_in_use", note: "Lower forecast use of DC-1 (sample)" }, "u-acc");
    ok(imp);
    assert.equal(imp.loss, 11_350_000);
    assert.deepEqual(books.pending.filter((p) => p.kind === "impairment").map((p) => p.lines[0][1]), [6_597_339, 1_683_570, 2_384_386, 684_705]);
    for (const id of imp.pending)
        approve(id);
    assert.equal(fx.group("DC-1").carrying, 200_000_000);
    assert.equal(-books.balance("1520"), 11_350_000);
    // ---- 6. The racks' method changes to reducing balance at 40% a year from January 2028 (a change of estimate, approved).
    const rack = books.assets.find((a) => a.code === "DC1-RACK");
    assert.equal(books.prepareReview(rack.id, { date: "2027-12-31", years: 5, residual: 0, reason: "Racks wear faster early on", by: "u-acc", method: "straight_line", rateBp: 0 }).why, "acl_why_no_change");
    ok(books.prepareReview(rack.id, { date: "2027-12-31", years: 5, residual: 0, reason: "Racks wear faster early on", by: "u-acc", method: "reducing_balance", rateBp: 4000 }));
    approve(books.pending[books.pending.length - 1].id);
    assert.equal(rack.method, "reducing_balance");
    // ---- 7. Depreciation for January to March 2028 on the lower carrying amounts over the months left:
    //         building 116,252,661 × 3 / 351 = 993,612.48 → 993,612;
    //         cooling 29,666,430 × 3 / 171 = 520,463.7 → 520,464; power 42,015,614 × 3 / 111 = 1,135,557.1 → 1,135,557;
    //         racks at 40% a year on 12,065,295: 402,176.5 → 402,177 a month, three months 1,206,531; the UPS 333,333 − 233,333 = 100,000.
    clock.day = "2028-04-05";
    const dueQ1 = Object.fromEntries(books.depreciationDue("2028-03-31").map((x) => [x.asset.code, x.amount]));
    assert.deepEqual(dueQ1, { "DC1-BLD": 993_612, "DC1-COOL": 520_464, "DC1-PWR": 1_135_557, "DC1-RACK": 1_206_531, "UPS-07": 100_000 });
    ok(books.prepareAdjustment("depreciation", { date: "2028-03-31", amount: 0, by: "u-acc" }));
    approve(books.pending[books.pending.length - 1].id);
    // ---- 8. The building is revalued on 31 March 2028 to 1,300,000.00 by an outside valuer: carrying 116,252,661 − 993,612 = 115,259,049,
    //         so 14,740,951 goes to the revaluation surplus; its loss of value (4,143,612) and impairment (6,597,339) are set against cost.
    const bld = books.assets.find((a) => a.code === "DC1-BLD");
    ok(books.prepareAssetRevaluation(bld.id, { date: "2028-03-31", fair: 130_000_000, basis: "valuer_report", note: "Valuer's report (sample)", by: "u-acc" }));
    const rv = books.pending[books.pending.length - 1];
    assert.deepEqual(rv.lines, [["1510", 4_143_612, 0], ["1520", 6_597_339, 0], ["1500", 4_000_000, 0], ["3500", 0, 14_740_951]]);
    approve(rv.id);
    assert.equal(books.balance("3500"), 14_740_951);
    assert.equal(books.carrying(bld), 130_000_000);
    assert.equal(bld.cost, 130_000_000);
    // ---- 9. Transfers, insurance and maintenance (FA-001, FA-004).
    ok(fx.move(rack.id, { date: "2028-03-01", custodian: "Ben (sample)", costCentre: "CC-NET" }, "u-am"));
    assert.deepEqual(fx.moves.map((m) => [m.field, m.from, m.to]), [["custodian", "Ava (sample)", "Ben (sample)"], ["cost_centre", "CC-INFRA", "CC-NET"]]);
    assert.equal(fx.move(rack.id, { date: "2028-03-01", custodian: "Ben (sample)" }, "u-am").why, "fa_why_no_change");
    ok(fx.addPolicy({ insurer: "Northwind Insurance (sample)", number: "POL-778", from: "2027-04-01", to: "2028-03-31", sum: 210_000_000, assets: ["DC1-BLD", "DC1-COOL", "DC1-PWR", "DC1-RACK"] }, "u-am"));
    //    On 31 March 2028 the four components carry 130,000,000 + 29,145,966 + 40,880,057 + 10,858,764 = 210,884,787, above the sum
    //    insured: under-insured. The UPS has no policy. On 1 April the policy has ended.
    const ins = fx.insurance("2028-03-31");
    assert.equal(ins.under[0].carrying, 210_884_787);
    assert.deepEqual(ins.uninsured.map((a) => a.code), ["UPS-07"]);
    assert.equal(fx.insurance("2028-04-01").expired.length, 1);
    ok(fx.linkMaintenance("DC1-COOL", { date: "2028-01-10", kind: "service", ref: "WO-0042", cost: 85_000, next: "2028-04-10", note: "Chiller service (sample)" }, "u-am"));
    assert.deepEqual(fx.maintenanceDue("2028-04-10").map((m) => m.ref), ["WO-0042"]);
    assert.equal(books.carrying(books.assets.find((a) => a.code === "DC1-COOL")), 29_145_966, "maintenance never adds to cost");
    // ---- 10. Physical count of DC-1 on 31 March 2028 (FA-004): building and cooling found, power damaged, racks found in the annex,
    //          the UPS missing. Approved by someone other than the counter; the UPS is then written off.
    const cnt = fx.startCount("Data centre DC-1", "2028-03-31", "u-am");
    ok(cnt);
    ok(fx.countLine(cnt.id, "DC1-BLD", { result: "found", evidence: "FILE-101", note: "" }, "u-am"));
    ok(fx.countLine(cnt.id, "DC1-COOL", { result: "found", evidence: "FILE-102", note: "" }, "u-am"));
    assert.equal(fx.countLine(cnt.id, "DC1-PWR", { result: "damaged", evidence: "", note: "Burnt switchgear" }, "u-am").why, "fa_why_evidence");
    ok(fx.countLine(cnt.id, "DC1-PWR", { result: "damaged", evidence: "FILE-103", note: "Burnt switchgear" }, "u-am"));
    ok(fx.countLine(cnt.id, "DC1-RACK", { result: "moved", evidence: "FILE-104", note: "", found: "DC-1 annex" }, "u-am"));
    assert.equal(fx.finishCount(cnt.id, "u-am").why, "fa_why_unfinished");
    ok(fx.countLine(cnt.id, "UPS-07", { result: "missing", evidence: "", note: "Not on its shelf" }, "u-am"));
    ok(fx.finishCount(cnt.id, "u-am"));
    assert.equal(fx.approveCount(cnt.id, "u-am").why, "fa_why_own");
    ok(fx.approveCount(cnt.id, "u-fin"));
    assert.equal(books.assets.find((a) => a.code === "DC1-PWR").condition, "broken_down");
    assert.equal(rack.location, "DC-1 annex");
    const ups = books.assets.find((a) => a.code === "UPS-07");
    assert.deepEqual(fx.missing().map((m) => m.asset.code), ["UPS-07"]);
    assert.ok(!ups.disposed, "a count never removes an asset by itself");
    ok(books.prepareDisposal(ups.id, { date: "2028-03-31", proceeds: 0, way: "bank", by: "u-acc" }));
    approve(books.pending[books.pending.length - 1].id);
    assert.equal(books.balance("6900"), 2_000_000 - 333_333, "written off at its carrying amount");
    assert.deepEqual(fx.missing(), []);
    // ---- 11. The register, its schedules and the ledger agree (FA-004), and the roll-forward carries the year's movements.
    for (const c of fx.ledgerCheck("2028-03-31"))
        assert.equal(c.register, c.ledger, c.key);
    const mv = books.assetMovements("2028-01-01", "2028-03-31");
    assert.equal(mv.agrees, true);
    assert.equal(mv.totals["cost_rev"], 4_000_000);
    assert.equal(mv.totals["dep_rev"], -4_143_612);
    assert.equal(mv.totals["imp_rev"], -6_597_339);
    assert.equal(mv.totals["cost_close"], 226_000_000); // 222,000,000 + the revaluation 4,000,000 (the UPS left)
    // the same schedule checked by itself
    assert.equal(fxSchedule({ opening: 1_036_763, pay: 100_000, months: 12, rateBp: 1200, timing: "advance", fromIdx: 1, fromMonth: "2027-01", payFirst: false }).at(-1).closing, 0);
});

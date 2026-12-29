/** Johnny's task ERP-09 (catalog/requirements.v1.json): "Controlling and budgets", at Microsoft with invented sample centres and
 *  figures. Cost, profit and responsibility centres in a hierarchy; floor space and LynkHR's head count as key figures; shared
 *  facilities and IT costs assessed step by step (IT by head count); sales costs assessed to customers by their revenue and R&D
 *  distributed to product lines; an internal order settled to two centres; budgets with versions, availability control holding a
 *  purchase until an exception is allowed, a supplement, commitments from LynkStock; and profit by product line, region, customer and
 *  profit centre. Passes when every allocation adds up exactly, a run is reproducible and undone only by its reversal, and every
 *  management view agrees to the ledger's profit. Every expected figure is worked out by hand beside it (TST-001). Proves CO-001,
 *  CO-002, CO-003 and CO-005. Amounts in US cents. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveBooks } from "../src/acclive.js";
import { LiveControlling, coShare, coTakeHeadcount, coCommitmentsFrom, coProcureGate } from "../src/colive.js";
import { LiveWorkforce } from "../src/workforcelive.js";
import { LiveStock } from "../src/stocklive.js";
import { LiveSuppliers } from "../src/suplive.js";
import { LiveProcure } from "../src/p2plive.js";
const PEOPLE = [{ id: "johnny", role: "manager" }, { id: "fin", role: "manager" }, { id: "owner", role: "owner" }, { id: "mgr", role: "manager" }, { id: "ana", role: "staff" }];
function setup() {
    const clock = { day: "2027-01-31" };
    const books = new LiveBooks(PEOPLE);
    books.now = () => `${clock.day} 10:00`;
    const co = new LiveControlling(books, () => clock.day);
    co.users = [{ id: "johnny", role: "accountant" }, { id: "fin", role: "finance" }, { id: "owner", role: "owner" }, { id: "mgr", role: "manager" }, { id: "ana", role: "staff" }];
    /** A journal typed by Johnny and approved by finance. */
    const post = (date, lines, dims, ref) => {
        const s = books.sendKeyed({ date, lines, dims, ref, by: "johnny" });
        assert.ok(s.ok, s.why ?? "");
        const a = books.approvePending(s.id, "fin");
        assert.ok(a.ok, a.why ?? "");
        return a.id;
    };
    return { clock, books, co, post };
}
test("ERP-09: controlling and budgets — allocations add up exactly and management figures agree to the ledger", () => {
    const { clock, books, co, post } = setup();
    // 1. Centres (CO-001). A responsibility centre groups the others; two profit centres are the regions; five cost centres, the two
    //    sales centres belonging to their region's profit centre. Only setup roles add centres; codes are unique.
    assert.equal(co.addCentre({ code: "MS", name: "Microsoft (sample)", kind: "responsibility", owner: "owner", from: "2027-01-01" }, "ana").why, "co_why_role");
    assert.ok(co.addCentre({ code: "MS", name: "Microsoft (sample)", kind: "responsibility", owner: "owner", from: "2027-01-01" }, "johnny").ok);
    for (const [code, name] of [["PC-EMEA", "Europe, Middle East and Africa"], ["PC-AMER", "Americas"]])
        assert.ok(co.addCentre({ code, name, kind: "profit", parent: "MS", owner: "owner", from: "2027-01-01" }, "johnny").ok);
    assert.ok(co.addCentre({ code: "OPS", name: "Operations", kind: "responsibility", parent: "MS", owner: "mgr", from: "2027-01-01" }, "johnny").ok);
    for (const [code, name, parent, profit] of [["CC-FAC", "Facilities", "OPS", null], ["CC-IT", "IT", "OPS", null], ["CC-RD", "Research and development", "MS", null],
        ["CC-SALES-EMEA", "Sales EMEA", "PC-EMEA", "PC-EMEA"], ["CC-SALES-AMER", "Sales Americas", "PC-AMER", "PC-AMER"]])
        assert.ok(co.addCentre({ code, name, kind: "cost", parent, owner: "mgr", profit, from: "2027-01-01" }, "johnny").ok, code);
    assert.equal(co.addCentre({ code: "cc-it", name: "Again", kind: "cost", owner: "mgr", from: "2027-01-01" }, "johnny").why, "co_why_code_taken");
    assert.equal(co.addCentre({ code: "CC-X", name: "Wrong profit", kind: "cost", owner: "mgr", profit: "CC-IT", from: "2027-01-01" }, "johnny").why, "co_why_profit");
    assert.deepEqual(co.path("CC-IT"), ["MS", "OPS", "CC-IT"]);
    assert.deepEqual(co.tree("OPS"), ["OPS", "CC-FAC", "CC-IT"]);
    // 2. January's postings (invented sample figures). Costs carry their cost centre; revenue and cost of sales carry customer,
    //    product, channel, region and profit centre.
    for (const [k, vals] of [["customer", ["NORTHWIND", "CONTOSO", "FABRIKAM"]], ["product", ["AZURE", "M365"]], ["channel", ["DIRECT", "PARTNER"]], ["region", ["EMEA", "AMER"]]])
        for (const v of vals)
            assert.ok(books.gl.addDimValue(k, v, `${v} (sample)`, "johnny").ok);
    const cc = (c) => ({ cost_centre: c });
    post("2027-01-31", [["6300", 12_000_000, 0], ["6100", 3_000_000, 0], ["1020", 0, 15_000_000]], [cc("CC-IT"), cc("CC-IT"), {}], "IT January");
    post("2027-01-31", [["6000", 8_000_000, 0], ["1020", 0, 8_000_000]], [cc("CC-FAC"), {}], "Facilities January");
    post("2027-01-31", [["6300", 20_000_000, 0], ["6300", 30_000_000, 0], ["6300", 25_000_000, 0], ["1020", 0, 75_000_000]], [cc("CC-SALES-EMEA"), cc("CC-SALES-AMER"), cc("CC-RD"), {}], "Wages January");
    const sale = (cust, prod, ch, reg, pc, rev, cos) => {
        const d = { customer: cust, product: prod, channel: ch, region: reg, profit_centre: pc };
        post("2027-01-31", [["1020", rev, 0], ["4000", 0, rev], ["5000", cos, 0], ["1200", 0, cos]], [{}, d, d, {}], `${cust} January`);
    };
    sale("NORTHWIND", "AZURE", "DIRECT", "EMEA", "PC-EMEA", 100_000_000, 40_000_000);
    sale("CONTOSO", "M365", "PARTNER", "AMER", "PC-AMER", 150_000_000, 45_000_000);
    sale("FABRIKAM", "AZURE", "PARTNER", "AMER", "PC-AMER", 60_000_000, 30_000_000);
    //    The ledger's January profit: revenue 310,000,000 − cost of sales 115,000,000 − costs 15,000,000 − 8,000,000 − 75,000,000 = 97,000,000.
    assert.equal(co.actual("OPS", null, "2027-01-01", "2027-01-31"), 23_000_000, "a responsibility centre adds up the centres below it");
    // 3. Key figures (CO-001): floor space typed (fixed, carries forward); head count read from LynkHR on the day (fixed).
    assert.ok(co.addFigure({ id: "floor", name: "Floor space", unit: "square_metres", kind: "fixed" }, "johnny").ok);
    assert.ok(co.addFigure({ id: "heads", name: "Head count", unit: "people", kind: "fixed" }, "johnny").ok);
    for (const [c, m2] of [["CC-IT", 200], ["CC-SALES-EMEA", 300], ["CC-SALES-AMER", 400], ["CC-RD", 100]])
        assert.ok(co.setFigure("floor", c, "2027-01", m2 * 1000, "johnny").ok);
    const wf = new LiveWorkforce(() => clock.day);
    wf.users = [{ id: "owner", role: "owner" }];
    assert.ok(wf.addUnit({ id: "MSW", name: "Microsoft (sample)", kind: "company", parent: null }, "owner").ok);
    let n = 0;
    for (const [u, centre, people] of [["T-IT", "CC-IT", 4], ["T-EMEA", "CC-SALES-EMEA", 3], ["T-AMER", "CC-SALES-AMER", 5], ["T-RD", "CC-RD", 2]]) {
        assert.ok(wf.addUnit({ id: u, name: u, kind: "team", parent: "MSW", costCentre: centre }, "owner").ok);
        for (let i = 0; i < people; i++) {
            n++;
            assert.ok(wf.addPosition({ id: `P${n}`, title: "Engineer", unit: u, reportsTo: null, budget: 0, currency: "USD" }, "owner").ok);
            assert.ok(wf.hire({ ref: `E${n}`, name: `Person ${n} (sample)`, kind: "permanent", day: "2027-01-01", position: `P${n}`, country: "US", reason: "Joined at the start of the year" }, "owner").ok);
        }
    }
    assert.equal(coTakeHeadcount(co, wf, "heads", "2027-01", "johnny"), 4, "four centres got their head count from LynkHR");
    assert.equal(co.figureOf("heads", "CC-SALES-AMER", "2027-01"), 5_000);
    assert.equal(co.figureOf("floor", "CC-IT", "2027-03"), 200_000, "a fixed figure carries forward");
    // 4. Cycle 1, assessment in two segments (CO-002): facilities by floor space, then IT (with what it received) by head count.
    //    Nothing may go back to a centre that already sent.
    const bad = co.addCycle({ text: "Circle", kind: "assessment", segments: [
            { name: "FAC", sender: "CC-FAC", accounts: ["6000"], basis: "key_figure", figure: "floor", dim: "cost_centre", receivers: ["CC-IT", "CC-SALES-EMEA"] },
            { name: "IT", sender: "CC-IT", accounts: ["6300"], basis: "key_figure", figure: "heads", dim: "cost_centre", receivers: ["CC-FAC"] }
        ] }, "johnny");
    assert.equal(bad.why, "co_why_circle");
    const c1 = co.addCycle({ text: "Shared services", kind: "assessment", segments: [
            { name: "Facilities", sender: "CC-FAC", accounts: ["6000"], basis: "key_figure", figure: "floor", dim: "cost_centre", receivers: ["CC-IT", "CC-SALES-EMEA", "CC-SALES-AMER", "CC-RD"] },
            { name: "IT", sender: "CC-IT", accounts: ["6300", "6100", "6950"], basis: "key_figure", figure: "heads", dim: "cost_centre", receivers: ["CC-SALES-EMEA", "CC-SALES-AMER", "CC-RD"] }
        ] }, "johnny");
    assert.ok(c1.ok, c1.why);
    assert.equal(co.run(c1.id, "2027-01", "x", "johnny").why, "co_why_not_approved");
    assert.equal(co.approveCycle(c1.id, "johnny").why, "acl_why_own");
    assert.equal(co.approveCycle(c1.id, "ana").why, "co_why_role");
    assert.ok(co.approveCycle(c1.id, "fin").ok);
    //    Facilities 8,000,000 by floor 200 : 300 : 400 : 100 (of 1,000): IT 1,600,000; EMEA 2,400,000; Americas 3,200,000; R&D the
    //    rest, 800,000. IT then holds 15,000,000 + 1,600,000 = 16,600,000, shared by head count 3 : 5 : 2 (of 10): EMEA 4,980,000;
    //    Americas 8,300,000; R&D the rest, 16,600,000 − 13,280,000 = 3,320,000.
    assert.equal(co.run(c1.id, "2027-01", "x", "johnny").why, "co_why_simulate", "a month runs only on a simulation");
    const s1 = co.simulate(c1.id, "2027-01", "johnny");
    assert.deepEqual(s1.moves.map((m) => [m.receiver, m.amount]), [["CC-IT", 1_600_000], ["CC-SALES-EMEA", 2_400_000], ["CC-SALES-AMER", 3_200_000], ["CC-RD", 800_000],
        ["CC-SALES-EMEA", 4_980_000], ["CC-SALES-AMER", 8_300_000], ["CC-RD", 3_320_000]]);
    assert.equal(s1.total, 24_600_000, "8,000,000 + 16,600,000");
    assert.equal(books.entries.length, 6, "a simulation writes nothing");
    const again = co.simulate(c1.id, "2027-01", "johnny");
    assert.equal(again.fingerprint, s1.fingerprint, "the same figures give the same result");
    //    A figure changed after the simulation: the run is refused until it is simulated again.
    assert.ok(co.setFigure("floor", "CC-RD", "2027-01", 101_000, "johnny").ok);
    assert.equal(co.run(c1.id, "2027-01", s1.fingerprint, "johnny").why, "co_why_changed");
    assert.ok(co.setFigure("floor", "CC-RD", "2027-01", 100_000, "johnny").ok);
    const s1b = co.simulate(c1.id, "2027-01", "johnny");
    assert.equal(s1b.fingerprint, s1.fingerprint);
    const r1 = co.run(c1.id, "2027-01", s1.fingerprint, "johnny");
    assert.ok(r1.ok, r1.why);
    assert.equal(co.run(c1.id, "2027-01", s1.fingerprint, "johnny").why, "co_why_ran", "one run a month");
    const run1 = co.runs.find((r) => r.id === r1.id);
    assert.equal(co.reverse(run1.id, "wrong", "johnny").why, "co_why_not_posted", "nothing to reverse before it is posted");
    assert.equal(books.approvePending(run1.pending, "johnny").why, "acl_why_own");
    assert.ok(books.approvePending(run1.pending, "fin").ok);
    assert.equal(co.runState(run1), "posted");
    //    Every centre: FAC 8,000,000 − 8,000,000 = 0; IT 15,000,000 + 1,600,000 − 16,600,000 = 0; EMEA 20,000,000 + 7,380,000 =
    //    27,380,000; Americas 30,000,000 + 11,500,000 = 41,500,000; R&D 25,000,000 + 4,120,000 = 29,120,000.
    const jan = (c) => co.actual(c, null, "2027-01-01", "2027-01-31");
    assert.deepEqual(["CC-FAC", "CC-IT", "CC-SALES-EMEA", "CC-SALES-AMER", "CC-RD"].map(jan), [0, 0, 27_380_000, 41_500_000, 29_120_000]);
    //    Reversal undoes the run as a whole (approved by a second person); running again gives the same fingerprint.
    assert.equal(co.reverse(run1.id, "", "johnny").why, "so_why_reason");
    const rv = co.reverse(run1.id, "Floor plan checked again", "johnny");
    assert.ok(rv.ok, rv.why);
    assert.ok(books.approvePending(rv.id, "fin").ok);
    assert.equal(co.runState(run1), "reversed");
    assert.deepEqual(["CC-FAC", "CC-IT", "CC-RD"].map(jan), [8_000_000, 15_000_000, 25_000_000], "back to the postings alone");
    const s1c = co.simulate(c1.id, "2027-01", "johnny");
    assert.equal(s1c.fingerprint, s1.fingerprint, "reproducible after a reversal");
    const r1b = co.run(c1.id, "2027-01", s1c.fingerprint, "johnny");
    assert.ok(r1b.ok, r1b.why);
    assert.ok(books.approvePending(co.runs.find((r) => r.id === r1b.id).pending, "fin").ok);
    assert.deepEqual(["CC-FAC", "CC-IT", "CC-SALES-EMEA", "CC-SALES-AMER", "CC-RD"].map(jan), [0, 0, 27_380_000, 41_500_000, 29_120_000]);
    // 5. Cycle 2: sales costs assessed to customers by their January revenue (the cost to serve), R&D distributed to product lines
    //    60 : 40 keeping its accounts.
    const c2 = co.addCycle({ text: "Cost to serve", kind: "assessment", segments: [
            { name: "EMEA", sender: "CC-SALES-EMEA", accounts: ["6300", "6950"], basis: "posted", posted: ["4000"], dim: "customer", receivers: ["NORTHWIND"] },
            { name: "Americas", sender: "CC-SALES-AMER", accounts: ["6300", "6950"], basis: "posted", posted: ["4000"], dim: "customer", receivers: ["CONTOSO", "FABRIKAM"] }
        ] }, "johnny");
    assert.ok(c2.ok, c2.why);
    assert.ok(co.approveCycle(c2.id, "owner").ok);
    const c3 = co.addCycle({ text: "R&D to product lines", kind: "distribution", segments: [
            { name: "R&D", sender: "CC-RD", accounts: ["6300", "6950"], basis: "shares", shares: [6000, 4000], dim: "product", receivers: ["AZURE", "M365"] }
        ] }, "fin");
    assert.ok(c3.ok, c3.why);
    assert.equal(co.approveCycle(c3.id, "fin").why, "acl_why_own", "never the preparer");
    assert.ok(co.approveCycle(c3.id, "owner").ok);
    //    Americas 41,500,000 by revenue 150,000,000 : 60,000,000: Contoso 41,500,000 × 150 / 210 = 29,642,857.14 → 29,642,857;
    //    Fabrikam the rest, 11,857,143. EMEA 27,380,000 all to Northwind.
    const s2 = co.simulate(c2.id, "2027-01", "johnny");
    assert.deepEqual(s2.moves.map((m) => [m.receiver, m.amount]), [["NORTHWIND", 27_380_000], ["CONTOSO", 29_642_857], ["FABRIKAM", 11_857_143]]);
    //    R&D keeps its two accounts: 6300 25,000,000 → 15,000,000 and 10,000,000; 6950 4,120,000 → 2,472,000 and 1,648,000.
    const s3 = co.simulate(c3.id, "2027-01", "johnny");
    assert.deepEqual(s3.moves.map((m) => [m.account, m.receiver, m.amount]), [["6300", "AZURE", 15_000_000], ["6300", "M365", 10_000_000], ["6950", "AZURE", 2_472_000], ["6950", "M365", 1_648_000]]);
    for (const [c, s] of [[c2, s2], [c3, s3]]) {
        const r = co.run(c.id, "2027-01", s.fingerprint, "johnny");
        assert.ok(r.ok, r.why);
        assert.ok(books.approvePending(co.runs.find((x) => x.id === r.id).pending, "fin").ok);
    }
    assert.deepEqual(coShare(100, [1, 1, 1]), [33, 33, 34], "parts always add up to the whole");
    // 6. Profitability (CO-003). Every view adds up to the ledger's 97,000,000, with what is not assigned shown.
    //    By profit centre (a cost centre's line counts for its profit centre; customers inherit the sender's profit centre):
    //    EMEA revenue 100,000,000, cost of sales 40,000,000, margin 1 60,000,000, direct 20,000,000, allocated 7,380,000, margin 3 32,620,000.
    //    Americas 210,000,000, 75,000,000, 135,000,000, 30,000,000, allocated 11,500,000, margin 3 93,500,000.
    //    Unassigned: direct 15,000,000 + 8,000,000 + 25,000,000 = 48,000,000; allocated −8,000,000 + 1,600,000 − 16,600,000 + 800,000 +
    //    3,320,000 (cycle 1) − 29,120,000 + 29,120,000 (R&D to products, without a profit centre) = −18,880,000; margin 3 −29,120,000.
    const pc = co.profit("profit_centre", "2027-01-01", "2027-01-31");
    const row = (p, v) => { const r = v ? p.rows.find((x) => x.value === v) : p.unassigned; return [r.revenue, r.cost_of_sales, r.margin_1, r.direct_costs, r.allocated, r.margin_3]; };
    assert.deepEqual(row(pc, "PC-EMEA"), [100_000_000, 40_000_000, 60_000_000, 20_000_000, 7_380_000, 32_620_000]);
    assert.deepEqual(row(pc, "PC-AMER"), [210_000_000, 75_000_000, 135_000_000, 30_000_000, 11_500_000, 93_500_000]);
    assert.deepEqual(row(pc, ""), [0, 0, 0, 48_000_000, -18_880_000, -29_120_000]);
    assert.equal(pc.ledger, 97_000_000);
    assert.equal(pc.total.margin_3, 97_000_000);
    assert.equal(pc.difference, 0);
    //    By product line: Azure revenue 160,000,000, cost of sales 70,000,000, R&D 17,472,000 → 72,528,000; M365 150,000,000,
    //    45,000,000, 11,648,000 → 93,352,000; unassigned −98,000,000 + 29,120,000 = −68,880,000.
    const pr = co.profit("product", "2027-01-01", "2027-01-31");
    assert.deepEqual(row(pr, "AZURE"), [160_000_000, 70_000_000, 90_000_000, 0, 17_472_000, 72_528_000]);
    assert.deepEqual(row(pr, "M365"), [150_000_000, 45_000_000, 105_000_000, 0, 11_648_000, 93_352_000]);
    assert.equal(pr.unassigned.margin_3, -68_880_000);
    assert.equal(pr.difference, 0);
    //    By customer: Northwind 60,000,000 − 27,380,000 = 32,620,000; Contoso 105,000,000 − 29,642,857 = 75,357,143; Fabrikam
    //    30,000,000 − 11,857,143 = 18,142,857; unassigned −29,120,000.
    const cu = co.profit("customer", "2027-01-01", "2027-01-31");
    assert.deepEqual(["NORTHWIND", "CONTOSO", "FABRIKAM"].map((v) => cu.rows.find((r) => r.value === v).margin_3), [32_620_000, 75_357_143, 18_142_857]);
    assert.equal(cu.unassigned.margin_3, -29_120_000);
    assert.equal(cu.difference, 0);
    assert.deepEqual(co.costToServe("customer", "CONTOSO", "2027-01-01", "2027-01-31"), { "6950": 29_642_857 });
    //    By region and channel only revenue and cost of sales carry the dimension; the rest is shown as unassigned and still agrees.
    for (const by of ["region", "channel", "segment", "cost_centre"])
        assert.equal(co.profit(by, "2027-01-01", "2027-01-31").difference, 0, by);
    // 7. Budgets (CO-005): a plan and a forecast for 2027, approved by someone who typed none of it.
    assert.ok(co.setBudget({ version: "plan", centre: "CC-IT", group: "services", month: "2027-01", amount: 3_500_000 }, "johnny").ok);
    assert.ok(co.setBudget({ version: "plan", centre: "CC-IT", group: "staff", month: "2027-01", amount: 12_500_000 }, "johnny").ok);
    assert.ok(co.setBudget({ version: "forecast", centre: "CC-IT", group: "services", month: "2027-01", amount: 4_000_000 }, "johnny").ok);
    assert.equal(co.available("CC-IT", "services", "2027-01", "2027-01").budget, 0, "a plan counts only once approved");
    assert.ok(co.setBudget({ version: "plan", centre: "CC-RD", group: "travel", month: "2027-01", amount: 100_000 }, "fin").ok);
    assert.equal(co.approveBudget("plan", "2027", "johnny").why, "acl_why_own");
    assert.equal(co.approveBudget("plan", "2027", "ana").why, "co_why_role");
    assert.equal(co.approveBudget("plan", "2027", "fin").why, "acl_why_own", "finance typed a line of it");
    assert.ok(co.approveBudget("plan", "2027", "owner").ok);
    assert.equal(co.setBudget({ version: "plan", centre: "CC-IT", group: "services", month: "2027-02", amount: 1 }, "johnny").why, "co_why_approved");
    //    Services: 3,000,000 of 3,500,000 = 85.71 % (8,571 basis points), below the 90 % warning. Staff: 12,000,000 of 12,500,000 = 96 %.
    const sv = co.available("CC-IT", "services", "2027-01", "2027-01");
    assert.deepEqual([sv.budget, sv.actual, sv.committed, sv.left, sv.usedBp, sv.level], [3_500_000, 3_000_000, 0, 500_000, 8_571, "ok"]);
    assert.deepEqual([co.available("CC-IT", "staff", "2027-01", "2027-01").usedBp, co.available("CC-IT", "staff", "2027-01", "2027-01").level], [9_600, "warn"]);
    assert.equal(co.versionTotal("forecast", "OPS", "services", "2027-01", "2027-12"), 4_000_000);
    //    A purchase request through LynkStock for 10,000.00 of IT consulting on CC-IT: the year would use 3,000,000 + 1,000,000 =
    //    4,000,000 of 3,500,000 (11,428 basis points), so approval is held until an exception is allowed.
    const stock = new LiveStock(), sups = new LiveSuppliers(PEOPLE, books, () => clock.day);
    const proc = new LiveProcure(PEOPLE, books, stock, sups, () => clock.day);
    books.reps.setBudget("2027", "6100", 100_000_000); // the account's own yearly budget in LynkAcc's reports
    co.commitments = coCommitmentsFrom(proc);
    proc.gate = coProcureGate(co);
    const req = proc.request({ supplier: "Contoso Consulting (sample)", lines: [{ text: "Network review", kind: "service", account: "6100", qty: 1_000, price: 1_000_000, centre: "CC-IT" }] }, "ana");
    assert.ok(req.ok, req.why);
    assert.ok(proc.submit(req.id).ok);
    assert.equal(proc.approve(req.id, "owner").why, "co_why_held");
    const ex = co.askException({ ref: req.id, centre: "CC-IT", group: "services", month: "2027-01", amount: 1_000_000, reason: "Security review needed this quarter" }, "ana");
    assert.ok(ex.ok, ex.why);
    assert.equal(co.decideException(ex.id, "ana", true, "ok").why, "acl_why_own");
    assert.equal(co.decideException(ex.id, "johnny", true, "ok").why, "co_why_role");
    assert.equal(co.decideException(ex.id, "mgr", true, "").why, "so_why_reason");
    assert.ok(co.decideException(ex.id, "mgr", true, "Agreed: moved from the network upgrade").ok);
    assert.ok(proc.approve(req.id, "owner").ok);
    //    The approved request is now committed: 3,000,000 + 1,000,000 = 4,000,000 against 3,500,000: over by 500,000.
    const after = co.available("CC-IT", "services", "2027-01", "2027-01");
    assert.deepEqual([after.committed, after.left, after.level], [1_000_000, -500_000, "over"]);
    //    A supplement of 6,000.00 waits for someone other than the asker: 4,000,000 of 4,100,000 = 9,756 basis points, a warning.
    const mv = co.moveBudget({ from: null, to: "CC-IT", group: "services", month: "2027-01", amount: 600_000, reason: "Security review" }, "johnny");
    assert.ok(mv.ok, mv.why);
    assert.equal(co.decideMove(mv.id, "johnny", true).why, "acl_why_own");
    assert.ok(co.decideMove(mv.id, "fin", true).ok);
    const sup = co.available("CC-IT", "services", "2027-01", "2027-01");
    assert.deepEqual([sup.budget, sup.left, sup.usedBp, sup.level], [4_100_000, 100_000, 9_756, "warn"]);
    // 8. February: a real cost with no budget is never refused, only shown over; an internal order collects a launch event's costs and
    //    is settled 60 : 40 to the two sales centres, keeping its accounts.
    clock.day = "2027-02-28";
    post("2027-02-10", [["6100", 700_000, 0], ["1020", 0, 700_000]], [cc("CC-IT"), {}], "Outage repair");
    assert.equal(co.available("CC-IT", "services", "2027-02", "2027-02").level, "over");
    assert.ok(co.addOrder({ code: "IO-LAUNCH", text: "Product launch event", kind: "overhead", centre: "CC-SALES-EMEA" }, "johnny").ok);
    post("2027-02-15", [["6000", 1_500_000, 0], ["6330", 500_000, 0], ["1020", 0, 2_000_000]], [{ internal_order: "IO-LAUNCH" }, { internal_order: "IO-LAUNCH" }, {}], "Launch venue and travel");
    assert.equal(co.settleOrder("IO-LAUNCH", "2027-02", "johnny").why, "acl_why_state", "only a released order is settled");
    assert.ok(co.moveOrder("IO-LAUNCH", "released", "johnny").ok);
    assert.equal(co.setOrderRules("IO-LAUNCH", [{ centre: "CC-SALES-EMEA", bp: 6000 }, { centre: "CC-SALES-AMER", bp: 3000 }], "johnny").why, "co_why_shares");
    assert.ok(co.setOrderRules("IO-LAUNCH", [{ centre: "CC-SALES-EMEA", bp: 6000 }, { centre: "CC-SALES-AMER", bp: 4000 }], "johnny").ok);
    //    6000: 1,500,000 → 900,000 and 600,000; 6330: 500,000 → 300,000 and 200,000. Total 2,000,000.
    const st = co.settleOrder("IO-LAUNCH", "2027-02", "johnny");
    assert.ok(st.ok, st.why);
    assert.equal(st.value, 2_000_000);
    assert.ok(books.approvePending(st.id, "fin").ok);
    assert.equal(co.orderBalance("IO-LAUNCH", "2027-02"), 0);
    assert.equal(co.settleOrder("IO-LAUNCH", "2027-02", "johnny").why, "co_why_nothing", "nothing is settled twice");
    const feb = (c) => co.actual(c, null, "2027-02-01", "2027-02-28");
    assert.deepEqual([feb("CC-SALES-EMEA"), feb("CC-SALES-AMER")], [1_200_000, 800_000]);
    assert.ok(co.moveOrder("IO-LAUNCH", "complete", "johnny").ok);
    assert.ok(co.moveOrder("IO-LAUNCH", "closed", "johnny").ok);
    //    February agrees to the ledger too: −700,000 − 2,000,000 = −2,700,000.
    const fp = co.profit("profit_centre", "2027-02-01", "2027-02-28");
    assert.deepEqual([fp.ledger, fp.difference, fp.rows.find((r) => r.value === "PC-EMEA").direct_costs], [-2_700_000, 0, 1_200_000]);
    // 9. A centre with an open cycle cannot close; an unused one closes from a day and keeps its history.
    assert.equal(co.closeCentre("CC-IT", "2027-03-01", "johnny").why, "co_why_in_cycle");
    assert.ok(co.addCentre({ code: "CC-OLD", name: "Old lab", kind: "cost", parent: "OPS", owner: "mgr", from: "2027-01-01" }, "johnny").ok);
    assert.ok(co.closeCentre("CC-OLD", "2027-03-01", "johnny").ok);
    assert.equal(co.centre("CC-OLD").closed, "2027-03-01");
});

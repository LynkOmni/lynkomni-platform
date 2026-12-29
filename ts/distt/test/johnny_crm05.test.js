/** Johnny's task CRM-05 (catalog/requirements.v1.json): "Forecast and quotas", at Microsoft with invented sample accounts, people and
 *  figures. Territories for three regions under one global territory, a named-account territory and a healthcare overlay; a model
 *  prepared, simulated and put live from a day by someone who did not prepare it, a controlled reassignment, and a second model that
 *  archives the first while keeping its history. Quotas ramped by month of tenure, capacity, coverage and scenarios. A forecast with
 *  categories chosen by reps, calls by territory owners, overrides from above with reasons, rolled up three levels, a snapshot worked
 *  out again to the same fingerprint, and accuracy against what was won. Passes when roll-ups add up exactly, overrides are audited and
 *  the snapshot is reproducible. Proves TER-001, TER-002 and OPP-003. Every expected figure is worked out by hand beside it (TST-001).
 *  Amounts in US cents. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveCRM } from "../src/crmlive.js";
import { LiveDeals } from "../src/deallive.js";
import { LiveForecast, FcStaffList, fcStaffFromWorkforce, fcQuotaDoor, fcSubtree } from "../src/forecastlive.js";
import { LiveWorkforce } from "../src/workforcelive.js";
import { LiveCommission, comPeopleFromWorkforce } from "../src/comlive.js";
const usd = (d) => d * 100;
const REPS = ["rep-uk", "rep-dach", "rep-new", "rep-us", "rep-key", "rep-latam", "rep-anz", "spec-health"];
const PEOPLE = [{ id: "johnny", role: "owner" }, { id: "ana", role: "manager" }, { id: "mgr-emea", role: "manager" }, { id: "mgr-amer", role: "manager" }, { id: "mgr-apac", role: "manager" },
    ...REPS.map((id) => ({ id, role: "staff" }))];
const JOINED = { "rep-uk": "2024-03-01", "rep-dach": "2026-12-10", "rep-new": "2027-02-15", "rep-us": "2025-05-01", "rep-key": "2023-01-09", "rep-latam": "2026-11-20", "rep-anz": "2026-10-01" };
function world() {
    const clock = { day: "2026-12-15" };
    const crm = new LiveCRM(PEOPLE, () => clock.day), deals = new LiveDeals(crm, PEOPLE.map((p) => ({ ...p, team: "sales" })));
    assert.ok(deals.savePipeline({ id: "P1", name: "Enterprise", chances: {}, exit: {}, playbook: {} }, "johnny").ok);
    const acc = {};
    for (const [name, country, industry] of [["Northwind (sample)", "GB", "Retail"], ["Fabrikam (sample)", "DE", "Manufacturing"], ["Tailspin (sample)", "AT", "Healthcare"], ["Contoso (sample)", "US", "Technology"],
        ["Litware (sample)", "US", "Healthcare"], ["Adatum (sample)", "BR", "Retail"], ["Woodgrove (sample)", "AU", "Finance"], ["Wingtip (sample)", "JP", "Retail"]]) {
        const r = crm.addAccount({ name, country, industry }, "johnny");
        assert.ok(r.ok, r.why);
        acc[name.split(" ")[0]] = r.id;
    }
    /** A deal opened by its rep, closing in the first quarter of 2027 unless another day is given. */
    const deal = (name, account, owner, amount, stage, close = "2027-02-26", currency = "USD") => {
        const r = deals.open({ name, account: acc[account], pipeline: "P1", amount, currency, close, owner }, owner);
        assert.ok(r.ok, r.why);
        const n = Number(r.id);
        for (const s of ["qualified", "proposal"])
            if (stage !== "new" && (s === "qualified" || stage !== "qualified") && deals.deal(n).stage !== stage)
                assert.ok(deals.move(n, s, owner).ok);
        if (stage === "won" || stage === "lost")
            assert.ok(deals.move(n, stage, owner, { reason: stage === "won" ? "price" : "timing" }).ok);
        assert.equal(deals.deal(n).stage, stage);
        return n;
    };
    const territories = [
        { code: "GLOBAL", name: "Global", parent: null, kind: "geography", accounts: [], countries: [], industries: [], owner: "johnny", members: [] },
        { code: "EMEA", name: "Europe, Middle East and Africa", parent: "GLOBAL", kind: "geography", accounts: [], countries: ["GB", "DE", "AT", "CH"], industries: [], owner: "mgr-emea", members: [] },
        { code: "UK", name: "United Kingdom", parent: "EMEA", kind: "geography", accounts: [], countries: ["GB"], industries: [], owner: "rep-uk", members: [] },
        { code: "DACH", name: "Germany, Austria and Switzerland", parent: "EMEA", kind: "geography", accounts: [], countries: ["DE", "AT", "CH"], industries: [], owner: "rep-dach", members: ["rep-new"] },
        { code: "AMER", name: "Americas", parent: "GLOBAL", kind: "geography", accounts: [], countries: ["US", "BR", "MX"], industries: [], owner: "mgr-amer", members: [] },
        { code: "US", name: "United States", parent: "AMER", kind: "geography", accounts: [], countries: ["US"], industries: [], owner: "rep-us", members: [] },
        { code: "AMER-KEY", name: "Key accounts", parent: "AMER", kind: "named", accounts: [acc["Contoso"]], countries: [], industries: [], owner: "rep-key", members: [] },
        { code: "LATAM", name: "Latin America", parent: "AMER", kind: "geography", accounts: [], countries: ["BR", "MX"], industries: [], owner: "rep-latam", members: [] },
        { code: "APAC", name: "Asia Pacific", parent: "GLOBAL", kind: "geography", accounts: [], countries: ["AU", "NZ", "JP", "SG"], industries: [], owner: "mgr-apac", members: [] },
        { code: "ANZ", name: "Australia and New Zealand", parent: "APAC", kind: "geography", accounts: [], countries: ["AU", "NZ"], industries: [], owner: "rep-anz", members: [] },
        { code: "OV-HEALTH", name: "Healthcare specialists", parent: null, kind: "overlay", accounts: [], countries: [], industries: ["Healthcare"], owner: "spec-health", members: [] },
    ];
    return { clock, crm, deals, acc, deal, territories };
}
/** Every row adds up exactly: closed and pipeline from the children's computed figures, commit and best case from their effective calls. */
function addsUp(rows) {
    for (const r of rows) {
        const kids = rows.filter((x) => x.parent === r.territory);
        assert.equal(r.computed.closed, r.own.closed + kids.reduce((s, k) => s + k.computed.closed, 0), `${r.territory} closed`);
        assert.equal(r.computed.pipeline, r.own.pipeline + kids.reduce((s, k) => s + k.computed.pipeline, 0), `${r.territory} pipeline`);
        assert.equal(r.computed.commit, r.own.commit + kids.reduce((s, k) => s + k.effective.commit, 0), `${r.territory} commit`);
        assert.equal(r.computed.best_case, r.own.best_case + kids.reduce((s, k) => s + k.effective.best_case, 0), `${r.territory} best case`);
    }
}
test("CRM-05 on LynkCRM alone: territories, ramped quotas, a forecast rolled up three levels, overrides and a reproducible snapshot", () => {
    const { clock, crm, deals, acc, deal, territories } = world();
    const staff = new FcStaffList();
    staff.list = Object.entries(JOINED).map(([id, joined]) => ({ id, joined }));
    const fc = new LiveForecast(crm, deals, staff, "USD");
    // 1. The territory model (TER-001): prepared by Ana in planning, the codes and tree checked.
    assert.equal(fc.newModel("FY27", "rep-uk").why, "fc_why_role", "a rep does not plan territories");
    const m1 = fc.newModel("FY27", "ana");
    assert.ok(m1.ok);
    for (const t of territories) {
        const r = fc.setTerritory(m1.id, t, "ana");
        assert.ok(r.ok, `${t.code}: ${r.why}`);
    }
    assert.equal(fc.setTerritory(m1.id, { ...territories[1], code: "emea west", parent: "GLOBAL" }, "ana").why, "fc_why_code");
    assert.equal(fc.setTerritory(m1.id, { ...territories[1], code: "TOP2", parent: null }, "ana").why, "fc_why_one_top", "one geography tree");
    assert.equal(fc.setTerritory(m1.id, { ...territories[0], parent: "UK" }, "ana").why, "fc_why_circle");
    assert.equal(fc.setTerritory(m1.id, { ...territories[2], code: "UK-X", parent: "OV-HEALTH" }, "ana").why, "fc_why_overlay_parent");
    //    Each account's territory: its own list, then the deepest country match, then industry. Contoso is named; Wingtip (Japan) has
    //    no country territory below Asia Pacific, so Asia Pacific takes it.
    const m = fc.model(m1.id), map = (n) => fc.matchIn(m, crm.account(acc[n]));
    assert.deepEqual(["Northwind", "Fabrikam", "Tailspin", "Contoso", "Litware", "Adatum", "Woodgrove", "Wingtip"].map(map), ["UK", "DACH", "DACH", "AMER-KEY", "US", "LATAM", "ANZ", "APAC"]);
    //    Simulated from 1 January 2027: all eight accounts get their first territory. Ana cannot put her own model live.
    assert.equal(fc.activate(m1.id, "johnny").why, "fc_why_sim", "nothing goes live without a simulation");
    const sim = fc.simulate(m1.id, "2027-01-01", "ana");
    assert.ok(sim.ok);
    assert.equal(sim.sim.rows.length, 8);
    assert.equal(fc.activate(m1.id, "ana").why, "acl_why_own");
    assert.equal(fc.activate(m1.id, "rep-uk").why, "fc_why_role");
    assert.ok(fc.activate(m1.id, "johnny").ok);
    assert.equal(fc.territoryOf(acc["Northwind"], "2026-12-31"), null, "before its first day no model is live");
    assert.equal(fc.territoryOf(acc["Northwind"], "2027-01-01"), "UK");
    assert.deepEqual(fc.overlaysOf(acc["Tailspin"], "2027-01-01"), ["OV-HEALTH"]);
    assert.equal(fc.setTerritory(m1.id, territories[2], "ana").why, "fc_why_state", "a live model never changes");
    // 2. Deals of the first quarter (invented sample figures), opened by their reps.
    clock.day = "2027-01-20";
    const d = {
        nwUp: deal("Northwind upgrade", "Northwind", "rep-uk", usd(120_000), "proposal"), nwSup: deal("Northwind support", "Northwind", "rep-uk", usd(30_000), "won"),
        fabLine: deal("Fabrikam line", "Fabrikam", "rep-dach", usd(200_000), "qualified"), tail: deal("Tailspin clinics", "Tailspin", "rep-dach", usd(80_000), "proposal"),
        contoso: deal("Contoso platform", "Contoso", "rep-key", usd(500_000), "proposal"), litHealth: deal("Litware health", "Litware", "rep-us", usd(150_000), "won"),
        litExp: deal("Litware expansion", "Litware", "rep-us", usd(90_000), "new"), adatum: deal("Adatum stores", "Adatum", "rep-latam", usd(60_000), "qualified"),
        wood: deal("Woodgrove bank", "Woodgrove", "rep-anz", usd(250_000), "proposal"), wing: deal("Wingtip toys", "Wingtip", "mgr-apac", usd(40_000), "won"),
        fabEur: deal("Fabrikam spares", "Fabrikam", "rep-dach", 7_000_000, "proposal", "2027-03-05", "EUR"), conQ2: deal("Contoso phase 2", "Contoso", "rep-key", usd(300_000), "proposal", "2027-05-10"),
        adOld: deal("Adatum old", "Adatum", "rep-latam", usd(25_000), "lost"),
    };
    //    Categories (OPP-003): the rep's own choice on their own open deals; the stage's category until chosen.
    assert.equal(fc.setCategory(d.nwUp, "commit", "rep-dach").why, "fc_why_role", "only the deal's team chooses");
    assert.equal(fc.setCategory(d.nwSup, "commit", "rep-uk").why, "fc_why_closed", "a won deal is always closed");
    assert.equal(fc.setCategory(d.nwUp, "closed", "rep-uk").why, "fc_why_category", "an open deal is never put in closed");
    for (const [n, who] of [[d.nwUp, "rep-uk"], [d.contoso, "rep-key"], [d.adatum, "rep-latam"]])
        assert.ok(fc.setCategory(n, "commit", who).ok);
    // 3. Quotas, capacity and coverage (TER-002). Ramp by month of tenure: 25 %, 50 %, 75 %, then the full quota; the joining month is
    //    the first month. Worked: rep-dach joined 10 December 2026 (December month 1): January 5,000 + February 7,500 + March 10,000 =
    //    22,500 basis points: 300,000.00 x 22,500 / 30,000 = 225,000.00. rep-new joins 15 February 2027: January 0, February 2,500,
    //    March 5,000 = 7,500: 240,000.00 x 7,500 / 30,000 = 60,000.00. rep-latam joined 20 November 2026: January is month 3 (7,500),
    //    February and March full: 27,500: 150,000.01 x 27,500 / 30,000 = 137,500.009166... rounded once to 137,500.01.
    //    The others joined long ago: their full quota.
    const qp = fc.newPlan("2027-Q1", "base", "ana");
    assert.ok(qp.ok);
    for (const [c, t] of [["GLOBAL", 2_000_000], ["EMEA", 600_000], ["AMER", 1_100_000], ["APAC", 300_000], ["UK", 300_000], ["DACH", 300_000], ["US", 400_000], ["AMER-KEY", 600_000], ["LATAM", 100_000], ["ANZ", 300_000]])
        assert.ok(fc.setTarget(qp.id, c, usd(t), "ana").ok);
    for (const [p, t, full] of [["rep-uk", "UK", usd(300_000)], ["rep-dach", "DACH", usd(300_000)], ["rep-new", "DACH", usd(240_000)], ["rep-us", "US", usd(400_000)], ["rep-key", "AMER-KEY", usd(600_000)],
        ["rep-latam", "LATAM", 15_000_001], ["rep-anz", "ANZ", usd(250_000)]])
        assert.ok(fc.setPerson(qp.id, { person: p, territory: t, full }, "ana").ok);
    assert.equal(fc.setPerson(qp.id, { person: "nobody", territory: "UK", full: 1 }, "ana").why, "fc_why_person");
    assert.equal(fc.setTarget(qp.id, "OV-HEALTH", 1, "ana").why, "fc_why_territory", "overlays carry no target");
    assert.deepEqual(fc.rampShares("rep-dach", "2027-Q1"), [5000, 7500, 10000]);
    assert.deepEqual(fc.rampShares("rep-new", "2027-Q1"), [0, 2500, 5000]);
    assert.deepEqual(fc.rampShares("rep-latam", "2027-Q1"), [7500, 10000, 10000]);
    assert.deepEqual(["rep-dach", "rep-new", "rep-latam"].map((p) => fc.ramped(p, fc.plan(qp.id).people.find((x) => x.person === p).full, "2027-Q1")), [usd(225_000), usd(60_000), 13_750_001]);
    //    Capacity: DACH 225,000 + 60,000 = 285,000.00 of 300,000.00 (9,500 bp, 15,000.00 short); EMEA 300,000 + 285,000 = 585,000.00
    //    (9,750 bp); AMER 400,000 + 600,000 + 137,500.01 = 1,137,500.01 of 1,100,000 (10,341 bp, 37,500.01 over); APAC 250,000 of
    //    300,000 (8,333 bp); GLOBAL 1,972,500.01 of 2,000,000 (9,862.5 rounds to 9,863 bp, 27,499.99 short).
    const pv = (c) => fc.planView(qp.id).find((r) => r.territory === c);
    assert.deepEqual([pv("DACH").capacity, pv("DACH").coverBp, pv("DACH").gap], [usd(285_000), 9_500, usd(15_000)]);
    assert.deepEqual([pv("EMEA").capacity, pv("EMEA").coverBp], [usd(585_000), 9_750]);
    assert.deepEqual([pv("AMER").capacity, pv("AMER").coverBp, pv("AMER").gap], [113_750_001, 10_341, -3_750_001]);
    assert.deepEqual([pv("APAC").coverBp, pv("GLOBAL").capacity, pv("GLOBAL").coverBp, pv("GLOBAL").gap], [8_333, 197_250_001, 9_863, 2_749_999]);
    //    Pipeline coverage (open pipeline over what is left to win): UK open 120,000 over 300,000 - 30,000 = 270,000: 4,444 bp.
    //    GLOBAL: pipeline 1,520,000 less closed 220,000 = 1,300,000 open over 2,000,000 - 220,000 = 1,780,000: 7,303 bp.
    assert.deepEqual([pv("UK").open, pv("UK").pipelineBp, pv("GLOBAL").open, pv("GLOBAL").closed, pv("GLOBAL").pipelineBp], [usd(120_000), 4_444, usd(1_300_000), usd(220_000), 7_303]);
    //    Scenarios: a stretch plan with a 2,400,000 target and the same people, compared side by side.
    const st = fc.newPlan("2027-Q1", "stretch", "ana");
    assert.ok(st.ok);
    assert.ok(fc.setTarget(st.id, "GLOBAL", usd(2_400_000), "ana").ok);
    for (const x of fc.plan(qp.id).people)
        assert.ok(fc.setPerson(st.id, x, "ana").ok);
    assert.deepEqual(fc.compare("2027-Q1").map((r) => [r.scenario, r.target, r.capacity]), [["base", usd(2_000_000), 197_250_001], ["stretch", usd(2_400_000), 197_250_001]]);
    assert.equal(fc.newPlan("2027-Q1", "wishful", "ana").why, "fc_why_scenario");
    //    Approval: never by the preparer; the base plan approved first, then replaced by the stretch plan.
    assert.equal(fc.approvePlan(qp.id, "ana").why, "acl_why_own");
    assert.equal(fc.approvePlan(qp.id, "rep-uk").why, "fc_why_role");
    assert.ok(fc.approvePlan(qp.id, "johnny").ok);
    assert.equal(fc.setTarget(qp.id, "UK", 1, "ana").why, "fc_why_state", "an approved plan never changes");
    assert.equal(fc.quotaOf("rep-dach", "2027-Q1"), usd(225_000));
    assert.ok(fc.approvePlan(st.id, "mgr-emea").ok);
    assert.deepEqual([fc.plan(qp.id).state, fc.plan(st.id).state], ["replaced", "approved"]);
    // 4. The forecast on 20 February, rolled up three levels (rep, region, global). Worked from the deals:
    //    UK: commit 120,000 + closed 30,000: closed 30,000, commit 150,000, best case 150,000, pipeline 150,000.
    //    DACH: Fabrikam pipeline 200,000, Tailspin best case 80,000: 0, 0, 80,000, 280,000. The euro deal is listed apart.
    //    US: closed 150,000, expansion pipeline 90,000: 150,000, 150,000, 150,000, 240,000. AMER-KEY: commit 500,000.
    //    LATAM: commit 60,000 (the lost deal omitted): 0, 60,000, 60,000, 60,000. ANZ: best case 250,000. APAC's own: Wingtip closed
    //    40,000. Contoso phase 2 closes in the second quarter and is not counted.
    clock.day = "2027-02-20";
    const row = (c) => fc.rollup("2027-Q1").find((r) => r.territory === c);
    const fig = (c) => { const r = row(c); return [r.computed.closed, r.computed.commit, r.computed.best_case, r.computed.pipeline]; };
    assert.deepEqual(fig("UK"), [usd(30_000), usd(150_000), usd(150_000), usd(150_000)]);
    assert.deepEqual(fig("DACH"), [0, 0, usd(80_000), usd(280_000)]);
    assert.deepEqual(fig("US"), [usd(150_000), usd(150_000), usd(150_000), usd(240_000)]);
    assert.deepEqual(fig("LATAM"), [0, usd(60_000), usd(60_000), usd(60_000)]);
    assert.deepEqual(row("APAC").own.closed, usd(40_000));
    assert.deepEqual(fc.lines("2027-Q1").other.map((l) => [l.name, l.currency, l.amount]), [["Fabrikam spares", "EUR", 7_000_000]], "never converted by guess");
    //    Calls: each territory's owner only, best case never below commit.
    assert.equal(fc.submit("2027-Q1", "UK", { commit: 1, best_case: 1 }, "rep-dach").why, "fc_why_not_owner");
    assert.equal(fc.submit("2027-Q1", "UK", { commit: usd(150_000), best_case: usd(140_000) }, "rep-uk").why, "fc_why_best_below");
    assert.ok(fc.submit("2027-Q1", "UK", { commit: usd(150_000), best_case: usd(160_000) }, "rep-uk").ok);
    assert.ok(fc.submit("2027-Q1", "DACH", { commit: usd(50_000), best_case: usd(130_000) }, "rep-dach").ok);
    //    EMEA adds its children's calls: commit 150,000 + 50,000 = 200,000; best case 160,000 + 130,000 = 290,000.
    assert.deepEqual([row("EMEA").computed.commit, row("EMEA").computed.best_case], [usd(200_000), usd(290_000)]);
    //    Overrides: only from above (EMEA's manager or the business owner), never on one's own territory, always with a reason.
    assert.equal(fc.override("2027-Q1", "DACH", { commit: 0, best_case: usd(80_000) }, "Tailspin not signed", "rep-uk").why, "fc_why_not_above");
    assert.equal(fc.override("2027-Q1", "DACH", { commit: 0, best_case: usd(80_000) }, "Tailspin not signed", "mgr-amer").why, "fc_why_not_above");
    assert.equal(fc.override("2027-Q1", "DACH", { commit: 0, best_case: usd(80_000) }, " ", "mgr-emea").why, "so_why_reason");
    assert.equal(fc.override("2027-Q1", "EMEA", { commit: 0, best_case: 0 }, "Own region", "mgr-emea").why, "fc_why_not_above", "nobody overrides their own call");
    assert.ok(fc.override("2027-Q1", "DACH", { commit: 0, best_case: usd(80_000) }, "Tailspin not signed", "mgr-emea").ok);
    const ov = fc.overrides.at(-1);
    assert.deepEqual([ov.was.commit, ov.was.best_case, ov.by, ov.reason, ov.at], [usd(50_000), usd(130_000), "mgr-emea", "Tailspin not signed", "2027-02-20"], "the override keeps what it replaced");
    //    EMEA now: 150,000 + 0 = 150,000 and 160,000 + 80,000 = 240,000; its manager calls 160,000 and 250,000.
    assert.deepEqual([row("EMEA").computed.commit, row("EMEA").computed.best_case], [usd(150_000), usd(240_000)]);
    assert.ok(fc.submit("2027-Q1", "EMEA", { commit: usd(160_000), best_case: usd(250_000) }, "mgr-emea").ok);
    //    AMER: nobody below called, so each child's computed figure counts: 150,000 + 500,000 + 60,000 = 710,000 both ways; its
    //    manager calls 650,000 and 900,000. APAC: Wingtip 40,000 + ANZ 0 = 40,000; best case 40,000 + 250,000 = 290,000.
    assert.deepEqual([row("AMER").computed.commit, row("AMER").computed.best_case], [usd(710_000), usd(710_000)]);
    assert.ok(fc.submit("2027-Q1", "AMER", { commit: usd(650_000), best_case: usd(900_000) }, "mgr-amer").ok);
    assert.deepEqual([row("APAC").effective.commit, row("APAC").effective.best_case], [usd(40_000), usd(290_000)]);
    //    GLOBAL: 160,000 + 650,000 + 40,000 = 850,000; 250,000 + 900,000 + 290,000 = 1,440,000. Johnny overrides AMER to 600,000 and
    //    850,000: GLOBAL 800,000 and 1,390,000. Closed 30,000 + 150,000 + 40,000 = 220,000; pipeline 430,000 + 800,000 + 290,000 = 1,520,000.
    assert.deepEqual([row("GLOBAL").computed.commit, row("GLOBAL").computed.best_case], [usd(850_000), usd(1_440_000)]);
    assert.ok(fc.override("2027-Q1", "AMER", { commit: usd(600_000), best_case: usd(850_000) }, "Contoso legal review slipping", "johnny").ok);
    assert.deepEqual(fig("GLOBAL"), [usd(220_000), usd(800_000), usd(1_390_000), usd(1_520_000)]);
    addsUp(fc.rollup("2027-Q1"));
    //    The healthcare overlay follows Tailspin and Litware: closed 150,000; commit 150,000; best case 150,000 + 80,000 = 230,000;
    //    pipeline 230,000 + 90,000 = 320,000, shown apart and never in GLOBAL (still 220,000 closed).
    assert.deepEqual(Object.values(fc.overlayFigures("2027-Q1")[0].figures), [usd(150_000), usd(150_000), usd(230_000), usd(320_000)]);
    //    Who sees what: a rep their own territory, a manager their region, the owner everything.
    assert.deepEqual(fc.visible("rep-uk"), ["UK"]);
    assert.deepEqual(fc.visible("mgr-emea").sort(), ["DACH", "EMEA", "UK"]);
    assert.equal(fc.visible("johnny").length, territories.length);
    // 5. The snapshot: frozen, reproducible, untouched by later changes.
    assert.equal(fc.snapshot("2027-Q1", "rep-uk").why, "fc_why_role");
    const sn = fc.snapshot("2027-Q1", "ana");
    assert.ok(sn.ok);
    const snap = fc.snapshots.find((s) => s.id === sn.id);
    assert.equal(snap.lines.length, 11, "eleven US-dollar deals close in the quarter (the lost one omitted, still listed)");
    assert.ok(Object.isFrozen(snap) && Object.isFrozen(snap.lines[0]));
    assert.deepEqual(fc.recheck(sn.id), { same: true, fingerprint: snap.fingerprint });
    assert.throws(() => { snap.rows[0].computed.closed = 1; }, "a snapshot cannot be changed");
    // 6. A controlled reassignment: the LATAM rep leaves; Adatum moves to the US territory from 1 March, approved by AMER's manager.
    assert.equal(fc.askMove({ account: acc["Adatum"], to: "US", from: "2027-03-01", reason: "leaver" }, "rep-latam").why, "fc_why_role");
    assert.equal(fc.askMove({ account: acc["Adatum"], to: "US", from: "2027-03-01", reason: "mood" }, "ana").why, "fc_why_reason");
    assert.equal(fc.askMove({ account: acc["Adatum"], to: "OV-HEALTH", from: "2027-03-01", reason: "leaver" }, "ana").why, "fc_why_territory");
    const mv = fc.askMove({ account: acc["Adatum"], to: "US", from: "2027-03-01", reason: "leaver" }, "ana");
    assert.ok(mv.ok);
    assert.equal(fc.decideMove(mv.id, true, "", "ana").why, "acl_why_own");
    assert.equal(fc.decideMove(mv.id, false, "", "mgr-amer").why, "so_why_reason", "a refusal says why");
    assert.ok(fc.decideMove(mv.id, true, "Covering until a new hire starts", "mgr-amer").ok);
    assert.deepEqual([fc.territoryOf(acc["Adatum"], "2027-02-28"), fc.territoryOf(acc["Adatum"], "2027-03-01")], ["LATAM", "US"]);
    assert.deepEqual(fc.recheck(sn.id).same, true, "the snapshot keeps the day's territories");
    // 7. A new model from 1 April: Japan joins ANZ's renamed territory. The copy carries Adatum's move; a change after the simulation
    //    makes it stale; the first model is archived on 31 March and still answers for its days.
    clock.day = "2027-03-20";
    const m2 = fc.newModel("FY27 second half", "ana");
    assert.ok(m2.ok);
    assert.ok(fc.model(m2.id).territories.find((t) => t.code === "US").accounts.includes(acc["Adatum"]), "the approved move is carried");
    assert.ok(fc.setTerritory(m2.id, { ...territories.find((t) => t.code === "ANZ"), name: "Australia, New Zealand and Japan", countries: ["AU", "NZ", "JP"] }, "ana").ok);
    const s2 = fc.simulate(m2.id, "2027-04-01", "ana");
    assert.ok(s2.ok);
    assert.deepEqual(s2.sim.rows.map((r) => [crm.account(r.account).name, r.before, r.after]), [["Wingtip (sample)", "APAC", "ANZ"]]);
    assert.ok(fc.setTerritory(m2.id, { ...territories.find((t) => t.code === "UK"), name: "United Kingdom and Ireland", countries: ["GB", "IE"] }, "ana").ok);
    assert.equal(fc.activate(m2.id, "johnny").why, "fc_why_sim_stale", "a model changed after its simulation is simulated again");
    assert.ok(fc.simulate(m2.id, "2027-04-01", "ana").ok);
    assert.ok(fc.activate(m2.id, "johnny").ok);
    assert.deepEqual([fc.model(m1.id).state, fc.model(m1.id).to, fc.model(m2.id).from], ["archived", "2027-03-31", "2027-04-01"]);
    assert.deepEqual([fc.territoryOf(acc["Wingtip"], "2027-03-15"), fc.territoryOf(acc["Wingtip"], "2027-04-05")], ["APAC", "ANZ"], "history is never blanked");
    // 8. Accuracy after the quarter: Northwind upgrade, Contoso, Adatum and Woodgrove were won (Tailspin and Fabrikam were not).
    clock.day = "2027-04-02";
    for (const [n, who] of [[d.nwUp, "rep-uk"], [d.contoso, "rep-key"], [d.adatum, "rep-latam"], [d.wood, "rep-anz"]])
        assert.ok(deals.move(n, "won", who, { reason: "price" }).ok);
    assert.ok(fc.recheck(sn.id).same, "won deals afterwards change nothing in the snapshot");
    //    Won, in the snapshot day's territories: UK 120,000 + 30,000 = 150,000; DACH 0; EMEA 150,000; US 150,000; AMER-KEY 500,000;
    //    LATAM 60,000; AMER 710,000; ANZ 250,000; APAC 290,000; GLOBAL 1,150,000.
    //    Accuracy = 10,000 - |call - won| x 10,000 / won: UK 150,000 v 150,000: 10,000. DACH 0 v 0: 10,000. EMEA 160,000 v 150,000:
    //    10,000 / 150,000 = 667 bp off: 9,333. AMER 600,000 v 710,000: 110,000 / 710,000 = 1,549 off: 8,451. ANZ 0 v 250,000: 0.
    //    APAC 40,000 v 290,000: 250,000 / 290,000 = 8,621 off: 1,379. GLOBAL 800,000 v 1,150,000: 350,000 / 1,150,000 = 3,043 off: 6,957.
    const acc8 = Object.fromEntries(fc.accuracy(sn.id).map((r) => [r.territory, [r.call, r.won, r.accuracyBp]]));
    assert.deepEqual(acc8["UK"], [usd(150_000), usd(150_000), 10_000]);
    assert.deepEqual(acc8["DACH"], [0, 0, 10_000]);
    assert.deepEqual(acc8["EMEA"], [usd(160_000), usd(150_000), 9_333]);
    assert.deepEqual(acc8["AMER"], [usd(600_000), usd(710_000), 8_451]);
    assert.deepEqual(acc8["ANZ"], [0, usd(250_000), 0]);
    assert.deepEqual(acc8["APAC"], [usd(40_000), usd(290_000), 1_379]);
    assert.deepEqual(acc8["GLOBAL"], [usd(800_000), usd(1_150_000), 6_957]);
    //    Every step is on the log with who and when.
    const kinds = fc.log.map((e) => e.kind);
    for (const k of ["model_new", "model_simulated", "model_active", "model_archived", "move_asked", "move_approved", "plan_approved", "plan_replaced", "category", "call", "override", "snapshot"])
        assert.ok(kinds.includes(k), k);
});
test("CRM-05 joined: ramps from LynkHR's join dates, quotas handed to LynkCRM's commission once, LynkStat and LynkHR read frozen copies", () => {
    const { clock, crm, deals, territories } = world();
    const wf = new LiveWorkforce(() => clock.day);
    wf.users = [{ id: "owner", role: "owner" }];
    assert.ok(wf.addUnit({ id: "MSW", name: "Microsoft (sample)", kind: "company", parent: null }, "owner").ok);
    assert.ok(wf.addUnit({ id: "SALES", name: "Sales", kind: "team", parent: "MSW" }, "owner").ok);
    let n = 0;
    for (const [ref, joined] of Object.entries(JOINED)) {
        n++;
        assert.ok(wf.addPosition({ id: `P${n}`, title: "Account executive", unit: "SALES", reportsTo: null, budget: 0, currency: "USD" }, "owner").ok);
        clock.day = joined < "2026-12-15" ? "2026-12-15" : joined;
        const h = wf.hire({ ref, name: `${ref} (sample)`, kind: "permanent", day: joined, position: `P${n}`, country: "US", reason: "Joined the sales team" }, "owner");
        assert.ok(h.ok, `${ref}: ${h.why}`);
    }
    clock.day = "2026-12-15";
    const fc = new LiveForecast(crm, deals, fcStaffFromWorkforce(wf), "USD");
    const com = new LiveCommission(comPeopleFromWorkforce(wf), () => clock.day);
    com.users = [{ id: "johnny", role: "owner" }, { id: "mgr-emea", role: "manager" }];
    fc.quotaDoor = fcQuotaDoor(com);
    const m = fc.newModel("FY27", "ana");
    assert.ok(m.ok);
    for (const t of territories)
        assert.ok(fc.setTerritory(m.id, t, "ana").ok);
    assert.ok(fc.simulate(m.id, "2027-01-01", "ana").ok);
    assert.ok(fc.activate(m.id, "johnny").ok);
    //    The same ramp as on the typed list, now from LynkHR: rep-dach 225,000.00 and rep-new 60,000.00.
    const p = fc.newPlan("2027-Q1", "base", "ana");
    assert.ok(p.ok);
    for (const [who, t, full] of [["rep-dach", "DACH", usd(300_000)], ["rep-new", "DACH", usd(240_000)], ["rep-uk", "UK", usd(300_000)]])
        assert.ok(fc.setPerson(p.id, { person: who, territory: t, full }, "ana").ok);
    assert.equal(fc.setPerson(p.id, { person: "mgr-emea", territory: "EMEA", full: 1 }, "ana").why, "fc_why_person", "only people LynkHR knows");
    //    Approved by a manager who has no right to set commission quotas: the plan is approved, each quota kept with the door's reason.
    assert.ok(fc.approvePlan(p.id, "mgr-emea").ok);
    assert.deepEqual(fc.plan(p.id).handed.map((h) => [h.person, h.ok, h.why]), [["rep-dach", false, "cm_why_role"], ["rep-new", false, "cm_why_role"], ["rep-uk", false, "cm_why_role"]]);
    //    A second plan approved by Johnny, who keeps the commission quotas: each quota written once, exactly the ramped figure.
    const p2 = fc.newPlan("2027-Q1", "stretch", "ana");
    assert.ok(p2.ok);
    for (const x of fc.plan(p.id).people)
        assert.ok(fc.setPerson(p2.id, x, "ana").ok);
    assert.ok(fc.approvePlan(p2.id, "johnny").ok);
    assert.deepEqual(["rep-dach", "rep-new", "rep-uk"].map((x) => com.quota(x, "2027-Q1")), [usd(225_000), usd(60_000), usd(300_000)]);
    assert.equal(com.quotas.length, 3, "each person's quota once");
    //    LynkHR shows each person's ramp; LynkStat shows the roll-up with quotas: frozen copies, never the engine's own records.
    const ramp = fc.rampRows("2027-Q1");
    assert.ok(Object.isFrozen(ramp) && Object.isFrozen(ramp[0]));
    assert.deepEqual(ramp.find((r) => r.person === "rep-new").shares, [0, 2500, 5000]);
    clock.day = "2027-02-20";
    const stat = fc.statRows("2027-Q1", "mgr-emea");
    assert.deepEqual(stat.map((r) => r.territory).sort(), ["DACH", "EMEA", "UK"], "a manager sees their own region in LynkStat");
    assert.deepEqual([stat.find((r) => r.territory === "EMEA").quota, stat.find((r) => r.territory === "DACH").quota], [usd(585_000), usd(285_000)]);
    assert.ok(Object.isFrozen(stat));
    assert.deepEqual(fcSubtree(territories, "AMER"), ["AMER", "US", "AMER-KEY", "LATAM"]);
});

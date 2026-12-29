/** Johnny's task CRM-06 (catalog/requirements.v1.json): "Partner channel", at Microsoft with invented sample partners, customers and
 *  figures. Partners apply from the portal or are invited, are onboarded step by step and approved by someone who did not ask; tiers
 *  are the business's own. Deals are registered, matched to customers, put in conflict with another partner's protection or the
 *  business's own deal and settled by a person with a reason; a direct deal on a protected customer becomes a channel conflict and the
 *  deal protection is honoured. Referral fees are rounded once, earned once, put on monthly statements approved by someone else, posted
 *  to LynkAcc once and paid only on the payment partner's confirmation. A partner's people see only their own records, every look is
 *  logged. Passes when deal protection is honoured, a partner sees only its records and each referral is posted once. Proves PRT-001
 *  and the partner portal of PRT-002. Every expected figure is worked out by hand beside it (TST-001). Amounts in US cents. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveCRM } from "../src/crmlive.js";
import { LiveDeals } from "../src/deallive.js";
import { LivePartners, ptFee, ptKey } from "../src/partnerlive.js";
import { SandboxPayoutRail } from "../src/explive.js";
import { LiveBooks } from "../src/acclive.js";
const usd = (d) => d * 100;
const PEOPLE = [{ id: "johnny", role: "owner" }, { id: "ana", role: "manager" }, { id: "cam", role: "staff" }, { id: "rep-a", role: "staff" }, { id: "rep-b", role: "staff" }];
const TIERS = {
    registered: { min_won: 0, protection_days: 60, fee_bp: 500, discount_bp: 1000 },
    silver: { min_won: usd(100_000), protection_days: 90, fee_bp: 800, discount_bp: 1500 },
    gold: { min_won: usd(500_000), protection_days: 90, fee_bp: 1000, discount_bp: 2000 },
    platinum: { min_won: usd(1_000_000), protection_days: 120, fee_bp: 1200, discount_bp: 2500 },
};
/** The whole quarter up to the statements: shared by the standalone run and the run joined with LynkAcc. */
function quarter() {
    const clock = { day: "2026-12-20" };
    const crm = new LiveCRM(PEOPLE, () => clock.day), deals = new LiveDeals(crm, PEOPLE.map((p) => ({ ...p, team: "sales" })));
    assert.ok(deals.savePipeline({ id: "P1", name: "Enterprise", chances: {}, exit: {}, playbook: {} }, "johnny").ok);
    const acc = {};
    for (const [name, country] of [["Northwind (sample)", "GB"], ["Adatum (sample)", "US"], ["Woodgrove (sample)", "AU"], ["Wingtip (sample)", "JP"]]) {
        const r = crm.addAccount({ name, country }, "johnny");
        assert.ok(r.ok, r.why);
        acc[name.split(" ")[0]] = r.id;
    }
    const win = (n, who) => {
        for (const s of ["qualified", "proposal"])
            if (deals.deal(n).stage !== s && deals.deal(n).stage !== "proposal")
                assert.ok(deals.move(n, s, who).ok);
        if (deals.deal(n).stage === "qualified")
            assert.ok(deals.move(n, "proposal", who).ok);
        assert.ok(deals.move(n, "won", who, { reason: "price" }).ok);
        assert.equal(deals.deal(n).stage, "won");
    };
    //    The business's own deal on Adatum, opened before any partner.
    const adatumDirect = Number(deals.open({ name: "Adatum data platform", account: acc["Adatum"], pipeline: "P1", amount: usd(200_000), currency: "USD", close: "2027-03-15", owner: "rep-a" }, "rep-a").id);
    const pt = new LivePartners(crm, deals);
    pt.rail = new SandboxPayoutRail();
    // 1. The programme: the business's own tiers. Staff never set them; the first tier starts at nothing; minimums rise.
    assert.equal(pt.setProgramme({ currency: "USD", tiers: TIERS }, "cam").why, "pt_why_role");
    assert.equal(pt.setProgramme({ currency: "USD", tiers: { ...TIERS, silver: { ...TIERS.silver, min_won: usd(600_000) } } }, "ana").why, "pt_why_tier_order");
    assert.equal(pt.setProgramme({ currency: "USD", tiers: { ...TIERS, gold: { ...TIERS.gold, protection_days: 400 } } }, "ana").why, "pt_why_days");
    assert.ok(pt.setProgramme({ currency: "USD", tiers: TIERS }, "ana").ok);
    // 2. Onboarding (PRT-001). Contoso Partners applies from the portal (Grace becomes its admin once approved); Litware Services and
    //    Fabrikam Resellers are invited by Ana; Tailspin applies and is declined.
    clock.day = "2027-01-04";
    const contoso = pt.apply({ name: "Contoso Partners (sample)", kind: "referral", country: "GB" }, "portal:grace").id;
    const litware = pt.apply({ name: "Litware Services (sample)", kind: "services", country: "US" }, "ana").id;
    const fabrikam = pt.apply({ name: "Fabrikam Resellers (sample)", kind: "reseller", country: "DE" }, "ana").id;
    const tailspin = pt.apply({ name: "Tailspin Referrals (sample)", kind: "referral", country: "FR" }, "portal:tom").id;
    assert.equal(pt.apply({ name: "Contoso Partners (Sample) Ltd", kind: "referral", country: "GB" }, "ana").why, "pt_why_twice", "the same company under another ending");
    assert.equal(pt.decidePartner(contoso, true, "johnny").why, "pt_why_steps", "approved only when every step is recorded");
    assert.equal(pt.recordStep(contoso, "agreement", "", "ana").why, "pt_why_ref");
    for (const id of [contoso, litware, fabrikam])
        for (const s of ["agreement", "details_checked", "training"])
            assert.ok(pt.recordStep(id, s, `${s} ${id}`, "ana").ok);
    assert.equal(pt.decidePartner(litware, true, "ana").why, "pt_why_own", "Ana invited Litware, so she cannot approve it");
    assert.equal(pt.decidePartner(litware, true, "cam").why, "pt_why_role");
    for (const id of [contoso, litware, fabrikam])
        assert.ok(pt.decidePartner(id, true, "johnny").ok);
    assert.equal(pt.decidePartner(tailspin, false, "johnny").why, "pt_why_reason");
    assert.ok(pt.decidePartner(tailspin, false, "johnny", "Outside the programme's countries").ok);
    assert.equal(pt.partner(tailspin).state, "declined");
    //    Approved partners join LynkCRM's accounts with the partner lifecycle; their customers stay apart.
    const contosoAcc = crm.account(pt.partner(contoso).account);
    assert.equal(contosoAcc.lifecycle, "partner");
    const grace = pt.people.find((p) => p.account === "grace").id, tom = pt.people.find((p) => p.account === "tom").id;
    assert.equal(pt.person(grace).state, "active");
    assert.equal(pt.person(tom).state, "removed");
    const lee = pt.invite("ana", "lee", litware, "partner_admin").id;
    assert.ok(pt.join(lee).ok);
    const vic = pt.invite(grace, "vic", contoso, "view_only").id;
    assert.ok(pt.join(vic).ok, "Grace, Contoso's admin, invites Vic to view only");
    assert.equal(pt.invite(grace, "max", litware, "partner_sales").why, "pt_why_not_yours", "never into another partner");
    assert.equal(pt.setRole(grace, grace, "view_only").why, "pt_why_own_role", "nobody changes their own role");
    // 3. Deal registrations on 11 January.
    clock.day = "2027-01-11";
    //    R1: Contoso registers Northwind, typed with a company ending; it is matched to the LynkCRM account by name and country.
    const r1 = pt.register(contoso, { customer: { name: "Northwind (Sample) Ltd", country: "gb", industry: "Retail" }, product: "Cloud migration", amount: usd(300_000), currency: "USD", close: "2027-03-31" }, grace).id;
    assert.equal(pt.reg(r1).account, acc["Northwind"]);
    assert.equal(pt.reg(r1).state, "submitted");
    assert.equal(pt.register(contoso, { customer: { name: "Northwind (sample)", country: "GB", industry: "" }, product: "Again", amount: 1, currency: "USD", close: "2027-03-31" }, grace).why, "pt_why_twice");
    assert.equal(pt.register(contoso, { customer: { name: "Proseware (sample)", country: "NZ", industry: "" }, product: "Licences", amount: usd(10_000), currency: "USD", close: "2027-03-31" }, vic).why, "pt_why_portal_role", "view only never registers");
    assert.equal(pt.decide(r1, "partner", "cam").why, "pt_why_role", "staff never decide");
    //    Registered with the registered tier: protected 60 days from approval, 11 January + 60 days = 12 March 2027.
    assert.ok(pt.decide(r1, "partner", "ana").ok);
    assert.deepEqual([pt.reg(r1).state, pt.reg(r1).expires, pt.reg(r1).fee_bp], ["approved", "2027-03-12", 500]);
    //    Once, with a reason: 12 March + 30 days = 11 April. Never twice.
    assert.equal(pt.extend(r1, "ana", "").why, "pt_why_reason");
    assert.ok(pt.extend(r1, "ana", "The customer's board meets in April").ok);
    assert.equal(pt.reg(r1).expires, "2027-04-11");
    assert.equal(pt.extend(r1, "ana", "Again").why, "pt_why_extended");
    //    R2: Litware registers Adatum, where the business's own deal is open: a conflict, settled by Ana as co-selling, 40 % to Litware.
    const r2 = pt.register(litware, { customer: { name: "Adatum (sample)", country: "US", industry: "" }, product: "Data platform", amount: usd(200_000), currency: "USD", close: "2027-03-15" }, lee).id;
    assert.deepEqual([pt.reg(r2).state, pt.reg(r2).conflicts], ["conflict", [{ kind: "deal", ref: String(adatumDirect) }]]);
    assert.equal(pt.decide(r2, "co_sell", "ana", { share_bp: 4000 }).why, "pt_why_reason", "a conflict is settled with a reason");
    assert.equal(pt.decide(r2, "co_sell", "ana", { reason: "Both teams worked the customer", share_bp: 10000 }).why, "pt_why_share");
    assert.ok(pt.decide(r2, "co_sell", "ana", { reason: "Both teams worked the customer", share_bp: 4000, deal: adatumDirect }).ok);
    assert.deepEqual([pt.reg(r2).state, pt.reg(r2).deal, pt.reg(r2).share_bp], ["converted", adatumDirect, 4000]);
    //    R3: Litware registers Woodgrove; approved, then opened as a LynkCRM deal for Rep B.
    const r3 = pt.register(litware, { customer: { name: "Woodgrove (sample)", country: "AU", industry: "Finance" }, product: "Security review", amount: 8_000_033, currency: "USD", close: "2027-02-28" }, lee).id;
    assert.ok(pt.decide(r3, "partner", "ana").ok);
    const woodgrove = Number(pt.convert(r3, { pipeline: "P1", owner: "rep-b" }, "ana").id);
    assert.equal(deals.deal(woodgrove).source, `partner:${litware}`);
    //    R4: Litware registers Northwind too: Contoso's protection is honoured, so it can only be rejected.
    const r4 = pt.register(litware, { customer: { name: "Northwind (sample) Limited", country: "GB", industry: "" }, product: "Analytics", amount: usd(50_000), currency: "USD", close: "2027-03-31" }, lee).id;
    assert.deepEqual(pt.reg(r4).conflicts, [{ kind: "registration", ref: r1 }]);
    assert.equal(pt.decide(r4, "partner", "ana", { reason: "Bigger project" }).why, "pt_why_protected");
    assert.equal(pt.decide(r4, "co_sell", "ana", { reason: "Split it", share_bp: 5000 }).why, "pt_why_protected");
    assert.ok(pt.decide(r4, "rejected", "ana", { reason: "existing_registration" }).ok);
    //    R5: Johnny registers a new customer for Litware in euros; he cannot decide his own registration; it is opened as a deal.
    const r5 = pt.register(litware, { customer: { name: "Contoso Pharma (sample)", country: "CH", industry: "Health" }, product: "Lab systems", amount: 7_000_000, currency: "EUR", close: "2027-02-28" }, "johnny").id;
    assert.equal(pt.decide(r5, "partner", "johnny").why, "pt_why_own");
    assert.ok(pt.decide(r5, "partner", "ana").ok);
    const pharma = Number(pt.convert(r5, { pipeline: "P1", owner: "rep-b" }, "ana").id);
    //    R6: Cam registers Wingtip for Fabrikam (a reseller, so a discount and never a referral fee); R7: Contoso registers Proseware.
    const r6 = pt.register(fabrikam, { customer: { name: "Wingtip (sample)", country: "JP", industry: "" }, product: "Devices", amount: usd(90_000), currency: "USD", close: "2027-02-28" }, "cam").id;
    assert.ok(pt.decide(r6, "partner", "ana").ok);
    assert.equal(pt.reg(r6).discount_bp, 1000);
    const wingtip = Number(pt.convert(r6, { pipeline: "P1", owner: "rep-a" }, "ana").id);
    const r7 = pt.register(contoso, { customer: { name: "Proseware (sample)", country: "NZ", industry: "" }, product: "Licences", amount: usd(10_000), currency: "USD", close: "2027-03-31" }, grace).id;
    assert.ok(pt.decide(r7, "partner", "ana").ok);
    //    Suspended partners register nothing until they are brought back.
    assert.ok(pt.setPartnerState(fabrikam, "suspended", "johnny", "Overdue training renewal").ok);
    assert.equal(pt.register(fabrikam, { customer: { name: "Litware (sample)", country: "US", industry: "" }, product: "x", amount: 1, currency: "USD", close: "2027-03-31" }, "cam").why, "pt_why_not_active");
    assert.ok(pt.setPartnerState(fabrikam, "active", "johnny", "Training renewed").ok);
    // 4. The channel conflict: on 1 February Rep B opens the business's own deal on Northwind, which Contoso protects until 11 April.
    clock.day = "2027-02-01";
    const nwDirect = Number(deals.open({ name: "Northwind direct", account: acc["Northwind"], pipeline: "P1", amount: usd(120_000), currency: "USD", close: "2027-02-28", owner: "rep-b" }, "rep-b").id);
    clock.day = "2027-02-02";
    assert.deepEqual(pt.sweep(), { expired: 0, found: 1 });
    const cc = pt.conflicts[0];
    assert.deepEqual([cc.reg, cc.deal, cc.state], [r1, nwDirect, "open"]);
    // 5. Wins in February. The Northwind deal is won on 20 February while the conflict is still open: the deal protection is honoured.
    for (const [day, n, who] of [["2027-02-15", adatumDirect, "rep-a"], ["2027-02-20", nwDirect, "rep-b"], ["2027-02-25", woodgrove, "rep-b"], ["2027-02-26", pharma, "rep-b"], ["2027-02-26", wingtip, "rep-a"]]) {
        clock.day = day;
        win(n, who);
    }
    // 6. The tier review on 1 March only proposes. Window: the 12 months to 1 March 2027 (from 1 March 2026).
    //    Litware: Adatum 200,000.00 + Woodgrove 80,000.33 = 280,000.33 in US dollars (the euro deal is not counted): silver
    //    (100,000 <= 280,000.33 < 500,000). Contoso: its protected deal is not linked yet: 0, registered. Fabrikam: 90,000.00, registered.
    clock.day = "2027-03-01";
    assert.deepEqual(pt.tierReview().map((x) => [x.partner, x.won, x.proposed]), [[contoso, 0, "registered"], [litware, 28_000_033, "silver"], [fabrikam, usd(90_000), "registered"]]);
    assert.equal(pt.setTier(fabrikam, "gold", "ana").why, "pt_why_reason", "a tier other than the proposal needs a reason");
    assert.ok(pt.setTier(litware, "silver", "ana").ok);
    //    Fees earned keep the fee of the tier at approval: Litware's February deals stay at 5 %.
    // 7. Statements for February, prepared on 2 March.
    //    Litware: Adatum co-sold, 20,000,000 x 500 x 4,000 / 100,000,000 = 400,000 (4,000.00);
    //             Woodgrove 8,000,033 x 500 x 10,000 / 100,000,000 = 400,001.65, rounded once to 400,002 (4,000.02);
    //             total 800,002 (8,000.02). Contoso Pharma, 70,000.00 euros, is listed apart and never converted.
    //    Contoso: Northwind (the business's own deal, protected) 12,000,000 x 500 x 10,000 / 100,000,000 = 600,000 (6,000.00).
    //    Fabrikam is a reseller: nothing to pay.
    clock.day = "2027-03-02";
    assert.equal(ptFee(8_000_033, 500, 10000), 400_002);
    assert.equal(pt.prepareStatement(litware, "2027-03", "ana").why, "pt_why_month", "only a month that has ended");
    assert.equal(pt.prepareStatement(litware, "2027-02", "cam").why, "pt_why_role");
    const sL = pt.prepareStatement(litware, "2027-02", "ana");
    assert.ok(sL.ok);
    assert.equal(sL.value, 800_002);
    const stL = pt.statement(sL.id);
    assert.deepEqual(stL.lines.map((l) => [l.reg, l.amount, l.share_bp, l.fee, l.protected]), [[r2, usd(200_000), 4000, 400_000, false], [r3, 8_000_033, 10000, 400_002, false]]);
    assert.deepEqual(stL.apart, [{ reg: r5, deal: pharma, amount: 7_000_000, currency: "EUR" }]);
    const sC = pt.prepareStatement(contoso, "2027-02", "ana");
    assert.ok(sC.ok);
    assert.equal(sC.value, 600_000);
    assert.deepEqual(pt.statement(sC.id).lines.map((l) => [l.reg, l.deal, l.fee, l.protected]), [[r1, nwDirect, 600_000, true]]);
    assert.equal(pt.prepareStatement(fabrikam, "2027-02", "ana").why, "pt_why_nothing");
    assert.equal(pt.prepareStatement(litware, "2027-02", "johnny").why, "pt_why_nothing", "each registration's fee is earned once");
    assert.equal(pt.approveStatement(sL.id, "ana").why, "pt_why_own");
    for (const s of [sL.id, sC.id])
        assert.ok(pt.approveStatement(s, "johnny").ok);
    // 8. Johnny settles the Northwind conflict for Contoso on 3 March; Rep B owns the deal and could not; nothing is paid twice.
    clock.day = "2027-03-03";
    assert.equal(pt.settle(cc.id, "partner", "rep-b", "Mine").why, "pt_why_role");
    assert.ok(pt.settle(cc.id, "partner", "johnny", "Contoso introduced the customer before our deal").ok);
    assert.deepEqual([pt.reg(r1).state, pt.reg(r1).deal], ["converted", nwDirect]);
    assert.equal(pt.prepareStatement(contoso, "2027-02", "ana").why, "pt_why_nothing");
    //    Now linked, Contoso's 120,000.00 counts for its tier: silver is proposed.
    assert.equal(pt.tierReview().find((x) => x.partner === contoso).proposed, "silver");
    // 9. On 13 March Proseware's registration (approved 11 January, 60 days) has ended.
    clock.day = "2027-03-13";
    assert.deepEqual(pt.sweep(), { expired: 1, found: 0 });
    assert.equal(pt.reg(r7).state, "expired");
    return { clock, crm, deals, pt, ids: { contoso, litware, fabrikam, grace, vic, lee, tom, r1, r2, r3, r4, r5, sL: sL.id, sC: sC.id } };
}
test("CRM-06 on LynkCRM alone: onboarding, registrations, conflicts, protection honoured, fees rounded once and paid on confirmation, the portal", () => {
    const { pt, ids } = quarter();
    // 10. Paid through the payment partner, counted only on its confirmation (LynkCRM alone: no books to wait for).
    const pay = pt.pay(ids.sL, "johnny");
    assert.ok(pay.ok, pay.why);
    assert.equal(pt.statement(ids.sL).state, "sent");
    assert.equal(pt.paidConfirmed("no-such-ref", "2027-03-20").why, "pt_why_state");
    assert.ok(pt.paidConfirmed(pay.id, "2027-03-20").ok);
    assert.equal(pt.statement(ids.sL).state, "paid");
    assert.equal(pt.paidConfirmed(pay.id, "2027-03-20").why, "pt_why_state", "a confirmation counts once");
    // 11. The portal (PRT-002, partner portal): Grace sees Contoso's records only.
    const g = pt.portal(ids.grace);
    assert.ok(g.ok);
    if (g.ok) {
        assert.deepEqual(g.view.registrations.map((r) => r.id).sort(), [ids.r1, pt.regs.find((r) => r.customer.name === "Proseware (sample)").id].sort());
        assert.deepEqual(g.view.statements.map((s) => [s.month, s.total, s.state]), [["2027-02", 600_000, "approved"]]);
        assert.deepEqual([g.view.tier, g.view.benefits.protection_days], ["registered", 60]);
        assert.ok(!JSON.stringify(g.view).includes("Litware"), "nothing of another partner");
    }
    const v = pt.portal(ids.vic);
    assert.ok(v.ok && v.view.statements.length === 0, "view only sees no statements");
    assert.equal(pt.portalRegistration(ids.grace, ids.r3).ok, false, "another partner's registration is refused");
    assert.equal(pt.portal(ids.tom).ok, false, "a declined applicant sees nothing");
    //    Litware's view shows R4 rejected with its reason, never who registered it or the business's notes.
    const l = pt.portal(ids.lee);
    assert.ok(l.ok);
    if (l.ok)
        assert.deepEqual(l.view.registrations.find((r) => r.id === ids.r4).reason, "existing_registration");
    //    Every look and action is logged, refusals included.
    const refused = pt.log.filter((x) => !x.ok).map((x) => [x.who, x.what]);
    for (const x of [[ids.grace, "registration"], [ids.vic, "register"], [ids.tom, "see"], [ids.grace, "invite"]])
        assert.ok(refused.some((y) => y[0] === x[0] && y[1] === x[1]), JSON.stringify(x));
    assert.ok(pt.log.some((x) => x.who === ids.grace && x.what === "see" && x.ok));
    //    Grace registered R1 and R7 (allowed) and Northwind again (refused as a double): each once in the log, with its result.
    assert.deepEqual(pt.log.filter((x) => x.who === ids.grace && x.what === "register").map((x) => x.ok), [true, false, true]);
    assert.equal(ptKey("Northwind (Sample) Ltd.", "gb"), ptKey("northwind (sample)", "GB"));
});
test("CRM-06 joined with LynkAcc: each statement posted once for a second person, paid only once the books have it, cleared on confirmation", () => {
    const { pt, ids } = quarter();
    const books = new LiveBooks([{ id: "johnny", role: "owner" }, { id: "ana", role: "manager" }, { id: "acc", role: "manager" }]);
    assert.equal(pt.post(ids.sL, books, "cam").why, "pt_why_role");
    const j = pt.post(ids.sL, books, "ana");
    assert.ok(j.ok, j.why);
    assert.equal(j.value, 800_002);
    assert.equal(pt.post(ids.sL, books, "ana").why, "pt_why_state", "posted once");
    assert.equal(pt.pay(ids.sL, "johnny", books).why, "pt_why_not_in_books", "paid only once the journal is approved in LynkAcc");
    assert.equal(books.approvePending(j.id, "ana").why, "acl_why_own");
    assert.ok(books.approvePending(j.id, "acc").ok);
    assert.ok(books.gl.posted(`prt:${ids.sL}`));
    //    Litware 800,002 on 6370 and 2460.
    assert.equal(books.balance("6370"), 800_002);
    assert.equal(books.balance("2460"), 800_002);
    const jc = pt.post(ids.sC, books, "ana");
    assert.ok(books.approvePending(jc.id, "johnny").ok);
    //    800,002 + Contoso 600,000 = 1,400,002 owed to partners, and the engine agrees with the books.
    assert.equal(books.balance("2460"), 1_400_002);
    assert.equal(pt.payableOpen(), books.balance("2460"));
    const pay = pt.pay(ids.sL, "johnny", books);
    assert.ok(pay.ok, pay.why);
    assert.equal(books.balance("2460"), 1_400_002, "nothing leaves the payable before the partner confirms");
    assert.ok(pt.paidConfirmed(pay.id, "2027-03-20", books).ok);
    //    1,400,002 - 800,002 = 600,000 still owed to Contoso; the bank paid out 800,002.
    assert.equal(books.balance("2460"), 600_000);
    assert.equal(books.balance("1020"), -800_002);
    assert.equal(pt.payableOpen(), books.balance("2460"));
    assert.equal(books.partnerFeesPaid({ date: "2027-03-20", ref: pay.id, amount: 800_002, by: "partner" }).why, "acl_why_twice", "a payment clears once");
    //    LynkAcc's door: frozen copies, newest state.
    const rows = pt.accRows();
    assert.ok(Object.isFrozen(rows) && Object.isFrozen(rows[0]));
    assert.deepEqual(rows.map((r) => [r.partner, r.month, r.total, r.state]), [["Litware Services (sample)", "2027-02", 800_002, "paid"], ["Contoso Partners (sample)", "2027-02", 600_000, "posted"]]);
});

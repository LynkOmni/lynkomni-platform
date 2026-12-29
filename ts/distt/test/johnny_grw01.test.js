/** Johnny's task GRW-01 (catalog/requirements.v1.json): "Account-based campaign". Johnny runs marketing operations at Microsoft with
 *  invented sample people and companies: a brand kit, a landing page and a form with consent, each made, reviewed and approved by two
 *  different people and kept as versions; an account-based programme for 200 accounts in three tiers scored from page visits, forms,
 *  meetings and campaign signals. Passes when: the form records consent; pages are versioned and approved; it works standalone.
 *  Proves CNT-001 and MKT-001. Every expected figure is worked by hand beside it (TST-001). The first three tests use LynkGrow's
 *  growth engine alone; the fourth joins LynkGrow's campaigns and LynkCRM's leads and deals. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveGrowth, gwContrast, gwGrowDoor, gwGrowSignals, gwSegmentDoor, gwDealsDoor } from "../src/growthlive.js";
import { LiveGrow, grOutbox, grDomainCheck, grLeadsDoor } from "../src/growlive.js";
import { LiveCRM } from "../src/crmlive.js";
import { LiveLeads } from "../src/leadlive.js";
import { LiveDeals } from "../src/deallive.js";
const PEOPLE = [
    { id: "grace", name: "Grace (owner)", role: "owner", business: "fabrikam" }, { id: "ana", name: "Ana (manager)", role: "manager", business: "fabrikam" },
    { id: "kofi", name: "Kofi (manager)", role: "manager", business: "fabrikam" }, { id: "johnny", name: "Johnny (staff)", role: "staff", business: "fabrikam" },
    { id: "zoe", name: "Zoe (another business)", role: "owner", business: "contoso" },
];
const DAY = 1440;
let clock = 0;
/** Day d at hh:mm, in minutes. */
const at = (d, h = 10, m = 0) => { clock = d * DAY + h * 60 + m; };
const KIT = { colours: { primary: "#4b2bbf", text: "#1a1a2e", background: "#ffffff", accent: "#0f766e" }, heading: "Montserrat", body: "Inter", logo: "fabrikam-logo.webp", avoid: ["cheap"] };
const FORM = { fields: [{ name: "name", required: true }, { name: "email", required: true }, { name: "company", required: false }, { name: "job_title", required: false }],
    consents: [{ channel: "email", text: "Email me about Fabrikam events (sample)." }, { channel: "sms", text: "Text me reminders (sample)." }], thanks: "Thank you (sample)." };
const page = (kit, form, heading = "Spring demo days (sample)") => ({ slug: "spring-demo-days", lang: "en", kit, privacy: "/legal/privacy",
    blocks: [{ kind: "heading", text: heading }, { kind: "text", text: "See it live in your city (sample)." }, { kind: "form", form }, { kind: "button", text: "Save my seat" }] });
/** A growth engine with an approved kit, form and page (made by Ana, approved by Kofi or Grace). */
function ready(G, body = FORM) {
    const kit = G.make("kit", "Fabrikam 2027", KIT, "ana").id;
    G.submit("kit", kit, "ana");
    G.approve("kit", kit, "grace");
    const form = G.make("form", "Demo sign-up", body, "ana").id;
    G.submit("form", form, "ana");
    G.approve("form", form, "kofi");
    const pg = G.make("page", "Spring demo days", page(kit, form), "ana").id;
    G.submit("page", pg, "ana");
    G.approve("page", pg, "kofi");
    return { kit, form, pg };
}
test("GRW-01 on its own: brand kit, form and landing page are made, approved by someone else, versioned and put back", () => {
    at(100);
    const G = new LiveGrowth(PEOPLE, "fabrikam", () => clock);
    // Contrast (WCAG 2.2): L = 0.2126 R + 0.7152 G + 0.0722 B on linearised channels; ratio (L1 + 0.05) / (L2 + 0.05), times 100, rounded down.
    // #767676 on white: channel 0x76 = 118/255 = 0.4627, linear ((0.4627 + 0.055) / 1.055)^2.4 = 0.1812, ratio 1.05 / 0.2312 = 4.54 -> 454.
    // #777777 on white: 119/255 = 0.4667, linear 0.1845, ratio 1.05 / 0.2345 = 4.47 -> 447, below 450.
    assert.equal(gwContrast("#767676", "#ffffff"), 454);
    assert.equal(gwContrast("#777777", "#ffffff"), 447);
    assert.equal(gwContrast("#1a1a2e", "#ffffff"), 1705);
    assert.equal(gwContrast("#ffffff", "#4b2bbf"), 876);
    assert.equal(G.make("kit", "x", KIT, "johnny").why, "rights", "staff have no LynkGrow rights");
    const bad = G.make("kit", "Grey", { ...KIT, colours: { ...KIT.colours, text: "#777777" } }, "ana").id;
    assert.equal(G.submit("kit", bad, "ana").why, "kit_contrast");
    assert.ok(G.edit("kit", bad, { ...KIT, heading: "Comic Sans" }, "ana").ok);
    assert.equal(G.submit("kit", bad, "ana").why, "kit_font", "only registered fonts");
    const kit = G.make("kit", "Fabrikam 2027", KIT, "ana").id;
    assert.ok(G.submit("kit", kit, "ana").ok);
    assert.equal(G.approve("kit", kit, "ana").why, "own", "the maker never approves");
    assert.equal(G.approve("kit", kit, "zoe").why, "rights", "another business");
    assert.ok(G.approve("kit", kit, "grace").ok);
    // A page needs an approved form: the form is still a draft.
    const form = G.make("form", "Demo sign-up", FORM, "ana").id;
    const pg = G.make("page", "Spring demo days", page(kit, form), "ana").id;
    assert.equal(G.submit("page", pg, "ana").why, "page_form");
    assert.equal(G.make("form", "No contact", { ...FORM, fields: [{ name: "name", required: true }] }, "ana").ok, true);
    assert.equal(G.submit("form", G.forms[1].id, "ana").why, "form_contact", "an email or a phone is needed");
    assert.ok(G.submit("form", form, "ana").ok);
    assert.ok(G.approve("form", form, "kofi").ok);
    // Claims, the kit's own words, a missing privacy notice and a bad address are all refused before review.
    assert.ok(G.edit("page", pg, { ...page(kit, form), blocks: [{ kind: "heading", text: "Guaranteed results" }, { kind: "form", form }] }, "ana").ok);
    assert.equal(G.submit("page", pg, "ana").why, "page_claim");
    assert.ok(G.edit("page", pg, page(kit, form, "Cheap seats left"), "ana").ok);
    assert.equal(G.submit("page", pg, "ana").why, "page_avoid");
    assert.ok(G.edit("page", pg, { ...page(kit, form), privacy: "" }, "ana").ok);
    assert.equal(G.submit("page", pg, "ana").why, "page_privacy");
    assert.ok(G.edit("page", pg, { ...page(kit, form), slug: "Spring_Demo" }, "ana").ok);
    assert.equal(G.submit("page", pg, "ana").why, "page_slug");
    assert.ok(G.edit("page", pg, page(kit, form), "ana").ok);
    assert.ok(G.submit("page", pg, "ana").ok);
    assert.equal(G.edit("page", pg, page(kit, form), "ana").why, "in_review", "nothing changes while it is reviewed");
    assert.equal(G.sendBack("page", pg, "kofi", " ").why, "reason");
    assert.ok(G.sendBack("page", pg, "kofi", "Shorter heading").ok);
    assert.ok(G.submit("page", pg, "ana").ok);
    assert.ok(G.approve("page", pg, "kofi").ok);
    const P = G.page(pg);
    assert.equal(P.live, 1);
    assert.equal(P.versions.length, 1, "edits to a draft stay in the same version");
    // Version 2: an edit after approval is a new draft; version 1 stays live and unchanged until version 2 is approved.
    const v1print = P.versions[0].print;
    assert.equal(G.edit("page", pg, page(kit, form, "Spring demo days 2027 (sample)"), "ana").value, 2);
    assert.equal(P.live, 1);
    assert.equal(P.versions[0].print, v1print);
    assert.equal(G.view("spring-demo-days").n, 1, "visitors still see version 1");
    G.submit("page", pg, "ana");
    assert.ok(G.approve("page", pg, "kofi").ok);
    assert.equal(P.live, 2);
    assert.equal(G.view("spring-demo-days").body.blocks[0].text, "Spring demo days 2027 (sample)");
    // An approver puts version 1 back; nothing is rewritten.
    assert.equal(G.putBack("page", pg, 1, "johnny").why, "rights");
    assert.ok(G.putBack("page", pg, 1, "grace").ok);
    assert.equal(P.live, 1);
    assert.equal(P.versions[1].state, "approved");
    assert.equal(G.edit("page", pg, page(kit, form), "ana").value, 3, "the next change is version 3");
    // A kit or form in use by a live page is never retired.
    assert.equal(G.retire("kit", kit, "grace").why, "in_use");
    assert.equal(G.retire("form", form, "grace").why, "in_use");
    // Made (13): the grey kit and its edit, the kit, two forms, the page and its five edits, then versions 2 and 3. Sent for review (5):
    // kit, form, page, page again after it was sent back, page version 2. Approved (4): kit, form, page versions 1 and 2.
    // Views counted as totals by version: 1 on version 1 before, 1 on version 2.
    assert.deepEqual(P.versions.map((v) => v.views), [1, 1, 0]);
    assert.deepEqual(["made", "sent_for_review", "approved", "sent_back", "put_back"].map((k) => G.logCount(k)), [13, 5, 4, 1, 1]);
});
test("GRW-01 on its own: the form records consent with its wording, versions and time; email counts only once confirmed", () => {
    at(100);
    const G = new LiveGrowth(PEOPLE, "fabrikam", () => clock), { form, pg } = ready(G);
    // A filled trap field is a bot: dropped silently and counted.
    assert.ok(G.send("spring-demo-days", { name: "Bot", email: "x@bots.example" }, ["email"], "http://spam").ok);
    assert.equal(G.bots, 1);
    assert.equal(G.subs.length, 0);
    assert.equal(G.send("spring-demo-days", { email: "a@x.example" }, []).why, "need_name");
    assert.equal(G.send("spring-demo-days", { name: "A", email: "not-an-email" }, []).why, "bad_email");
    assert.equal(G.send("spring-demo-days", { name: "A", email: "a@x.example" }, ["push"]).why, "form_consent", "only the consents the form offers");
    // Amina ticks email and text: text counts at once, email waits for her confirmation.
    const r = G.send("spring-demo-days", { name: "Amina (sample)", email: "Amina@Northwind.example", company: "Northwind" }, ["email", "sms"]);
    assert.ok(r.ok);
    assert.equal(r.tokens.length, 1);
    const S = G.subs[0];
    assert.deepEqual(S.consents.map((c) => [c.channel, c.state, c.formVersion, c.page, c.pageVersion, c.at]), [["email", "pending", 1, pg, 1, clock], ["sms", "given", 1, pg, 1, clock]]);
    assert.equal(S.consents[0].wording.length, 64, "the exact wording's fingerprint");
    assert.equal(G.consentOf("amina@northwind.example", "email"), "pending");
    at(101, 9); // 23 hours later, inside 72
    assert.ok(G.confirm(r.tokens[0]).ok);
    assert.equal(G.consentOf("amina@northwind.example", "email"), "given");
    assert.equal(G.confirm(r.tokens[0]).why, "token", "a link works once");
    // Ben sends without ticking anything: no consent at all, and the form still goes through (consent is never a condition).
    assert.ok(G.send("spring-demo-days", { name: "Ben (sample)", email: "ben@sample.example" }, []).ok);
    assert.equal(G.consentOf("ben@sample.example", "email"), "none");
    // Ben sends again 4 minutes later and ticks email: one person, merged, a new pending consent.
    clock += 4;
    const again = G.send("spring-demo-days", { name: "Ben (sample)", email: "ben@sample.example" }, ["email"]);
    assert.equal(again.merged, true);
    assert.equal(G.subs.length, 2);
    assert.equal(G.subs[1].merged, 1);
    // He confirms 73 hours later: too late, the consent stays pending.
    clock += 73 * 60;
    assert.equal(G.confirm(again.tokens[0]).why, "token_old");
    assert.equal(G.consentOf("ben@sample.example", "email"), "pending");
    // A form change is a new version; consents keep the version they were given on.
    assert.ok(G.edit("form", form, { ...FORM, consents: [{ channel: "email", text: "Email me about events and offers (sample)." }] }, "ana").ok);
    G.submit("form", form, "ana");
    G.approve("form", form, "grace");
    G.send("spring-demo-days", { name: "Chen (sample)", email: "chen@sample.example" }, ["email"]);
    assert.equal(G.subs[2].consents[0].formVersion, 2);
    assert.notEqual(G.subs[2].consents[0].wording, S.consents[0].wording, "a different wording has a different fingerprint");
    assert.equal(G.withdraw("amina@northwind.example", "email").value, 1);
    assert.equal(G.consentOf("amina@northwind.example", "email"), "withdrawn");
    // Log: Amina 2 consents, Ben 1, Chen 1, Amina's withdrawal 1 = 5 consent lines; 1 confirmed; 3 submitted; 1 merged; 1 bot.
    assert.deepEqual(["consent", "confirmed", "submitted", "merged", "bot"].map((k) => G.logCount(k)), [5, 1, 3, 1, 1]);
});
test("GRW-01 on its own: an account-based programme for 200 accounts in three tiers", () => {
    at(10);
    const G = new LiveGrowth(PEOPLE, "fabrikam", () => clock), { pg } = ready(G);
    void pg;
    // 205 typed rows: accounts 1 to 20 tier 1, 21 to 80 tier 2, 81 to 200 tier 3, and 5 problem rows kept with their reasons.
    const rows = Array.from({ length: 200 }, (_, k) => { const i = k + 1; return { name: `Account ${i} (sample)`, domain: `acct${i}.example`, tier: i <= 20 ? 1 : i <= 80 ? 2 : 3, owner: i % 2 ? "ana" : "kofi" }; });
    rows.push({ name: "Free mail", domain: "gmail.com", tier: 1, owner: "ana" }, { name: "Twice", domain: "acct7.example", tier: 1, owner: "ana" }, { name: "Tier four", domain: "acct999.example", tier: 4, owner: "ana" }, { name: "Not a domain", domain: "not a domain", tier: 2, owner: "ana" }, { name: "Nobody", domain: "acct998.example", tier: 3, owner: "max" });
    const imp = G.importAccounts(rows, "ana");
    assert.equal(imp.value, 200);
    assert.deepEqual(imp.problems, [{ row: 201, why: "account_free_mail" }, { row: 202, why: "account_twice" }, { row: 203, why: "account_tier" }, { row: 204, why: "account_domain" }, { row: 205, why: "account_owner" }]);
    // Buying groups: tier 1 five roles, tier 2 three, tier 3 one = 20 x 5 + 60 x 3 + 120 = 400 people.
    const T1 = ["decision_maker", "champion", "influencer", "user", "blocker"], T2 = ["decision_maker", "champion", "user"];
    const who = (i, r) => `${r}@acct${i}.example`;
    for (let i = 1; i <= 200; i++)
        for (const r of i <= 20 ? T1 : i <= 80 ? T2 : ["champion"])
            assert.ok(G.setRole(who(i, r), r, "ana").ok);
    assert.equal(G.roles.size, 400);
    assert.equal(G.setRole("someone@gmail.com", "champion", "ana").why, "no_account", "free mail never matches an account");
    assert.equal(G.accountOf("cto@eu.acct5.example").domain, "acct5.example", "a subdomain belongs to its account");
    // Day -81: account 91's champion sends the form. The end is day 13 at 18:00, so the 90-day window starts on day -77 at 18:00
    // (13 - 90 = -77): day -81 is before it and never counts.
    at(-81, 9);
    G.send("spring-demo-days", { name: "Old (sample)", email: who(91, "champion") }, []);
    // Day 10, from 10:00: accounts 1 to 10, the decision maker and the champion each view the page (2) and send the form (20) = 22 each, 44 an account.
    at(10, 10);
    for (let i = 1; i <= 10; i++)
        for (const r of ["decision_maker", "champion"]) {
            G.view("spring-demo-days", who(i, r));
            clock++;
            G.send("spring-demo-days", { name: `${r} ${i} (sample)`, email: who(i, r) }, r === "decision_maker" ? ["email", "sms"] : ["email"]);
            clock++;
        }
    // Day 11: accounts 1 to 5. Two meetings with the decision maker: 25 + 25, capped at 30 a person a day, so 30.
    // The champion views the page again: 2. The influencer views (2) and sends the form (20): 22. The day adds 54: 44 + 54 = 98.
    at(11, 10);
    for (let i = 1; i <= 5; i++) {
        G.meeting(who(i, "decision_maker"), "ana");
        G.meeting(who(i, "decision_maker"), "kofi");
        G.view("spring-demo-days", who(i, "champion"));
        G.view("spring-demo-days", who(i, "influencer"));
        G.send("spring-demo-days", { name: `influencer ${i} (sample)`, email: who(i, "influencer") }, []);
    }
    // Day 12: tier 2 accounts 21 to 50 and tier 3 accounts 81 to 90: the champion views the page once, 2 each. Someone on free mail sends the form: no account.
    at(12, 10);
    for (let i = 21; i <= 50; i++)
        G.view("spring-demo-days", who(i, "champion"));
    for (let i = 81; i <= 90; i++)
        G.view("spring-demo-days", who(i, "champion"));
    G.send("spring-demo-days", { name: "Free (sample)", email: "someone@gmail.com" }, ["email"]);
    assert.equal(G.meeting("someone@gmail.com", "ana").why, "no_account");
    at(13, 18);
    const B = new Map(G.board().map((a) => [a.domain, a]));
    assert.equal(B.get("acct1.example").score, 98);
    assert.equal(B.get("acct6.example").score, 44);
    assert.equal(B.get("acct21.example").score, 2);
    assert.equal(B.get("acct91.example").score, 0, "outside the 90-day window");
    assert.deepEqual(B.get("acct1.example").roles, ["champion", "decision_maker", "influencer"]);
    assert.deepEqual([B.get("acct1.example").stage, B.get("acct6.example").stage, B.get("acct21.example").stage, B.get("acct51.example").stage], ["qualified", "engaged", "aware", "target"]);
    // Only a qualified account becomes an opportunity, by an approver, with a deal reference.
    assert.equal(G.markOpportunity("acct6.example", "DEAL-6", "grace").why, "not_qualified");
    assert.equal(G.markOpportunity("acct1.example", "", "grace").why, "deal");
    assert.equal(G.markOpportunity("acct1.example", "DEAL-1", "johnny").why, "rights");
    assert.ok(G.markOpportunity("acct1.example", "DEAL-1", "grace").ok);
    // The programme: all 200 accounts, plays for tiers 1 and 2; made by Ana, approved by Kofi.
    const P = G.makeProgramme("FY27 top accounts (sample)", rows.slice(0, 200).map((r) => r.domain), [1, 2], "ana").id;
    assert.equal(G.launchProgramme(P, "grace").why, "not_approved");
    G.submitProgramme(P, "ana");
    assert.equal(G.approveProgramme(P, "ana").why, "own");
    assert.ok(G.approveProgramme(P, "kofi").ok);
    const L = G.launchProgramme(P, "grace");
    assert.ok(L.ok);
    assert.equal(L.value, 0, "standalone: nothing is handed to a campaign and nobody is contacted");
    // By tier: tier 1 = 1 opportunity + 4 qualified (98 each) + 5 engaged (44 each) + 10 target; score 5 x 98 + 5 x 44 = 490 + 220 = 710.
    // Tier 2 = 30 aware (2 each = 60) + 30 target. Tier 3 = 10 aware (2 each = 20) + 110 target (account 91's old form never counts).
    const rep = G.report(P);
    assert.deepEqual(rep.map((t) => [t.tier, t.accounts, t.score, t.stages.target, t.stages.aware, t.stages.engaged, t.stages.qualified, t.stages.opportunity]), [[1, 20, 710, 10, 0, 5, 4, 1], [2, 60, 60, 30, 30, 0, 0, 0], [3, 120, 20, 110, 10, 0, 0, 0]]);
    // Page views: day 10 20 people, day 11 10 (champions and influencers of 1 to 5), day 12 40 = 70, all on version 1.
    assert.equal(G.page(G.pages[0].id).versions[0].views, 70);
    // Forms: 1 old + 20 on day 10 + 5 on day 11 + 1 free mail = 27 submissions; the decision makers' text consent is given at once (10).
    assert.equal(G.subs.length, 27);
    assert.equal(G.subs.flatMap((s) => s.consents).filter((c) => c.channel === "sms" && c.state === "given").length, 10);
    assert.equal(G.subs.flatMap((s) => s.consents).filter((c) => c.channel === "email" && c.state === "pending").length, 21, "20 on day 10 and 1 free mail: waiting for confirmation");
    assert.ok(G.closeProgramme(P, "grace").ok);
    assert.equal(G.programme(P).state, "closed");
});
test("GRW-01 joined: the form feeds LynkGrow's audience and LynkCRM's leads, campaign signals score accounts, tiers become segments, deals are real", () => {
    at(10);
    const TEAM = [{ id: "ana", role: "manager", team: "growth" }, { id: "grace", role: "owner", team: "growth" }];
    const crm = new LiveCRM(TEAM, () => "2027-01-04"), leads = new LiveLeads(crm, () => "2027-01-04T08:00Z"), deals = new LiveDeals(crm, TEAM);
    leads.setMembers([{ id: "ana", langs: ["en"], products: [], capacity: 50 }]);
    leads.setRules([], "ana");
    const grow = new LiveGrow(PEOPLE, "fabrikam", () => clock, grOutbox(), grDomainCheck(new Set()), null, grLeadsDoor(leads));
    const G = new LiveGrowth(PEOPLE, "fabrikam", () => clock, gwGrowDoor(grow), gwGrowSignals(grow), gwSegmentDoor(grow), gwDealsDoor(deals));
    // Joined, LynkCRM's leads need the person's country: a form without it is refused before review.
    const noCountry = G.make("form", "No country", FORM, "ana").id;
    assert.equal(G.submit("form", noCountry, "ana").why, "form_needs");
    ready(G, { ...FORM, fields: [...FORM.fields, { name: "country", required: true }] });
    G.importAccounts([{ name: "Northwind (sample)", domain: "northwind.example", tier: 1, owner: "ana" }, { name: "Tailspin (sample)", domain: "tailspin.example", tier: 2, owner: "kofi" }], "ana");
    G.setRole("amina@northwind.example", "decision_maker", "ana");
    G.setRole("ben@northwind.example", "champion", "ana");
    G.setRole("lee@tailspin.example", "champion", "ana");
    // Amina's form: she joins LynkGrow with only text consent (email waits for her confirmation) and becomes one lead in LynkCRM.
    const r = G.send("spring-demo-days", { name: "Amina (sample)", email: "amina@northwind.example", company: "Northwind", country: "RW" }, ["email", "sms"]);
    const k = grow.keyFor("amina@northwind.example");
    assert.deepEqual(Object.keys(grow.contacts.get(k).consents), ["sms"]);
    assert.equal(grow.why(k, "email"), "no_consent", "email not until she confirms");
    G.confirm(r.tokens[0]);
    assert.equal(grow.why(k, "email"), null, "confirmed: email may now be sent");
    assert.equal(leads.leads.length, 1);
    assert.deepEqual([leads.leads[0].touches[0].source, leads.leads[0].touches[0].campaign], ["form", "Spring demo days"]);
    // Campaign signals from LynkGrow: Ben opens (1) and clicks (3) twice; Lee replies (10). The form counts once (20), from the page.
    grow.addContacts([{ key: "ben", name: "Ben (sample)", email: "ben@northwind.example" }, { key: "lee", name: "Lee (sample)", email: "lee@tailspin.example" }], "ana");
    grow.event("ben", "opened", "C1");
    grow.event("ben", "clicked", "C1");
    grow.event("ben", "clicked", "C1");
    grow.event("lee", "replied", "C1");
    const B = new Map(G.board().map((a) => [a.domain, a]));
    // Northwind: Amina 20 (form) + Ben 1 + 3 + 3 = 27; Tailspin: Lee 10.
    assert.equal(B.get("northwind.example").score, 27);
    assert.equal(B.get("tailspin.example").score, 10);
    assert.deepEqual(B.get("northwind.example").roles, ["champion", "decision_maker"]);
    // A meeting each with Amina and Ben on the next two days: 27 + 25 + 25 = 77, then Ben views the page twice (2 + 2) = 81: qualified.
    at(11);
    G.meeting("amina@northwind.example", "ana");
    at(12);
    G.meeting("ben@northwind.example", "ana");
    G.view("spring-demo-days", "ben@northwind.example");
    G.view("spring-demo-days", "ben@northwind.example");
    assert.equal(G.board().find((a) => a.domain === "northwind.example").stage, "qualified");
    // The opportunity needs a deal that exists in LynkCRM.
    assert.equal(G.markOpportunity("northwind.example", "LODEAL-0000-0000-0000", "grace").why, "deal_missing");
    const acct = crm.addAccount({ name: "Northwind (sample)", country: "RW" }, "ana").id;
    deals.savePipeline({ id: "P1", name: "New business", chances: {}, exit: {}, playbook: {} }, "grace");
    deals.open({ name: "Northwind rollout (sample)", account: acct, pipeline: "P1", amount: 5_000_000, currency: "USD", close: "2027-03-31" }, "ana");
    assert.ok(G.markOpportunity("northwind.example", deals.deal(1).id, "grace").ok);
    // Launch: tier 1 and 2 plays become static segments in LynkGrow of the people known there; nobody is contacted by the launch.
    const P = G.makeProgramme("Northwind and Tailspin (sample)", ["northwind.example", "tailspin.example"], [1, 2], "ana").id;
    G.submitProgramme(P, "ana");
    G.approveProgramme(P, "grace");
    const sent = grow.outbox.count;
    const L = G.launchProgramme(P, "grace");
    assert.equal(L.value, 3, "Amina and Ben for tier 1, Lee for tier 2");
    assert.deepEqual(Object.keys(G.programme(P).segments), ["1", "2"]);
    assert.equal(grow.members(G.programme(P).segments["1"]).length, 2);
    assert.equal(grow.outbox.count, sent, "a launch sends nothing; a campaign on the segment is checked and approved as usual");
});

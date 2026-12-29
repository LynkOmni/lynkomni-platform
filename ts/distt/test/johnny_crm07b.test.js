/** Johnny's task CRM-07B (catalog/requirements.v1.json): "Customer data under purpose limits". Johnny manages customer data at Microsoft
 *  with invented sample people. One person is kept in LynkCRM, LynkGrow and a form; what they do is collected for a purpose; an audience
 *  is used; a country's rule is reviewed; people ask for their data. Passes when merges are reversible and reviewed, nothing is
 *  activated outside its purpose, and country rules count only after legal review. Proves CDP-001, CDP-002 and PRV-001. Every expected
 *  figure is worked by hand beside it (TST-001). Times are minutes; day 0 is 11 January 2027. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveCRM } from "../src/crmlive.js";
import { LiveGrow, grCrmDoor, grOutbox } from "../src/growlive.js";
import { LiveCustomerData, cdCrmSource, cdGrowHandover, cdGrowSource, cdLevel, cdScore } from "../src/cdplive.js";
import { CUSTOMER_DATA } from "../src/customerdata.generated.js";
const PEOPLE = [{ id: "owner", role: "owner" }, { id: "johnny", role: "manager" }, { id: "ana", role: "staff" }, { id: "kofi", role: "auditor" }];
const DAY = 1440, START = Math.round(Date.parse("2027-01-11T08:00:00Z") / 60000);
const crmRef = (key) => ({ source: "crm", key }), gRef = (key) => ({ source: "grow", key }), fRef = (key) => ({ source: "forms", key });
/** A form source kept by hand: the third service, with its own records and withdrawal. */
function formSource(rows) {
    return { id: "forms", records: () => [...rows.values()], resolve: (k) => (rows.has(k) ? k : null), consents: (k) => rows.get(k)?.consents ?? [], stopped: () => false, copy: (k) => ({ ...rows.get(k) }),
        correct: (k, f, v) => { const r = rows.get(k); if (!r)
            return false; r[f] = v; return true; }, erase: (k) => { rows.delete(k); return []; } };
}
function setUp() {
    const clock = { t: START }, day = () => new Date(clock.t * 60000).toISOString().slice(0, 10), crm = new LiveCRM(PEOPLE, day);
    const acc = (name, country) => crm.addAccount({ name, country }, "ana").id, con = (name, email, phone, account) => crm.addContact({ name, email, phone, accounts: [{ account, role: "" }] }, "ana").id;
    const contoso = acc("Contoso Ltd", "US"), fabrikam = acc("Fabrikam GmbH", "DE");
    const avery = con("Avery Brooks", "avery@contoso.example", "+1 425 555 0101", contoso), morgan = con("Morgan Diaz", "info@contoso.example", "+1 425 555 0102", contoso), robin = con("Robin Hale", "robin@fabrikam.example", "+49 30 5550 1030", fabrikam);
    const box = grOutbox(), grow = new LiveGrow(PEOPLE.map((p) => ({ ...p, name: p.id, business: "b" })), "b", () => clock.t, box, undefined, grCrmDoor(crm));
    const all = { email: "asked", sms: "asked", push: "asked" };
    grow.addContacts([
        { key: "g1", name: "Avery Brooks", email: "Avery@Contoso.example", country: "US", app: true, consent: all }, // the same person as in LynkCRM
        { key: "g2", name: "M. Diaz", email: "info@contoso.example", phone: "+1 (425) 555-0102", country: "US", consent: all }, // a shared mailbox, the same phone
        { key: "g3", name: "Sam Okoro", email: "robin@fabrikam.example", country: "DE", consent: all }, // Robin's email, another name
        { key: "g4", name: "Robin Hale", email: "robin.hale@home.example", phone: "+49 30 5550 1030", country: "DE", consent: all },
        { key: "g5", name: "Lena Fox", email: "lena@fox.example", country: "FR", consent: all }
    ], "johnny");
    const forms = new Map([["f1", { key: "f1", name: "Avery Brooks", email: "avery.brooks@home.example", phone: "+1 425 555 0101", org: "Contoso Ltd", country: "US", consents: [] }]]);
    const law = new Map(), X = new LiveCustomerData(PEOPLE, [cdCrmSource(crm, (k) => law.get(k) ?? []), cdGrowSource(grow), formSource(forms)], () => clock.t, cdGrowHandover(grow));
    return { clock, crm, grow, box, forms, law, X, contoso, fabrikam, avery, morgan, robin };
}
test("CRM-07B, people: matches show their evidence, a person joins, a join is undone exactly", () => {
    const { clock, crm, grow, forms, X, avery, morgan, robin } = setUp(), before = JSON.stringify([crm.contacts, [...grow.contacts], [...forms]]);
    // 1. The evidence, added by hand: email 60, phone 40, name 25, organisation 15, other name -30, other country -15.
    const m = X.matches(), see = (a, b) => m.find((x) => (x.a.key === a.key && x.b.key === b.key) || (x.a.key === b.key && x.b.key === a.key));
    //    Avery, LynkCRM and LynkGrow: 60 + 25 = 85, sure. LynkCRM and the form: 40 + 25 + 15 = 80, likely. LynkGrow and the form: only the
    //    name, 25: never offered. Morgan: the shared mailbox counts 0, so 40 for the phone alone (M. Diaz shares a word), possible.
    //    Robin and Sam Okoro: 60 - 30 = 30, never offered. Robin twice: 40 + 25 = 65, likely.
    assert.deepEqual([see(crmRef(avery), gRef("g1")), see(crmRef(avery), fRef("f1")), see(crmRef(morgan), gRef("g2")), see(crmRef(robin), gRef("g4"))].map((x) => [x.score, x.level, x.evidence]), [[85, "sure", ["email", "name"]], [80, "likely", ["phone", "name", "organisation"]], [40, "possible", ["phone"]], [65, "likely", ["phone", "name"]]]);
    assert.equal(m.length, 4);
    assert.equal(see(gRef("g1"), fRef("f1")), undefined);
    assert.equal(see(crmRef(robin), gRef("g3")), undefined);
    assert.deepEqual(m.map((x) => x.score), [85, 80, 65, 40], "surest first");
    assert.equal(X.profiles.length, 0, "nothing joins by itself, however sure");
    assert.equal(cdLevel(39), null);
    assert.equal(cdScore({ key: "", name: "A B", email: "a@x.example", phone: "", org: "", country: "US" }, { key: "", name: "A B", email: "a@x.example", phone: "", org: "", country: "DE" }).score, 70, "85 less 15 for another country");
    // 2. Only an owner or a manager decides; below sure a reason is needed; two records of one service are LynkCRM's own to merge.
    assert.equal(X.join(crmRef(avery), gRef("g1"), "ana").why, "so_why_role");
    assert.equal(X.join(crmRef(avery), gRef("g1"), "kofi").why, "so_why_role");
    assert.ok(X.join(crmRef(avery), gRef("g1"), "johnny").ok);
    assert.equal(X.join(gRef("g1"), crmRef(avery), "johnny").why, "fa_why_state");
    assert.equal(X.join(crmRef(avery), fRef("f1"), "johnny").why, "ct_why_reason");
    assert.ok(X.join(crmRef(avery), fRef("f1"), "johnny", "Same phone, confirmed by Avery on a call").ok);
    assert.deepEqual(X.group(fRef("f1")).map((r) => r.source).sort(), ["crm", "forms", "grow"]);
    assert.equal(X.join(crmRef(avery), gRef("g4"), "johnny", "x").why, "cd_why_same_service", "a second LynkGrow record cannot enter the same person");
    assert.equal(X.matches().length, 2, "joined pairs leave the list");
    assert.equal(JSON.stringify([crm.contacts, [...grow.contacts], [...forms]]), before, "a join links; it changes no record");
    // 3. Undone in order, and each step back is exact. After 30 days it is too late.
    const twoJoined = JSON.stringify(X.profiles[0].links.slice(0, 2));
    assert.equal(X.undo(1, "johnny").why, "cd_why_later_join");
    assert.equal(X.undo(2, "ana").why, "so_why_role");
    assert.ok(X.undo(2, "johnny").ok);
    assert.deepEqual([X.profiles.length, JSON.stringify(X.profiles[0].links), X.group(fRef("f1")).length], [1, twoJoined, 1]);
    clock.t += 30 * DAY;
    assert.equal(X.undoOpen(X.joins[0]), true, "the thirtieth day still counts");
    clock.t += 1;
    assert.equal(X.undo(1, "johnny").why, "crl_why_undo_late");
    assert.ok(X.notTheSame(crmRef(morgan), gRef("g2"), "johnny").ok);
    assert.deepEqual(X.matches().map((x) => x.score), [80, 65], "a pair refused never comes back; the undone one is offered again");
    // 4. LynkCRM merges its own two records of Robin: the join follows the one kept, and comes back when LynkCRM undoes its merge.
    const twin = crm.addContact({ name: "Robin Hale", email: "robin@fabrikam.example", accounts: [] }, "ana").id;
    assert.ok(X.join(crmRef(twin), gRef("g4"), "johnny", "Asked Robin").ok);
    assert.ok(crm.merge("contact", [robin, twin], "johnny").ok);
    assert.deepEqual(X.group(gRef("g4")).map((r) => r.key).sort(), [robin, "g4"].sort());
    assert.ok(crm.undo(crm.merges[0].n, "johnny").ok);
    assert.deepEqual(X.group(gRef("g4")).map((r) => r.key).sort(), [twin, "g4"].sort());
});
test("CRM-07B, purposes: collected only with permission, used only for the same purpose, the stricter answer wins", () => {
    const { clock, crm, grow, box, X, avery, robin } = setUp();
    X.join(crmRef(avery), gRef("g1"), "johnny");
    // 1. Without a yes nothing is kept, only counted. A purchase needs no yes: it belongs to the contract. A contact detail is refused.
    assert.equal(X.collect(gRef("g1"), "product_seen", "Surface").why, "cd_why_permission");
    assert.ok(X.collect(crmRef(avery), "bought", "Order 12").ok);
    assert.equal(X.collect(gRef("g1"), "bought", "call +1 425 555 0101").why, "cd_why_about");
    assert.equal(X.collect(gRef("g1"), "bought", "avery@contoso.example").why, "cd_why_about");
    assert.deepEqual([X.events.length, X.refused], [1, { product_seen: 1, bought: 2 }]);
    assert.equal(X.permit(gRef("g1"), "offers", true, " ").why, "cd_why_how");
    assert.equal(X.permit(gRef("g1"), "service", true, "x").why, "cd_why_contract");
    // 2. A yes given in LynkGrow counts for the joined LynkCRM record too. Five people say yes to offers; Lena to improving only.
    for (const k of ["g1", "g2", "g3", "g4"])
        assert.ok(X.permit(gRef(k), "offers", true, "Website choice page").ok);
    X.permit(gRef("g5"), "improve", true, "App settings");
    assert.equal(X.permitted(crmRef(avery), "offers"), true);
    assert.equal(X.permitted(crmRef(avery), "improve"), false, "a yes to offers is not a yes to anything else");
    X.collect(crmRef(avery), "product_seen", "Surface");
    X.collect(gRef("g1"), "product_seen", "Surface");
    for (const k of ["g2", "g3", "g4"]) {
        X.collect(gRef(k), "product_seen", "Surface");
        X.collect(gRef(k), "product_seen", "Surface");
    }
    X.collect(gRef("g5"), "page_seen", "Pricing");
    X.collect(gRef("g5"), "page_seen", "Pricing");
    // 3. An audience has one purpose: a condition from another purpose is refused. Its maker never approves it.
    assert.equal(X.addAudience({ name: "Mixed", purpose: "offers", conditions: [{ kind: "page_seen", min: 1, days: 30 }] }, "ana").why, "cd_why_purpose");
    assert.equal(X.addAudience({ name: "Wrong", purpose: "offers", conditions: [{ kind: "product_seen", min: 0, days: 30 }] }, "ana").why, "cd_why_condition");
    const a = X.addAudience({ name: "Looked at Surface twice", purpose: "offers", conditions: [{ kind: "product_seen", min: 2, days: 30 }] }, "johnny").id, b = X.addAudience({ name: "Pricing readers", purpose: "improve", conditions: [{ kind: "page_seen", min: 2, days: 30 }] }, "ana").id;
    assert.equal(X.activate(a, "campaign", "email", "owner").why, "gr_why_not_approved");
    assert.ok(X.move(a, "in_review", "johnny").ok);
    assert.equal(X.move(a, "approved", "johnny").why, "so_why_own");
    assert.equal(X.move(a, "approved", "ana").why, "so_why_role");
    assert.ok(X.move(a, "approved", "owner").ok);
    X.move(b, "in_review", "ana");
    X.move(b, "approved", "johnny");
    //    Avery saw it once in each service: 1 + 1 = 2, one person. With g2, g3 and g4 that is 4 people.
    assert.deepEqual(X.members(a).length, 4);
    // 4. Never outside its purpose: what was collected to improve the product is refused for a campaign, and the refusal is logged.
    assert.equal(X.activate(b, "campaign", "email", "owner").why, "cd_why_purpose");
    assert.equal(X.activate(a, "product_study", "email", "owner").why, "cd_why_purpose");
    assert.equal(X.activate(a, "campaign", "email", "ana").why, "so_why_role");
    assert.equal(X.activations.length, 0);
    assert.equal(X.log.filter((l) => l.kind === "activation_refused").length, 4);
    // 5. The stricter answer wins: Avery's no to email in LynkCRM stops the joined LynkGrow record; g2 unsubscribed; g3 took the yes back.
    clock.t += DAY;
    crm.consent(avery, "email", false, "ana");
    clock.t += DAY;
    grow.suppress("g2", "unsubscribed", "email", "johnny");
    assert.ok(X.permit(gRef("g3"), "offers", false, "Website choice page").ok);
    assert.equal(X.history(gRef("g3"), "offers").length, 0, "taking back a yes removes what was collected for it at once");
    //    4 people less g3, who is no longer in the audience, = 3: Avery without consent, g2 stopped, g4 ready.
    const p = X.preview(a, "email");
    assert.deepEqual([p.matched, p.ready.map((r) => r.key), p.left], [3, ["g4"], { no_consent: 1, stopped: 1 }]);
    const act = X.activate(a, "campaign", "email", "owner");
    assert.deepEqual([act.ok, act.value], [true, 1]);
    const seg = grow.segments.at(-1);
    assert.deepEqual([seg.name, seg.kind, seg.keys], ["Looked at Surface twice", "static", ["g4"]]);
    assert.equal(box.count, 0, "handing over sends nothing: LynkGrow's own checks and approval still come");
    // 6. Keeping times: offers 365 days, improving 180, purchases 730. Robin's and g2's offers (4) go after 365 days, with Avery's 2.
    assert.deepEqual([X.events.filter((e) => e.purpose === "offers").length, X.events.filter((e) => e.purpose === "improve").length], [6, 2]);
    clock.t = START + 180 * DAY;
    assert.equal(X.tick(), 2);
    clock.t = START + 365 * DAY - 1;
    assert.equal(X.tick(), 0);
    clock.t += 1;
    assert.equal(X.tick(), 6);
    assert.deepEqual(X.events.map((e) => e.kind), ["bought"]);
    assert.ok(X.record(crmRef(robin)));
});
test("CRM-07B, countries and requests: a rule counts only once reviewed; deleting takes two people and stops at a legal hold", () => {
    const { clock, crm, grow, forms, law, X, avery, robin } = setUp();
    X.join(crmRef(avery), gRef("g1"), "johnny");
    X.join(crmRef(avery), fRef("f1"), "johnny", "Confirmed on a call");
    for (const k of ["g1", "g4"]) {
        X.permit(gRef(k), "offers", true, "Website");
        X.collect(gRef(k), "product_seen", "Surface");
    }
    const a = X.addAudience({ name: "Seen", purpose: "offers", conditions: [{ kind: "product_seen", min: 1, days: 60 }] }, "ana").id;
    X.move(a, "in_review", "ana");
    X.move(a, "approved", "johnny");
    // 1. A rule for Germany is written down but not reviewed: nothing changes. Reviewed by someone else, with the lawyer's reference, it counts.
    assert.equal(X.propose({ country: "DE", channels_off: ["email"], keep_days: 40, request_days: 20, source: "" }, "johnny").why, "cd_why_source");
    assert.ok(X.propose({ country: "DE", channels_off: ["email"], keep_days: 40, request_days: 20, source: "Sample law note 7" }, "johnny").ok);
    assert.deepEqual(X.ruleFor("DE"), { channels_off: [], keep_days: null, request_days: 30, reviewed: false });
    assert.deepEqual(X.preview(a, "email").left, {}, "a proposed rule changes nothing");
    assert.equal(X.review("DE", "K. Weber, lawyer", "Letter 2027-14", "johnny").why, "so_why_own");
    assert.equal(X.review("DE", "", "Letter", "owner").why, "cd_why_review");
    assert.equal(X.review("DE", "K. Weber", "Letter 2027-14", "ana").why, "so_why_role");
    assert.ok(X.review("DE", "K. Weber, lawyer", "Letter 2027-14", "owner").ok);
    const p = X.preview(a, "email");
    assert.deepEqual([p.matched, p.left, p.ready.length], [2, { country: 1 }, 1]);
    assert.deepEqual(X.preview(a, "in_app").left, { no_address: 1 }, "only the channel the rule names is off; Robin does not have the app");
    //    Its keeping time tightens what is already there: Robin's event goes after 40 days, not 365; Avery's stays.
    // 2. Requests. Robin's is due in the reviewed 20 days, Avery's in the default 30.
    const see = X.ask(crmRef(avery), "see", "ana").id, rob = X.ask(crmRef(robin), "see", "ana").id;
    assert.deepEqual([X.request(see).due, X.request(rob).due].map((d) => (d - START) / DAY), [30, 20]);
    assert.equal(X.fulfil(see, "ana").why, "cd_why_recognise");
    assert.equal(X.recognise(see, "Code 482913", "ana").why, "cd_why_how", "the code itself is never written down");
    assert.ok(X.recognise(see, "Code sent to the email on file", "ana").ok);
    assert.ok(X.fulfil(see, "ana").ok);
    const copy = X.request(see).answer;
    assert.deepEqual([copy.records.map((r) => r.service).sort(), copy.events.length, copy.permissions.length], [["crm", "forms", "grow"], 1, 1], "all three services in one copy");
    clock.t += 20 * DAY;
    assert.equal(X.late(X.request(rob)), false);
    clock.t += 1;
    assert.equal(X.late(X.request(rob)), true);
    clock.t = START + 40 * DAY;
    assert.equal(X.tick(), 1);
    assert.deepEqual([X.history(gRef("g4"), "offers").length, X.history(gRef("g1"), "offers").length], [0, 1]);
    const fix = X.ask(crmRef(avery), "correct", "ana", { phone: "+1 425 555 0199", secret: "x" }).id;
    assert.equal(X.ask(crmRef(robin), "correct", "ana", {}).why, "cd_why_change");
    X.recognise(fix, "Known on the phone", "ana");
    assert.ok(X.fulfil(fix, "ana").ok);
    assert.deepEqual([crm.contact(avery).phone, grow.contacts.get("g1").phone, forms.get("f1").phone], Array(3).fill("+1 425 555 0199"), "corrected everywhere at once");
    assert.deepEqual(X.request(fix).changes, {});
    // 3. A legal hold: nothing of Avery is deleted, joined, undone, used or cleaned up while it lasts.
    assert.equal(X.hold(crmRef(avery), "", "owner").why, "ct_why_reason");
    assert.equal(X.hold(crmRef(avery), "Dispute 9", "ana").why, "so_why_role");
    const h = X.hold(fRef("f1"), "Dispute 9", "owner").id;
    assert.equal(X.isHeld(gRef("g1")), true, "held in one service, held in all");
    const del = X.ask(gRef("g1"), "delete", "ana").id;
    X.recognise(del, "Document seen at the desk", "ana");
    assert.equal(X.fulfil(del, "ana").why, "cd_why_held");
    assert.equal(X.undo(2, "owner").why, "crl_why_undo_late");
    assert.deepEqual(X.preview(a, "email").left, { held: 1 });
    clock.t = START + 400 * DAY;
    assert.equal(X.tick(), 0);
    assert.equal(X.permit(gRef("g1"), "offers", false, "Website").ok, true);
    assert.equal(X.history(gRef("g1"), "offers").length, 1, "kept only for the dispute, no longer used");
    assert.equal(X.permitted(gRef("g1"), "offers"), false);
    assert.equal(X.lift(h, "", "owner").why, "ct_why_reason");
    assert.ok(X.lift(h, "Dispute settled", "owner").ok);
    assert.equal(X.history(gRef("g1"), "offers").length, 0, "what was withdrawn goes as soon as the hold ends");
    // 4. Deleting: one person asks, another does it; what the law keeps is named; nothing of Avery is left anywhere else.
    crm.editContact(avery, "name", "Avery Brooks-Lee", "ana");
    law.set(avery, ["invoices"]);
    X.collect(crmRef(avery), "bought", "Order 12");
    assert.ok(X.fulfil(del, "johnny").ok);
    assert.equal(X.request(del).state, "waiting_second");
    assert.equal(X.fulfil(del, "johnny").why, "so_why_own");
    assert.equal(X.fulfil(del, "ana").why, "so_why_role");
    assert.ok(crm.contact(avery), "still there until the second person");
    assert.ok(X.fulfil(del, "owner").ok);
    assert.deepEqual([X.request(del).kept, crm.contact(avery), grow.contacts.has("g1"), forms.size, X.profiles.length], [["invoices"], undefined, false, 0, 0]);
    const everything = JSON.stringify([crm.contacts, crm.log, crm.merges, [...grow.contacts], grow.log, grow.segments, [...forms], X.profiles, X.events, X.permissions, X.requests, X.log, X.joins, X.activations]).toLowerCase();
    for (const w of ["avery", "brooks", "5550199", "555 0199", "555 0101"])
        assert.ok(!everything.includes(w), `${w} is kept nowhere`);
    //    A later list with the same email never brings the person back into messages.
    grow.addContacts([{ key: "n1", name: "A B", email: "AVERY@contoso.example", consent: { email: "asked" } }], "johnny");
    assert.equal(grow.why("n1", "email"), "do_not_contact");
    // 5. The review holds for a year: after it the safe defaults come back until a new review. No rule ever adds a right to message.
    assert.equal(X.ruleFor("DE").reviewed, false);
    assert.equal(CUSTOMER_DATA.purposes.offers.basis, "asked");
});
test("CRM-07B at size: 20,000 records in two services are matched without comparing everyone with everyone", () => {
    const rows = (id) => { const l = Array.from({ length: 10_000 }, (_, i) => ({ key: `${id}${i}`, name: `Person ${i}`, email: i % 4 ? "" : `p${i}@x.example`, phone: i % 2 ? "" : `+1555${String(1_000_000 + i)}`, org: "", country: "US" })), k = new Set(l.map((r) => r.key)); return { id, records: () => l, resolve: (x) => (k.has(x) ? x : null), consents: () => [], stopped: () => false, copy: () => ({}), correct: () => true, erase: () => [] }; };
    const X = new LiveCustomerData(PEOPLE, [rows("a"), rows("b")], () => 0), t = Date.now(), m = X.matches();
    // Every second person has a phone (5,000): 40 + 25 = 65, and every fourth an email too (2,500 of them): 60 + 40 + 25 = 125, kept at 100.
    assert.deepEqual([m.length, m.filter((x) => x.score === 100).length, m.filter((x) => x.score === 65).length], [5000, 2500, 2500]);
    assert.ok(Date.now() - t < 4000);
});

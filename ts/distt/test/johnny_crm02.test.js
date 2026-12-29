/** Johnny's task CRM-02 (catalog/requirements.v1.json): "Global lead routing". Johnny runs sales operations at Microsoft with
 *  invented sample people and companies. Leads arrive from a website form, an event list and a partner in 6 countries (JP, DE, BR,
 *  PT, US, GB) and 4 languages (ja, de, pt, en), are routed by four ordered rules with round robin and fewest open leads, and are
 *  answered or escalated against their time. Passes when: rules in order, nothing unassigned, late leads escalate, history kept.
 *  Proves LEAD-001, LEAD-002, LEAD-003 and LEAD-004. Every expected figure is worked by hand beside it (TST-001). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveCRM } from "../src/crmlive.js";
import { LiveLeads } from "../src/leadlive.js";
const PEOPLE = [{ id: "johnny", role: "manager" }, { id: "mei", role: "manager" }, { id: "owner", role: "owner" }];
let NOW = "2027-01-04T08:00Z";
const at = (hm) => { NOW = `2027-01-04T${hm}Z`; };
function setUp() {
    const crm = new LiveCRM(PEOPLE, () => NOW.slice(0, 10)), L = new LiveLeads(crm, () => NOW);
    // An existing customer: Fabrikam Inc. in the US with Dana Park as its contact.
    const fab = crm.addAccount({ name: "Fabrikam Inc.", country: "US", territory: "Americas" }, "johnny").id;
    crm.addContact({ name: "Dana Park", email: "dana.park@fabrikam.example", accounts: [{ account: fab, role: "buyer" }], lang: "en" }, "johnny");
    L.setMembers([
        { id: "aiko", langs: ["ja", "en"], products: ["cloud", "devices"], capacity: 2 }, { id: "kenta", langs: ["ja"], products: ["cloud"], capacity: 2 },
        { id: "emma", langs: ["de", "en"], products: ["cloud", "devices"], capacity: 3 }, { id: "klaus", langs: ["de"], products: ["devices"], capacity: 1 },
        { id: "rafael", langs: ["pt", "es", "en"], products: ["cloud", "devices"], capacity: 2 }, { id: "ines", langs: ["pt"], products: ["cloud"], capacity: 2 },
        { id: "luca", langs: ["en", "it"], products: ["cloud", "devices"], capacity: 3 }, { id: "sam", langs: ["en"], products: ["cloud"], capacity: 3 },
    ]);
    const r = L.setRules([
        { id: "R1", name: "Japan", when: { country: ["JP"] }, method: "round_robin", members: ["aiko", "kenta"], manager: "mei" },
        { id: "R2", name: "Germany devices", when: { country: ["DE"], product: ["devices"] }, method: "round_robin", members: ["emma", "klaus"], manager: "johnny" },
        { id: "R3", name: "Brazil and Portugal", when: { country: ["BR", "PT"] }, method: "round_robin", members: ["rafael", "ines"], manager: "johnny" },
        { id: "R4", name: "English", when: { language: ["en"] }, method: "least_loaded", members: ["luca", "emma", "sam"], manager: "johnny" },
    ], "johnny");
    assert.ok(r.ok);
    return { crm, L, fab };
}
const form = { source: "form", campaign: "WINTER27" }, event = { source: "event_list", campaign: "Build Summit" }, partner = { source: "partner", partner: "Contoso Partners" };
const P = (o) => o;
test("CRM-02: Johnny routes leads from three channels in six countries", () => {
    const { crm, L, fab } = setUp();
    // Capture checks: no channel, a partner lead without its partner, a three-letter country, no way to reach the person.
    assert.equal(L.capture({ name: "X", email: "x@a.example", country: "US", language: "en", product: "cloud" }, "johnny").why, "ld_why_source");
    assert.equal(L.capture({ name: "X", email: "x@a.example", country: "US", language: "en", product: "cloud", source: "partner" }, "johnny").why, "ld_why_partner");
    assert.equal(L.capture({ name: "X", email: "x@a.example", country: "USA", language: "en", product: "cloud", ...form }, "johnny").why, "crl_why_country");
    assert.equal(L.capture({ name: "X", country: "US", language: "en", product: "cloud", ...form }, "johnny").why, "ld_why_reach");
    assert.equal(L.leads.length, 0, "nothing joins until it is right");
    // The twelve leads, five minutes apart. Owner worked by hand from the rules (members, languages, products, capacity):
    const leads = [
        // L1 JP ja cloud: R1 round robin starts at aiko (ja, cloud, 0 of 2) -> aiko
        ["08:00", P({ name: "Haruto Ito", company: "Tokio Retail", email: "haruto@tokio.example", country: "JP", language: "ja", product: "cloud", priority: "hot", consents: ["email"], ...form, signals: ["replied", "booked_meeting"] }), "aiko", "R1"],
        // L2 JP ja devices: next after aiko is kenta, who has no devices -> back to aiko (1 of 2) -> aiko, now full
        ["08:05", P({ name: "Yui Sato", company: "Osaka Works", email: "yui@osaka.example", country: "JP", language: "ja", product: "devices", ...form }), "aiko", "R1"],
        // L3 JP ja cloud: next after aiko is kenta (ja, cloud) -> kenta
        ["08:10", P({ name: "Ren Kato", company: "Nagoya Foods", email: "ren@nagoya.example", country: "JP", language: "ja", product: "cloud", ...event }), "kenta", "R1"],
        // L4 JP en cloud, low: R1 holds (JP); aiko is full, kenta has no English -> nobody in R1 -> the fallback queue (johnny)
        ["08:15", P({ name: "Emily Clark", company: "Kobe Trade", email: "emily@kobe.example", country: "JP", language: "en", product: "cloud", priority: "low", ...event }), "johnny", "R1"],
        // L5 DE de devices, hot: R2 round robin starts at emma -> emma
        ["08:20", P({ name: "Jonas Weber", company: "Berlin Motors", email: "jonas@berlin.example", country: "DE", language: "de", product: "devices", priority: "hot", ...partner }), "emma", "R2"],
        // L6 DE de devices: next is klaus (de, devices, 0 of 1) -> klaus
        ["08:25", P({ name: "Lea Fischer", company: "Munich Labs", email: "lea@munich.example", country: "DE", language: "de", product: "devices", ...partner }), "klaus", "R2"],
        // L7 DE de cloud: R2 needs devices; R3 is BR or PT; R4 needs English -> no rule -> fallback (johnny)
        ["08:30", P({ name: "Paul Wagner", company: "Hamburg Port", email: "paul@hamburg.example", country: "DE", language: "de", product: "cloud", ...form }), "johnny", null],
        // L8 BR pt cloud, hot: R3 round robin starts at rafael -> rafael
        ["08:35", P({ name: "Ana Souza", company: "Rio Foods", email: "ana@rio.example", country: "BR", language: "pt", product: "cloud", priority: "hot", ...form }), "rafael", "R3"],
        // L9 PT pt cloud: next is ines -> ines
        ["08:40", P({ name: "Rui Costa", company: "Lisboa Tech", email: "rui@lisboa.example", country: "PT", language: "pt", product: "cloud", ...event }), "ines", "R3"],
        // L10 US en cloud: R4 fewest open: luca 0, emma 1 (L5), sam 0 -> tie luca and sam -> first in the rule's order -> luca
        ["08:45", P({ name: "Dana Park", company: "Fabrikam Inc", email: "DANA.PARK@fabrikam.example", country: "US", language: "en", product: "cloud", consents: ["email", "calls"], ...partner, note: "Asked for a call about 400 seats" }), "luca", "R4"],
        // L11 GB en devices: luca 1, emma 1, sam has no devices -> tie luca and emma -> luca
        ["08:50", P({ name: "Oliver Hughes", company: "Leeds Logistics", phone: "+44 113 555 0110", country: "GB", language: "en", product: "devices", ...form }), "luca", "R4"],
        // L12 US en cloud, low: luca 2, emma 1, sam 0 -> sam
        ["08:55", P({ name: "Grace Lee", company: "Tailspin Toys", email: "grace@tailspin.example", country: "US", language: "en", product: "cloud", priority: "low", ...form, signals: ["no_answer_30_days"] }), "sam", "R4"],
    ];
    for (const [hm, input, owner, rule] of leads) {
        at(hm);
        const r = L.capture(input, "web");
        assert.ok(r.ok, `${input.name}: ${r.why}`);
        const l = L.lead(Number(r.id));
        assert.equal(l.owner, owner, `${input.name} goes to ${owner}`);
        assert.equal(l.rule, rule);
    }
    assert.equal(L.leads.length, 12);
    assert.deepEqual([...new Set(L.leads.map((l) => l.country))].sort(), ["BR", "DE", "GB", "JP", "PT", "US"]);
    assert.deepEqual([...new Set(L.leads.map((l) => l.language))].sort(), ["de", "en", "ja", "pt"]);
    assert.equal(L.lead(4).history.at(-1).why, "ld_why_nobody");
    assert.equal(L.lead(7).history.at(-1).why, "ld_why_no_rule");
    // Nothing unassigned.
    assert.ok(L.leads.every((l) => l.owner && l.state === "assigned"));
    // The same person from the event list (email in other case): joined to L10, never a thirteenth lead.
    at("08:57");
    const j = L.capture({ name: "Dana Park", email: "dana.park@FABRIKAM.example", country: "US", language: "en", product: "cloud", ...event }, "import");
    assert.deepEqual([j.ok, j.joined, j.id], [true, true, "10"]);
    assert.equal(L.leads.length, 12);
    assert.deepEqual(L.lead(10).touches.map((t) => t.source), ["partner", "event_list"]);
    assert.equal(L.lead(10).contact, crm.contactFor("dana.park@fabrikam.example", "").id, "tied to the LynkCRM contact already there");
    // Simulation: a US en cloud lead now -> R4 fewest open: luca 2, emma 1, sam 1 -> tie emma and sam -> emma. Nothing changes.
    const before = JSON.stringify(L.leads);
    assert.deepEqual(L.simulate({ country: "US", language: "en", product: "cloud" }), { rule: "R4", person: "emma", fallback: false, why: null });
    // Round robin is not moved by a simulation: R1's next would be kenta (after kenta comes aiko, full; kenta 1 of 2).
    assert.deepEqual(L.simulate({ country: "JP", language: "ja", product: "cloud" }), { rule: "R1", person: "kenta", fallback: false, why: null });
    assert.deepEqual(L.simulate({ country: "JP", language: "ja", product: "cloud" }), { rule: "R1", person: "kenta", fallback: false, why: null });
    assert.equal(JSON.stringify(L.leads), before);
    // Times: hot 60, normal 240, low 1440 minutes. L1 08:00 + 60 = 09:00; L8 08:35 + 60 = 09:35; L4 08:15 + 1440 = next day 08:15.
    assert.equal(L.lead(1).due, "2027-01-04T09:00Z");
    assert.equal(L.lead(8).due, "2027-01-04T09:35Z");
    assert.equal(L.lead(4).due, "2027-01-05T08:15Z");
    assert.equal(L.answer(1, "kenta").why, "ld_why_not_owner", "only the owner answers");
    at("08:58");
    L.answer(1, "aiko");
    at("09:10");
    L.answer(5, "emma");
    // 10:00: unanswered past their time -> only L8 (due 09:35): 25 minutes late, to R3's manager johnny.
    at("10:00");
    assert.equal(L.tick(), 1);
    assert.deepEqual(L.lead(8).late, { minutes: 25, to: "johnny", at: "2027-01-04T10:00Z" });
    assert.equal(L.lead(8).owner, "johnny");
    at("11:00");
    L.answer(10, "luca", "Called Dana: 400 seats");
    at("12:00");
    L.answer(11, "luca");
    L.answer(9, "ines");
    // 13:00: L2 due 12:05 (55 late, to mei), L3 12:10 (50, mei), L6 12:25 (35, johnny), L7 12:30 (30, stays with johnny). L8 is not counted twice.
    at("13:00");
    assert.equal(L.tick(), 4);
    assert.deepEqual([2, 3, 6, 7].map((n) => [L.lead(n).late.minutes, L.lead(n).late.to]), [[55, "mei"], [50, "mei"], [35, "johnny"], [30, "johnny"]]);
    assert.equal(L.tick(), 0);
    assert.equal(L.leads.filter((l) => l.late).length, 5);
    // History kept: L2 captured, assigned to aiko by R1, then late to mei.
    assert.deepEqual(L.lead(2).history.map((h) => [h.kind, h.to ?? "", h.rule ?? ""]), [["captured", "", ""], ["assigned", "aiko", "R1"], ["late", "mei", ""]]);
    assert.deepEqual(L.lead(10).history.map((h) => h.kind), ["captured", "assigned", "joined", "answered"]);
    // Scores are suggestions with their working; a new model never rewrites an old score; routing never reads them.
    const s1 = L.score(1); // v1: replied 25 + booked_meeting 30 = 55
    assert.deepEqual([s1.version, s1.score, s1.suggestion, s1.working.map((w) => w.points)], [1, 55, true, [25, 30]]);
    assert.equal(L.score(12).score, 0, "-30 is shown as 0, never below");
    assert.equal(L.setModel({ ...L.model().signals, booked_meeting: 40 }, "johnny"), 2);
    const s2 = L.score(1); // v2: 25 + 40 = 65
    assert.deepEqual([s2.version, s2.score], [2, 65]);
    assert.deepEqual(L.lead(1).scores.map((s) => [s.version, s.score]), [[1, 55], [2, 65]]);
    // Conversion: L10 joins Fabrikam Inc. and Dana Park (no new records); L12 makes Tailspin Toys and Grace Lee.
    const a0 = crm.liveAccounts().length, c0 = crm.liveContacts().length; // 1 account, 1 contact before
    const c10 = L.convert(10, "luca");
    assert.deepEqual([c10.ok, c10.account, c10.made], [true, fab, { account: false, contact: false }]);
    assert.deepEqual([crm.liveAccounts().length, crm.liveContacts().length], [a0, c0]);
    assert.ok(crm.mayContact(c10.contact, "email") && crm.mayContact(c10.contact, "calls"), "the ticked consents went across");
    assert.ok(!crm.mayContact(c10.contact, "sms"), "nothing that was not ticked");
    const tl = crm.timeline(c10.contact).map((e) => e.kind);
    assert.equal(tl.filter((k) => k === "lead_source").length, 2, "partner and event list both kept");
    assert.ok(tl.includes("lead_activity") && tl.includes("converted_from_lead"));
    assert.deepEqual(L.lead(10).converted.touches.map((t) => t.campaign || t.partner), ["Contoso Partners", "Build Summit"]);
    assert.equal(L.convert(10, "luca").why, "ld_why_converted", "never converted twice");
    const c12 = L.convert(12, "sam");
    assert.deepEqual(c12.made, { account: true, contact: true });
    assert.deepEqual([crm.liveAccounts().length, crm.liveContacts().length], [a0 + 1, c0 + 1]);
    assert.equal(crm.queue().length, 0, "no duplicate made");
    // A lead disqualified keeps its reason; it cannot be converted after.
    assert.equal(L.disqualify(7, "maybe", "johnny").why, "ld_why_reason");
    assert.ok(L.disqualify(7, "not_a_fit", "johnny").ok);
    assert.equal(L.convert(7, "johnny").why, "ld_why_closed");
});

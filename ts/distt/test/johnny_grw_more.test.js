/** Johnny's tasks GRW-04 to GRW-18 (catalog/requirements.v1.json): fifteen hard days in LynkGrow. Johnny runs marketing operations at
 *  Microsoft with invented sample people and companies. LynkGrow works alone in every one of them. Every expected figure is worked by
 *  hand beside it (TST-001). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveGrow, grDomainCheck, grOutbox } from "../src/growlive.js";
import { GrowDelivery, SandboxSendPartner } from "../src/growsend.js";
import { GrowTime } from "../src/growtime.js";
import { LiveGrowth, gwGrowDoor, gwGrowSignals, gwSegmentDoor } from "../src/growthlive.js";
const PEOPLE = [
    { id: "grace", name: "Grace (owner)", role: "owner", business: "fabrikam" }, { id: "ana", name: "Ana (manager)", role: "manager", business: "fabrikam" },
    { id: "kofi", name: "Kofi (manager)", role: "manager", business: "fabrikam" }, { id: "johnny", name: "Johnny (staff)", role: "staff", business: "fabrikam" },
];
const DAY = 1440, DOM = "mail.fabrikam.example";
let clock = 0;
const person = (i, more = {}) => ({ key: `c${i}`, name: `Sample ${i}`, email: `p${i}@sample.example`, phone: `+25078${String(i).padStart(7, "0")}`, app: true, country: "RW", language: "en", consent: { email: "asked", sms: "asked", push: "asked" }, ...more });
const many = (n, f = person) => Array.from({ length: n }, (_, j) => f(j + 1));
function team(rows, box = grOutbox()) {
    clock = 0;
    const added = new Set([DOM]), G = new LiveGrow(PEOPLE, "fabrikam", () => clock, box, grDomainCheck(added));
    assert.ok(G.addContacts(rows, "ana").ok);
    G.addDomain(DOM, "ana");
    assert.ok(G.verifyDomain(DOM, "ana").ok);
    assert.ok(G.setSeeds([{ name: "Test", email: "test@fabrikam.example", phone: "+250700000001" }], "ana").ok);
    const all = G.addSegment("Everyone", "dynamic", { rules: [{ field: "score", op: "gte", value: 0 }] }, "ana").id;
    const ready = (steps, o = {}) => {
        const id = G.create({ name: o.name ?? "Launch", segment: o.segment ?? all, steps, goal: o.goal ?? null, domain: DOM, ...(o.timing ? { timing: o.timing } : {}) }, "ana").id;
        assert.ok("entered" in G.simulate(id, "ana"));
        assert.ok(G.test(id, "ana").ok);
        assert.ok(G.submit(id, "ana").ok);
        assert.ok(G.approve(id, "grace").ok);
        return id;
    };
    const launch = (steps, o = {}) => { const id = ready(steps, o); assert.ok(G.launch(id, "grace").ok); return id; };
    return { G, box, added, all, ready, launch };
}
const mail = (m = "Launch (sample)") => ({ kind: "send", channel: "email", message: m }), text = (m = "Launch (sample)") => ({ kind: "send", channel: "text", message: m });
const sentTo = (G, id) => G.sends.filter((s) => s.campaign === id && !s.test).length;
test("GRW-04: one person kept under three records gets one message, one cap and one unsubscribe", () => {
    // 10,000 people, each kept three times (shop, web form, old list) with the address in other capitals: 30,000 records.
    const rows = many(10_000).flatMap((r, j) => [r, { ...r, key: `w${j + 1}`, email: r.email.toUpperCase(), phone: "" }, { ...r, key: `o${j + 1}`, email: ` ${r.email} `, phone: "" }]);
    const { G, launch } = team(rows);
    const a = launch([mail()]);
    assert.equal(sentTo(G, a), 10_000); // one each, not 30,000
    assert.equal(G.logCount("skipped", a, "same_person"), 20_000); // the other two records of each person
    // one unsubscribes through the web record: all three are shut, and the next campaign reaches 9,999
    assert.ok(G.unsubscribe("w5", "email", a).ok);
    for (const k of ["c5", "w5", "o5"])
        assert.equal(G.why(k, "email"), "unsubscribed");
    clock = DAY;
    const b = launch([mail("Second")]);
    assert.equal(sentTo(G, b), 9_999);
    // the cap counts the person, not the record: 3 emails in 7 days, so the third goes and the fourth reaches nobody
    clock = 2 * DAY;
    assert.equal(sentTo(G, launch([mail("Third")])), 9_999);
    clock = 3 * DAY;
    const d = launch([mail("Fourth")]);
    assert.equal(sentTo(G, d), 0);
    assert.equal(G.logCount("skipped", d, "cap"), 9_999);
    // a sale written on the old record belongs to the same person: the three messages that reached them share it
    G.event("o7", "purchased", "", "system", 9_000);
    const v = G.attribution("linear", G.purchases());
    assert.equal(v.untouched, 0);
    assert.deepEqual(v.rows.map((r) => r.credit), [3_000, 3_000, 3_000]);
});
test("GRW-05: a no stays a no through any import, and only the person's own confirmed form opens the door again", () => {
    const { G, launch } = team(many(1_000));
    const C = new LiveGrowth(PEOPLE, "fabrikam", () => clock, gwGrowDoor(G));
    const { slug } = page(C);
    for (let i = 1; i <= 100; i++)
        G.unsubscribe(`c${i}`, "email");
    // c101 complains: that shuts every channel
    const first = launch([mail()]);
    assert.equal(sentTo(G, first), 900);
    for (const s of G.sends.filter((x) => x.campaign === first && !x.test).slice(0, 1))
        assert.ok(G.complaint(s.id).ok); // c101
    // the whole list is imported again with "consent: yes", and once more under new keys
    G.addContacts(many(1_000), "ana");
    G.addContacts(many(1_000, (i) => person(i, { key: `n${i}`, phone: "" })), "ana");
    for (const k of ["c1", "n1", "c101", "n101"]) {
        const l = G.contacts.get(k).consents["email"] ?? [];
        assert.ok(k.endsWith("101") ? l.filter((x) => x.given).length <= 1 : !l.length || !l[l.length - 1].given, k);
        assert.notEqual(G.why(k, "email"), null);
    }
    clock = DAY;
    const second = launch([mail("Second")]);
    assert.equal(sentTo(G, second), 899); // 1,000 - 100 - 1
    // 20 of them fill in the form themselves and tick email; nothing opens before they confirm by email
    const tokens = [];
    for (let i = 1; i <= 20; i++)
        tokens.push(...C.send(slug, { email: `p${i}@sample.example` }, ["email"]).tokens);
    assert.equal(G.why("c1", "email"), "unsubscribed");
    for (const t of tokens.slice(0, 15))
        assert.ok(C.confirm(t).ok);
    assert.equal(G.logCount("resubscribed"), 15); // the no was written on the first record only
    assert.equal(G.why("c1", "email"), null);
    assert.equal(G.why("c16", "email"), "unsubscribed");
    // the one who complained confirms a form too: a complaint is never undone by itself
    const t = C.send(slug, { email: "p101@sample.example" }, ["email"]).tokens[0];
    C.confirm(t);
    assert.equal(G.why("c101", "email"), "complaint");
    clock = 8 * DAY;
    assert.equal(sentTo(G, launch([mail("Third")])), 899 + 15);
    // the form's own page says the same as the audience
    G.unsubscribe("c1", "email");
    assert.equal(C.consentOf("p1@sample.example", "email"), "withdrawn");
    assert.equal(C.consentOf("p2@sample.example", "email"), "given");
});
test("GRW-06: a bought-looking list bounces, the campaign stops itself, and a person decides", () => {
    const { G, launch } = team(many(2_000));
    const id = launch([mail(), { kind: "wait", days: 2 }, mail("Follow-up")]);
    const ids = G.sends.filter((s) => s.campaign === id && !s.test).map((s) => s.id);
    // the limit is 5% of 2,000 = 100: the 100th hard bounce is still inside it, the 101st pauses
    for (let i = 0; i < 100; i++)
        G.bounce(ids[i], true);
    assert.equal(G.campaign(id).state, "live");
    G.bounce(ids[100], true);
    assert.equal(G.campaign(id).state, "paused");
    assert.equal(G.campaign(id).why, "guard_bounces");
    assert.equal(G.logCount("paused", id, "guard_bounces"), 1);
    clock = 2 * DAY;
    G.tick();
    assert.equal(sentTo(G, id), 2_000); // the follow-up waits for a person
    assert.equal(G.resume(id, "johnny").why, "rights");
    assert.ok(G.resume(id, "grace").ok);
    assert.equal(sentTo(G, id), 2_000 + 1_899); // 101 bounced addresses left the journey
    // complaints: 0.3% of 1,899 since resuming is 5.697, so the sixth stops it
    const second = G.sends.filter((s) => s.campaign === id && s.pc === 2).map((s) => s.id);
    for (let i = 0; i < 5; i++)
        G.complaint(second[i]);
    assert.equal(G.campaign(id).state, "live");
    G.complaint(second[5]);
    assert.equal(G.campaign(id).why, "guard_complaints");
});
test("GRW-07: the sending domain loses its DMARC record in the middle of a journey", () => {
    const { G, added, launch } = team(many(500));
    const id = launch([mail(), { kind: "wait", days: 3 }, mail("Second"), { kind: "wait", days: 3 }, mail("Third")]);
    assert.equal(sentTo(G, id), 500);
    added.delete(DOM);
    clock = 3 * DAY;
    G.tick(); // looked at again before sending
    assert.equal(sentTo(G, id), 500);
    assert.equal(G.campaign(id).why, "guard_domain");
    assert.equal(G.domains.get(DOM).state, "failed");
    assert.equal(G.resume(id, "grace").why, "domain"); // it cannot be forced
    added.add(DOM);
    assert.ok(G.verifyDomain(DOM, "ana").ok);
    clock = 4 * DAY;
    assert.ok(G.resume(id, "grace").ok);
    assert.equal(sentTo(G, id), 1_000);
    assert.equal(G.count(id, "waiting"), 500);
    clock = 7 * DAY;
    G.tick();
    assert.equal(sentTo(G, id), 1_500); // three days after the late one: day 4 + 3; 2 emails in its last 7 days
    assert.equal(new Set(G.sends.filter((s) => s.campaign === id && !s.test).map((s) => `${s.key}|${s.pc}`)).size, 1_500);
});
test("GRW-08: the wrong price is spotted a minute after launch", () => {
    const main = new SandboxSendPartner("main"), D = new GrowDelivery({ email: [main], text: [new SandboxSendPartner("t")], in_app: [new SandboxSendPartner("a")] }, () => clock, () => true);
    const { G, launch } = team(many(5_000), D);
    D.G = G;
    const run = (m) => { for (let i = 0; i < m; i++) {
        D.pump();
        clock++;
    } };
    const bad = launch([mail("Phone at 10 instead of 100 (sample)")]);
    run(2); // 600 a minute, the test message among them: 1,199 people
    assert.equal(main.got.filter((m) => !m.test).length, 1_199);
    assert.ok(G.pause(bad, "ana").ok);
    run(5);
    assert.equal(main.got.filter((m) => !m.test).length, 1_199); // paused: nothing more leaves
    // the right campaign goes out meanwhile, and the paused one does not hold it up: 5,000 people + 1 test at 600 a minute = 9 minutes
    const good = launch([mail("Phone at 100 (sample)")]);
    run(9);
    assert.equal(D.states(good).accepted, 5_000);
    assert.ok(G.close(bad, "ana").ok);
    run(3);
    assert.deepEqual(D.states(bad), { queued: 0, sent: 0, accepted: 1_199, confirmed: 0, failed: 3_801 }); // taken back, never sent
    assert.ok(D.items.filter((i) => i.why === "closed").every((i) => i.to === ""));
    // c4000 buys: only the message that really left counts as a touch
    const v = G.attribution("linear", [{ key: "c4000", at: clock, amount: 10_000 }]);
    assert.deepEqual(v.rows, [{ campaign: good, credit: 10_000 }]);
    const w = G.attribution("linear", [{ key: "c1", at: clock, amount: 10_000 }]);
    assert.deepEqual(w.rows.map((r) => r.credit), [5_000, 5_000]);
});
test("GRW-09: whoever touched it never approves it, on campaigns, pages, forms and brand kits", () => {
    const { G, all } = team(many(10));
    const id = G.create({ name: "Two hands", segment: all, steps: [mail()], goal: null, domain: DOM }, "ana").id;
    assert.ok(G.edit(id, { steps: [mail("Kofi's words")] }, "kofi").ok);
    assert.equal(G.edit(id, { segment: "SEG999" }, "kofi").why, "segment");
    assert.ok("entered" in G.simulate(id, "ana"));
    assert.ok(G.test(id, "ana").ok);
    assert.ok(G.submit(id, "ana").ok);
    assert.equal(G.approve(id, "kofi").why, "own");
    assert.equal(G.approve(id, "ana").why, "own");
    assert.equal(G.approve(id, "johnny").why, "rights");
    assert.ok(G.approve(id, "grace").ok);
    const C = new LiveGrowth(PEOPLE, "fabrikam", () => clock), kit = C.make("kit", "Kit", KIT, "ana").id;
    assert.ok(C.edit("kit", kit, { ...KIT, avoid: ["cheap"] }, "kofi").ok);
    C.submit("kit", kit, "kofi");
    assert.equal(C.approve("kit", kit, "ana").why, "own");
    assert.equal(C.approve("kit", kit, "kofi").why, "own");
    assert.ok(C.approve("kit", kit, "grace").ok);
    // a new version starts with clean hands: Grace changes it, so now Ana may approve and Grace may not
    assert.ok(C.edit("kit", kit, KIT, "grace").ok);
    C.submit("kit", kit, "grace");
    assert.equal(C.approve("kit", kit, "grace").why, "own");
    assert.ok(C.approve("kit", kit, "ana").ok);
});
test("GRW-10: a subject test with a holdout, judged only when there are enough people", () => {
    const steps = [{ kind: "experiment", variants: [{ name: "A", bp: 4000, to: 1 }, { name: "B", bp: 4000, to: 2 }], holdout_bp: 2000 }, { ...mail("Subject A"), to: 3 }, { ...mail("Subject B"), to: 3 }, { kind: "wait", days: 5 }];
    const { G, launch } = team(many(2_000)), id = launch(steps, { goal: "purchased" });
    // 2,000 people: 20% held out = 400, A 800, B 800
    const who = (g) => G.entries.filter((e) => e.campaign === id && e.groups?.[0] === g).map((e) => e.key);
    assert.deepEqual(["A", "B", "holdout"].map((g) => who(g).length), [800, 800, 400]);
    assert.equal(sentTo(G, id), 1_600);
    // sales: A 64 of 800 = 8.00%, B 100 of 800 = 12.50%, holdout 20 of 400 = 5.00%
    for (const [g, n] of [["A", 64], ["B", 100], ["holdout", 20]])
        for (const k of who(g).slice(0, n))
            assert.ok(G.event(k, "purchased", "", "system", 5_000).ok);
    const x = G.experiments(id);
    assert.equal(x.length, 1);
    assert.equal(x[0].label, "view");
    assert.equal(x[0].enough, true);
    assert.deepEqual(x[0].groups, [{ group: "A", people: 800, goal: 64, rate: 800, lift: 300 }, { group: "B", people: 800, goal: 100, rate: 1_250, lift: 750 }, { group: "holdout", people: 400, goal: 20, rate: 500, lift: null }]);
    // 50 people are shared fairly too (10 held out, 20 and 20) but never judged: under 100 in a group
    const s = team(many(50)), id2 = s.launch(steps, { goal: "purchased" }), y = s.G.experiments(id2)[0];
    assert.equal(y.enough, false);
    assert.ok(y.groups.every((g) => g.lift === null));
    assert.equal(y.groups.reduce((t, g) => t + g.people, 0), 50);
    assert.ok(y.groups.every((g) => g.people >= 8 && g.people <= 22));
});
test("GRW-11: sale month: five campaigns in one week, and nobody gets more than the business allows", () => {
    const { G, launch } = team(many(3_000));
    assert.ok(G.setCap("all", 4, "ana").ok);
    assert.equal(G.setCap("all", 7, "ana").why, "cap_raise");
    const sent = [];
    for (const [d, step] of [[0, mail("Teaser")], [1, text("Early access")], [2, mail("Open now")], [3, text("Hours left")], [4, mail("Last day")]]) {
        clock = d * DAY;
        sent.push(sentTo(G, launch([step])));
    }
    // everyone may get 4 of any kind in 7 days: the first four go to all 3,000 and the fifth to nobody
    assert.deepEqual(sent, [3_000, 3_000, 3_000, 3_000, 0]);
    // exactly 7 days after the teaser it no longer counts: 3 left in the window, so one more may go
    clock = 7 * DAY;
    assert.equal(sentTo(G, launch([mail("Thank you")])), 3_000);
    for (const k of ["c1", "c1500", "c3000"])
        for (let from = 0; from <= 7; from++)
            assert.ok(G.sends.filter((s) => s.key === k && s.at > from * DAY - 7 * DAY && s.at <= from * DAY).length <= 4);
});
test("GRW-12: who gets credit for the sale, to the last cent", () => {
    const { G, launch } = team(many(300));
    const a = launch([mail("One")], { name: "One" });
    clock = 2 * DAY;
    const b = launch([text("Two")], { name: "Two" });
    clock = 4 * DAY;
    const c = launch([mail("Three")], { name: "Three" });
    // c2's third message bounced: it never arrived, so it earns nothing
    G.bounce(G.sends.find((s) => s.campaign === c && s.key === "c2").id, true);
    clock = 5 * DAY;
    assert.ok(G.event("c1", "purchased", "", "system", 10_000).ok);
    assert.ok(G.event("c2", "purchased", "", "system", 10_001).ok);
    assert.equal(G.event("c1", "purchased", "", "system", 10.5).why, "amount");
    assert.equal(G.event("c1", "opened", a, "system", 5).why, "amount");
    clock = 40 * DAY;
    G.event("c3", "purchased", "", "system", 700); // 36 days after the last message: past the 30 days
    const buys = G.purchases();
    assert.equal(buys.length, 3);
    const row = (m) => { const v = G.attribution(m, buys); assert.equal(v.total, 20_701); assert.equal(v.untouched, 700); assert.equal(v.rows.reduce((t, r) => t + r.credit, 0), 20_001); return [a, b, c].map((id) => v.rows.find((r) => r.campaign === id)?.credit ?? 0); };
    assert.deepEqual(row("first_touch"), [20_001, 0, 0]);
    assert.deepEqual(row("last_touch"), [0, 10_001, 10_000]); // c2's last message that arrived is Two
    const lin = row("linear"); // 10,000 over three = 3,333 each and 1 over; 10,001 over two = 5,000 and 5,001
    // the last touch takes what is left over: One 3,333 + 5,000, Two 3,333 + 5,001, Three 3,334
    assert.deepEqual(lin, [8_333, 8_334, 3_334]);
});
test("GRW-13: a text to people in four time zones, on numbers written in every way", () => {
    const zones = { RW: 120, JP: 540, BR: -180, US: -480 }, lands = Object.keys(zones);
    // 400 people, 100 in each country; every number is also kept a second time, written with spaces
    const rows = many(400, (i) => person(i, { country: lands[(i - 1) % 4] }));
    const { G, ready, all } = team([...rows, ...rows.map((r, j) => ({ ...r, key: `d${j + 1}`, email: "", phone: r.phone.replace(/(\d{3})/g, "$1 ") }))]);
    new GrowTime(G, (c) => zones[c.country]);
    // a test needs a phone, never a customer's own number
    assert.equal(G.setSeeds([{ name: "x", email: "x@fabrikam.example", phone: "+250 78 0000001" }], "ana").why, "test_customer");
    G.setSeeds([{ name: "x", email: "x@fabrikam.example" }], "ana");
    const early = G.create({ name: "No phone", segment: all, steps: [text()], goal: null, domain: DOM }, "ana").id;
    G.simulate(early, "ana");
    assert.equal(G.test(early, "ana").why, "test_phone");
    G.setSeeds([{ name: "x", email: "x@fabrikam.example", phone: "+250700000001" }], "ana");
    // launched at 11:00 UTC: Rwanda 13:00 and Brazil 08:00 are awake; Japan 20:00 is awake; the US west is 03:00 and waits for its 08:00 = 16:00 UTC
    clock = 11 * 60;
    const id = ready([text()]);
    assert.ok(G.launch(id, "grace").ok);
    assert.equal(sentTo(G, id), 300);
    clock = 15 * 60 + 59;
    G.tick();
    assert.equal(sentTo(G, id), 300);
    clock = 16 * 60;
    G.tick();
    assert.equal(sentTo(G, id), 400);
    for (const s of G.sends.filter((x) => x.campaign === id && !x.test)) {
        const h = Math.floor((((s.at + zones[G.contacts.get(s.key).country]) % DAY) + DAY) % DAY / 60);
        assert.ok(h >= 8 && h < 21);
    }
});
test("GRW-14: people who bought leave the journey, and yesterday's sale is not today's success", () => {
    const { G, ready } = team(many(1_000));
    for (let i = 1; i <= 300; i++)
        G.event(`c${i}`, "purchased", "", "system", 100); // last month's buyers
    clock = 30 * DAY;
    const steps = [mail(), { kind: "wait", days: 2 }, mail("Still thinking?")];
    const id = ready(steps, { goal: "purchased" }), sim = G.simulate(id, "ana");
    assert.equal(sim.goal, 0);
    assert.equal(sim.steps[2].sent, 1_000); // the simulation does not count last month either
    assert.ok(G.launch(id, "grace").ok);
    clock += DAY;
    for (let i = 251; i <= 400; i++)
        G.event(`c${i}`, "purchased", "", "system", 100); // 150 buy after the first message
    clock += DAY;
    G.tick();
    assert.equal(G.count(id, "goal"), 150);
    assert.equal(sentTo(G, id), 1_000 + 850);
    // a goal of clicks counts this campaign's clicks only
    clock += 10 * DAY;
    const other = ready([mail("Other")]), mine = ready([mail("Mine"), { kind: "wait", days: 1 }, mail("Mine again")], { goal: "clicked" });
    G.launch(other, "grace");
    G.launch(mine, "grace");
    clock += 60;
    for (let i = 1; i <= 40; i++)
        G.event(`c${i}`, "clicked", other);
    for (let i = 41; i <= 100; i++)
        G.event(`c${i}`, "clicked", mine);
    clock += DAY;
    G.tick();
    assert.equal(G.count(mine, "goal"), 60);
});
test("GRW-15: a television mention: 7,000 forms in an hour, with doubles, robots and late confirmations", () => {
    const { G, launch } = team([person(1)]), C = new LiveGrowth(PEOPLE, "fabrikam", () => clock, gwGrowDoor(G)), { slug } = page(C);
    const tokens = [];
    // 5,000 people send it once; every fifth sends it twice within a minute; 1,000 robots fill the hidden field. 3 in 4 tick email.
    for (let i = 1; i <= 5_000; i++) {
        const email = `tv${i}@sample.example`, ticks = i % 4 ? ["email"] : [], r = C.send(slug, { email }, ticks);
        assert.ok(r.ok);
        let mine = r.tokens;
        if (i % 5 === 0) {
            const again = C.send(slug, { email: email.toUpperCase() }, ticks);
            assert.equal(again.merged, true);
            mine = again.tokens.length ? again.tokens : mine;
        }
        tokens.push(...mine);
        if (i % 5 === 1)
            C.send(slug, { email: `bot${i}@sample.example` }, ["email"], "http://spam.example");
    }
    assert.equal(C.subs.length, 5_000);
    assert.equal(C.bots, 1_000);
    assert.equal(G.contacts.size, 5_001);
    assert.equal(tokens.length, 3_750);
    // nobody may be written to before confirming: only the one old customer
    const a = launch([mail()]);
    assert.equal(sentTo(G, a), 1);
    // 3,000 confirm within 72 hours, 250 a minute too late, 500 never
    clock = 72 * 60;
    for (const t of tokens.slice(0, 3_000))
        assert.ok(C.confirm(t).ok);
    clock = 72 * 60 + 1;
    for (const t of tokens.slice(3_000, 3_250))
        assert.equal(C.confirm(t).why, "token_old");
    assert.equal(C.confirm(tokens[0]).why, "token"); // a link works once
    clock = 10 * DAY;
    assert.equal(sentTo(G, launch([mail("Welcome")])), 3_001);
});
test("GRW-16: a quarter of account-based marketing on 1,200 companies", () => {
    const { G } = team([person(1)]);
    clock = 100 * DAY;
    const C = new LiveGrowth(PEOPLE, "fabrikam", () => clock, null, gwGrowSignals(G), gwSegmentDoor(G));
    // 1,200 companies: half on their own .example address, half under a country ending; 4 rows are not companies at all
    const name = (i) => (i % 2 ? `firm${i}.example` : `firm${i}.co.uk`), tier = (i) => (i <= 100 ? 1 : i <= 400 ? 2 : 3);
    const r = C.importAccounts([...Array.from({ length: 1_200 }, (_, j) => ({ name: `Firm ${j + 1}`, domain: name(j + 1), tier: tier(j + 1), owner: "ana" })),
        { name: "All of the UK", domain: "co.uk", tier: 1, owner: "ana" }, { name: "Mail", domain: "gmail.com", tier: 1, owner: "ana" }, { name: "Twice", domain: "FIRM2.co.uk", tier: 1, owner: "ana" }, { name: "Nobody's", domain: "x.example", tier: 1, owner: "zed" }], "ana");
    assert.equal(r.value, 1_200);
    assert.deepEqual(r.problems, [{ row: 1_201, why: "account_domain" }, { row: 1_202, why: "account_free_mail" }, { row: 1_203, why: "account_twice" }, { row: 1_204, why: "account_owner" }]);
    assert.equal(C.accountOf("a@sales.firm2.co.uk").domain, "firm2.co.uk");
    assert.equal(C.accountOf("a@stranger.co.uk"), null);
    // two people at each tier 1 company, in the audience: a chief who has two meetings on two days and a user who has one
    G.addContacts(Array.from({ length: 200 }, (_, j) => person(5_000 + j, { email: `${j % 2 ? "user" : "chief"}@${name(Math.floor(j / 2) + 1)}`, phone: "" })), "ana");
    for (let i = 1; i <= 100; i++) {
        C.setRole(`chief@${name(i)}`, "decision_maker", "ana");
        C.setRole(`user@${name(i)}`, "user", "ana");
        C.meeting(`chief@${name(i)}`, "ana");
        C.meeting(`user@${name(i)}`, "ana");
        if (i <= 40)
            C.meeting(`chief@${name(i)}`, "ana");
    }
    clock += DAY;
    for (let i = 1; i <= 60; i++)
        C.meeting(`chief@${name(i)}`, "ana");
    // a meeting is 25, at most 30 a person a day. 1 to 40: 30 + 25 + 25 = 80, qualified; 41 to 60: 25 + 25 + 25 = 75; 61 to 100: 50, both engaged
    const board = C.board(), stage = (s) => board.filter((a) => a.stage === s).length;
    assert.deepEqual([stage("qualified"), stage("engaged"), stage("target")], [40, 60, 1_100]);
    assert.equal(board[0].score, 80);
    assert.equal(board[40].score, 75);
    assert.equal(C.markOpportunity(name(41), "D-1", "grace").why, "not_qualified");
    assert.ok(C.markOpportunity(name(1), "D-1", "grace").ok);
    // the programme for tiers 1 and 2 hands LynkGrow the 200 known people of tier 1 and nobody of tier 2; it contacts no one itself
    const p = C.makeProgramme("Quarter", Array.from({ length: 400 }, (_, j) => name(j + 1)), [1, 2], "ana").id, before = G.sends.length;
    C.submitProgramme(p, "ana");
    assert.equal(C.approveProgramme(p, "ana").why, "own");
    assert.ok(C.approveProgramme(p, "grace").ok);
    assert.equal(C.launchProgramme(p, "grace").value, 200);
    assert.equal(G.sends.length, before);
    assert.equal(G.members(C.programme(p).segments["1"]).length, 200);
    // 90 days later the meetings no longer count, but the opportunity stays one
    clock += 91 * DAY;
    const later = C.board();
    assert.equal(later.filter((a) => a.score > 0).length, 0);
    assert.equal(later[0].stage, "opportunity");
});
test("GRW-17: 200,000 people, a journey of three messages and 2,000 unsubscribes in the middle", () => {
    const { G, ready } = team(many(200_000));
    const id = ready([mail(), { kind: "wait", days: 3 }, text(), { kind: "wait", days: 3 }, { kind: "send", channel: "in_app", message: "In the app" }]);
    const t0 = Date.now();
    assert.ok(G.launch(id, "grace").ok);
    assert.equal(sentTo(G, id), 200_000);
    for (let i = 100; i <= 200_000; i += 100)
        assert.ok(G.unsubscribe(`c${i}`, "all", id).ok); // 2,000 people
    assert.equal(G.count(id, "exited"), 2_000);
    clock = 3 * DAY;
    G.tick();
    clock = 6 * DAY;
    G.tick();
    assert.equal(sentTo(G, id), 200_000 + 198_000 + 198_000);
    assert.equal(G.count(id, "done"), 198_000);
    assert.ok(Date.now() - t0 < 60_000, "a launch this size is worked through in well under a minute");
});
test("GRW-18: a page is reused, a brand changes and a claim is caught, without breaking what visitors see", () => {
    clock = 0;
    const C = new LiveGrowth(PEOPLE, "fabrikam", () => clock), { kit, form, pg, slug } = page(C);
    assert.equal(C.view(slug).n, 1);
    // two forms on one page: the second would never be read, so it is refused
    const body = (over = {}) => ({ slug, lang: "en", kit, privacy: "/legal/privacy", blocks: [{ kind: "heading", text: "Autumn" }, { kind: "form", form }], ...over });
    C.edit("page", pg, body({ blocks: [{ kind: "form", form }, { kind: "form", form }] }), "ana");
    assert.equal(C.submit("page", pg, "ana").why, "page_blocks");
    // "Risk-free" is refused whatever its capitals, and visitors keep version 1 all the while
    C.edit("page", pg, body({ blocks: [{ kind: "heading", text: "RISK-FREE autumn" }] }), "ana");
    assert.equal(C.submit("page", pg, "ana").why, "page_claim");
    assert.equal(C.view(slug).n, 1);
    C.edit("page", pg, body(), "ana");
    C.submit("page", pg, "ana");
    assert.ok(C.approve("page", pg, "grace").ok);
    assert.equal(C.view(slug).n, 2);
    // the brand now avoids "autumn": the live page stays, but the older words cannot come back in a new version
    C.edit("kit", kit, { ...KIT, avoid: ["autumn"] }, "ana");
    C.submit("kit", kit, "ana");
    assert.ok(C.approve("kit", kit, "grace").ok);
    assert.equal(C.view(slug).n, 2);
    assert.ok(C.putBack("page", pg, 1, "grace").ok);
    assert.equal(C.putBack("page", pg, 2, "grace").why, "page_avoid");
    assert.equal(C.view(slug).n, 1);
    // a kit or form a live page uses is never retired; once the page is gone its address is free for the next one
    assert.equal(C.retire("kit", kit, "grace").why, "in_use");
    assert.equal(C.retire("form", form, "grace").why, "in_use");
    const next = C.make("page", "Next season", body({ blocks: [{ kind: "heading", text: "Winter" }] }), "ana").id;
    assert.equal(C.submit("page", next, "ana").why, "page_slug_taken");
    assert.ok(C.retire("page", pg, "grace").ok);
    assert.equal(C.view(slug), null);
    assert.equal(C.send(slug, { email: "a@sample.example" }, []).why, "missing");
    assert.ok(C.submit("page", next, "ana").ok);
    assert.ok(C.approve("page", next, "grace").ok);
    assert.equal(C.view(slug).body.blocks[0].text, "Winter");
    assert.equal(C.putBack("page", pg, 1, "grace").why, "not_approved");
});
const KIT = { colours: { primary: "#4b2bbf", text: "#1a1a2e", background: "#ffffff", accent: "#0f766e" }, heading: "Montserrat", body: "Inter", logo: "fabrikam-logo.webp", avoid: [] };
const FORM = { fields: [{ name: "email", required: true }], consents: [{ channel: "email", text: "Email me the news (sample)." }], thanks: "Thank you (sample)." };
/** An approved kit, form and page, made by Ana and approved by Grace. */
function page(C) {
    const make = (kind, b) => { const id = C.make(kind, kind, b, "ana").id; assert.ok(C.submit(kind, id, "ana").ok); assert.ok(C.approve(kind, id, "grace").ok); return id; };
    const kit = make("kit", KIT), form = make("form", FORM), slug = "season", pg = make("page", { slug, lang: "en", kit, privacy: "/legal/privacy", blocks: [{ kind: "heading", text: "Summer" }, { kind: "form", form }] });
    return { kit, form, pg, slug };
}

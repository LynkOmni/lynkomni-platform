/** Johnny's LynkMedix tasks (MED, owner 24 December 2026), on LynkMedix alone for invented sample places and people, with no internet: no
 *  test here opens a connection. TST-001: every expected figure is worked by hand beside it. The medicine list, critical limits, danger
 *  signs, vaccine dates and fridge range are samples handed in for the test, never medical advice. These prove the engine; the tasks that
 *  need screens, speech, calls or the other services are listed at the end and are not claimed. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { LiveMed, MED_CHECKS, medTheatre } from "../src/medcare.js";
import { LiveCover, LiveSupply, medCareMonth, medCoverMonth } from "../src/medlink.js";
import { LivePharmacy } from "../src/medpharm.js";
import { LiveListening } from "../src/medjourney.js";
import { MedDrive, MedOutbreak, medCounts, medDraft, medEvent, medMoveIn, medMoveOut, medPrivate, medReadOut, medRounds, medScanBack, medTravelRead } from "../src/medreach.js";
const D = 1440, T0 = 29_000_000; // whole minutes; a day is 1 440
const sha = (s) => createHash("sha256").update(s).digest("hex");
const TEAM = [{ id: "ama", role: "doctor" }, { id: "ben", role: "doctor" }, { id: "lead", role: "clinical_lead" }, { id: "nia", role: "nurse" }, { id: "noa", role: "nurse" },
    { id: "pia", role: "pharmacist" }, { id: "pal", role: "pharmacist" }, { id: "lab", role: "laboratory" }, { id: "rex", role: "reception" }, { id: "own", role: "owner" }, { id: "pri", role: "privacy" }, { id: "chw", role: "community" }];
const LIST = { day: T0 - 3 * D, of: { "sample-amox": ["penicillin"], "sample-para": ["pain"], "sample-warf": ["thinner"], "sample-ibu": ["anti-inflammatory"], "sample-morph": ["opioid"] }, clash: [["thinner", "anti-inflammatory"]], two_people: ["sample-morph"] };
const clock = (t = T0) => { const c = { t, now: () => c.t }; return c; };
const place = (dev, c, more = {}) => new LiveMed(dev, TEAM, c.now, { list: LIST, limits: { potassium: { low: 30, high: 60 } }, ...more });
const ok = (x) => { assert.ok(x.ok, JSON.stringify(x)); return x; };
const why = (x) => { assert.equal(x.ok, false); return x.why; };
const meet = (...m) => { for (const a of m)
    for (const b of m)
        if (a !== b)
            a.join(b.log.all()); };
test("MED-01: a village clinic works five days with no internet, 340 visits, and everything agrees after joining", () => {
    const c = clock(), a = place("tab", c), b = place("pc", c);
    ok(a.receive("pia", "sample-para", "B1", 2_000, T0 + 100 * D));
    ok(b.receive("pia", "sample-para", "B2", 2_000, T0 + 50 * D));
    // 68 visits a day for 5 days = 340, every second one on each device: 170 each. Each gets 10 tablets and pays 500 cents, 200 now.
    for (let i = 0; i < 340; i++) {
        c.t = T0 + Math.floor(i / 68) * D + (i % 68) * 5;
        const m = i % 2 ? b : a, p = ok(m.register("rex", { ref: `vault-${i}` })).p;
        ok(m.arrive("rex", p));
        ok(m.seen("ama", p));
        ok(m.dispense("pia", ok(m.prescribe("ama", p, "sample-para", 10)).id));
        const bill = ok(m.bill("rex", p, [{ code: "C1", cents: 300 }, { code: "M1", cents: 200 }]));
        assert.equal(ok(m.cash("rex", bill.id, 200)).left, 300);
    }
    assert.deepEqual([a.patients().length, b.patients().length], [170, 170]);
    meet(a, b);
    assert.deepEqual(a.join(b.log.all()), { added: 0, same: a.log.size }, "joining again changes nothing");
    assert.deepEqual(a.log.all(), b.log.all());
    assert.equal(a.patients().length, 340);
    assert.equal(a.kinds("dispensed").length, 340);
    // Each device gave 170 x 10 = 1 700 of its own 2 000: 300 left in each batch.
    assert.deepEqual(a.stock().map((x) => [x.batch, x.left]).sort(), [["B1", 300], ["B2", 300]]);
    const cash = a.kinds("cash").reduce((s, o) => s + Number(o.d.cents), 0), owed = a.kinds("bill").reduce((s, o) => s + a.owed(o.id), 0);
    assert.deepEqual([cash, owed], [68_000, 102_000]); // 340 x 200 and 340 x 300
    assert.equal(a.line().length, 0, "nobody is left waiting");
});
test("MED-02: twelve hospitals in four countries on one kind of record, each country's data and money kept apart", () => {
    const c = clock(), money = ["AAA", "BBB", "CCC", "DDD"], h = Array.from({ length: 12 }, (_, i) => ({ country: i % 4, m: place(`h${i}`, c) }));
    // Hospital i has i + 1 patients, each billed 1 000 smallest units. Country k holds hospitals k, k+4, k+8: 3k + 15 patients.
    h.forEach((x, i) => { for (let k = 0; k <= i; k++)
        ok(x.m.bill("rex", ok(x.m.register("rex", { ref: `v${i}-${k}` })).p, [{ code: "C1", cents: 1_000 }])); });
    const sum = money.map((cur, k) => ({ cur, patients: h.filter((x) => x.country === k).reduce((s, x) => s + x.m.patients().length, 0), owed: h.filter((x) => x.country === k).reduce((s, x) => s + x.m.kinds("bill").reduce((a, o) => a + x.m.owed(o.id), 0), 0) }));
    assert.deepEqual(sum, [{ cur: "AAA", patients: 15, owed: 15_000 }, { cur: "BBB", patients: 18, owed: 18_000 }, { cur: "CCC", patients: 21, owed: 21_000 }, { cur: "DDD", patients: 24, owed: 24_000 }]);
    assert.equal(sum.reduce((s, x) => s + x.patients, 0), 78); // 1 + 2 + ... + 12
    const p = h[0].m.patients()[0];
    assert.equal(why(h[0].m.forPlace(p, "h1")), "not_shared", "nothing crosses without the person's yes");
});
test("MED-02: each country's own confirmed answers decide what a place there may use, and a missing one is never a yes", () => {
    const c = clock();
    let law = {};
    const m = place("tab", c, { law: () => law }), p = ok(m.register("rex", { ref: "v" })).p, L = new LiveListening(m, c.now), sent = [];
    const P = new LivePharmacy(m, () => true, (o) => { sent.push(o.ref); return true; });
    ok(m.receive("pia", "sample-para", "B1", 100, T0 + 100 * D));
    const rx = ok(m.prescribe("ama", p, "sample-para", 10)).id;
    ok(P.pack("pia", rx, ["B1"])); // care in the place itself never waits
    assert.equal(why(m.prescribe("ama", p, "sample-morph", 5)), "paper_needed");
    assert.equal(m.rx(p).length, 1);
    assert.equal(why(P.toDoor("pia", rx, true)), "not_here_yet");
    assert.equal(why(L.start("l1", "ama", p, true)), "not_here_yet");
    assert.equal(ok(P.order("pia", [{ item: "sample-para", qty: 50 }])).sent, false);
    assert.deepEqual(sent, []);
    law = { controlled_electronic: true, medicine_delivery: true, listening: true, supplier_link: true, assistant_draft: false };
    ok(m.prescribe("ama", p, "sample-morph", 5));
    ok(P.toDoor("pia", rx, true));
    ok(L.start("l1", "ama", p, true));
    assert.equal(why(L.draft("l1", [])), "not_here_yet", "listening is allowed there, drafting by an assistant is not");
    assert.equal(ok(P.order("pia", [{ item: "sample-para", qty: 50 }])).sent, true);
    law = null;
    ok(L.draft("l1", [])); // a practice place has every part
});
test("MED-03: penicillin prescribed offline to a patient allergic to it: warned, a reason needed, and it is kept", () => {
    const c = clock(), m = place("tab", c), p = ok(m.register("rex", { ref: "v" })).p;
    ok(m.allergy("nia", p, "penicillin"));
    assert.deepEqual(m.prescribe("ama", p, "sample-amox", 21), { ok: false, why: "warning", warnings: ["allergy:penicillin"], list_day: T0 - 3 * D });
    assert.equal(m.rx(p).length, 0);
    const r = ok(m.prescribe("ama", p, "sample-amox", 21, "Allergy test was negative last month"));
    assert.deepEqual(r.warned, ["allergy:penicillin"]);
    assert.deepEqual([m.rx(p)[0].by, m.rx(p)[0].reason], ["ama", "Allergy test was negative last month"]);
    assert.equal(why(m.prescribe("nia", p, "sample-para", 1)), "role", "a nurse does not prescribe here");
    ok(m.prescribe("ama", p, "sample-warf", 10));
    assert.deepEqual(m.check(p, "sample-ibu").warnings, ["clash:sample-warf"]);
    assert.deepEqual(new LiveMed("x", TEAM, c.now).check("x-P1", "sample-para").warnings, ["no_list"], "with no licensed list it says so");
});
test("MED-04: two clinicians change the same record offline: nothing is lost and a named clinician settles it", () => {
    const c = clock(), a = place("a", c), b = place("b", c), p = ok(a.register("rex", { ref: "v" })).p;
    ok(a.setField("ama", p, "weight", "70"));
    meet(a, b);
    c.t += 5;
    ok(a.setField("ama", p, "weight", "72"));
    ok(a.allergy("ama", p, "latex"));
    c.t += 5;
    ok(b.setField("ben", p, "weight", "69"));
    ok(b.allergy("ben", p, "nuts"));
    meet(a, b);
    for (const m of [a, b]) {
        assert.deepEqual(m.field(p, "weight"), { value: null, disagree: [{ value: "72", by: "ama", at: T0 + 5 }, { value: "69", by: "ben", at: T0 + 10 }] });
        assert.deepEqual(m.allergies(p), ["latex", "nuts"], "allergies are always added together");
        assert.deepEqual(m.disagreements(), [{ p, field: "weight" }]);
    }
    assert.equal(why(a.settle("nia", p, "weight", "72")), "role");
    ok(a.settle("ama", p, "weight", "72"));
    meet(a, b);
    assert.deepEqual(b.field(p, "weight"), { value: "72", disagree: [] });
    assert.equal(b.of(p, "field").length, 4, "70, 72, 69 and the settled 72 all stay");
});
test("MED-05: 180 people after a bus crash: tags, danger first, beds, and names joined later", () => {
    const c = clock(), m = place("er", c), col = ["red", "orange", "yellow", "green", "black"], tag = [];
    // Tag i gets colour i mod 5: 36 of each. One arrives each minute.
    for (let i = 0; i < 180; i++) {
        c.t = T0 + i;
        const p = ok(m.register("nia", { tag: `T${i + 1}` })).p;
        ok(m.arrive("nia", p));
        ok(m.signs("nia", p, {}, col[i % 5]));
        tag.push(p);
    }
    const l = m.line();
    assert.equal(l.length, 180);
    assert.deepEqual(col.map((x) => l.filter((y) => y.colour === x).length), [36, 36, 36, 36, 36]);
    assert.deepEqual([l[0].p, l[35].p, l[36].p], [tag[0], tag[175], tag[1]]); // the last red is 175; then the first orange
    ok(m.admit("nia", tag[0], "R1"));
    assert.equal(why(m.admit("nia", tag[5], "R1")), "bed_taken");
    assert.equal(m.line().length, 179);
    const known = ok(m.register("rex", { ref: "vault-ada" })).p;
    ok(m.allergy("nia", known, "penicillin"));
    assert.equal(why(m.joinPatients("nia", known, tag[0], "brother came")), "role");
    ok(m.joinPatients("lead", known, tag[0], "Brother confirmed, ID card seen"));
    assert.equal(m.id(tag[0]), known);
    assert.deepEqual(m.allergies(tag[0]), ["penicillin"], "the tag now warns of the allergy");
    assert.equal(m.beds().get("R1"), known);
    assert.equal(m.patients().length, 180); // 180 tags + 1 known - 1 joined
});
test("MED-06: a mother's care and her baby's vaccines across three places", () => {
    const c = clock(), a = place("village", c), b = place("hospital", c), v = place("post", c), mum = ok(a.register("chw", { ref: "v-mum" })).p;
    ok(a.note("nia", mum, "First check", { topic: "pregnancy" }));
    ok(a.refer("chw", mum, "hospital"));
    meet(a, b);
    c.t += 200 * D;
    const baby = ok(b.register("nia", { tag: "Baby of v-mum" })).p, born = c.t;
    ok(b.closeReferral("ama", b.kinds("referral")[0].id, "Baby born at the hospital"));
    meet(a, b, v);
    const dates = [{ vaccine: "sample-A", dose: 1, day: 0 }, { vaccine: "sample-B", dose: 1, day: 42 }, { vaccine: "sample-B", dose: 2, day: 70 }];
    ok(v.receive("pia", "sample-A", "A1", 10, born + 99 * D));
    ok(v.receive("pia", "sample-B", "V1", 10, born + 99 * D));
    ok(v.vaccinate("chw", baby, "sample-A"));
    c.t += 42 * D;
    ok(v.vaccinate("chw", baby, "sample-B"));
    meet(a, b, v);
    assert.deepEqual(a.vaccineDates(baby, born, dates).map((x) => [x.vaccine, x.dose, (x.due - born) / D, x.done]), [["sample-A", 1, 0, true], ["sample-B", 1, 42, true], ["sample-B", 2, 70, false]]);
    assert.equal(a.open().length, 0, "the referral is closed everywhere");
    assert.equal(ok(a.view("nia", mum)).hidden, 1, "the pregnancy note stays locked for a nurse by role alone");
});
test("MED-07: a critical potassium at 2 a.m.: calls go on, one step up, until a clinician confirms", () => {
    const c = clock(), m = place("lab", c), p = ok(m.register("rex", { ref: "v" })).p, o = ok(m.order("ama", p, "potassium")).id, normal = ok(m.order("ama", p, "potassium")).id;
    c.t += 120;
    assert.equal(ok(m.result("lab", o, 71)).critical, true);
    assert.equal(ok(m.result("lab", normal, 45)).critical, false); // above 60 in the laboratory's own tenths
    const call = () => m.chase(["ama", "ben", "lead"]).map((x) => [x.call, x.calls, x.waited]);
    assert.deepEqual(call(), [["ama", 1, 0]]);
    c.t += 5;
    assert.deepEqual(call(), [["ama", 2, 5]]);
    c.t += 5;
    assert.deepEqual(call(), [["ben", 3, 10]]);
    c.t += 12;
    assert.deepEqual(call(), [["lead", 5, 22]]);
    assert.equal(m.chase(["ama"], 60)[0].calls, 5, "nobody can make the wait longer than five minutes");
    assert.equal(why(m.confirm("rex", o)), "role");
    c.t += 1;
    ok(m.confirm("lead", o));
    assert.deepEqual(call(), [["lead", 5, 23]], "looking at it stops nothing (LIVE ALERTS, owner 24 December 2026)");
    ok(m.answer("lead", o, "going"));
    assert.deepEqual(call(), []);
    assert.equal(why(m.answer("lead", o, "done", { text: " " })), "note_missing");
    assert.equal(m.open().some((y) => y.id === o), true);
    ok(m.answer("lead", o, "done", { text: "Treated and measured again" }));
    assert.equal(m.dangerous(["ama"]).length, 0);
    const x = m.orders().find((y) => y.id === o);
    assert.equal(x.confirmed.at - x.released, 23); // 5 + 5 + 12 + 1
});
test("MED-08: a recall blocks 1,260 packs in 18 places and finds all 412 patients", () => {
    const c = clock(), P = Array.from({ length: 18 }, (_, i) => place(`p${i}`, c));
    // 18 places x 93 packs = 1 674 received; 412 go to patients, one each: the first 16 give 23 (368), the last two 22 (44). 1 674 - 412 = 1 262, and two more packs go to one patient who came twice.
    P.forEach((m, i) => { ok(m.receive("pia", "sample-para", "BAD", 93, T0 + 99 * D)); ok(m.receive("pia", "sample-para", "GOOD", 50, T0 + 200 * D)); for (let k = 0; k < (i < 16 ? 23 : 22); k++)
        ok(m.dispense("pia", ok(m.prescribe("ama", ok(m.register("rex", { ref: `v${i}-${k}` })).p, "sample-para", 1)).id)); });
    const again = P[0].patients()[0];
    ok(P[0].dispense("pia", ok(P[0].prescribe("ama", again, "sample-para", 2)).id));
    assert.equal(P.reduce((s, m) => s + m.stock().find((b) => b.batch === "BAD").left, 0), 1_260);
    ok(P[0].hold("pia", "BAD", "recall"));
    for (const m of P.slice(1))
        m.join(P[0].kinds("hold"));
    let people = 0;
    for (const m of P) {
        assert.equal(m.stock().find((b) => b.batch === "BAD").hold, "recall");
        people += m.received("BAD").length;
        const r = ok(m.prescribe("ama", ok(m.register("rex", { ref: "new" })).p, "sample-para", 1));
        assert.deepEqual(ok(m.dispense("pia", r.id)).from, [{ batch: "GOOD", qty: 1 }]);
    }
    assert.equal(people, 412, "the one who came twice is listed once");
});
test("MED-09: a vaccine fridge gets too warm: the doses are held, counted, and no child gets one", () => {
    const c = clock(), m = place("clinic", c);
    ok(m.receive("pia", "sample-A", "F1", 40, T0 + 99 * D));
    ok(m.receive("pia", "sample-A", "F2", 25, T0 + 80 * D));
    ok(m.receive("pia", "sample-A", "OTHER", 5, T0 + 90 * D));
    // Every 10 minutes. The maker's sample range is 200 to 800 hundredths of a degree and 60 minutes. 5.00, then 9.10 seven times (0 to 60 minutes), then 9.10 again: 70 minutes.
    const reads = (n) => [{ at: 0, centi: 500 }, ...Array.from({ length: n }, (_, i) => ({ at: 10 + i * 10, centi: 910 })), { at: 20 + n * 10, centi: 400 }];
    assert.deepEqual(m.fridge("pia", ["F1", "F2"], reads(7), { low: 200, high: 800, minutes: 60 }), { held: [], outside: 60 }, "exactly the maker's limit is still allowed");
    assert.deepEqual(m.fridge("pia", ["F1", "F2"], reads(8), { low: 200, high: 800, minutes: 60 }), { held: ["F1", "F2"], outside: 70 });
    assert.equal(m.stock().filter((b) => b.hold).reduce((s, b) => s + b.left, 0), 65);
    for (let i = 0; i < 5; i++)
        assert.equal(ok(m.vaccinate("nia", ok(m.register("rex", { ref: `k${i}` })).p, "sample-A")).batch, "OTHER");
    assert.equal(why(m.vaccinate("nia", m.patients()[0], "sample-A")), "not_enough");
});
test("MED-10: a theatre day of 24 operations, a late start and one emergency", () => {
    // Four rooms with six cases of 60 minutes, 15 to clean: a room runs 8:00 (480) and each next case starts 75 later. Room D starts 30 late.
    const cases = ["A", "B", "C", "D"].flatMap((room) => Array.from({ length: 6 }, (_, i) => ({ id: `${room}${i + 1}`, room, minutes: 60, checks: MED_CHECKS, implants: i === 0 ? [`IMP-${room}`] : [] }))), day = { from: 480, clean: 15, recovery: 45, beds: 4 };
    const plain = medTheatre(cases, day);
    assert.equal(plain.slots.length, 24);
    assert.deepEqual(plain.ends, { A: 915, B: 915, C: 915, D: 915 }); // 480 + 5 x 75 + 60
    assert.deepEqual(plain.waiting_bed, [], "four end together and each has a bed for 45 of the 75 minutes");
    // The emergency is known at 600, 90 minutes long. Free after the case under way: A, B, C at 480 + 150 = 630, D at 510 + 150 = 660. It goes to A at 630.
    const e = medTheatre(cases, day, { D: 30 }, { at: 600, c: { id: "E", minutes: 90, checks: MED_CHECKS } });
    const s = e.slots.find((x) => x.id === "E");
    assert.deepEqual([s.room, s.from, s.to], ["A", 630, 720]);
    assert.equal(e.slots.length, 25);
    assert.deepEqual(e.ends, { A: 1_020, B: 915, C: 915, D: 945 }); // A: 915 + 90 + 15; D: 915 + 30
    assert.deepEqual(medTheatre([{ ...cases[0], checks: ["before_cut"] }, ...cases.slice(1)], day).refused, ["A1"], "no case starts with a safety check missing");
});
test("MED-11: a ward of 40 beds for a week: no dose missed or given twice", () => {
    const c = clock(), m = place("ward", c), p = Array.from({ length: 40 }, (_, i) => { const x = ok(m.register("rex", { ref: `v${i}` })).p; ok(m.admit("nia", x, `B${i + 1}`)); return x; });
    assert.equal(m.beds().size, 40);
    let given = 0;
    // 40 patients x 3 rounds x 7 days = 840 doses. Every tenth patient has the two-person medicine: 4 x 21 = 84 of them.
    for (let r = 0; r < 21; r++)
        for (const [i, x] of p.entries()) {
            const item = i % 10 ? "sample-para" : "sample-morph", due = T0 + r * 480;
            if (i % 10 === 0)
                assert.equal(why(m.give("nia", x, item, due)), "second_person");
            ok(m.give("nia", x, item, due, { second: "noa" }));
            given++;
            if (r === 3 && i === 1)
                assert.equal(why(m.give("noa", x, item, due)), "already_given");
        }
    assert.deepEqual([given, m.kinds("dose").length, m.kinds("dose").filter((o) => o.d.item === "sample-morph" && o.d.second === "noa").length], [840, 840, 84]);
    ok(m.discharge("nia", p[0]));
    ok(m.move("nia", p[1], "B1"));
    assert.equal(m.beds().get("B1"), p[1]);
    assert.equal(m.beds().size, 39);
    assert.equal(why(m.move("nia", p[2], "B1")), "bed_taken");
    assert.equal(why(m.give("nia", p[3], "sample-para", T0 + 99_999, { missed: " " })), "reason");
});
const INS = { alpha: ["alma", "alex"], beta: ["bea", "bob"] }, PLAN = (insurer, more = {}) => ({ insurer, id: "std", pays_bp: { C1: 8_000, S1: 9_000 }, needs_yes: ["S1"], ...more });
const cover = (c, plans = [PLAN("alpha"), PLAN("beta")]) => { const l = new LiveCover(INS, () => c.t); for (const p of plans)
    ok(l.plan(INS[p.insurer][0], p)); return l; };
test("MED-12: 5,000 claims, 250 mended before sending, 6% refused, corrected and paid, and the money agrees", () => {
    const c = { t: 100 }, l = cover(c);
    ok(l.issue("alma", { insurer: "alpha", member: "M1", plan: "std", from: 0, paid_to: 400, grace: 30 }));
    let mended = 0;
    for (let i = 0; i < 5_000; i++) {
        const x = { id: `K${i}`, insurer: "alpha", member: "M1", place: "clinic", code: "C1", day: 100, cents: 1_000 };
        if (i % 20 === 0) {
            assert.deepEqual(l.send(x, ["referral"]), { ok: false, why: "missing", missing: ["referral"] });
            mended++;
        }
        ok(l.send({ ...x, papers: ["referral"] }, i % 20 === 0 ? ["referral"] : []));
    }
    assert.equal(mended, 250);
    // 6% of 5 000 = 300 refused; 4 700 approved at 80% of 1 000 = 800 each.
    for (let i = 0; i < 5_000; i++)
        ok(l.decide("alma", `K${i}`, i < 300 ? "refused" : "approved", i < 300 ? { why: "Wrong code" } : {}));
    const paid = () => [...l.claims.values()].filter((x) => x.state === "paid").reduce((s, x) => s + x.pays, 0);
    for (let i = 300; i < 5_000; i++)
        ok(l.decide("alma", `K${i}`, "paid"));
    assert.equal(paid(), 3_760_000); // 4 700 x 800
    for (let i = 0; i < 300; i++) {
        assert.equal(ok(l.send({ id: `K${i}`, insurer: "alpha", member: "M1", place: "clinic", code: "S1", day: 100, cents: 1_000 })).again, true);
        ok(l.decide("alex", `K${i}`, "approved"));
        ok(l.decide("alex", `K${i}`, "paid"));
    }
    assert.equal(paid(), 4_030_000);
    assert.equal(l.claims.size, 5_000); // + 300 x 900
    assert.equal(l.carried("alpha", 100, 100), 5_000, "a claim mended and sent again is carried once");
});
test("MED-13: reception, pharmacist and doctor open one patient: each sees only their part, and an odd look is shown", () => {
    const c = clock(), m = place("x", c), p = ok(m.register("rex", { ref: "v" })).p;
    ok(m.allergy("nia", p, "latex"));
    ok(m.note("ama", p, "Cough"));
    ok(m.note("ama", p, "Private talk", { topic: "mental_health" }));
    ok(m.prescribe("ama", p, "sample-para", 10));
    assert.deepEqual(Object.keys(ok(m.view("rex", p)).parts), ["identity", "visit"]);
    assert.deepEqual(Object.keys(ok(m.view("pia", p)).parts), ["identity", "allergies", "medicines"]);
    const d = ok(m.view("ama", p));
    assert.deepEqual([d.parts.notes, d.parts.locked], [["Cough"], ["Private talk"]]);
    assert.deepEqual(Object.keys(ok(m.view("own", p)).parts), ["money"]);
    c.t += 3 * D;
    ok(m.view("ben", p));
    assert.deepEqual(m.looks(p).filter((l) => l.odd).map((l) => l.by), ["pia", "own", "ben"], "looks with no care by that person that day, for the privacy lead to see");
    assert.equal(m.looks(p).length, 5);
});
test("MED-14: a person shares with a second hospital, then stops", () => {
    const c = clock(), m = place("one", c), two = place("two", c), p = ok(m.register("rex", { ref: "v" })).p, me = `person:${p}`;
    ok(m.note("ama", p, "Knee"));
    ok(m.note("ama", p, "Locked", { topic: "hiv" }));
    assert.equal(why(m.share(p, "two", T0 + 9 * D, "ama")), "only_the_person");
    assert.equal(why(m.share(p, "two", T0, me)), "needs_an_end");
    ok(m.share(p, "two", T0 + 9 * D, me));
    const got = ok(m.forPlace(p, "two")).ops;
    two.join(got);
    assert.deepEqual(two.of(p, "note").map((o) => o.d.text), ["Knee"], "the locked note does not travel by itself");
    c.t += D;
    ok(m.stop(p, "two", me));
    ok(m.note("ama", p, "After"));
    assert.equal(why(m.forPlace(p, "two")), "not_shared");
    assert.equal(two.of(p, "note").length, 1, "what the law makes them keep stays; nothing new comes");
    ok(m.share(p, "two", T0 + 3 * D, me));
    c.t += 5 * D;
    assert.equal(m.shared(p, "two"), false, "it ends by itself");
});
test("MED-15: an unconscious patient's card is read offline, and the record is opened with a reason that is told", () => {
    const c = clock(), m = place("er", c), p = ok(m.register("rex", { ref: "v" })).p;
    ok(m.setField("nia", p, "blood_group", "O−"));
    ok(m.setField("nia", p, "conditions", "Diabète, type 1"));
    ok(m.setField("nia", p, "contact", "+000 000|7"));
    ok(m.allergy("nia", p, "penicillin"));
    ok(m.allergy("nia", p, "nuts, all"));
    ok(m.prescribe("ama", p, "sample-para", 1));
    assert.deepEqual(LiveMed.readCard(m.card(p)), { ok: true, blood_group: "O−", allergies: ["nuts, all", "penicillin"], conditions: "Diabète, type 1", medicines: ["sample-para"], contact: "+000 000|7" });
    assert.equal(why(LiveMed.readCard("hello")), "not_a_card");
    ok(m.note("ama", p, "Locked", { topic: "hiv" }));
    assert.equal(why(m.view("rex", p, { save_life: "please" })), "reason", "reception cannot");
    assert.equal(why(m.view("nia", p, { save_life: " " })), "reason");
    assert.deepEqual(ok(m.view("nia", p, { save_life: "Not breathing" })).parts.locked, ["Locked"]);
    assert.deepEqual(m.looks(p).filter((l) => l.glass).map((l) => [l.by, l.glass]), [["nia", "Not breathing"]]);
});
test("MED-16: 60 community health workers visit 9,000 homes, and every total matches", () => {
    const homes = new Map(Array.from({ length: 9_000 }, (_, i) => [`H${i}`, `W${i % 60}`])), v = [];
    // Homes 0 to 8 969 are visited (30 missed). Every 100th has a danger sign: 0 to 8 900 = 90 homes; every 300th of them is referred by nobody: 30. The first 500 visits arrive twice.
    for (let i = 0; i < 8_970; i++)
        v.push({ id: `V${i}`, worker: `W${i % 60}`, home: `H${i}`, day: i % 5, danger: i % 100 === 0, ...(i % 100 === 0 && i % 300 !== 0 ? { referred: "clinic" } : {}) });
    const r = medRounds([...v, ...v.slice(0, 500), { id: "X", worker: "W1", home: "H0", day: 5, danger: false }], homes);
    assert.deepEqual([r.visits, r.homes, r.danger, r.referred, r.tasks.length, r.missed.length], [8_971, 8_970, 90, 60, 30, 30]);
    assert.deepEqual(r.wrong_area, ["X"]);
    assert.deepEqual(r.tasks[0], { home: "H0", worker: "W0" });
});
test("MED-17: a vaccine drive of 2,000,000 doses reports with no double count", () => {
    const d = new MedDrive(4_000);
    let again = 0;
    // 500 posts x 4 000 doses = 2 000 000, over 10 areas of 50 posts: 200 000 each. Every post sends its first 100 twice: 50 000 repeats.
    for (let p = 0; p < 500; p++) {
        for (let k = 0; k < 4_000; k++)
            assert.ok(d.dose(`P${p}`, `A${p % 10}`, k));
        for (let k = 0; k < 100; k++)
            if (!d.dose(`P${p}`, `A${p % 10}`, k))
                again++;
    }
    const r = d.report("week-1");
    assert.deepEqual([r.total, again, r.first, d.report("week-1").first], [2_000_000, 50_000, true, false]);
    assert.ok(Object.values(r.areas).every((x) => x === 200_000));
    assert.deepEqual(d.report("week-1").id, r.id);
    assert.equal(d.dose("P0", "A0", 4_000), false);
});
test("MED-18: 80,000 old records come in: doubles found, unclear lines kept for people, none guessed", () => {
    const rows = [];
    // 60 000 from the old system and 20 000 from paper. Of the paper ones 1 500 are the same person written another way, 700 have a bad birth date, 300 an unclear allergy; 400 system lines come twice.
    for (let i = 0; i < 59_600; i++)
        rows.push({ id: `S${i}`, name: `Zoé Person${i}`, born: "1980-02-29", from: "old", line: i });
    for (let i = 0; i < 400; i++)
        rows.push({ ...rows[i] });
    for (let i = 0; i < 20_000; i++)
        rows.push(i < 1_500 ? { id: `R${i}`, name: `PERSON${i}, zoe`, born: "1980-02-29", from: "paper", line: i } : i < 2_200 ? { id: `R${i}`, name: `Ana ${i}`, born: "1981-02-29", from: "paper", line: i } : i < 2_500 ? { id: `R${i}`, name: `Bo ${i}`, born: "1990-01-01", from: "paper", line: i, allergies: "penic?" } : { id: `R${i}`, name: `Cy ${i}`, born: "1990-01-01", from: "paper", line: i });
    const r = medMoveIn(rows);
    assert.deepEqual([r.total, r.again.length, r.look.length, r.unread.length, r.good.length], [80_000, 400, 1_500, 1_000, 78_600]); // 80 000 - 400 - 1 000
    assert.equal(r.unread.filter((x) => x.why === "born").length, 700);
    assert.equal(r.unread.filter((x) => x.why === "allergies").length, 300);
    assert.deepEqual(r.look[0], { a: "old/S0", b: "paper/R0" });
});
test("MED-19: 200 drafted notes: every fact has a source, planted errors are caught, nothing is signed", () => {
    let kept = 0, none = 0, differs = 0;
    // 200 notes of 6 facts = 1 200. Every 10th note has one invented fact (20) and every 25th a changed number (8).
    for (let n = 0; n < 200; n++) {
        const heard = Object.fromEntries(Array.from({ length: 6 }, (_, k) => [`${n}/${k}`, `value ${n}.${k}`])), f = Object.entries(heard).map(([source, value], k) => ({ say: `Fact ${k}`, value, source: source }));
        if (n % 10 === 0)
            f[0] = { say: "Invented", value: "x", source: null };
        if (n % 25 === 0)
            f[1] = { ...f[1], value: "value changed" };
        const d = medDraft(f, heard);
        kept += d.keep.length;
        none += d.out.filter((o) => o.why === "no_source").length;
        differs += d.out.filter((o) => o.why === "differs").length;
        assert.equal(d.signed, false);
    }
    assert.deepEqual([kept, none, differs], [1_172, 20, 8]);
});
test("MED-20: the main device fails in the day: another carries on and nothing is lost", () => {
    const c = clock(), main = place("main", c), next = place("next", c), old = ok(main.register("rex", { ref: "v0" })).p;
    meet(main, next);
    for (let i = 0; i < 30; i++) {
        c.t += 3;
        ok(main.order("ama", old, "sugar"));
        next.join(main.log.all().slice(-1));
    }
    c.t += 2;
    const lastOnMain = ok(main.order("ama", old, "sugar")).id; // written, then the power went before it was passed on
    for (let i = 0; i < 20; i++) {
        c.t += 3;
        ok(next.result("lab", next.orders()[i].id, 50));
    }
    assert.deepEqual([next.orders().length, next.orders().filter((o) => o.result !== null).length], [30, 20]);
    meet(main, next);
    assert.deepEqual(main.log.all(), next.log.all());
    assert.equal(next.orders().length, 31);
    assert.ok(next.orders().some((o) => o.id === lastOnMain));
    assert.equal(next.open().length, 31, "a result stays open until a clinician confirms it");
    // A hundred and twenty notes written in the same minute keep their order on every device.
    for (let i = 1; i <= 120; i++)
        ok(next.note("ama", old, `n${i}`));
    main.join(next.log.all());
    assert.deepEqual(main.of(old, "note").map((o) => o.d.text), Array.from({ length: 120 }, (_, i) => `n${i + 1}`));
    assert.deepEqual(main.log.all(), next.log.all());
    const back = new LiveMed("main", TEAM, c.now);
    back.join(next.log.all());
    ok(back.order("ama", old, "sugar"));
    assert.equal(back.orders().length, 32, "a replaced device never uses an old number again");
});
test("MED-21: cover for 3,000 staff and their families shows exactly as issued, and the employer sees no illness", () => {
    const c = { t: 10 }, l = cover(c, [PLAN("alpha", { wait_days: { S1: 90 } })]);
    // 3 000 staff, each with 2 family members: 9 000 cards. The last 100 staff families start on day 20.
    for (let i = 0; i < 9_000; i++)
        ok(l.issue("alma", { insurer: "alpha", member: `M${i}`, plan: "std", from: i >= 8_700 ? 20 : 0, paid_to: 30, grace: 15, employer: "acme" }));
    assert.equal(l.memberCount("alpha"), 9_000);
    assert.equal(l.forEmployer("acme").covered.length, 8_700);
    c.t = 20;
    assert.equal(l.forEmployer("acme").covered.length, 9_000);
    assert.equal(l.state("alpha", "M0", "S1"), "waiting");
    assert.equal(l.state("alpha", "M0", "S1", 90), "ended", "the wait is over but nothing is paid after day 45");
    assert.equal(l.state("alpha", "M0", "C1", 45), "grace");
    assert.equal(l.state("alpha", "M0", "C1", 46), "ended");
    for (let i = 0; i < 4; i++) {
        ok(l.send({ id: `C${i}`, insurer: "alpha", member: `M${i}`, place: "p", code: "C1", day: 20, cents: 1_000 }));
        ok(l.decide("alma", `C${i}`, "approved"));
    }
    assert.deepEqual([l.forEmployer("acme").claims, l.forEmployer("acme").cents], [null, null], "four people are too few to show");
    ok(l.send({ id: "C4", insurer: "alpha", member: "M4", place: "p", code: "C1", day: 20, cents: 1_000 }));
    ok(l.decide("alma", "C4", "approved"));
    assert.deepEqual([l.forEmployer("acme").claims, l.forEmployer("acme").cents], [5, 4_000]);
    assert.deepEqual(Object.keys(l.forEmployer("acme")), ["covered", "claims", "cents"]);
    assert.equal(why(l.issue("boss", { insurer: "alpha", member: "Z", plan: "std", from: 0, paid_to: 1, grace: 0 })), "only_the_insurer");
});
test("MED-22: 20,000 claims from 140 clinics to 6 insurers: each reaches the right one once, and the fees match by hand", () => {
    const people = Object.fromEntries(Array.from({ length: 6 }, (_, i) => [`I${i}`, [`person${i}`]])), l = new LiveCover(people, () => 50);
    for (let i = 0; i < 6; i++) {
        ok(l.plan(`person${i}`, { insurer: `I${i}`, id: "std", pays_bp: { C1: 8_000 }, needs_yes: [] }));
        ok(l.issue(`person${i}`, { insurer: `I${i}`, member: "M", plan: "std", from: 0, paid_to: 99, grace: 0 }));
    }
    // Claim k goes to insurer 0 when k is below 10 000, and else to k mod 5 + 1: 2 000 each. The first 1 000 are sent twice.
    for (let k = 0; k < 20_000; k++) {
        const x = { id: `K${k}`, insurer: k < 10_000 ? "I0" : `I${(k % 5) + 1}`, member: "M", place: `clinic${k % 140}`, code: "C1", day: 50, cents: 500 };
        assert.equal(ok(l.send(x)).again, false);
        if (k < 1_000)
            assert.equal(ok(l.send(x)).again, true);
    }
    assert.deepEqual([0, 1, 2, 3, 4, 5].map((i) => l.carried(`I${i}`, 1, 99)), [10_000, 2_000, 2_000, 2_000, 2_000, 2_000]);
    for (const who of ["lynkassist", "clinic0", "person1"])
        assert.equal(why(l.decide(who, "K0", "approved")), "only_the_insurer");
    assert.ok([...l.claims.values()].every((x) => x.state === "sent" && x.by === null));
    assert.equal(why(l.forInsurer("person1", "K0")), "only_the_insurer");
    // Plus holds 1 000 claims: (10 000 - 1 000) x 5 cents = 45 000. With 1 000 members the plan is 1 900: 46 900 cents.
    assert.deepEqual(medCoverMonth("plus", 1_000, 10_000), { plan: 1_900, members: 0, claims: 45_000, total: 46_900, move_up: false });
    assert.equal(medCoverMonth("max", 250_000, 20_000).total, 214_900); // $149 + 200 x $10
    assert.deepEqual(medCoverMonth("free", 100, 500), { plan: 0, members: 0, claims: 0, total: 0, move_up: true });
    assert.equal(medCareMonth("plus", 4_500).total, 2_800); // $19 + 3 x $3
});
test("MED-23: with no internet the last answer and its day show, an emergency goes first, and the claim is settled later", () => {
    const c = { t: 10 }, l = cover(c);
    ok(l.issue("alma", { insurer: "alpha", member: "M", plan: "std", from: 0, paid_to: 30, grace: 0 }));
    const kept = l.check("alpha", "M", "S1");
    assert.deepEqual(kept, { state: "covered", pays_bp: 9_000, needs_yes: true, left_cents: null, day: 10, insurer: "alpha" });
    c.t = 13;
    assert.deepEqual(l.ask("Q1", { emergency: true }), { treat_now: true, answer: "waiting" });
    assert.deepEqual(l.ask("Q1", { emergency: false }), { treat_now: false, answer: "waiting" });
    assert.equal(kept.day, 10, "the clinic sees how old the answer is");
    ok(l.send({ id: "K", insurer: "alpha", member: "M", place: "p", code: "S1", day: 13, cents: 10_000 }));
    ok(l.answer("alex", "alpha", "Q1", true));
    ok(l.decide("alex", "K", "approved"));
    assert.equal(l.claims.get("K").pays, 9_000);
    assert.equal(why(l.answer("alex", "alpha", "Q2", false)), "reason");
});
test("MED-24: a refused claim is appealed: another person at the insurer decides, and never opens the record", () => {
    const c = { t: 10 }, l = cover(c);
    ok(l.issue("alma", { insurer: "alpha", member: "M", plan: "std", from: 0, paid_to: 30, grace: 0 }));
    ok(l.send({ id: "K", insurer: "alpha", member: "M", place: "p", code: "C1", day: 10, cents: 5_000 }));
    assert.equal(why(l.decide("alma", "K", "refused")), "reason");
    assert.equal(why(l.decide("alma", "K", "refused", { why: "x", rule: true })), "a_person_must_say_no");
    ok(l.decide("alma", "K", "refused", { why: "Not in the plan" }));
    assert.equal(why(l.appeal("alma", "K", "approved", "Looked again")), "another_person");
    assert.equal(why(l.appeal("ama", "K", "approved", "Doctor says")), "only_the_insurer");
    ok(l.appeal("alex", "K", "approved", "The plan does cover it"));
    assert.deepEqual([l.claims.get("K").pays, l.claims.get("K").by], [4_000, "alex"]);
    assert.deepEqual(Object.keys(ok(l.forInsurer("alex", "K")).claim), ["member", "code", "day", "cents", "place"]);
});
test("MED-25: a national scheme renews 1,000,000 members, 80,000 of them late", () => {
    const c = { t: 400 }, l = cover(c, [PLAN("alpha")]);
    for (let i = 0; i < 1_000_000; i++)
        l.issue("alma", { insurer: "alpha", member: `${i}`, plan: "std", from: 0, paid_to: 399, grace: 30 });
    for (let i = 80_000; i < 1_000_000; i++)
        l.renew("alma", "alpha", `${i}`, 764);
    const count = (d) => { const n = {}; for (let i = 0; i < 1_000_000; i++) {
        const s = l.state("alpha", `${i}`, "C1", d);
        n[s] = (n[s] ?? 0) + 1;
    } return n; };
    assert.deepEqual(count(400), { grace: 80_000, covered: 920_000 });
    assert.deepEqual(count(429), { grace: 80_000, covered: 920_000 });
    assert.deepEqual(count(430), { ended: 80_000, covered: 920_000 }); // 399 + 30 = 429 is the last day
    ok(l.renew("alma", "alpha", "5", 764));
    assert.equal(l.state("alpha", "5", "C1", 430), "covered");
});
test("MED-28: 1,200 tests and 300 referrals over a month: none without a named person, and every planted loss is found", () => {
    const c = clock(), staff = TEAM.map((s) => (s.id === "ben" ? { ...s, until: T0 + 20 * D } : s)), m = new LiveMed("x", staff, c.now), p = ok(m.register("rex", { ref: "v" })).p, tests = [], refs = [];
    for (let i = 0; i < 1_200; i++) {
        c.t = T0 + Math.floor(i / 80) * D;
        tests.push(ok(m.order(i % 2 ? "ben" : "ama", p, "sugar")).id);
    }
    for (let i = 0; i < 300; i++)
        refs.push(ok(m.refer("ama", p, "hospital")).id);
    // Planted: every 100th test has no result (12), every 100th from 50 has a result nobody confirmed (12), and every 50th referral stays open (6): 30.
    c.t = T0 + 18 * D;
    const log = m.log;
    tests.forEach((id, i) => { if (i % 100 === 0)
        return; log.add({ at: c.t, by: "lab", p, kind: "result", d: { order: id, value: 50, critical: false } }); if (i % 100 !== 50)
        log.add({ at: c.t, by: "ama", p, kind: "confirmed", d: { order: id } }); });
    refs.forEach((id, i) => { if (i % 50)
        log.add({ at: c.t, by: "ama", p, kind: "referral_closed", d: { id, how: "Seen" } }); });
    const o = m.open();
    assert.deepEqual([o.filter((x) => x.kind === "test").length, o.filter((x) => x.kind === "referral").length], [24, 6]);
    assert.ok(o.every((x) => x.owner));
    assert.deepEqual(o[0], { kind: "test", id: tests[0], p, owner: "ama", at: T0 }, "the oldest is on top");
    const odd = ok(m.order("ben", p, "sugar")).id;
    c.t = T0 + 21 * D;
    assert.equal(m.open().find((x) => x.id === odd).owner, "lead", "ben has left: the clinical lead takes it");
});
test("MED-29: a hospital is locked out for 36 hours: paper goes on, and is scanned back once", () => {
    const c = clock(), m = place("h", c), p = ok(m.register("rex", { ref: "v" })).p;
    ok(m.allergy("nia", p, "latex"));
    const sealed = medMoveOut(m.log.all(), sha);
    const read = new LiveMed("read-only", TEAM, c.now);
    read.join(ok(medReadOut(sealed.text, sealed.seal, sha)).ops);
    assert.deepEqual(read.allergies(p), ["latex"], "the sealed copy can be read");
    assert.equal(why(medReadOut(sealed.text.replace("latex", "nuts"), sealed.seal, sha)), "changed_on_the_way");
    // 600 numbered forms were printed; 540 are used. 20 were scanned twice, 6 cannot be read, one is not ours.
    const printed = new Set(Array.from({ length: 600 }, (_, i) => `F${i}`)), forms = Array.from({ length: 540 }, (_, i) => (i < 6 ? { form: `F${i}`, unread: "wet" } : { form: `F${i}`, kind: "dose", p, at: T0 + i * 4, by: "nia", d: { item: "sample-para", due: T0 + i * 4 } }));
    const s = medScanBack([...forms, ...forms.slice(100, 120), { form: "Z9", unread: "?" }], printed);
    assert.deepEqual([s.ops.length, s.again.length, s.to_read.length, s.not_ours, s.missing.length], [534, 20, 6, ["Z9"], 60]);
    c.t += 36 * 60;
    assert.equal(m.join(s.ops).added, 534);
    assert.deepEqual(m.join(s.ops), { added: 0, same: 534 });
    assert.ok(m.of(p, "dose").every((o) => o.d.came_in === "paper"));
    assert.equal(why(m.give("nia", p, "sample-para", T0 + 6 * 4)), "already_given", "a dose given on paper is not given again");
});
test("MED-30: a camp of 25,000 people with no ID: numbers, vaccines and later joining, with no wrong match", () => {
    const c = clock(), m = place("camp", c), P = [];
    for (let i = 0; i < 25_000; i++)
        m.log.add({ at: T0, by: "chw", p: `camp-P${i}`, kind: "patient", d: { ref: null, tag: `Camp ${i}` } }), P.push(`camp-P${i}`);
    ok(m.receive("pia", "sample-A", "V", 30_000, T0 + 99 * D));
    for (let i = 0; i < 25_000; i += 5)
        m.log.add({ at: T0 + 1, by: "chw", p: P[i], kind: "vaccine", d: { vaccine: "sample-A", batch: "V", qty: 1 } });
    assert.equal(m.stock()[0].left, 25_000); // 30 000 - 5 000
    // Later 1 000 turn out to be written twice. A person joins each pair; nothing joins by itself.
    assert.equal(m.patients().length, 25_000);
    for (let i = 0; i < 1_000; i++)
        m.log.add({ at: T0 + 2, by: "lead", p: P[i], kind: "joined", d: { gone: P[i + 12_500], why: "Same family, seen together" } });
    assert.equal(m.patients().length, 24_000);
    assert.equal(m.of(P[0], "vaccine").length, 2, "both doses of the two records are kept and seen");
    assert.equal(m.received("V").length, 4_800, "5 000 doses, 200 pairs were both vaccinated");
    assert.equal(why(m.joinPatients("lead", P[0], P[12_500], "again")), "same");
    assert.equal(why(m.joinPatients("lead", P[1], P[2], "")), "reason");
});
test("MED-32: a traveller's summary made in French is read in Japanese: every code matches and nothing is guessed", () => {
    const t = { format: "LMT1", made: T0, allergies: [{ system: "S", code: "91936005" }], medicines: [{ system: "A", code: "X01", dose: "500 mg" }, { system: "A", code: "X02", dose: "10 mg" }], conditions: [{ system: "S", code: "46635009" }], vaccines: [{ system: "V", code: "07", day: 1 }] };
    const fr = { "S:91936005": "Allergie à la pénicilline", "A:X01": "Médicament un", "A:X02": "Médicament deux", "S:46635009": "Diabète de type 1", "V:07": "Vaccin sept" }, ja = { "S:91936005": "ペニシリンアレルギー", "A:X01": "薬一", "S:46635009": "1型糖尿病", "V:07": "ワクチン七" };
    const a = medTravelRead(t, fr), b = medTravelRead(t, ja);
    assert.deepEqual(a.map((x) => x.key), b.map((x) => x.key));
    assert.equal(b[0].text, "ペニシリンアレルギー");
    assert.equal(b[1].text, "薬一 500 mg");
    assert.deepEqual(b.filter((x) => !x.known), [{ part: "medicines", key: "A:X02", text: "A:X02 10 mg", known: false }], "a code with no word stays a code, marked");
});
test("MED-33: an outbreak in four districts: 640 cases and 5,100 contacts, each once, and no name above the district", () => {
    const o = new MedOutbreak(21), DD = ["North", "East", "South", "West"];
    let twice = 0;
    // Cases: 300 North, 200 East, 137 South, 3 West = 640. The first 60 are reported by two posts.
    const at = (i) => (i < 300 ? 0 : i < 500 ? 1 : i < 637 ? 2 : 3);
    for (let i = 0; i < 640; i++)
        o.caseOf(`c${i}`, DD[at(i)], 1);
    for (let i = 0; i < 60; i++)
        if (!o.caseOf(`c${i}`, "North", 2))
            twice++;
    for (let i = 0; i < 5_100; i++) {
        o.contact({ person: `k${i}`, of: `c${i % 640}`, day: 1, district: DD[i % 4] });
        if (i % 3 === 0)
            o.contact({ person: `k${i}`, of: "c1", day: 2, district: DD[i % 4] });
    }
    assert.deepEqual([o.cases.size, o.contacts.size, twice], [640, 5_100, 60]);
    assert.deepEqual(o.above().cases, { shown: { North: 300, East: 200, South: null, West: null }, total: 640 }, "West has 3, and South goes with it or the total would give it away");
    assert.deepEqual(o.above().contacts.shown, { North: 1_275, East: 1_275, South: 1_275, West: 1_275 });
    assert.equal(medPrivate(o.above()).length, 0);
    assert.equal(JSON.stringify(o.above()).includes("c1"), false);
    for (let i = 0; i < 400; i += 4)
        o.check(`k${i}`, 5);
    assert.equal(o.due("North", 5).length, 1_175);
    o.caseOf("k400", "North", 5);
    assert.equal(o.due("North", 5).length, 1_174, "a contact who becomes a case is no longer followed as a contact");
    // k-numbers divisible by 4 and by 3 were met again on day 2, so they are followed to day 23: 1 275 / 3 = 425. The rest end on day 22.
    assert.equal(o.due("North", 23).length, 425);
    assert.equal(o.due("North", 24).length, 0);
});
test("MED-34: a person with two insurers sees the right price before care, and LynkMedix decides nothing", () => {
    const c = { t: 10 }, l = cover(c, [PLAN("alpha", { pays_bp: { C1: 6_000 }, limit_cents: 50_000 }), PLAN("beta", { pays_bp: { C1: 5_000 } })]);
    for (const [who, insurer] of [["alma", "alpha"], ["bea", "beta"]])
        ok(l.issue(who, { insurer, member: "M", plan: "std", from: 0, paid_to: 30, grace: 0 }));
    const both = [{ insurer: "alpha", member: "M" }, { insurer: "beta", member: "M" }];
    assert.deepEqual(l.price(both, "C1", 20_000), { parts: [{ insurer: "alpha", cents: 12_000, state: "covered", day: 10 }, { insurer: "beta", cents: 8_000, state: "covered", day: 10 }], person: 0, estimate: true }); // 60%, then what is left
    assert.deepEqual(l.price(both, "C1", 200_000).parts.map((x) => x.cents), [50_000, 100_000]);
    assert.equal(l.price(both, "C1", 200_000).person, 50_000); // alpha's limit, beta's half
    assert.deepEqual(l.price([both[1], both[0]], "C1", 60_000).parts.map((x) => x.cents), [30_000, 30_000], "beta first: alpha would pay 36 000 and may pay 50 000, but only 30 000 is left");
    assert.equal(l.price([both[0]], "C1", 20_000).person, 8_000);
    assert.equal(l.claims.size, 0);
    assert.equal(l.price([{ insurer: "alpha", member: "nobody" }], "C1", 100).person, 100);
});
test("MED-35: 40,000 records move in, run side by side, and everything leaves again with nothing missing", () => {
    const c = clock(), m = place("new", c), rows = Array.from({ length: 40_000 }, (_, i) => ({ id: `${i}`, name: `Person ${i}`, born: "1990-05-05", from: "old", line: i })), r = medMoveIn(rows);
    assert.deepEqual([r.good.length, r.look.length, r.unread.length], [40_000, 0, 0]);
    for (const x of r.good)
        m.log.add({ at: T0, by: "rex", p: `old-${x.id}`, kind: "patient", d: { ref: `vault-${x.id}`, tag: null } });
    for (let i = 0; i < 14; i++) {
        c.t += D;
        ok(m.note("ama", `old-${i}`, "Seen — side by side"));
    }
    const out = medMoveOut(m.log.all(), sha);
    assert.equal(out.entries, 40_014);
    const back = new LiveMed("elsewhere", TEAM, c.now);
    assert.equal(back.join(ok(medReadOut(out.text, out.seal, sha)).ops).added, 40_014);
    assert.deepEqual(back.log.all(), m.log.all());
    assert.equal(back.patients().length, 40_000);
});
test("MED-38: 1,000,000 events, messages and bills: none joins a person with an illness, a medicine or a result", () => {
    const c = clock(), m = place("x", c), p = ok(m.register("rex", { ref: "v" })).p;
    ok(m.note("ama", p, "Diabetes"));
    ok(m.prescribe("ama", p, "sample-para", 3));
    const o = ok(m.order("ama", p, "potassium")).id;
    ok(m.result("lab", o, 50));
    ok(m.bill("rex", p, [{ code: "C1", cents: 5 }]));
    const ops = m.log.all();
    let bad = 0;
    for (let i = 0; i < 1_000_000; i++)
        if (medPrivate(medEvent(ops[i % ops.length], () => "TRK")).length)
            bad++;
    assert.equal(bad, 0);
    const s = JSON.stringify(ops.map((x) => medEvent(x, () => "TRK")));
    for (const w of ["Diabetes", "sample-para", "potassium", p, "ama"])
        assert.equal(s.includes(w), false, w);
    assert.deepEqual(medPrivate({ to: "x", lines: [{ code: "C1", diagnosis: "flu" }], name: "A" }), ["lines.0.diagnosis", "name"], "and a leak is found");
    assert.deepEqual(medCounts({ a: 3, b: 9, c: 20 }).shown, { a: null, b: null, c: 20 });
});
test("MED-39: a clinic, its supplier, its insurer and a courier are offline at different times, and nothing is paid, sent or delivered twice", () => {
    const c = clock(), clinic = place("c", c), s = new LiveSupply(new Set(["maker"])), order = { id: "O1", place: "clinic", supplier: "maker", lines: [{ item: "sample-para", qty: 100 }] };
    assert.equal(ok(s.order(order)).again, false);
    assert.equal(ok(s.order(order)).again, true, "the clinic was offline and asked twice");
    assert.equal(why(s.order({ ...order, id: "O2", patient: "v" })), "private");
    assert.equal(why(s.order({ ...order, id: "O3", supplier: "stranger" })), "licence");
    const sent = [{ item: "sample-para", batch: "S1", qty: 60, expiry: T0 + 90 * D }, { item: "sample-para", batch: "S2", qty: 40, expiry: T0 + 80 * D }];
    ok(s.dispatch("maker", "O1", sent));
    ok(s.dispatch("maker", "O1", sent));
    assert.equal(s.orders.get("O1").sent.length, 2);
    const count = { S1: 60, S2: 38 };
    for (const again of [false, true]) {
        const a = ok(s.arrive("clinic", "O1", count));
        assert.deepEqual([a.short, a.first], [[{ batch: "S2", qty: 2 }], !again]);
        if (a.first)
            for (const x of sent)
                ok(clinic.receive("pia", x.item, x.batch, count[x.batch], x.expiry));
    }
    assert.equal(clinic.stock().reduce((n, b) => n + b.left, 0), 98);
    assert.equal(s.orders.get("O1").state, "short");
    assert.deepEqual(ok(s.recall("maker", "S1", "Label")).places, [{ place: "clinic", qty: 60 }]);
    const l = cover({ t: 10 }), claim = { id: "K", insurer: "alpha", member: "M", place: "clinic", code: "C1", day: 10, cents: 1_000 };
    ok(l.issue("alma", { insurer: "alpha", member: "M", plan: "std", from: 0, paid_to: 30, grace: 0 }));
    ok(l.send(claim));
    ok(l.send(claim));
    ok(l.decide("alma", "K", "approved"));
    ok(l.decide("alma", "K", "paid"));
    assert.equal(why(l.decide("alma", "K", "paid")), "move");
    assert.equal(ok(l.send(claim)).claim.state, "paid");
    assert.equal(l.claims.size, 1);
});
// MED-36, 37 and 40, and the engine parts of MED-26 and 31, are in johnny_med_joined.test.ts. Not claimed yet: MED-27 (steps and seconds) needs
// the screens; MED-26 and MED-31 still need real speech and a real call.

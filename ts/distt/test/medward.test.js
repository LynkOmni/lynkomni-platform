/** The ward (MED, section 121.12). Every expected figure is worked by hand beside it (TST-001). Samples, never medical advice. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveMed } from "../src/medcare.js";
import { LivePharmacy } from "../src/medpharm.js";
import { LiveWard } from "../src/medward.js";
const D = 1440, DAY0 = 20_000 * D; // a midnight
const TEAM = [{ id: "ama", role: "doctor" }, { id: "nia", role: "nurse" }, { id: "noa", role: "nurse" }, { id: "rex", role: "reception" }, { id: "cl", role: "clinical_lead" }, { id: "pia", role: "pharmacist" }];
const LIST = { day: DAY0, of: { amox: ["penicillin"], para: ["para"], morph: ["opioid"] }, clash: [], two_people: ["morph"] };
const ok = (x) => { assert.ok(x.ok, JSON.stringify(x)); return x; };
const why = (x) => { assert.equal(x.ok, false, "it should have been refused"); return x.why; };
const ward = (dev = "a") => {
    const c = { t: DAY0 + 7 * 60 }, M = new LiveMed(dev, TEAM, () => c.t, { list: LIST }), W = new LiveWard(M, ["1A", "1B", "2A"].map((id) => ({ id, room: id[0] })), { early: 60, late: 60, midnight: (at) => Math.floor(at / D) * D });
    const person = () => ok(M.register("rex", { ref: "v" })).p, inBed = (bed) => { const p = person(); c.t++; ok(W.admit("nia", p, bed)); return p; };
    return { c, M, W, person, inBed };
};
const PARA = { item: "para", dose: "1 tablet", units: 1, times: [480, 1200], days: 2, gap: 360 }; // 08:00 and 20:00
test("a bed is taken, then to clean, then free; a closed one opens as one to clean", () => {
    const { M, W, person, inBed } = ward(), p = inBed("1A"), q = person();
    assert.equal(why(W.admit("nia", q, "1A")), "bed_taken");
    assert.equal(why(W.admit("nia", q, "9Z")), "unknown");
    assert.equal(why(W.admit("rex", q, "1B")), "role");
    ok(W.move("nia", p, "1B"));
    assert.deepEqual(W.beds().map((b) => b.state), ["to_clean", "taken", "free"]);
    assert.equal(why(W.admit("nia", q, "1A")), "to_clean");
    assert.equal(why(W.cleaned("ama", "1B")), "role");
    ok(W.cleaned("nia", "1A"));
    ok(W.admit("nia", q, "1A"));
    assert.equal(why(W.close("nia", "1A", "Broken")), "bed_taken");
    assert.equal(why(W.close("nia", "2A", "")), "reason");
    ok(W.close("nia", "2A", "Broken"));
    assert.equal(why(W.move("nia", p, "2A")), "closed");
    ok(W.reopen("nia", "2A"));
    assert.equal(W.beds()[2].state, "to_clean");
    assert.equal(M.beds().size, 2);
});
test("the wristband is read first, and it belongs to this stay only", () => {
    const { c, W, inBed } = ward(), p = inBed("1A"), q = inBed("1B");
    const plan = ok(W.plan("ama", p, PARA)).id, due = DAY0 + 480;
    c.t = due;
    assert.equal(why(W.give("nia", plan, due, {})), "wrong_band");
    assert.equal(why(W.give("nia", plan, due, { band: W.band(q) })), "wrong_band");
    assert.equal(why(W.give("rex", plan, due, { band: W.band(p) })), "role");
    ok(W.give("nia", plan, due, { band: W.band(p).toLowerCase() }));
    assert.equal(why(W.give("noa", plan, due, { band: W.band(p) })), "already_given");
    const old = W.band(p);
    ok(W.gone("nia", p, "Wants to go"));
    assert.equal(W.band(p), null);
    ok(W.cleaned("nia", "1A"));
    ok(W.admit("nia", p, "1A"));
    assert.notEqual(W.band(p), old);
    assert.equal(why(W.give("nia", plan, DAY0 + 1200, { band: W.band(p) })), "unknown", "the old stay's plan does not come back");
});
test("the round: four doses in two days, not too early, late ones first, never two close together", () => {
    const { c, W, inBed } = ward(), p = inBed("1A"), plan = ok(W.plan("ama", p, PARA)).id, b = W.band(p); // planned at 07:01
    assert.deepEqual(W.doses(DAY0, DAY0 + 9 * D).map((x) => x.due - DAY0), [480, 1200, 1920, 2640]); // 2 times on 2 days
    c.t = DAY0 + 419;
    assert.equal(why(W.give("nia", plan, DAY0 + 480, { band: b })), "too_early");
    assert.equal(W.round().length, 0);
    c.t = DAY0 + 420;
    assert.equal(W.round().length, 1); // 60 minutes before 08:00 is 07:00, minute 420
    c.t = DAY0 + 540;
    assert.equal(W.round()[0].state, "now");
    c.t = DAY0 + 541;
    assert.equal(W.round()[0].state, "late"); // 60 minutes after 08:00 is 09:00, minute 540
    c.t = DAY0 + 900;
    ok(W.give("nia", plan, DAY0 + 480, { band: b }));
    c.t = DAY0 + 1200;
    assert.equal(why(W.give("nia", plan, DAY0 + 1200, { band: b })), "too_soon"); // 1200 - 900 = 300, under 360
    c.t = DAY0 + 1260;
    ok(W.give("nia", plan, DAY0 + 1200, { band: b })); // 360 later
    c.t = DAY0 + 5 * D;
    assert.deepEqual(W.round().map((x) => x.due - DAY0), [1920, 2640], "nobody answered for these, so they stay");
    assert.equal(why(W.give("nia", plan, DAY0 + 1920, { missed: "forgot" })), "reason");
    ok(W.give("nia", plan, DAY0 + 1920, { missed: "asleep" }));
    assert.equal(W.round().length, 1);
});
test("a plan made in the evening starts at its next time and still has all its doses", () => {
    const { c, W, inBed } = ward(), p = inBed("1A");
    c.t = DAY0 + 900;
    ok(W.plan("ama", p, PARA));
    assert.deepEqual(W.doses(DAY0, DAY0 + 9 * D).map((x) => x.due - DAY0), [1200, 1920, 2640, 3360]); // 20:00 today, both tomorrow, 08:00 the day after
});
test("an allergy found later, no food, a doctor's stop and a second person all hold the hand", () => {
    const { c, M, W, inBed } = ward(), p = inBed("1A"), b = W.band(p), due = DAY0 + 480, a = ok(W.plan("ama", p, { ...PARA, item: "amox" })).id;
    c.t = due;
    ok(M.allergy("nia", p, "penicillin"));
    assert.equal(why(W.give("nia", a, due, { band: b })), "warning");
    assert.equal(why(W.stopPlan("nia", a, "allergy")), "role");
    ok(W.stopPlan("ama", a, "Allergy"));
    assert.equal(W.round().length, 0);
    assert.equal(why(W.give("nia", a, due, { band: b })), "unknown");
    assert.deepEqual(W.plan("ama", p, { ...PARA, item: "amox" }), { ok: false, why: "warning", warnings: ["allergy:penicillin"] });
    c.t = DAY0 + 470; // the same morning on another ward
    const { c: c2, W: W2, inBed: in2 } = ward(), q = in2("1A"), m = ok(W2.plan("ama", q, { ...PARA, item: "morph" })).id, bq = W2.band(q);
    c2.t = due;
    assert.equal(why(W2.give("nia", m, due, { band: bq })), "second_person");
    assert.equal(why(W2.give("nia", m, due, { band: bq, second: "nia" })), "second_person");
    ok(W2.flag("nia", q, "no_food", true));
    assert.equal(why(W2.give("nia", m, due, { band: bq, second: "noa" })), "no_food");
    ok(W2.give("nia", m, due, { band: bq, second: "noa", food_ok: true }));
    assert.equal(why(W2.flag("nia", q, "sleepy", true)), "unknown");
});
test("a planned medicine reaches the pharmacy with its whole amount", () => { const { M, W, inBed } = ward(), p = inBed("1A"); ok(W.plan("ama", p, { ...PARA, units: 2 })); const w = new LivePharmacy(M).waiting(); assert.equal(w.length, 1); assert.equal(w[0].qty, 8); }); // 2 tablets x 2 times x 2 days
test("signs are due by the clock, and danger calls until somebody goes, and is done only with words", () => {
    const { c, M, W, inBed } = ward(), p = inBed("1A");
    assert.equal(W.signsDue(p), null);
    assert.equal(why(W.watch("nia", p, 0)), "whole_number");
    ok(W.watch("nia", p, 240));
    c.t += 1;
    assert.equal(W.signsDue(p).late, true, "never taken");
    ok(M.signs("nia", p, { pulse: 80 }, "green"));
    const at = c.t;
    assert.deepEqual(W.signsDue(p), { due: at + 240, late: false, every: 240 });
    c.t = at + 241;
    assert.equal(W.signsDue(p).late, true);
    assert.equal(W.calls(["ama"]).length, 0);
    ok(M.signs("nia", p, { pulse: 140 }, "red"));
    c.t += 1;
    assert.equal(W.calls(["ama", "cl"])[0].call, "ama");
    c.t += 60;
    assert.equal(W.calls(["ama", "cl"])[0].call, "cl", "an hour later it has moved up");
    ok(W.looked("ama", p));
    assert.equal(W.calls(["ama"]).length, 1, "looking is not going");
    ok(W.answer("ama", p, "going"));
    assert.equal(W.calls(["ama"]).length, 0);
    ok(M.signs("nia", p, { pulse: 90 }, "green"));
    assert.equal(W.danger([]).length, 1, "calmer signs never close it");
    assert.equal(why(W.answer("ama", p, "done", { text: " " })), "note_missing");
    assert.equal(why(W.answer("nia", p, "done", { text: "x" })), "not_yours");
    ok(W.answer("ama", p, "done", { text: "Oxygen given" }));
    assert.equal(W.danger([]).length, 0);
    ok(M.signs("nia", p, { pulse: 141 }, "red"));
    assert.equal(W.calls(["ama"]).length, 1, "new danger calls again");
    ok(W.answer("ama", p, "going"));
    c.t += 20;
    assert.equal(W.calls(["ama"]).length, 1, "on the way and then nothing: it calls again");
});
test("a shift ends only when the next nurse has taken over, patient by patient", () => {
    const { W, inBed } = ward(), p = inBed("1A"), q = inBed("1B");
    assert.deepEqual(W.mine("nia"), [p, q]);
    assert.equal(why(W.offer("noa", p, "nia")), "not_yours");
    assert.equal(why(W.offer("nia", p, "nia")), "role");
    assert.equal(why(W.offer("nia", p, "rex")), "role");
    ok(W.offer("nia", p, "noa", "Sleeps badly"));
    ok(W.offer("nia", q, "noa"));
    assert.equal(W.nurse(p), "nia", "still hers");
    const [o] = W.offers("noa");
    assert.equal(o.note, "Sleeps badly");
    assert.equal(why(W.takeOver("nia", o.id)), "unknown");
    ok(W.takeOver("noa", o.id));
    assert.equal(why(W.takeOver("noa", o.id)), "unknown");
    assert.deepEqual([W.mine("nia"), W.mine("noa")], [[q], [p]]);
    assert.equal(W.offers("noa").length, 1);
});
test("what the next nurse reads comes from the record", () => {
    const { c, M, W, inBed } = ward(), p = inBed("1A");
    ok(M.allergy("nia", p, "penicillin"));
    ok(W.plan("ama", p, PARA));
    ok(W.flag("nia", p, "may_fall", true));
    const t = ok(M.order("ama", p, "k")).id;
    ok(M.order("ama", p, "g"));
    c.t = DAY0 + 600;
    const f = W.facts(p);
    assert.deepEqual([f.bed, f.allergies, f.flags, f.late, f.next.due - DAY0, f.tests, f.unseen], ["1A", ["penicillin"], ["may_fall"], 1, 1200, 2, 0]);
    void t; // 08:00 is late at 10:00, the next is 20:00
});
test("leaving: a doctor first, every step, and no result left unseen", () => {
    const { M, W, inBed } = ward(), p = inBed("1A");
    assert.equal(why(W.gone("nia", p)), "doctor_first");
    assert.equal(why(W.mayLeave("nia", p)), "role");
    ok(W.mayLeave("ama", p));
    assert.equal(W.leaving(p).missing.length, 4);
    for (const s of ["medicines", "papers", "bill"])
        ok(W.leaveStep("nia", p, s));
    assert.equal(why(W.gone("nia", p)), "missing");
    assert.equal(why(W.leaveStep("nia", p, "party")), "unknown");
    ok(W.leaveStep("nia", p, "follow_up"));
    M.put("leo", p, "order", { test: "k" });
    const o = M.orders(p)[0].id;
    M.put("leo", p, "result", { order: o, value: 41, critical: false });
    assert.equal(why(W.gone("nia", p)), "unseen_result");
    ok(M.confirm("ama", o));
    ok(W.gone("nia", p));
    assert.equal(W.beds()[0].state, "to_clean");
    assert.equal(why(W.gone("nia", p)), "no_bed");
});
test("care comes back by the clock, food is written down, and fluids add up over 24 hours", () => {
    const { c, W, inBed } = ward(), p = inBed("1A"), at = c.t;
    assert.equal(why(W.care("nia", p, " ", 120)), "reason");
    assert.equal(why(W.care("nia", p, "Turn", 2)), "whole_number");
    ok(W.care("nia", p, "Turn in bed", 120));
    const id = W.cares(p)[0].id;
    c.t = at + 120;
    assert.equal(W.cares(p)[0].late, false);
    c.t = at + 121;
    assert.deepEqual(W.facts(p).care, ["Turn in bed"]);
    ok(W.careDone("noa", p, id));
    assert.equal(W.cares(p)[0].due, at + 241); // 121 + 120
    ok(W.careEnd("nia", p, id));
    assert.equal(why(W.careDone("nia", p, id)), "unknown");
    ok(W.setFood("nia", p, "Soft"));
    assert.equal(W.food(p), "Soft");
    assert.equal(why(W.fluid("nia", p, "in", 0)), "whole_number");
    assert.equal(why(W.fluid("nia", p, "in", 5001)), "whole_number");
    ok(W.fluid("nia", p, "in", 250));
    c.t += 60;
    ok(W.fluid("nia", p, "in", 200));
    ok(W.fluid("nia", p, "out", 300));
    assert.deepEqual(W.fluids(p), { in: 450, out: 300 });
    c.t = at + 121 + 1440;
    assert.deepEqual(W.fluids(p), { in: 200, out: 300 }, "the first 250 is a day old");
});

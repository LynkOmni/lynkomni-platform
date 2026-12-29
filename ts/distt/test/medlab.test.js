/** The laboratory (MED, section 121.12). Every expected figure is worked by hand beside it (TST-001). Samples, never medical advice. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveMed } from "../src/medcare.js";
import { LiveLab, medValueRead, medValueText } from "../src/medlab.js";
import { medPrivate } from "../src/medreach.js";
const T0 = 29_000_000;
const TEAM = [{ id: "ama", role: "doctor" }, { id: "nia", role: "nurse" }, { id: "rex", role: "reception" }, { id: "leo", role: "laboratory" }, { id: "mia", role: "laboratory" }];
const TESTS = [{ id: "k", unit: "u", places: 1, usual: { low: 35, high: 50 }, possible: { low: 10, high: 120 }, control: { low: 40, high: 44 }, control_minutes: 1440, minutes: 60, jump: 15 },
    { id: "g", unit: "v", places: 0, usual: { low: 70, high: 100 }, possible: { low: 10, high: 900 }, control: { low: 90, high: 110 }, control_minutes: 1440, minutes: 30, jump: 100 }];
const ok = (x) => { assert.ok(x.ok, JSON.stringify(x)); return x; };
const why = (x) => { assert.equal(x.ok, false, "it should have been refused"); return x.why; };
const place = (dev = "a") => {
    const c = { t: T0 }, sent = [], M = new LiveMed(dev, TEAM, () => c.t, { limits: { k: { low: 28, high: 60 } } }), L = new LiveLab(M, TESTS, (x) => { sent.push(x); return true; });
    const person = () => ok(M.register("rex", { ref: "v" })).p, ask = (p, t) => { c.t++; return ok(M.order("ama", p, t)).id; };
    /** A sample taken and here, with its control right. */
    const here = (p, t) => { const o = ask(p, t); const no = ok(L.take("nia", o, true)).no; ok(L.arrive("leo", no)); if (!L.ready(t))
        ok(L.control("leo", t, t === "k" ? 42 : 100)); return { o, no }; };
    return { c, sent, M, L, person, ask, here };
};
test("values are whole steps: written and read exactly, never rounded", () => {
    assert.deepEqual([medValueText(41, 1), medValueText(5, 1), medValueText(100, 0), medValueText(1234, 2, ",")], ["4.1", "0.5", "100", "12,34"]);
    assert.deepEqual([medValueRead("4.1", 1), medValueRead("4,1", 1), medValueRead("4", 1), medValueRead(" 98 ", 0)], [41, 41, 40, 98]);
    assert.deepEqual([medValueRead("4.15", 1), medValueRead("4.", 1), medValueRead("-4", 1), medValueRead("", 1), medValueRead("9.8", 0)], [null, null, null, null, null]);
});
test("from the tube to the doctor: the name first, the number on the tube, the control before the result", () => {
    const { M, L, person, ask } = place(), p = person(), o = ask(p, "k");
    assert.equal(why(L.take("rex", o, true)), "role");
    assert.equal(why(L.take("nia", o, false)), "ask_the_name");
    const no = ok(L.take("nia", o, true)).no;
    assert.equal(why(L.take("nia", o, true)), "unknown", "one tube at a time");
    assert.equal(why(L.enter("leo", o, 42)), "unknown", "it is not here yet");
    assert.equal(why(L.arrive("nia", no)), "role");
    assert.equal(why(L.arrive("leo", "A-999")), "no_such_number");
    assert.equal(ok(L.arrive("leo", no.toLowerCase())).order, o);
    ok(L.arrive("leo", no));
    assert.equal(M.kinds("sample_here").length, 1);
    assert.equal(why(L.enter("leo", o, 42)), "control_first");
    assert.equal(ok(L.control("leo", "k", 45)).passed, false);
    assert.equal(why(L.enter("leo", o, 42)), "control_first");
    assert.equal(ok(L.control("leo", "k", 44)).passed, true); // 40 to 44 is right
    assert.equal(why(L.enter("leo", o, 121)), "not_possible");
    ok(L.enter("leo", o, 41));
    assert.equal(L.one(o).state, "to_check");
    assert.equal(M.orders()[0].result, null, "nobody sees it before it is released");
    assert.equal(ok(L.release("leo", o)).critical, false);
    assert.equal(M.orders()[0].result, 41);
    assert.equal(why(L.release("leo", o)), "unknown");
    assert.equal(L.waiting().length, 0);
});
test("a control that fails, or is a day old, stops what is typed and what waits to be released", () => {
    const { c, L, person, here } = place(), { o } = here(person(), "k");
    ok(L.enter("leo", o, 41));
    ok(L.control("mia", "k", 50));
    assert.equal(why(L.release("leo", o)), "control_first");
    ok(L.control("mia", "k", 42));
    c.t += 1440;
    assert.equal(L.ready("k"), true);
    c.t += 1;
    assert.equal(L.ready("k"), false);
    assert.equal(why(L.release("leo", o)), "control_first"); // 1,440 minutes are one day
});
test("a sample that cannot be used is taken again, and a late answer for the old tube does not count", () => {
    const { L, person, here } = place(), { o, no } = here(person(), "k");
    assert.equal(why(L.refuse("leo", o, "ugly")), "reason");
    assert.equal(why(L.refuse("nia", o, "too_little")), "role");
    ok(L.refuse("leo", o, "too_little"));
    assert.equal(L.one(o).state, "to_take");
    assert.equal(L.one(o).refused, "too_little");
    assert.equal(why(L.arrive("leo", no)), "no_such_number");
    assert.equal(L.machine(no, "k", 42), "stray");
    const n2 = ok(L.take("nia", o, true)).no;
    assert.notEqual(n2, no);
    assert.equal(L.one(o).refused, null);
    ok(L.arrive("leo", n2));
    assert.equal(L.machine(n2, "k", 42), "kept");
    assert.equal(L.one(o).value, 42);
});
test("a dangerous or very different value is looked at again, then calls until somebody has seen it", () => {
    const { c, M, L, person, here } = place(), p = person(), a = here(p, "k");
    ok(L.enter("leo", a.o, 40));
    ok(L.release("leo", a.o));
    const b = here(p, "k");
    assert.deepEqual(L.before(b.o).value, 40);
    ok(L.enter("leo", b.o, 55));
    assert.equal(L.lookAgain(b.o), false); // 55 - 40 = 15, not more than 15
    ok(L.enter("leo", b.o, 56));
    assert.equal(why(L.release("leo", b.o)), "look_again");
    assert.equal(ok(L.release("leo", b.o, true)).critical, false); // 16 is more than 15, and 56 is under 60
    const d = here(person(), "k");
    ok(L.enter("leo", d.o, 68));
    assert.equal(L.before(d.o), null, "somebody else's value never counts");
    assert.equal(why(L.release("leo", d.o)), "look_again");
    assert.equal(ok(L.release("leo", d.o, true)).critical, true);
    c.t += 1;
    assert.equal(M.chase(["ama"]).length, 1);
    ok(M.confirm("nia", d.o));
    assert.equal(M.chase(["ama"]).length, 1, "seen is not done");
    ok(M.answer("nia", d.o, "going"));
    assert.equal(M.chase(["ama"]).length, 0);
    c.t += 10;
    assert.deepEqual(M.dangerous(["ama"])[0].st.call, ["nia"], "on the way and then nothing: she is called again");
    c.t += 10;
    assert.equal(M.chase(["ama"])[0].call, "ama", "still nothing: everybody again");
    ok(M.answer("ama", d.o, "going"));
    assert.equal(why(M.answer("ama", d.o, "pass", { to: "leo" })), "no_person");
    ok(M.answer("ama", d.o, "pass", { to: "nia" }));
    assert.equal(M.dangerous([])[0].st.who, "ama", "stays with her until the other accepts");
    ok(M.answer("nia", d.o, "accept"));
    ok(M.answer("nia", d.o, "done", { text: "Treated" }));
    assert.equal(M.dangerous([]).length, 0);
});
test("a correction keeps the old value and its reason, and must be seen again", () => {
    const { M, L, person, here } = place(), { o } = here(person(), "k");
    ok(L.enter("leo", o, 41));
    ok(L.release("leo", o));
    ok(M.confirm("ama", o));
    assert.equal(why(L.correct("leo", o, 68, " ")), "reason");
    assert.equal(why(L.correct("leo", o, 41, "same")), "number");
    assert.equal(why(L.correct("ama", o, 68, "x")), "role");
    assert.equal(ok(L.correct("leo", o, 68, "Wrong tube read")).critical, true);
    assert.deepEqual(L.fixed(o).map((f) => [f.was, f.why, f.by]), [[41, "Wrong tube read", "leo"]]);
    assert.equal(M.orders()[0].result, 68);
    assert.equal(M.orders()[0].confirmed, null);
    assert.equal(M.chase(["ama"]).length, 1);
});
test("a machine's message that fits no tube waits for a person and is never guessed", () => {
    const { L, person, here } = place(), a = here(person(), "k"), b = here(person(), "g");
    assert.equal(L.machine("A-9999", "k", 41), "stray");
    assert.equal(L.machine(a.no, "g", 90), "stray", "the tube is for another test");
    assert.equal(L.one(a.o).value, null);
    const [s1, s2] = L.strays();
    assert.equal(why(L.settle("nia", s1.id, a.no)), "role");
    assert.equal(why(L.settle("leo", s1.id, "A-9998")), "no_such_number");
    assert.equal(why(L.settle("leo", s1.id, b.no)), "other_test");
    ok(L.settle("leo", s1.id, a.no));
    assert.equal(L.one(a.o).value, 41);
    assert.equal(why(L.settle("leo", s1.id, a.no)), "unknown");
    ok(L.settle("leo", s2.id, null));
    assert.equal(L.strays().length, 0);
    assert.equal(L.one(b.o).value, null);
});
test("another laboratory gets a number only, and its answer is looked at here first", () => {
    const { M, L, sent, person, ask } = place(), o = ask(person(), "k"), no = ok(L.take("nia", o, true)).no;
    assert.equal(why(L.sendAway("leo", o, "Lake")), "unknown");
    ok(L.arrive("leo", no));
    assert.equal(why(L.sendAway("leo", o, "")), "place");
    ok(L.sendAway("leo", o, "Lake"));
    assert.deepEqual(sent, [{ ref: no }]);
    assert.deepEqual(medPrivate(sent[0]), []);
    assert.equal(L.one(o).place, "Lake");
    assert.equal(why(L.enter("leo", o, 41)), "unknown");
    assert.equal(why(L.back("leo", "A-999", 41)), "no_such_number");
    ok(L.back("leo", no, 41));
    assert.equal(M.orders()[0].result, null);
    assert.equal(L.one(o).from, "away");
    ok(L.release("leo", o)); // the control was theirs
});
test("what is late comes first", () => {
    const { c, L, person, ask } = place(), a = ask(person(), "k"), b = ask(person(), "g");
    c.t = T0 + 40;
    assert.deepEqual(L.waiting().map((x) => [x.order.id === b ? "b" : "a", x.late]), [["b", true], ["a", false]]); // g: 38 minutes of 30; k: 39 of 60
    assert.equal(L.waiting()[1].order.id, a);
});
test("two devices with no internet: a tube taken on one is known on the other", () => {
    const { M, L, person, ask } = place("a"), o = ask(person(), "k"), no = ok(L.take("nia", o, true)).no, M2 = new LiveMed("b", TEAM, () => T0 + 9, {}), L2 = new LiveLab(M2, TESTS);
    assert.equal(why(L2.arrive("leo", no)), "no_such_number");
    M2.join(M.log.all());
    assert.equal(ok(L2.arrive("leo", no)).order, o);
    M.join(M2.log.all());
    M.join(M2.log.all());
    assert.equal(L.one(o).state, "here");
});

import test from "node:test";
import assert from "node:assert/strict";
import { LiveMedTodo, MED_TASK_KINDS, MedSandTasks, MedTodoView } from "../src/medtodo.js";
const ROLE = { nia: "nurse", ama: "doctor", cleo: "clinical_lead", pri: "privacy" };
const cloud = () => new MedSandTasks((by) => ROLE[by] ?? null);
test("each role sees its own tasks, the clinical lead all, and nobody a question about themselves", async () => {
    const c = cloud();
    c.add("missed_visit", "nurse", 200);
    c.add("fridge_alarm", "nurse", 300, { calls: 1 });
    c.add("referral_waits", "doctor", 100);
    c.add("please_check_looks", "privacy", 50, { by: "cleo" });
    assert.deepEqual((await c.tasks("nia")).map((x) => x.kind), ["fridge_alarm", "missed_visit"]); // what rings stands first
    assert.deepEqual((await c.tasks("cleo")).map((x) => x.kind), ["fridge_alarm", "referral_waits", "missed_visit"]);
    assert.equal((await c.tasks("pri")).length, 1);
    await assert.rejects(c.tasks("nobody"));
});
test("a task ends only with a note, only in the cloud, and the list belongs to one person", async () => {
    const c = cloud();
    let on = true;
    const L = new LiveMedTodo(c, () => on), id = c.add("missed_visit", "nurse", 1);
    assert.deepEqual(await L.finish("nia", id, "x"), { ok: false, why: "unknown" }, "nothing before the list was read");
    assert.ok((await L.load("nia")).ok);
    assert.equal(L.for("nia").length, 1);
    assert.deepEqual(L.for("ama"), []);
    assert.deepEqual(await L.finish("nia", id, "  "), { ok: false, why: "note" });
    on = false;
    assert.deepEqual(await L.finish("nia", id, "Called"), { ok: false, why: "offline" });
    assert.equal(L.for("nia").length, 1, "nothing looks done that is not");
    assert.equal(c.done.length, 0);
    on = true;
    assert.ok((await L.finish("nia", id, " Called ")).ok);
    assert.deepEqual(L.for("nia"), []);
    assert.deepEqual(c.done, [{ id, by: "nia", note: "Called" }]);
});
test("somebody else was first: the list is read again and nothing is written twice", async () => {
    const c = cloud(), L = new LiveMedTodo(c, () => true), id = c.add("missed_visit", "nurse", 1);
    await L.load("nia");
    await c.finish("cleo", id, "Called");
    assert.ok((await L.finish("nia", id, "Called too")).ok);
    assert.deepEqual(L.for("nia"), []);
    assert.equal(c.done.length, 1);
});
test("an answer that comes after Lock is never kept", async () => {
    const c = cloud();
    c.add("missed_visit", "nurse", 1);
    const L = new LiveMedTodo(c, () => true), late = L.load("nia");
    L.clear();
    await late;
    assert.deepEqual(L.for("nia"), []);
});
const host = (o = {}) => ({ t: (k, v) => `${k}${v ? JSON.stringify(v) : ""}`, esc: (x) => x.replace(/</g, "&lt;"), me: () => "cleo", open: () => true, hidden: () => false, online: () => true, screen: () => null, draw: () => undefined, who: (i) => i, name: (p) => (p === "P1" ? "Alma" : ""), num: String, date: (s) => `d${s}`, money: (c) => `$${c}`, f: () => ({}), ...o });
test("a row says what, who and until when; an unknown kind never shows its raw name; the quiet view shows nobody", async () => {
    const c = cloud(), L = new LiveMedTodo(c, () => true);
    c.add("missed_visit", "nurse", 1, { p: "P1", due: 9 });
    c.add("brand_new_kind", "nurse", 2, { why: "<b>" });
    c.add("payment_differs", "billing", 3, { difference_cents: -100 });
    await L.load("cleo");
    const h = new MedTodoView(host(), L).html();
    assert.match(h, /td_missed_visit<\/strong><\/p><p class="sub">Alma · td_by\{"date":"d9"\}/);
    assert.match(h, /td_other/);
    assert.ok(!h.includes("brand_new_kind"));
    assert.ok(!h.includes("<b>"));
    assert.match(h, /\$-100/);
    const quiet = new MedTodoView(host({ hidden: () => true }), L);
    assert.ok(!quiet.html().includes("Alma"));
    assert.equal(quiet.tab(), "td_tab");
    assert.match(new MedTodoView(host(), L).tab(), /3$/);
});
test("danger stands first, however new it is", async () => {
    const c = cloud(), L = new LiveMedTodo(c, () => true);
    c.add("missed_visit", "nurse", 1);
    c.add("unusual_rise", "nurse", 2);
    c.add("danger_sign", "nurse", 3);
    await L.load("cleo");
    const h = new MedTodoView(host(), L).html();
    assert.ok(h.indexOf("td_danger_sign") < h.indexOf("td_unusual_rise") && h.indexOf("td_unusual_rise") < h.indexOf("td_missed_visit"));
});
test("every kind has its word", () => { assert.equal(MED_TASK_KINDS.length, 39); });

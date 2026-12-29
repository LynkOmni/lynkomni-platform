/** LynkSchool's supervision rota: every expected figure is worked by hand beside it. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveSchool } from "../src/schoollive.js";
import { LiveRota, sroWeekday } from "../src/schoolrota.js";
const make = () => {
    const c = { day: "2026-09-07", t: 1 }, s = new LiveSchool([{ id: "ama", name: "Ama", role: "head" }, { id: "ben", name: "Ben", role: "teacher" }, { id: "olu", name: "Olu", role: "owner" }, { id: "omar", name: "Omar", role: "office" }, { id: "tia", name: "Tia", role: "teacher" }, { id: "dan", name: "Dan", role: "driver" }], () => c.day, () => ++c.t);
    s.addTerm("ama", "Term 1", "2026-09-07", "2026-12-18");
    const busy = new Set(), R = new LiveRota(s, (w, d) => busy.has(`${w}:${d}`));
    return { c, s, R, busy };
};
test("the minutes are shared as equally as they can be, and the same duties give the same rota", () => {
    const { R, s } = make();
    assert.equal(sroWeekday("2026-09-07"), 0);
    assert.equal(R.addDuty("tia", { name: "Gate", days: [0], from: 450, to: 480, people: 1 }).why, "not_allowed");
    assert.equal(R.addDuty("omar", { name: "Gate", days: [0], from: 480, to: 450, people: 1 }).why, "time");
    R.addDuty("omar", { name: "Gate", days: [0, 1, 2, 3, 4], from: 450, to: 480, people: 1 });
    R.addDuty("omar", { name: "Yard", days: [0, 1, 2, 3, 4], from: 600, to: 630, people: 2 });
    s.close("ama", "2026-09-09");
    const r = R.propose("omar", "2026-09-07", "2026-09-13");
    assert.equal(r.open, 0);
    const m = R.minutes(R.rotas[0].turns);
    assert.deepEqual(m, { ama: 90, ben: 90, omar: 90, tia: 90 }, "4 school days, 3 turns of 30 minutes a day = 360 minutes over 4 people; the owner and the driver do no duties");
    const was = JSON.stringify(R.rotas[0].turns.map((t) => t.who));
    R.propose("omar", "2026-09-07", "2026-09-13");
    assert.equal(R.rotas.length, 1);
    assert.equal(JSON.stringify(R.rotas[0].turns.map((t) => t.who)), was);
    assert.equal(R.propose("omar", "2026-09-07", "2026-12-07").why, "days", "92 days, one more than 13 weeks");
    assert.equal(R.propose("omar", "2026-12-26", "2026-12-27").why, "no_school");
});
test("nobody is put where they teach, are away or stand already, and an empty turn is named", () => {
    const { R, busy } = make();
    for (const w of ["ama", "ben"])
        busy.add(`${w}:2026-09-07`);
    R.cannot("tia", "tia", "2026-09-07");
    R.addDuty("omar", { name: "Gate", days: [0], from: 450, to: 480, people: 1 });
    R.addDuty("omar", { name: "Yard", days: [0], from: 470, to: 500, people: 1 });
    const r = R.propose("omar", "2026-09-07", "2026-09-07");
    assert.equal(r.open, 1, "only Omar is free and the two overlap");
    const t = R.rotas[0].turns.find((x) => !x.who);
    assert.equal(R.put("omar", t.id, "omar").why, "not_free");
    busy.delete("ben:2026-09-07");
    assert.ok(R.put("omar", t.id, "ben").ok);
    assert.equal(R.approve("omar", r.id).why, "not_allowed");
    assert.ok(R.approve("ama", r.id).ok);
    assert.equal(R.propose("omar", "2026-09-07", "2026-09-14").why, "days_taken");
    assert.deepEqual(R.onDay("2026-09-07").map((x) => x.name), ["Gate", "Yard"]);
    assert.ok(R.cannot("omar", "ben", "2026-09-07").ok);
    assert.equal(R.onDay("2026-09-07").filter((x) => !x.who).length, 1, "it stands open for all to see");
});
test("a swap needs both people and a head, and the next rota remembers who did more", () => {
    const { R } = make();
    R.addDuty("ama", { name: "Gate", days: [0], from: 450, to: 480, people: 1 });
    const r = R.propose("ama", "2026-09-07", "2026-09-07").id;
    assert.equal(R.approve("ama", r).why, "own_work");
    assert.ok(R.approve("olu", r).ok);
    const t = R.rotas[0].turns[0];
    assert.equal(t.who, "ama");
    assert.equal(R.askSwap("ben", t.id, "tia").why, "not_allowed");
    assert.ok(R.askSwap("ama", t.id, "tia").ok);
    assert.equal(R.confirmSwap("olu", t.id).why, "state", "Tia said nothing yet");
    assert.equal(R.saySwap("ben", t.id, true).why, "not_allowed");
    R.saySwap("tia", t.id, true);
    assert.equal(R.confirmSwap("omar", t.id).why, "not_allowed");
    assert.ok(R.confirmSwap("olu", t.id).ok);
    assert.equal(R.rotas[0].turns[0].who, "tia");
    R.propose("ama", "2026-09-14", "2026-09-28");
    assert.deepEqual(R.rotas[1].turns.map((x) => x.who), ["ama", "ben", "omar"], "Tia has 30 minutes already, so the other three come first");
});

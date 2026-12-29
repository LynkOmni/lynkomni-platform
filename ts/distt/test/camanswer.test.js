/** The answers to a camera's alarm: called in order, taken, passed on, and closed only with what it was. Worked by hand. */
import assert from "node:assert/strict";
import test from "node:test";
import { LiveCameraAlarms } from "../src/camalarmlive.js";
import { LiveCameraAnswers, cnWord } from "../src/camanswer.js";
import { LiveCameras } from "../src/camlive.js";
import { LiveMonitoring } from "../src/cammonitor.js";
import { LivePhoneCamera } from "../src/camphone.js";
import { LiveCameraWatch } from "../src/camwatchlive.js";
function site() {
    let t = 1_000_000;
    const c = new LiveCameras([{ id: "o", role: "owner" }, { id: "m", role: "manager" }, { id: "g", role: "guard" }, { id: "h", role: "guard" }, { id: "x", role: "cashier" }], "k", () => t), s = c.addSite({ name: "Shop" }, "o").id, cam = c.addCamera({ site: s, name: "Yard", place: "public", kbps: 1000 }, "o").id;
    const a = new LiveCameraAlarms(c);
    a.answers[s] = ["g", "h", "m"];
    return { a, n: new LiveCameraAnswers(a), s, cam, at: () => t, add: (x) => { t += x; } };
}
test("a panic is called in order until somebody takes it, and looking never closes it", () => {
    const w = site(), id = w.a.panic(w.s, "x", w.cam);
    assert.equal(cnWord(w.a.alarms[0]), "urgent");
    assert.deepEqual(w.n.state(id).call, ["g"]);
    assert.equal(w.n.step(id, "seen", "h"), "");
    assert.equal(w.n.state(id).state, "open");
    assert.equal(w.n.step(id, "going", "x"), "not_allowed");
    assert.equal(w.n.step(id, "going", "g"), "");
    assert.deepEqual([w.n.state(id).who, w.n.state(id).call.length, w.a.alarms[0].going.who], ["g", 0, "g"]);
    assert.equal(w.n.step(id, "pass", "g", { to: "x" }), "no_person");
    assert.equal(w.n.step(id, "pass", "g", { to: "h" }), "");
    assert.equal(w.n.step(id, "accept", "h"), "");
    assert.equal(w.n.state(id).who, "h");
    assert.equal(w.n.step(id, "done", "g", { text: "x", outcome: "real" }), "not_yours");
    assert.equal(w.n.step(id, "done", "h", { text: "", outcome: "real" }), "note_missing");
    assert.equal(w.n.step(id, "done", "h", { text: "He is safe" }), "outcome_missing");
    w.add(60);
    assert.equal(w.n.step(id, "done", "h", { text: "He is safe", outcome: "real" }), "");
    assert.deepEqual([w.n.state(id).state, w.n.state(id).waited, w.a.alarms[0].done.what, w.n.open(w.s).length], ["done", 60, "real", 0]);
});
test("a silent alarm never shows on the site it came from, never calls who raised it, and only a manager closes it", () => {
    const w = site(), id = w.a.duress(w.s, "g");
    assert.equal(w.n.open(w.s, true).length, 0);
    assert.equal(w.n.open(null).length, 1);
    assert.deepEqual(w.n.state(id).call, ["h"]);
    assert.equal(w.n.step(id, "going", "h"), "");
    assert.equal(w.n.step(id, "done", "h", { text: "It was a mistake", outcome: "false" }), "needs_manager");
    assert.equal(w.n.step(id, "done", "m", { text: "It was a mistake", outcome: "false" }), "");
});
test("a camera that needs care waits its turn behind people", () => {
    const w = site();
    w.a.camera(w.cam, "offline");
    w.a.panic(w.s, "x");
    assert.deepEqual(w.n.open(w.s).map(cnWord), ["urgent", "take_care"]);
    assert.equal(w.n.state("nobody"), null);
});
test("a siren in an open shop is a manager's, everything stops by itself, and nothing sounds while a silent alarm is open", () => {
    let t = 1_000_000;
    const c = new LiveCameras([{ id: "o", role: "owner" }, { id: "g", role: "guard" }, { id: "h", role: "guard" }, { id: "x", role: "cashier" }], "k", () => t, "Pro"), s = c.addSite({ name: "Shop" }, "o").id;
    const cam = c.addCamera({ site: s, name: "Yard", place: "public", kbps: 1000, tools: ["talk", "siren"] }, "o").id, a = new LiveCameraAlarms(c), q = new LiveCameraWatch(a, "k");
    for (const who of ["g", "h"])
        c.give({ who, live: true, recorded: false, export: false }, "o");
    c.setMode(s, "open", "o");
    assert.equal(q.use(cam, "light", "o").why, "cannot");
    assert.equal(q.use(cam, "talk", "x").why, "not_allowed");
    assert.equal(q.use(cam, "siren", "g").why, "needs_manager");
    assert.equal(q.use(cam, "siren", "o").ok, true);
    assert.deepEqual(q.used(cam, "siren"), { who: "o", until: 1_000_180 });
    t += 180;
    assert.equal(q.used(cam, "siren"), null); // 3 minutes, then it stops
    assert.equal(q.use(cam, "talk", "g").ok, true);
    assert.deepEqual(q.use(cam, "talk", "h"), { ok: false, why: "in_use", who: "g" });
    assert.equal(q.off(cam, "talk", "h").why, "not_allowed");
    assert.equal(q.off(cam, "talk", "g").ok, true);
    assert.equal(q.use(cam, "talk", "h").ok, true);
    c.setMode(s, "away", "o");
    assert.equal(q.use(cam, "siren", "g").ok, true);
    a.duress(s, "h");
    assert.equal(q.use(cam, "siren", "g").why, "silent");
    assert.equal(q.use(cam, "talk", "g").why, "silent");
    assert.equal(c.log.filter((l) => l.what === "tool_on").length, 4);
});
test("an old phone films only with a yes, rests when hot, and sends stills on slow internet; days kept stay inside the country's rule", () => {
    let t = 1_000_000;
    const c = new LiveCameras([{ id: "o", role: "owner" }, { id: "g", role: "guard" }], "k", () => t, "Pro", 0, { keep_days: 60, request_days: null, sound: null, faces: null }), s = c.addSite({ name: "Shop" }, "o").id, cam = c.addCamera({ site: s, name: "Old phone", place: "public", kbps: 1000 }, "o").id, p = new LivePhoneCamera(c, cam, () => t);
    assert.equal(p.start("o", false).why, "no_camera_yes");
    assert.equal(p.start("g", true).why, "not_allowed");
    assert.equal(p.start("o", true).ok, true);
    assert.deepEqual([p.films(), p.sends(true), p.sends(false)], [true, "video", "nothing"]);
    p.kbps = 299;
    assert.equal(p.sends(true), "stills");
    p.kbps = 300;
    assert.equal(p.sends(true), "video");
    p.heat(450);
    assert.equal(p.films(), false);
    p.heat(420);
    assert.equal(p.films(), false);
    p.heat(399);
    assert.equal(p.films(), true); // stops at 45.0, starts again below 40.0
    assert.equal(p.stop("g").why, "not_allowed");
    assert.equal(p.stop("o").ok, true);
    assert.equal(c.camera(cam).at.state, "offline");
    assert.equal(c.setKeep(s, 61, "o").why, "days");
    assert.equal(c.setKeep(s, 0, "o").why, "days");
    assert.equal(c.setKeep(s, 60, "g").why, "not_allowed");
    assert.equal(c.setKeep(s, 60, "o").ok, true);
    assert.equal(c.keepDays(s), 60);
});
test("a monitoring company sees only what was opened, looks first, calls in the owner's order, and finishes a real alarm only once somebody knows", () => {
    let t = 1_000_000;
    const now = () => t, c = new LiveCameras([{ id: "o", role: "owner" }], "k", now, "Pro"), s = c.addSite({ name: "Shop" }, "o").id, yard = c.addCamera({ site: s, name: "Yard", place: "public", kbps: 1000 }, "o").id, till = c.addCamera({ site: s, name: "Till", place: "public", kbps: 1000 }, "o").id;
    const a = new LiveCameraAlarms(c), w = new LiveCameraWatch(a, "k");
    w.open({ who: "watchers", kind: "monitoring", cameras: [yard], alarms: true, until: t + 86_400 }, "o");
    const seen = [];
    const m = new LiveMonitoring("watchers", [{ id: "p1", role: "operator" }, { id: "p2", role: "operator" }, { id: "l", role: "lead" }], [{ id: "k1", name: "Corner Shop", watch: w, call: ["Grace", "Eric"], guard: false }], now, (x) => { seen.push(x.done.what); });
    a.panic(s, "o", till);
    assert.equal(m.open().length, 0);
    const id = a.panic(s, "o", yard);
    assert.equal(m.open().length, 1);
    t += 61;
    assert.equal(m.open()[0].over, true); // urgent: 60 seconds
    assert.equal(m.take("k1", id, "x").why, "not_allowed");
    const k = m.take("k1", id, "p1").id;
    assert.deepEqual(m.take("k1", id, "p2"), { ok: false, why: "somebody_has_it", who: "p1" });
    assert.equal(m.called(k, true, "p1").why, "look_first");
    assert.equal(m.look(k, "p2").why, "not_yours");
    t += 9;
    assert.equal(m.look(k, "p1").ok, true);
    assert.equal(m.send(k, "p1").why, "not_agreed");
    assert.equal(m.next(k), "Grace");
    m.called(k, false, "p1");
    assert.equal(m.next(k), "Eric");
    assert.equal(m.finish(k, "real", "A thief ran away", "p1").why, "tell_somebody");
    m.called(k, false, "p1");
    assert.equal(m.next(k), "Grace");
    m.called(k, true, "p1");
    assert.equal(m.finish(k, "real", " ", "p1").why, "reason_missing");
    assert.equal(m.pass(k, "p2", "p2").why, "not_yours");
    assert.equal(m.pass(k, "p2", "l").ok, true);
    assert.equal(m.finish(k, "real", "A thief ran away", "p2").ok, true);
    assert.deepEqual(seen, ["real"]);
    assert.equal(m.open().length, 0);
    assert.deepEqual(m.report("k1", 0, t + 1), { alarms: 1, wait_s: 70, nothing: 0 }); // 61 + 9 seconds
    t += 86_400;
    a.panic(s, "o", yard);
    assert.equal(m.open().length, 0); // the owner's day is over
});
test("an alarm says why it called, and a kind still on trial calls nobody", () => {
    let t = 1_000_000;
    const c = new LiveCameras([{ id: "o", role: "owner" }], "k", () => t, "Pro"), s = c.addSite({ name: "Shop" }, "o").id, cam = c.addCamera({ site: s, name: "Yard", place: "public", kbps: 1000 }, "o").id, a = new LiveCameraAlarms(c);
    c.setMode(s, "closed", "o");
    const z = a.addZone({ camera: cam, kind: "intrusion", points: [[0, 0], [10000, 0], [10000, 10000], [0, 10000]] }, "o").id;
    assert.deepEqual(a.sight({ id: "1", camera: cam, t, track: "1", kind: "person", at: [5000, 9000], sure: 91, by: "yolox-nano 0.1.1rc0", trial: true }), []);
    assert.equal(a.tried.length, 1);
    assert.equal(a.sight({ id: "2", camera: cam, t, track: "1", kind: "person", at: [5000, 9000], sure: 91, by: "yolox-nano 0.1.1rc0" }).length, 1);
    assert.deepEqual(a.alarms[0].why, { kind: "person", sure: 91, by: "yolox-nano 0.1.1rc0", zone: z, at: [5000, 9000] });
    a.panic(s, "o");
    assert.equal(a.alarms[1].why, null);
});

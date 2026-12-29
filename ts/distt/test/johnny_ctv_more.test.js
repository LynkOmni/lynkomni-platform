/** LynkCCTV's further tasks (claude/lynkomni-lynkcctv-beat-the-leaders.md, CTV-21 to CTV-40), on invented sites; each figure worked by hand. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveCameras } from "../src/camlive.js";
import { LiveCameraAlarms } from "../src/camalarmlive.js";
import { LiveCameraWatch } from "../src/camwatchlive.js";
import { LiveMonitoring } from "../src/cammonitor.js";
import { LiveCameraCases } from "../src/camcaselive.js";
import { sha256, shaHex, shaUtf8 } from "../src/sha256.js";
const D = 86_400, T0 = 20_000 * D + 14 * 3600;
function world(names, two = false) {
    let t = T0;
    const C = new LiveCameras([{ id: "o", role: "owner" }, { id: "m", role: "manager" }, { id: "g", role: "guard" }, { id: "x", role: "guard" }], "k", () => t), site = C.addSite({ name: "Market", two }, "o").id, W = new LiveCameraWatch(new LiveCameraAlarms(C), "k"), Q = new LiveCameraCases(W);
    const r = C.addRecorder({ site, disk: 10 ** 12, room: 32 }, "o").id, cam = Object.fromEntries(names.map((n) => [n, C.addCamera({ site, name: n, place: "public", kbps: 1000, recorder: r }, "o").id]));
    C.give({ who: "g", live: true, recorded: true, export: false }, "o");
    C.give({ who: "m", live: true, recorded: true, export: true }, "o");
    names.slice(1).forEach((n, i) => W.near.push({ a: cam[names[i]], b: cam[n], least_s: 5, most_s: 120 }));
    for (const id of Object.values(cam))
        for (let i = 0; i < 6; i += 1)
            assert.ok(C.piece({ camera: id, start: T0 - 3600 + i * 600, end: T0 - 3000 + i * 600, bytes: 1000, digest: shaHex(sha256(shaUtf8(`${id}${i}`))) }).ok);
    const saw = (id, n, at, kind, colour, x = {}) => assert.ok(W.add({ id, camera: cam[n], from: at, to: at + 10, kind, colour, at: [5000, 5000], ...x }).ok);
    return { C, W, Q, site, cam, saw, go: (s) => { t += s; } };
}
test("CTV-27: a lost child in a market is followed live by clothing, without any face matching", () => {
    const { C, W, Q, site, saw, go } = world(["gate", "fruit", "fish", "exit"]);
    saw("s1", "gate", T0 - 300, "person", "red");
    const id = Q.start({ site, title: "Child in a red coat", seen: "s1" }, "g").id;
    assert.deepEqual(Q.offers(id, "g"), []);
    go(60);
    saw("s2", "fruit", T0 - 230, "person", "red");
    saw("s3", "fruit", T0 - 225, "person", "blue");
    saw("s4", "fruit", T0 - 220, "person", "red"); // two in red and one in blue
    assert.deepEqual(Q.offers(id, "g").map((o) => o.id), ["s2", "s4"]); // the blue one is never offered; the nearer in time first (60 and 70 seconds)
    assert.ok(Q.answer(id, "s2", false, "g").ok);
    assert.deepEqual(Q.offers(id, "g").map((o) => o.id), ["s4"]);
    assert.ok(Q.answer(id, "s4", true, "g").ok);
    go(60);
    saw("s5", "exit", T0 - 200, "person", "red");
    assert.deepEqual(Q.offers(id, "g"), []); // the exit is not beside the fruit stall
    saw("s6", "fish", T0 - 150, "person", null);
    assert.deepEqual(Q.offers(id, "g").map((o) => o.id), ["s6"]); // the colour was not clear: still offered
    assert.ok(Q.answer(id, "s6", true, "g").ok);
    assert.deepEqual(Q.cases[0].trail, ["s1", "s4", "s6"]);
    assert.equal(W.faces.on, false);
    assert.ok(Q.back(id, "s4", "g").ok);
    assert.deepEqual(Q.cases[0].trail, ["s1"]); // it was another child after all
    assert.equal(Q.start({ site, title: "Mine", seen: "s1" }, "x").why, "not_allowed"); // a guard with no right to the recordings
    assert.ok(C.log.some((l) => l.what === "looked" && l.by === "g"));
});
test("CTV-28: a theft across tills, a gate and six cameras becomes one case in ten minutes", () => {
    const { C, Q, site, cam, saw, go } = world(["door", "aisle", "till1", "till2", "yard", "gate"]), order = ["door", "aisle", "till1", "till2", "yard", "gate"];
    order.forEach((n, i) => saw(`p${i}`, n, T0 - 1200 + i * 60, "person", "black"));
    const began = C.now();
    Q.others = [{ kind: "sale", t: T0 - 1200 + 125, camera: cam["till1"], ref: "SALE-1" }, { kind: "sale", t: T0 - 1200 + 400, camera: cam["till1"], ref: "SALE-2" }, { kind: "gate", t: T0 - 1200 + 305, camera: cam["gate"], ref: "GATE-9" }];
    const id = Q.start({ site, title: "Two phones taken", seen: "p2" }, "m").id; // it begins in the middle, at the first till
    for (let i = 0; i < 5; i += 1) {
        go(60);
        const o = Q.offers(id, "m");
        assert.ok(o.length);
        assert.ok(Q.answer(id, o[0].id, true, "m").ok);
    }
    assert.deepEqual(Q.cases[0].trail, ["p0", "p1", "p2", "p3", "p4", "p5"]); // forward to the gate and back to the door
    assert.deepEqual(Q.around(id).map((o) => o.ref), ["SALE-1", "GATE-9"]); // the later sale had nobody of this case beside it
    for (const o of Q.around(id))
        assert.ok(Q.add(id, o, "m").ok);
    assert.ok(Q.note(id, "The cashier says two boxes were empty.", "m").ok);
    assert.ok(Q.person(id, { name: "Amina", part: "reported_by", note: "" }, "m").ok);
    assert.equal(Q.keep(id, "g").why, "not_allowed");
    assert.ok(Q.keep(id, "m").ok);
    const p = C.packs[0];
    assert.deepEqual([p.cameras.length, p.start, p.end, p.missing.length, C.genuine(p)], [6, T0 - 1210, T0 - 880, 0, true]); // ten seconds before the first and after the last (300 + 10)
    assert.deepEqual(Q.cases[0].facts.map((f) => f.kind), ["seen", "went", "went", "sale", "went", "went", "went", "gate", "note"]);
    assert.ok(C.now() - began <= 600);
});
test("CTV-29: the drafted story has one wrong sentence, and the person finds it from its clip", () => {
    const { Q, site, cam, saw } = world(["door", "aisle", "gate"], true);
    saw("a", "door", T0 - 600, "person", "white");
    saw("b", "aisle", T0 - 560, "person", "white");
    saw("c", "gate", T0 - 500, "person", "white");
    const id = Q.start({ site, title: "Broken window", seen: "a" }, "m").id;
    Q.answer(id, "b", true, "m");
    Q.answer(id, "c", true, "m");
    assert.ok(Q.draft(id, "m").ok);
    const c = Q.cases[0], S = c.story;
    assert.deepEqual(S.map((l) => [l.t, l.camera]), [[T0 - 600, cam["door"]], [T0 - 560, cam["aisle"]], [T0 - 500, cam["gate"]]]); // each sentence opens its own moment
    assert.equal(Q.sign(id, "m", "o").why, "not_checked");
    Q.check(id, S[0].fact, true, "", "m");
    Q.check(id, S[2].fact, true, "", "m");
    assert.equal(Q.check(id, S[1].fact, false, " ", "m").why, "reason_missing");
    assert.ok(Q.check(id, S[1].fact, false, "It was the cleaner in the aisle.", "m").ok);
    assert.equal(Q.sign(id, "g").why, "needs_manager");
    assert.equal(Q.sign(id, "m").why, "needs_second");
    assert.equal(Q.sign(id, "m", "m").why, "needs_second");
    assert.ok(Q.sign(id, "m", "o").ok);
    assert.ok(Q.genuine(id));
    S[1].changed = "It was him.";
    assert.ok(!Q.genuine(id));
    S[1].changed = "It was the cleaner in the aisle.";
    assert.ok(Q.genuine(id));
    Q.note(id, "One more thing", "m");
    assert.equal(c.signed, null);
    assert.equal(c.story, null); // something new: the story is drafted and checked again
    assert.equal(Q.close(id, "solved", "", "m").why, "reason_missing");
    assert.ok(Q.close(id, "solved", "The window was paid for.", "m").ok);
    assert.equal(Q.note(id, "later", "m").why, "closed");
});
test("CTV-24: an owner writes an alert in Kinyarwanda, tries it on last week, and corrects it before using it", async () => {
    const { LiveOwnAlerts } = await import("../src/camownlive.js"), { C, W, site, cam, saw, go } = world(["back", "front"]), O = new LiveOwnAlerts(W), own = () => W.a.alarms.filter((a) => a.kind === "own");
    // last week at the back door: a car each day at 19:00, and a van on two evenings at 21:00
    for (let d = 1; d <= 7; d += 1)
        saw(`car${d}`, "back", 20_000 * D - d * D + 19 * 3600, "vehicle", null, { sub: "car" });
    for (const d of [2, 5])
        saw(`van${d}`, "back", 20_000 * D - d * D + 21 * 3600, "vehicle", null, { sub: "van" });
    assert.equal(O.add({ site, text: "mbwira", lang: "rw" }, "o").why, "not_understood");
    const id = O.add({ site, text: "Imodoka nyuma ya 18:00", lang: "rw", cameras: [cam["back"]] }, "o").id; // a car after 18:00
    assert.equal(O.turn(id, true, "o").why, "try_first");
    const one = O.try(id, "o");
    assert.deepEqual([one.hits.length, one.a_day_x10], [7, 10]); // seven times in seven days: once a day. Too often: she meant a van
    assert.ok(O.change(id, "Vani nyuma ya 18:00", "rw", "o").ok);
    assert.equal(O.turn(id, true, "o").why, "try_first");
    const two = O.try(id, "o");
    assert.deepEqual([two.hits.map((s) => s.id), two.a_day_x10], [["van2", "van5"], 3]);
    assert.ok(O.turn(id, true, "o").ok);
    assert.equal(O.turn(id, true, "g").why, "not_allowed");
    go(3 * 3600);
    saw("x1", "back", C.now() - 20, "vehicle", null, { sub: "van" });
    assert.equal(own().length, 0); // 17:00: too early
    go(2 * 3600);
    saw("x2", "back", C.now() - 20, "vehicle", null, { sub: "car" });
    saw("x3", "front", C.now() - 20, "vehicle", null, { sub: "van" });
    assert.equal(own().length, 0);
    saw("x4", "back", C.now() - 20, "vehicle", null, { sub: "van" });
    assert.deepEqual(own().map((a) => [a.camera, a.zone, a.level]), [[cam["back"], id, "check"]]);
});
test("CTV-25: 40 wrong alarms a week become fewer than one after the site is taught, and a person is still seen there", () => {
    let t = T0;
    const C = new LiveCameras([{ id: "o", role: "owner" }], "k", () => t), site = C.addSite({ name: "Yard" }, "o").id, A = new LiveCameraAlarms(C), cam = C.addCamera({ site, name: "yard", place: "public", kbps: 1000 }, "o").id;
    C.setMode(site, "closed", "o");
    A.addZone({ camera: cam, kind: "intrusion", points: [[0, 0], [10_000, 0], [10_000, 10_000], [0, 10_000]] }, "o");
    let n = 0;
    // a flag in one corner looks like a person 40 times a week, 62 to 70 sure
    const week = () => { const was = A.alarms.length; for (let i = 0; i < 40; i += 1) {
        t += 4 * 3600;
        A.sight({ id: `f${n += 1}`, camera: cam, t, track: `f${n}`, kind: "person", at: [9200, 3100], sure: 62 + (i % 9) });
        for (const a of A.alarms)
            if (!a.done) {
                A.see(a.id, "o");
                A.close(a.id, "false", "The flag", "o");
            }
    } return A.alarms.length - was; };
    assert.equal(week(), 3); // 62 and 63 call and teach: 63 + 5 = 68 is needed. 68 calls once more: 68 + 5 = 73. The other 37 are all below 73
    assert.equal(week(), 0);
    assert.deepEqual(A.taught.map((x) => [x.kind, x.cell, x.most]), [["person", "9:3", 68]]);
    t += 60;
    assert.equal(A.sight({ id: "p1", camera: cam, t, track: "p", kind: "person", at: [9200, 3100], sure: 88 }).length, 1); // a real person in that very corner
    A.see(A.alarms.at(-1).id, "o");
    A.close(A.alarms.at(-1).id, "real", "A man at the fence", "o");
    assert.deepEqual(A.taught, []); // and the corner is no longer doubted
    t += 600;
    assert.equal(A.sight({ id: "p2", camera: cam, t, track: "q", kind: "person", at: [3000, 3100], sure: 61 }).length, 1); // nowhere else was anything taught
});
test("two things together, a place not opened on time, and a calm warning", async () => {
    const { LiveOwnAlerts } = await import("../src/camownlive.js"), { C, W, site, cam, saw, go } = world(["door", "till"]), O = new LiveOwnAlerts(W), own = () => W.a.alarms.filter((a) => a.kind === "own").length;
    const id = O.add({ site, text: "person", lang: "en", cameras: [cam["door"]], also: { text: "person", cameras: [cam["till"]], there: false, within_s: 60 } }, "o").id;
    O.try(id, "o");
    O.turn(id, true, "o"); // somebody at the door and nobody at the till
    go(600);
    saw("a", "door", C.now() - 20, "person", null);
    O.tick();
    assert.equal(own(), 0);
    saw("b", "till", C.now() - 10, "person", null);
    go(60);
    O.tick();
    assert.equal(own(), 0);
    go(600);
    saw("c", "door", C.now() - 20, "person", null);
    go(60);
    O.tick();
    O.tick();
    assert.equal(own(), 1);
    C.setMode(site, "closed", "o");
    O.setHours(site, 15 * 60, null, "o");
    go(3600);
    O.tick();
    O.tick();
    assert.equal(W.a.alarms.filter((a) => a.kind === "not_opened").length, 1); // 14:00 and 22 minutes and an hour: 15:22, still closed
    assert.equal(O.setSpeak(cam["door"], true, "o").why, "cannot_speak");
    C.camera(cam["door"]).tools = ["talk"];
    assert.equal(O.setSpeak(cam["door"], true, "o").why, "record_first");
    assert.equal(O.setVoice(site, { ms: 4000, wav: new Uint8Array(44) }, "m").why, "not_allowed");
    assert.equal(O.setVoice(site, { ms: 900, wav: new Uint8Array(44) }, "o").why, "times");
    assert.ok(O.setVoice(site, { ms: 4000, wav: new Uint8Array(44) }, "o").ok);
    assert.equal(O.setSpeak(cam["door"], true, "m").why, "not_allowed");
    assert.ok(O.setSpeak(cam["door"], true, "o").ok);
    W.a.addZone({ camera: cam["door"], kind: "intrusion", points: [[0, 0], [10_000, 0], [10_000, 10_000], [0, 10_000]] }, "o");
    W.a.sight({ id: "z", camera: cam["door"], t: C.now(), track: "z", kind: "person", at: [5000, 5000], sure: 90 });
    assert.deepEqual(O.warn(), [cam["door"]]);
    assert.deepEqual(O.warn(), []);
    go(120);
    W.a.sight({ id: "z2", camera: cam["door"], t: C.now(), track: "z", kind: "person", at: [5000, 5000], sure: 90 });
    W.a.duress(site, "g");
    assert.deepEqual(O.warn(), []); // a silent alarm: nothing makes a sound
});
test("people are blurred first, and one manager lifts it for ten minutes with a reason", () => {
    const { C, cam, go } = world(["yard"]), id = cam["yard"];
    assert.equal(C.clearUntil("m", id), null);
    assert.equal(C.setBlur(id, true, "", "g").why, "not_allowed");
    assert.ok(C.setBlur(id, true, "", "o").ok);
    assert.equal(C.clearUntil("m", id), 0);
    assert.equal(C.clearly(id, "I want to", "g").why, "not_allowed");
    assert.equal(C.clearly(id, " ", "m").why, "reason_missing");
    assert.ok(C.clearly(id, "Two phones taken", "m").ok);
    assert.equal(C.clearUntil("m", id), T0 + 600);
    assert.equal(C.clearUntil("o", id), 0);
    go(600);
    assert.equal(C.clearUntil("m", id), 0); // for the manager only, and over after ten minutes
    assert.equal(C.setBlur(id, false, "", "m").why, "reason_missing");
    assert.ok(C.setBlur(id, false, "The yard is empty now", "m").ok);
    assert.equal(C.log.filter((l) => l.what === "blur_lifted").length, 1);
});
test("CTV-31: a hospital moves 300 cameras and their users from another system, and nothing is said to be watched that is not", async () => {
    const { LiveMovingIn, mvHome } = await import("../src/cammove.js"), t = T0, C = new LiveCameras([{ id: "o", role: "owner" }, { id: "g", role: "guard" }, { id: "h", role: "guard" }], "k", () => t, "Max"), site = C.addSite({ name: "Hospital" }, "o").id, rec = C.addRecorder({ site, disk: 10 ** 13, room: 298 }, "o").id;
    const names = {}, M = new LiveMovingIn(C, () => [{ id: "g", name: "Paul Okoro" }, { id: "h", name: "Noa Levi" }], (c) => names[c] ?? "");
    // 300 rows: number 7 has no address, 13 is in a toilet, 20 names an address outside, 21 repeats the address of 22 before it is read, 50 has a password inside its address
    const row = (n) => `Camera ${n};${n === 7 ? "" : n === 20 ? "rtsp://8.8.8.8/live" : n === 50 ? "rtsp://admin:hunter2@10.0.1.50:554/s1" : n > 250 ? `10.0.2.${n - 250}` : `10.0.1.${n === 22 ? 21 : n}`};${n === 13 ? "Toilet" : n % 2 ? "Public" : "Staff"};secret${n}`;
    assert.equal(M.read(["Name;IP", ...Array.from({ length: 300 }, (_, i) => `C${i};10.1.${Math.floor(i / 250)}.${i % 250 + 1}`)].join("\n"), "cameras", site, rec).good, 256);
    M.extra = 50; // the plan holds 256 before anything is added to it
    const text = ["Camera Name;IP-Address;Location Type;Password", ...Array.from({ length: 300 }, (_, i) => row(i + 1))].join("\r\n"), r = M.read(text, "cameras", site, rec);
    assert.deepEqual([r.rows.length, r.good, r.passwords], [300, 296, true]);
    assert.deepEqual(r.rows.filter((x) => x.problem).map((x) => [x.name, x.problem]), [["Camera 7", "address_missing"], ["Camera 13", "never_here"], ["Camera 20", "not_home"], ["Camera 22", "twice"]]); // 300 - 4 = 296, and the recorder has room for 298
    assert.ok(!JSON.stringify(M).includes("hunter2") && !JSON.stringify(M.report).includes("secret"));
    assert.equal(r.rows[49].address, "10.0.1.50");
    assert.equal(M.join(site, rec, "g", () => undefined).why, "not_allowed");
    assert.equal(M.join(site, rec, "o", (c, n) => { names[c] = n; }).added, 296);
    assert.equal(M.join(site, rec, "o", () => undefined).why, "nothing");
    assert.ok(C.cameras.every((c) => c.at.state === "not_recording")); // none is said to record before its picture came
    assert.ok(C.arrived(C.cameras[0].id, "o").ok);
    assert.equal(C.cameras[0].at.state, "ok");
    const again = M.read(text, "cameras", site, rec);
    assert.equal(again.good, 0);
    assert.equal(again.rows[0].problem, "there_already");
    const p = M.read("User Name,Cameras,Live View,Playback,Valid Until\nPaul Okoro,Camera 1;Camera 2,yes,no,2024-12-31\nNoa Levi,All,yes,yes,\nSam,All,yes,yes,\nPaul Okoro,All,yes,yes,", "people", site, rec);
    assert.deepEqual(p.rows.map((x) => [x.who, x.cameras?.length ?? 0, x.problem]), [["g", 2, null], ["h", 296, null], ["", 0, "unknown_person"], ["g", 0, "twice"]]);
    assert.equal(M.join(site, rec, "o", () => undefined).added, 2);
    assert.ok(C.can("g", C.cameras[1].id, "live"));
    assert.ok(!C.can("g", C.cameras[5].id, "live"));
    assert.ok(!C.can("g", C.cameras[1].id, "recorded"));
    assert.equal(M.read("Name,Colour\nA,red", "cameras", site, rec).missing, "address");
    assert.deepEqual(["192.168.1.4", "http://172.16.0.9:80/x", "172.32.0.1", "127.0.0.1", "169.254.169.254", "camera.example.com", "10.0.0.256"].map(mvHome), ["192.168.1.4", "172.16.0.9", null, null, null, null, null]);
});
test("search by a picture: what looks the same comes nearest first, and never on a camera one may not see", () => {
    const { C, W, cam, saw } = world(["a", "b", "c"]), L = (x, y) => [x, 1000 - x, 0, y, 1000 - y, 0, 0, 0, 1000]; // three colours in three parts: enough to work by hand
    saw("s1", "a", T0 - 500, "person", null, { look: L(1000, 1000) });
    saw("s2", "b", T0 - 400, "person", null, { look: L(900, 500) });
    saw("s3", "c", T0 - 300, "person", null, { look: L(1000, 900) });
    saw("s4", "b", T0 - 200, "person", null, { look: L(0, 0) });
    saw("s5", "b", T0 - 100, "person", null);
    saw("s6", "b", T0 - 90, "vehicle", null, { look: L(1000, 1000) });
    saw("s7", "b", T0 - 80, "person", null, { look: [1, 2, 3] });
    // s2: 900 + 500 + 1000 = 2400 of 3000; s3: 1000 + 900 + 1000 = 2900; s4: 0 + 0 + 1000 = a third, too little; s5 and s7 have no look; s6 is a car
    assert.deepEqual(W.alike("s1", "m"), [{ id: "s3", same_bp: 9666 }, { id: "s2", same_bp: 8000 }]);
    assert.deepEqual(W.alike({ kind: "person", look: L(1000, 1000) }, "m").map((x) => x.id), ["s1", "s3", "s2"]); // a picture somebody brought
    C.end(C.grants[0].id, "o");
    C.give({ who: "g", cameras: [cam["b"]], recorded: true }, "o");
    assert.equal(W.alike("s1", "g"), null);
    assert.deepEqual(W.alike("s2", "g").map((x) => x.id), []);
    assert.equal(W.alike("s5", "m"), null);
});
test("CTV-34: a farm is offline for seven days, and everything joins in order afterwards", () => {
    const C = new LiveCameras([{ id: "o", role: "owner" }], "k", () => T0, "Max"), site = C.addSite({ name: "Farm", keep_days: 30 }, "o").id, rec = C.addRecorder({ site, disk: 10 ** 13, room: 4 }, "o").id, cam = C.addCamera({ site, name: "Barn", place: "public", kbps: 1000, recorder: rec }, "o").id;
    const from = T0 - 7 * D, H = 3600, fp = (h) => shaHex(sha256(shaUtf8(`barn${h}`))), put = (h) => C.piece({ camera: cam, start: from + h * H, end: from + (h + 1) * H, bytes: 450_000_000, digest: fp(h), from: h >= 60 && h < 62 ? "camera" : "recorder" });
    // 168 hours without a line. The recorder stood still for hours 60 and 61, which the camera's own card kept. They arrive as the line lets them: evens first, then odds, and one of them twice
    for (let h = 0; h < 168; h += 2)
        assert.ok(put(h).ok);
    for (let h = 1; h < 168; h += 2)
        assert.ok(put(h).ok);
    put(100);
    assert.deepEqual(C.missing(cam, from, T0), []);
    assert.equal(C.pieces.filter((p) => p.camera === cam && !p.gone).length, 168);
    assert.equal(C.pieces.filter((p) => p.from === "camera").length, 2);
    assert.ok(!C.broken(cam));
    const p = C.pack({ cameras: [cam], start: from, end: T0, reason: "The week without a line" }, "o");
    assert.ok(p.ok);
    const k = C.packs[0];
    assert.deepEqual([k.pieces.length, k.missing.length, C.genuine(k)], [168, 0, true]);
    assert.deepEqual(k.pieces.map((x) => x.digest), Array.from({ length: 168 }, (_, h) => fp(h)));
});
test("CTV-35: the recorder dies during an alarm, and the alarm goes on", () => {
    let t = T0;
    const C = new LiveCameras([{ id: "o", role: "owner" }, { id: "g", role: "guard" }], "k", () => t, "Max"), site = C.addSite({ name: "Depot" }, "o").id, r1 = C.addRecorder({ site, disk: 10 ** 12, room: 8 }, "o").id, r2 = C.addRecorder({ site, disk: 10 ** 12, room: 8, spare: true }, "o").id, cam = C.addCamera({ site, name: "Yard", place: "public", kbps: 1000, recorder: r1 }, "o").id, A = new LiveCameraAlarms(C);
    A.answers[site] = ["g", "o"];
    C.setMode(site, "closed", "o");
    C.beat(r1);
    C.beat(r2);
    A.addZone({ camera: cam, kind: "intrusion", points: [[0, 0], [10_000, 0], [10_000, 10_000], [0, 10_000]] }, "o");
    A.sight({ id: "1", camera: cam, t, track: "a", kind: "person", at: [5000, 5000], sure: 92 });
    const a = A.alarms[0];
    for (let i = 0; i < 31; i += 1) {
        t += 1;
        C.beat(r2);
    }
    C.watchRecorders();
    assert.equal(C.camera(cam).recorder, r2); // 31 seconds of silence: the spare records
    A.sight({ id: "2", camera: cam, t, track: "a", kind: "person", at: [6000, 5000], sure: 90 });
    assert.deepEqual([A.alarms.length, a.times, a.last], [1, 2, T0 + 31]); // the same alarm, seen again
    t = T0 + 181;
    assert.deepEqual(A.tick(), [{ alarm: a.id, who: "o" }]);
    assert.ok(A.see(a.id, "o").ok);
    assert.ok(A.close(a.id, "real", "Two men at the fence", "o").ok); // the guard did not answer within 180 seconds: the owner is called
    assert.ok(C.log.some((l) => l.what === "recorder_moved"));
});
test("CTV-37: a blur is taken off with a poor reason, and the owner reads it", () => {
    const { C, cam } = world(["yard"]), id = cam["yard"];
    C.setBlur(id, true, "", "o");
    assert.equal(C.clearly(id, "x", "g").why, "not_allowed");
    assert.ok(C.clearly(id, "bored", "m").ok);
    assert.deepEqual(C.lifted, [{ who: "m", camera: id, t: T0, why: "bored" }]);
    const L = C.audit("o", T0, T0 + 1);
    assert.ok(L.some((l) => l.what === "blur_lifted" && l.by === "m"));
    assert.ok(L.some((l) => l.what === "refused" && l.by === "g"));
    assert.equal(C.clearUntil("g", id), 0);
});
test("an inspector reads which version of the recognition said what, and what people decided", () => {
    let t = T0;
    const C = new LiveCameras([{ id: "o", role: "owner" }, { id: "g", role: "guard" }], "k", () => t, "Max"), site = C.addSite({ name: "Yard" }, "o").id, cam = C.addCamera({ site, name: "y", place: "public", kbps: 1000 }, "o").id, A = new LiveCameraAlarms(C);
    C.setMode(site, "closed", "o");
    A.addZone({ camera: cam, kind: "intrusion", points: [[0, 0], [10_000, 0], [10_000, 10_000], [0, 10_000]] }, "o");
    ["real", "false", "real", "test", null].forEach((w, i) => { t += 1000; A.sight({ id: `x${i}`, camera: cam, t, track: `x${i}`, kind: "person", at: [i * 2000 + 500, 5000], sure: 80 + i, by: i < 2 ? "one 1.0" : "one 1.1" }); const a = A.alarms.at(-1); if (w) {
        A.see(a.id, "o");
        A.close(a.id, w, "looked", "o");
    } });
    const r = A.aiRecord(site, T0, t + 1, "o");
    assert.deepEqual(r.totals, [{ by: "one 1.0", right: 1, wrong: 1, open: 0 }, { by: "one 1.1", right: 1, wrong: 0, open: 1 }]);
    assert.equal(r.rows.length, 5);
    assert.deepEqual([r.rows[1].sure, r.rows[1].outcome, r.rows[1].who], [81, "false", "o"]);
    assert.equal(A.aiRecord(site, T0, t, "g"), null);
});
test("a camera signs its own video: a change, a swapped camera and a stop are told, and a person confirms which camera it is", () => {
    let t = T0;
    const C = new LiveCameras([{ id: "o", role: "owner" }, { id: "g", role: "guard" }], "k", () => t, "Max"), site = C.addSite({ name: "Shop" }, "o").id, rec = C.addRecorder({ site, disk: 10 ** 12, room: 8 }, "o").id, cam = C.addCamera({ site, name: "Till", place: "public", kbps: 1000, recorder: rec }, "o").id, one = shaHex(sha256(shaUtf8("one"))), two = shaHex(sha256(shaUtf8("two")));
    let k = 0;
    const put = (signed, certificate = one, known = false) => { const start = t; t += 60; return C.piece({ camera: cam, start, end: t, bytes: 10, digest: shaHex(sha256(shaUtf8(`p${++k}`))), signed, signer: signed ? { maker: "Acme", serial: "7", certificate, known } : null }); };
    put(null);
    assert.deepEqual(C.signature(cam), { state: "none", at: 0, signer: "unknown" });
    assert.equal(C.score(site), 100);
    put("right");
    put("right");
    assert.deepEqual(C.signature(cam), { state: "right", at: 0, signer: "unknown" });
    assert.equal(C.trustSigner(cam, one, "g").why, "not_allowed");
    assert.equal(C.trustSigner(cam, two, "o").why, "certificate");
    assert.ok(C.trustSigner(cam, one, "o").ok);
    assert.equal(C.signature(cam).signer, "you");
    put(null);
    put(null);
    put(null);
    assert.equal(C.signature(cam).state, "stopped");
    assert.deepEqual(C.problems(site), [{ camera: cam, what: "signature" }]);
    assert.equal(C.score(site), 70); // 100 - 30 for one problem on one camera
    put("right");
    assert.equal(C.signature(cam).state, "right");
    put("right", two);
    assert.equal(C.signature(cam).signer, "other");
    assert.equal(C.score(site), 70);
    put("right");
    assert.equal(C.signature(cam).signer, "you");
    assert.equal(C.log.filter((l) => l.what === "signer_changed").length, 2);
    const at = t;
    put("changed");
    assert.deepEqual(C.signature(cam), { state: "changed", at, signer: "you" });
    assert.equal(C.log.at(-1).what, "signature_wrong");
    // ten pieces: one before it signed, three in the stop, five right... and one that does not fit
    const p = C.pack({ cameras: [cam], start: T0, end: t, reason: "Till" }, "o");
    assert.ok(p.ok);
    assert.deepEqual(C.packs[0].signed, { right: 5, wrong: 1, none: 4 });
    assert.equal(C.packs[0].pieces.length, 10);
    t += D;
    assert.equal(C.signature(cam).state, "none"); // a day later nothing is left to complain about
});
test("CTV-39: a monitoring company handles 200 alarms in one night and sends nobody for a cat", () => {
    let t = T0;
    const now = () => t, told = [];
    const clients = Array.from({ length: 20 }, (_, i) => {
        const C = new LiveCameras([{ id: "o", role: "owner" }], "k", now, "Max"), site = C.addSite({ name: `Yard ${i}` }, "o").id, cams = Array.from({ length: 5 }, (_, k) => C.addCamera({ site, name: `C${k}`, place: "public", kbps: 1000 }, "o").id), A = new LiveCameraAlarms(C), W = new LiveCameraWatch(A, "k");
        C.setMode(site, "closed", "o");
        for (const camera of cams)
            A.addZone({ camera, kind: "intrusion", points: [[0, 0], [10_000, 0], [10_000, 10_000], [0, 10_000]] }, "o");
        assert.ok(W.open({ who: "watchers", kind: "monitoring", cameras: cams, alarms: true, until: T0 + D }, "o").ok);
        return { id: `k${i}`, name: `Yard ${i}`, watch: W, call: ["Grace"], guard: true, cams, A };
    });
    const M = new LiveMonitoring("watchers", [{ id: "a", role: "operator" }, { id: "b", role: "operator" }, { id: "l", role: "lead" }], clients, now, (c) => { told.push(c.done.what); });
    // Every three minutes somebody or something is seen, 200 times: ten hours. Each time a cat crosses another camera of the same client first.
    // Ten of the 200 are thieves (every twentieth). The other 190 the recognition took for a person: a bush, a coat on a line, 40 times a big cat.
    let cats = 0;
    for (let i = 0; i < 200; i += 1) {
        t = T0 + i * 180;
        const k = clients[i % 20], cam = k.cams[Math.floor(i / 20) % 5], thief = i % 20 === 7, who = i % 2 ? "b" : "a";
        k.A.sight({ id: `cat${i}`, camera: k.cams[(Math.floor(i / 20) + 1) % 5], t, track: `cat${i}`, kind: "animal", at: [5000, 5000], sure: 95 });
        cats += 1;
        k.A.sight({ id: `s${i}`, camera: cam, t, track: `s${i}`, kind: "person", at: [5000, 5000], sure: 85 });
        assert.equal(M.open().length, 1, `alarm ${i}`);
        const o = M.open()[0], c = M.take(o.client.id, o.alarm.id, who).id;
        assert.equal(M.take(o.client.id, o.alarm.id, who === "a" ? "b" : "a").why, "somebody_has_it");
        assert.equal(M.send(c, who).why, "look_first");
        t += 20;
        assert.ok(M.look(c, who).ok);
        if (thief) {
            assert.ok(M.called(c, i === 7 ? false : true, who).ok);
            assert.ok(M.send(c, who).ok);
            assert.ok(M.finish(c, "real", "Somebody at the gate", who).ok);
        }
        else {
            if (i === 0)
                assert.equal(M.finish(c, "false", "", who).why, "reason_missing");
            assert.ok(M.finish(c, "false", i % 5 === 0 ? "A cat" : "A bush", who).ok);
        }
    }
    assert.equal(cats, 200);
    assert.equal(M.cases.length, 200);
    assert.equal(M.open().length, 0);
    assert.equal(told.filter((x) => x === "real").length, 10);
    assert.equal(M.cases.filter((c) => c.sent !== null).length, 10);
    assert.ok(M.cases.every((c) => c.sent === null || c.done.what === "real"));
    assert.equal(M.cases.filter((c) => c.done.note === "A cat").length, 40); // 0, 5, 10 ... 195
    assert.deepEqual(M.report("k7", T0, T0 + D), { alarms: 10, wait_s: 20, nothing: 0 });
    assert.deepEqual(M.report("k5", T0, T0 + D), { alarms: 10, wait_s: 20, nothing: 10 });
});
test("somebody lying still is told by day too, only where it is switched on, and never while on trial", () => {
    let t = T0;
    const C = new LiveCameras([{ id: "o", role: "owner" }, { id: "g", role: "guard" }], "k", () => t, "Max"), site = C.addSite({ name: "Hall" }, "o").id, cam = C.addCamera({ site, name: "h", place: "public", kbps: 1000 }, "o").id, A = new LiveCameraAlarms(C);
    C.setMode(site, "open", "o");
    let n = 0;
    const lies = (s, trial = false) => A.sight({ id: `l${++n}`, camera: cam, t, track: "1", kind: "person", at: [5000, 5000], sure: 80, ...(s ? { lies: s } : {}), ...(trial ? { lies_trial: true } : {}) });
    assert.deepEqual(lies(30), []);
    assert.equal(A.setLying(cam, true, "g").why, "not_allowed");
    assert.ok(A.setLying(cam, true, "o").ok);
    assert.deepEqual(lies(0), []);
    assert.deepEqual(lies(30, true), []);
    assert.equal(A.tried.length, 1);
    assert.equal(A.alarms.length, 0);
    const a = lies(30)[0];
    t += 5;
    assert.deepEqual(lies(35), [a]);
    assert.equal(A.alarms[0].kind, "fall");
    assert.equal(A.alarms[0].level, "check");
    assert.equal(A.alarms.length, 1);
});

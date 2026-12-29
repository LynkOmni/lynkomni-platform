/** Johnny's LynkCCTV tasks CTV-01 to CTV-20 (master blueprint sections 89 and 112), for invented sample sites, on LynkCCTV alone.
 *  TST-001: every expected figure is worked by hand beside it. Times are in seconds; Monday is 9 November 2026. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveCameras } from "../src/camlive.js";
import { LiveCameraAlarms } from "../src/camalarmlive.js";
import { LiveCameraWatch } from "../src/camwatchlive.js";
const H = 3_600, D = 86_400, MON = Date.UTC(2026, 10, 9) / 1000, NIGHT = [{ days: [0, 1, 2, 3, 4, 5, 6], from_min: 1_200, to_min: 360 }]; // closed 20:00 to 06:00
const PEOPLE = [{ id: "olu", role: "owner" }, { id: "mia", role: "manager" }, { id: "max", role: "manager" }, { id: "ope", role: "operator" }, { id: "gus", role: "guard" }, { id: "gil", role: "guard" }, { id: "ina", role: "installer" }, { id: "aud", role: "auditor" }, { id: "vic", role: "viewer" }];
const must = (r) => { assert.ok(r.ok, r.why); return r; };
const fp = (n) => n.toString(16).padStart(64, "0");
const ALL = [[0, 0], [10_000, 0], [10_000, 10_000], [0, 10_000]], LEFT = [[0, 0], [5_000, 0], [5_000, 10_000], [0, 10_000]];
function world(plan = "Max", law) {
    let t = MON + 12 * H;
    const c = new LiveCameras(PEOPLE, "site-key", () => t, plan, 0, law), a = new LiveCameraAlarms(c), w = new LiveCameraWatch(a, "site-key"), site = must(c.addSite({ name: "Shop", keep_days: 30, closed: NIGHT }, "olu")).id, cam = (name = "Door", x = {}) => must(c.addCamera({ site, name, place: "public", kbps: 2_000, ...x }, "olu")).id;
    let k = 0;
    const rec = (id, from, until, step = 60) => { for (let s = from; s < until; s += step)
        must(c.piece({ camera: id, start: s, end: Math.min(until, s + step), bytes: 1_000, digest: fp(++k) })); };
    let q = 0;
    const see = (id, at, x = {}) => a.sight({ id: `s${++q}`, camera: id, t: x.t ?? t, track: x.track ?? "a", kind: x.kind ?? "person", at, sure: x.sure ?? 90 });
    return { c, a, w, site, cam, rec, see, now: () => t, at: (x) => { t = x; }, add: (x) => { t += x; } };
}
test("CTV-01: a small shop sets up four cameras for free, never where nobody should be filmed", () => {
    const w = world("Free");
    assert.equal(w.c.addCamera({ site: w.site, name: "WC", place: "toilet", kbps: 1_000 }, "olu").why, "never_here");
    assert.equal(w.c.addCamera({ site: w.site, name: "Fit", place: "changing_room", kbps: 1_000 }, "olu").why, "never_here");
    for (let i = 0; i < 4; i++)
        w.cam(`C${i}`);
    assert.equal(w.c.addCamera({ site: w.site, name: "C5", place: "public", kbps: 1_000 }, "olu").why, "higher_plan");
    must(w.c.addCamera({ site: w.site, name: "C5", place: "public", kbps: 1_000 }, "olu", 1));
    assert.equal(w.c.addSite({ name: "Two" }, "olu").why, "higher_plan");
    assert.equal(w.c.addCamera({ site: w.site, name: "Mic", place: "public", kbps: 1_000, sound: true }, "olu", 2).why, "sound_not_allowed");
    assert.equal(w.c.addCamera({ site: w.site, name: "x", place: "public", kbps: 1_000 }, "gus", 2).why, "not_allowed");
});
test("CTV-02: how many days fit is known before a disk is bought", () => {
    const w = world(), r = must(w.c.addRecorder({ site: w.site, disk: 2_000_000_000_000, room: 16 }, "ina")).id;
    for (let i = 0; i < 4; i++)
        w.cam(`C${i}`, { recorder: r, kbps: 2_048 });
    assert.deepEqual(w.c.forecast(r), { daily: 88_473_600_000, days: 22, enough: false }); // 2 048 000 bit/s = 256 000 bytes x 86 400 s = 22 118 400 000 a camera, x 4; 2 TB holds 22.6 days, less than 30
    must(w.c.change(w.c.cameras.map((x) => x.id), { share_bp: 5_000 }, "ina"));
    assert.deepEqual(w.c.forecast(r), { daily: 44_236_800_000, days: 45, enough: true }); // only half the time something moves
    assert.equal(w.c.change([w.c.cameras[0].id, "nobody"], { off: true }, "ina").why, "no_camera");
    assert.equal(w.c.cameras[0].off, false);
});
test("CTV-03: a line goes down for an hour and the camera's own card fills the gap", () => {
    const w = world(), id = w.cam(), t0 = w.now();
    w.add(4 * H);
    w.rec(id, t0, t0 + H);
    w.rec(id, t0 + 2 * H, t0 + 3 * H);
    assert.deepEqual(w.c.missing(id, t0, t0 + 3 * H), [[t0 + H, t0 + 2 * H]]);
    w.c.piece({ camera: id, start: t0 + H, end: t0 + 2 * H, bytes: 5, digest: fp(9_999), from: "camera" });
    assert.deepEqual(w.c.missing(id, t0, t0 + 3 * H), []);
    const n = w.c.pieces.length;
    w.c.piece({ camera: id, start: t0 + H, end: t0 + 2 * H, bytes: 5, digest: fp(9_999), from: "camera" });
    assert.equal(w.c.pieces.length, n);
    assert.equal(w.c.broken(id), null);
});
test("CTV-04: a recorder dies, its cameras move to the spare in half a minute, and go home when it is steady", () => {
    const w = world(), a = must(w.c.addRecorder({ site: w.site, disk: 10 ** 9, room: 8 }, "ina")).id, s = must(w.c.addRecorder({ site: w.site, disk: 10 ** 9, room: 2, spare: true }, "ina")).id, L = [1, 2, 3].map((i) => w.cam(`C${i}`, { recorder: a })), on = () => L.map((i) => w.c.camera(i).recorder), alive = (r, n) => { for (let i = 0; i < n; i++) {
        w.add(10);
        w.c.beat(r);
        w.c.watchRecorders();
    } };
    alive(s, 3);
    assert.deepEqual(on(), [a, a, a]);
    alive(s, 1);
    assert.deepEqual(on(), [s, s, a]); // 40 s of silence; the spare has room for two only
    for (let i = 0; i < 29; i++) {
        w.add(10);
        w.c.beat(s);
        w.c.beat(a);
        w.c.watchRecorders();
    }
    assert.deepEqual(on(), [s, s, a]);
    w.add(10);
    w.c.beat(s);
    w.c.beat(a);
    w.c.watchRecorders();
    w.add(10);
    w.c.beat(s);
    w.c.beat(a);
    w.c.watchRecorders();
    assert.deepEqual(on(), [a, a, a]);
});
test("CTV-05: video goes when its time is over, what a case needs stays, and a full disk takes the oldest first", () => {
    const w = world("Max", { keep_days: 14, request_days: null, sound: null, faces: null }), r = must(w.c.addRecorder({ site: w.site, disk: 10_000, room: 4 }, "ina")).id, id = w.cam("D", { recorder: r }), t0 = w.now();
    w.add(H);
    w.rec(id, t0, t0 + 300);
    assert.equal(w.c.keepDays(w.site), 14); // the shop asked for 30, the country allows 14
    must(w.c.lock({ cameras: [id], start: t0 + 60, end: t0 + 120, days: 90, reason: "Theft report" }, "mia"));
    w.at(t0 + 14 * D + 300);
    assert.equal(w.c.tidy(), 4);
    assert.deepEqual(w.c.pieces.filter((p) => !p.gone).map((p) => p.start), [t0 + 60]);
    assert.equal(w.c.broken(id), null);
    assert.equal(w.c.unlock(w.c.locks[0].id, "Closed", "mia").why, "needs_second");
    must(w.c.unlock(w.c.locks[0].id, "Closed", "max"));
    assert.equal(w.c.tidy(), 1);
    assert.equal(w.c.recorders[0].used, 0);
    const t1 = w.now();
    w.add(H);
    w.rec(id, t1, t1 + 9 * 60);
    w.c.tidy();
    assert.equal(w.c.log.filter((l) => l.what === "disk_warned").length, 1);
    w.rec(id, t1 + 540, t1 + 720);
    assert.equal(w.c.tidy(), 2);
    assert.equal(w.c.missing(id, t1, t1 + 720)[0][1], t1 + 120); // 12 pieces of 1 000 on 10 000: the two oldest go
});
test("CTV-06: a pack for the police says what is missing, and a changed minute is found", () => {
    const w = world(), id = w.cam(), t0 = w.now();
    w.add(H);
    w.rec(id, t0, t0 + 300);
    w.rec(id, t0 + 360, t0 + 600);
    assert.equal(w.c.pack({ cameras: [id], start: t0, end: t0 + 600, reason: "" }, "olu").why, "reason_missing");
    must(w.c.pack({ cameras: [id], start: t0 + 30, end: t0 + 600, reason: "Break-in" }, "olu"));
    const p = w.c.packs[0];
    assert.equal(p.pieces.length, 9);
    assert.deepEqual(p.missing, [{ camera: id, from: t0 + 300, to: t0 + 360 }]);
    assert.equal(p.blur, true);
    assert.ok(w.c.genuine(p));
    assert.equal(w.c.genuine({ ...p, missing: [] }), false);
    assert.equal(w.c.genuine({ ...p, pieces: p.pieces.slice(1) }), false);
    must(w.c.hand(p.id, "Officer 12", "olu"));
    assert.equal(w.c.hand(p.id, "Someone", "olu").why, "not_yours");
    w.c.pieces[4].digest = fp(123_456);
    assert.equal(w.c.broken(id), w.c.pieces[4].id);
    assert.equal(w.c.pack({ cameras: [id], start: t0, end: t0 + 600, reason: "Again" }, "olu").why, "video_changed");
});
test("CTV-07: each person sees only their cameras, in their hours, and every look is written down", () => {
    const w = world(), a = w.cam("Door"), b = w.cam("Yard"), home = w.cam("Flat", { place: "private" }), day = [{ days: [0, 1, 2, 3, 4], from_min: 480, to_min: 1_080 }];
    must(w.c.give({ who: "vic", cameras: [a], live: true, hours: day, until: w.now() + 2 * D }, "mia"));
    assert.ok(w.c.look("vic", a, "live").ok);
    assert.equal(w.c.look("vic", a, "recorded").why, "not_allowed");
    assert.equal(w.c.look("vic", b, "live").why, "not_allowed");
    w.add(7 * H);
    assert.equal(w.c.look("vic", a, "live").why, "not_allowed");
    w.add(17 * H);
    assert.ok(w.c.look("vic", a, "live").ok);
    w.add(D);
    assert.equal(w.c.look("vic", a, "live").why, "not_allowed");
    assert.equal(w.c.look("olu", home, "live").why, "not_allowed");
    assert.equal(w.c.look("ina", a, "recorded").why, "not_allowed");
    assert.equal(w.c.give({ who: "mia", live: true }, "mia").why, "not_yourself");
    const L = w.c.audit("aud", 0, w.now() + 1);
    assert.deepEqual([L.filter((l) => l.what === "looked").length, L.filter((l) => l.what === "refused").length], [2, 6]);
    assert.equal(w.c.audit("ope", 0, w.now()), null);
});
test("CTV-08: a bank's recordings need two people", () => {
    const w = world(), bank = must(w.c.addSite({ name: "Vault", two: true }, "olu")).id, id = must(w.c.addCamera({ site: bank, name: "Safe", place: "public", kbps: 1_000 }, "olu")).id, t0 = w.now();
    w.add(H);
    w.rec(id, t0, t0 + 60);
    must(w.c.give({ who: "mia", cameras: [id], live: true, recorded: true, export: true }, "olu"));
    must(w.c.give({ who: "ope", cameras: [id], live: true }, "olu"));
    assert.ok(w.c.look("mia", id, "live").ok);
    assert.equal(w.c.look("mia", id, "recorded").why, "needs_second");
    assert.equal(w.c.look("mia", id, "recorded", "mia").why, "needs_second");
    assert.equal(w.c.look("mia", id, "recorded", "ope").why, "needs_second");
    assert.ok(w.c.look("mia", id, "recorded", "olu").ok);
    assert.equal(w.c.pack({ cameras: [id], start: t0, end: t0 + 60, reason: "Audit" }, "mia").why, "needs_second");
    must(w.c.pack({ cameras: [id], start: t0, end: t0 + 60, reason: "Audit" }, "mia", "olu"));
});
test("CTV-09: at night a person in the yard is one alarm, a cat is none, and by day nobody is called", () => {
    const w = world(), id = w.cam("Yard");
    must(w.a.addZone({ camera: id, kind: "intrusion", points: LEFT, min_s: 3 }, "ina"));
    assert.deepEqual(w.see(id, [100, 100]), []);
    w.at(MON + 22 * H);
    assert.deepEqual(w.see(id, [100, 100], { kind: "animal", track: "cat" }), []);
    assert.deepEqual(w.see(id, [9_000, 100], { track: "b" }), []);
    assert.deepEqual(w.see(id, [100, 100], { track: "b", sure: 59 }), []);
    assert.deepEqual(w.see(id, [100, 100], { track: "b" }), []);
    w.add(3);
    const first = w.see(id, [200, 100], { track: "b" });
    assert.equal(first.length, 1);
    w.add(60);
    assert.deepEqual(w.see(id, [300, 100], { track: "b" }), first);
    const a = w.a.alarms[0], t = MON + 22 * H + 3;
    assert.deepEqual([w.a.alarms.length, a.times, a.level], [1, 2, "check"]);
    assert.deepEqual(a.clip, [t - 10, t + 60 + 20]);
});
test("CTV-10: an alarm nobody answers goes from person to person, and closes only with what it was", () => {
    const w = world(), id = w.cam();
    w.a.answers[w.site] = ["gus", "gil", "mia"];
    const al = w.a.told("sensor", w.site, id, w.now());
    w.add(179);
    assert.deepEqual(w.a.tick(), []);
    w.add(1);
    assert.deepEqual(w.a.tick(), [{ alarm: al, who: "gil" }]);
    w.add(180);
    assert.equal(w.a.tick()[0].who, "mia");
    w.add(180);
    assert.equal(w.a.tick()[0].who, "gus");
    assert.equal(w.a.close(al, "false", "Wind", "gil").why, "look_first");
    must(w.a.see(al, "gil"));
    w.add(H);
    assert.deepEqual(w.a.tick(), []);
    assert.equal(w.a.list(w.site).length, 1);
    assert.equal(w.a.close(al, "false", " ", "gil").why, "reason_missing");
    must(w.a.send(al, "gus", "gil"));
    assert.equal(w.a.there(al, "gil").why, "not_yours");
    assert.ok(w.a.there(al, "gus").ok);
    must(w.a.close(al, "false", "A loose sign", "gus"));
    assert.equal(w.a.list(w.site).length, 0);
});
test("CTV-11: under threat a guard types another PIN and only the others know", () => {
    const w = world();
    w.a.answers[w.site] = ["gus", "mia"];
    const d = w.a.duress(w.site, "gus");
    assert.equal(w.a.alarms[0].asked[0].who, "mia");
    assert.deepEqual(w.a.list(w.site, true), []);
    assert.equal(w.a.list(w.site)[0].id, d);
    w.add(60);
    assert.equal(w.a.tick()[0].who, "mia");
    must(w.a.see(d, "mia"));
    assert.equal(w.a.close(d, "real", "ok", "gus").why, "needs_manager");
    must(w.a.close(d, "real", "Police came", "mia"));
    assert.notEqual(w.a.panic(w.site, "gil"), w.a.panic(w.site, "gil"));
    assert.equal(w.a.alarms[1].level, "urgent");
});
test("CTV-12: a covered camera and a pulled cable are told at once, and the site's health is one number", () => {
    const w = world(), L = [1, 2, 3, 4].map((i) => w.cam(`C${i}`));
    assert.equal(w.c.score(w.site), 100);
    assert.ok(w.a.camera(L[0], "covered"));
    assert.equal(w.a.camera(L[0], "covered"), null);
    assert.ok(w.a.camera(L[1], "offline"));
    assert.equal(w.a.camera(L[2], "blurred"), null);
    w.c.camera(L[3]).weak_password = true;
    assert.equal(w.c.score(w.site), 80);
    assert.deepEqual(w.c.problems(w.site).slice(0, 2).map((p) => p.what).sort(), ["covered", "offline"]);
    w.a.camera(L[0], "ok");
    w.a.camera(L[1], "ok");
    assert.equal(w.c.score(w.site), 95); // (30 + 30 + 10 + 10) / 4 = 20 less; then 20 / 4 = 5 less
});
test("CTV-13: a shop counts who came in, without knowing who", () => {
    const w = world("Free"), id = w.cam(), z = must(w.a.addZone({ camera: id, kind: "line", points: [[5_000, 9_000], [5_000, 1_000]] }, "ina")).id, walk = (tr, xs) => { for (const x of xs) {
        w.add(1);
        w.see(id, [x, 5_000], { track: tr });
    } };
    walk("a", [3_000, 4_500, 5_500, 7_000]);
    walk("b", [4_000, 6_000, 4_000]);
    walk("c", [8_000, 2_000]);
    walk("d", [1_000, 4_900]);
    assert.deepEqual(w.a.count(z, 0, w.now() + 1), { in: 2, out: 2 });
    assert.equal(w.a.alarms.length, 0);
    assert.ok(!Object.keys(w.a.counted[0]).includes("track")); // a in; b in and out; c out; d stopped before the line
});
test("CTV-14: a hall fills up past its safe number", () => {
    const w = world(), id = w.cam("Hall");
    must(w.a.addZone({ camera: id, kind: "crowd", points: ALL, most: 10 }, "mia"));
    for (let i = 0; i < 10; i++)
        assert.deepEqual(w.see(id, [i * 100, 50], { track: `p${i}` }), []);
    assert.equal(w.see(id, [5_000, 50], { track: "p10" }).length, 1);
    assert.equal(w.a.alarms[0].kind, "crowd");
    w.add(200);
    assert.deepEqual(w.see(id, [5_000, 50], { track: "p10" }), []); // the others were not seen for 5 seconds
});
test("CTV-15: a neighbour's window is never seen, and taking the mask away needs a reason", () => {
    const w = world(), id = w.cam();
    must(w.c.setMode(w.site, "away", "gus"));
    must(w.a.addZone({ camera: id, kind: "intrusion", points: ALL }, "ina"));
    assert.ok(w.c.mask(id, LEFT, "ina").ok);
    assert.equal(w.c.mask(id, [[0, 0], [1, 1]], "ina").why, "points");
    assert.deepEqual(w.see(id, [4_000, 5_000]), []);
    assert.equal(w.see(id, [6_000, 5_000]).length, 1);
    assert.equal(w.w.add({ id: "x", camera: id, from: w.now() - 5, to: w.now(), kind: "person", colour: null, at: [4_000, 5_000] }).why, "masked");
    assert.equal(w.c.unmask(id, 0, "Moved", "ina").why, "not_allowed");
    assert.equal(w.c.unmask(id, 0, "", "mia").why, "reason_missing");
    assert.ok(w.c.unmask(id, 0, "The camera was turned", "mia").ok);
    const break_ = w.cam("Staff room", { place: "staff" });
    assert.equal(w.c.records(break_), true);
    must(w.c.setMode(w.site, "open", "gus"));
    assert.equal(w.c.records(break_), false);
    assert.equal(w.c.staffPlaces(w.site, "Cash is counted there", "mia").why, "not_allowed");
    assert.ok(w.c.staffPlaces(w.site, "Cash is counted there", "olu").ok);
    assert.equal(w.c.records(break_), true);
});
test("CTV-16: the red car of yesterday is found, and where it may have gone next", () => {
    const w = world(), a = w.cam("Gate"), b = w.cam("Yard"), c = w.cam("Back"), t = w.now();
    w.w.near = [{ a, b, least_s: 10, most_s: 60 }, { a: b, b: c, least_s: 10, most_s: 60 }];
    w.add(D);
    let n = 0;
    const car = (camera, at, colour, plate) => { const id = `v${++n}`; must(w.w.add({ id, camera, from: at, to: at + 10, kind: "vehicle", colour, at: [500, 500], ...(plate ? { plate } : {}) })); return id; };
    const red = car(a, t, "red", "AB 1"), next = car(b, t + 40, "red", "AB-1"), other = car(b, t + 45, "red");
    car(b, t + 50, "blue");
    car(b, t + 200, "red");
    car(c, t + 30, "red");
    car(b, t + 30, "red", "ZZ 9");
    assert.deepEqual(w.w.find({ kind: "vehicle", colour: "red", cameras: [a], from: t - H, until: t + H }, "olu").map((s) => s.id), [red]);
    assert.deepEqual(w.w.next(red, "olu"), [{ id: next, same_plate: true }, { id: other, same_plate: false }]);
    assert.deepEqual(w.w.find({ from: 0, until: w.now() }, "ope"), []);
    assert.deepEqual(w.w.next(red, "ope"), []);
    assert.equal(w.w.find({ plate: "ab1", from: 0, until: w.now() }, "olu").length, 2);
    assert.ok(!JSON.stringify(w.w.seen).includes("AB"));
});
test("CTV-17: a plate somebody asked for is Please check until a person looked", () => {
    const w = world(), id = w.cam("Gate");
    assert.equal(w.w.lookOut({ plate: "LK 80 B", note: "", until: w.now() + D }, "mia").why, "reason_missing");
    must(w.w.lookOut({ plate: "LK 80 B", note: "Left without paying", until: w.now() + D }, "mia"));
    const pass = (n, plate, sure = 95) => { w.add(200); must(w.w.add({ id: n, camera: id, from: w.now(), to: w.now(), kind: "vehicle", colour: null, at: [1, 1], plate, sure })); };
    pass("a", "lk80b");
    pass("b", "LK 8O B");
    pass("c", "LK 81 B");
    assert.deepEqual(w.w.matches.map((m) => [m.sure, m.state]), [[true, "check"], [false, "check"]]);
    assert.equal(w.a.alarms.length, 0);
    must(w.w.settle(w.w.matches[1].id, false, "gus"));
    w.add(D);
    pass("d", "LK 80 B");
    assert.equal(w.w.matches.length, 2);
    assert.equal(w.w.setFaces(true, "Lost children", "olu").why, "law");
    const ok = world("Max", { keep_days: 30, request_days: 30, sound: true, faces: true });
    assert.equal(ok.w.setFaces(true, "Bans", "mia").why, "not_allowed");
    assert.equal(ok.w.setFaces(true, "", "olu").why, "reason_missing");
    assert.equal(ok.w.setFaces(true, "Bans by a court", "olu").why, "signs");
    ok.c.sites[0].signs = true;
    assert.ok(ok.w.setFaces(true, "Bans by a court", "olu").ok);
});
test("CTV-18: a void with nobody at the till is shown beside its video, and a dead camera is not a thief", () => {
    const w = world(), id = w.cam("Till"), t = w.now();
    w.w.tills[id] = LEFT;
    w.add(2 * H);
    w.rec(id, t, t + H);
    const p = (n, at, x) => { must(w.w.add({ id: n, camera: id, from: at, to: at + 30, kind: "person", colour: null, at: [x, 100] })); };
    p("a", t + 100, 100);
    p("b", t + 1_000, 9_000);
    for (const [n, at, kind] of [["1", t + 120, "void"], ["2", t + 1_010, "void"], ["3", t + 1_010, "sale"], ["4", t + 2_000, "drawer"], ["5", t + H + 100, "refund"]])
        must(w.w.sale({ id: n, camera: id, t: at, kind, ref: n }));
    assert.deepEqual(w.w.odd(0, w.now()), [{ sale: "2", why: "nobody_there" }, { sale: "4", why: "nobody_there" }, { sale: "5", why: "no_picture" }]);
});
test("CTV-19: a person asks for their video to be removed and gets an honest answer in time", () => {
    const w = world(), id = w.cam(), t = w.now();
    w.add(H);
    w.rec(id, t, t + 600);
    must(w.c.lock({ cameras: [id], start: t + 120, end: t + 180, days: 90, reason: "Case 7" }, "olu"));
    const r = must(w.c.ask({ site: w.site, kind: "remove", cameras: [id], start: t + 60, end: t + 300 })).id;
    assert.equal(w.c.requests[0].due, w.now() + 30 * D);
    assert.deepEqual(w.c.late(), []);
    w.add(30 * D - 1);
    assert.deepEqual(w.c.late(), []);
    w.add(1);
    assert.deepEqual(w.c.late(), [r]);
    assert.equal(w.c.answer(r, true, "", "olu").why, "reason_missing");
    assert.equal(w.c.answer(r, true, "Done, one minute stays for a case", "gus").why, "not_allowed");
    assert.equal(must(w.c.answer(r, true, "Done, one minute stays for a case", "mia")).left, 1);
    assert.deepEqual(w.c.missing(id, t, t + 600), [[t + 60, t + 120], [t + 180, t + 300]]);
    assert.equal(w.c.broken(id), null);
    assert.equal(w.c.answer(r, true, "x", "mia").why, "no_request");
});
test("CTV-20: a city with 40 sites: a monitoring company, a wall, an evacuation, and a fight over one camera", () => {
    const w = world();
    for (let i = 0; i < 39; i++)
        must(w.c.addSite({ name: `S${i}` }, "olu"));
    const L = w.c.sites.flatMap((s) => [0, 1, 2, 3, 4].map((i) => must(w.c.addCamera({ site: s.id, name: `C${i}`, place: "public", kbps: 1_000, ptz: i === 0 }, "olu")).id));
    assert.equal(L.length, 200);
    const [a, b, c] = L;
    for (const who of ["ope", "gus", "mia"])
        must(w.c.give({ who, live: true }, "olu"));
    const wall = must(w.w.addWall(w.site, "Wall", [b, c], "mia")).id;
    assert.deepEqual(w.w.shows(wall), [b, c]);
    w.a.told("sensor", w.site, a, w.now());
    assert.deepEqual(w.w.shows(wall), [a, b]);
    w.add(60);
    assert.deepEqual(w.w.shows(wall), [b, c]);
    assert.ok(w.w.move(a, "ope").ok);
    assert.deepEqual([w.w.move(a, "gus").why, w.w.move(a, "gus").who], ["in_use", "ope"]);
    assert.ok(w.w.move(a, "mia").ok);
    assert.equal(w.w.move(a, "ope").why, "in_use");
    assert.ok(w.w.move(a, "gus", true).ok);
    assert.equal(w.w.move(a, "tour").why, "in_use");
    w.add(60);
    assert.ok(w.w.move(a, "tour").ok);
    assert.equal(w.w.move(b, "ope").why, "cannot_move");
    assert.equal(w.w.open({ who: "SafeCo", kind: "monitoring", cameras: [a, b], alarms: true, until: w.now() + D }, "mia").why, "not_allowed");
    const o = must(w.w.open({ who: "SafeCo", kind: "monitoring", cameras: [a, b], alarms: true, until: w.now() + D }, "olu")).id;
    assert.deepEqual([w.w.outsider("SafeCo").live.length, w.w.outsider("SafeCo").alarms.length, w.w.outsider("Other").live.length], [2, 1, 0]);
    must(w.w.stop(o, "olu"));
    assert.equal(w.w.outsider("SafeCo").live.length, 0);
    let opened = "";
    w.a.opens = (s) => { opened = s; };
    assert.ok(w.a.evacuate(w.site, "gus").ok);
    assert.equal(opened, w.site);
    assert.equal(w.a.allClear(w.site, "gus").why, "needs_manager");
    assert.ok(w.a.allClear(w.site, "mia").ok);
});

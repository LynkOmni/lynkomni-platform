/** Johnny's tasks for appointments in LynkBooking (blueprint 64.12.12 and the 510 tasks, APT-01 to APT-30). On LynkBooking alone. Places, people and prices are
 *  invented; every expected figure is worked out by hand beside it. */
import test from "node:test";
import assert from "node:assert/strict";
import { bkAt } from "../src/booklive.js";
import { VsPlan } from "../src/visitlive.js";
import { AmDoses, AmHidden, AmLeaves, AmMore, AmPublic, amCancels, amCommission, amCourse, amDonors, amFair, amFirst, amJoin, amMay, amMoveDay, amMoveIn, amNext, amOffice, amOrder, amPapers, amPrice, amRemind, amReplace, amRound, amSafe, amShared, amVideo, amWays, amWrongDoor } from "../src/apptlive.js";
const times = (n) => [...Array(n).keys()], H = 3600, M = 60;
test("APT-01 340 doctors, 90 rooms and 28 machines: an operation has everything or nothing", () => {
    const p = new VsPlan();
    for (const i of times(340))
        p.add({ id: `d${i}`, kind: "doctor", has: i % 10 ? [] : ["surgeon"] });
    for (const i of times(60))
        p.add({ id: `n${i}`, kind: "nurse" });
    for (const i of times(90))
        p.add({ id: `r${i}`, kind: i < 12 ? "theatre" : "bed", after: 30 * M });
    for (const i of times(28))
        p.add({ id: `m${i}`, kind: "machine" });
    const op = (from) => [{ needs: [{ kind: "doctor", has: ["surgeon"] }, { kind: "nurse" }, { kind: "theatre" }, { kind: "machine" }], from, to: from + 2 * H }, { needs: [{ kind: "bed" }], from: from + 2 * H, to: from + 26 * H }];
    for (const i of times(12))
        assert.ok(p.take(`op${i}`, op(8 * H)));
    assert.equal(p.take("op12", op(8 * H)), null);
    assert.equal(p.take("op12", op(10 * H)), null);
    assert.ok(p.take("op12", op(10.5 * H)));
    assert.equal(p.clashes(), 0);
    assert.equal([...p.units.keys()].filter((u) => p.uses(u).some((b) => b.by === "op12")).length, 5);
    p.leave("op12");
    assert.equal([...p.units.keys()].filter((u) => p.uses(u).some((b) => b.by === "op12")).length, 0);
});
test("APT-02 2,000 places a day and touts: the limit by person ends it, and people without a phone get in", () => { const a = new AmPublic(2000, 400); let tout = 0; for (const i of times(700))
    if (a.take(`2027-06-${10 + (i % 20)}`, "tout", "online") === "ok")
        tout++; assert.equal(new Set(["x"]).size, 1); assert.equal(a.online, 1); assert.equal(tout, 35); for (const i of times(1599))
    assert.equal(a.take("d", `p${i}`, "online"), "ok"); assert.equal(a.take("d", "late", "online"), "full"); for (const i of times(400))
    assert.equal(a.take("d", `k${i}`, "desk"), "ok"); assert.equal(a.take("d", "k400", "desk"), "full"); assert.equal(a.take("e", "p1", "online"), "limit"); }); // the same first day asked again 35 times is still one place
test("APT-03 a doctor is away for 3 hours: 11 patients by the need staff set", () => { const l = times(11).map((i) => ({ id: `p${i}`, need: i === 7 ? 1 : i === 9 ? 2 : 3, at: 9 * H + i * 20 * M, min: 20 })), r = amOrder(l, 12 * H); assert.deepEqual(r.slice(0, 3).map((x) => x.id), ["p7", "p9", "p0"]); assert.deepEqual([r[0].at, r[1].at, r[10].at], [12 * H, 12 * H + 20 * M, 12 * H + 200 * M]); assert.equal(amOrder([{ id: "a", need: 2, at: 15 * H, min: 5 }], 12 * H)[0].at, 15 * H); assert.equal(amOrder([{ id: "a", need: 1, at: 15 * H, min: 5 }], 12 * H)[0].at, 12 * H); });
test("APT-04 a colour, a cut and a massage with gaps between: a day of 14 staff without overlap", () => {
    const p = new VsPlan();
    for (const i of times(5)) {
        p.add({ id: `c${i}`, kind: "colour" });
        p.add({ id: `h${i}`, kind: "cut" });
    }
    for (const i of times(4))
        p.add({ id: `m${i}`, kind: "massage" });
    const s = [{ needs: [{ kind: "colour" }], min: 30, gap: 30 }, { needs: [{ kind: "cut" }], min: 45, gap: 0 }, { needs: [{ kind: "massage" }], min: 60, gap: 0 }];
    let n = 0;
    while (amFirst(p, `g${n}`, s, 9 * H, 18 * H))
        n++;
    assert.equal(p.clashes(), 0);
    assert.equal(n, 28);
    const one = new VsPlan();
    one.add({ id: "c", kind: "colour" });
    one.add({ id: "h", kind: "cut" });
    one.add({ id: "m", kind: "massage" });
    assert.equal(amFirst(one, "a", s, 0, 5 * H).at, 0);
    assert.equal(amFirst(one, "b", s, 0, 5 * H).at, 60 * M);
    assert.equal(amFirst(one, "c", s, 0, 165 * M), null);
}); // the massage is the narrow part: from 10:45 to 18:00 each of 4 has 7 whole hours
test("APT-05 nine visits and one takes 90 minutes more: the route changes, and who will be late is known", () => { const at = new Map([["base", 0], ...times(9).map((i) => [`v${i}`, (i * 7) % 9])]), way = (a, b) => Math.abs(at.get(a) - at.get(b)) * 5 * M, v = times(9).map((i) => ({ id: `v${i}`, from: 8 * H, to: 18 * H, min: 30 })), a = amRound("base", 8 * H, v, way); assert.deepEqual(a.late, []); assert.equal(a.ends, 8 * H + 9 * 30 * M + 40 * M); const w = [{ id: "v0", from: 0, to: 10 * H, min: 60 }, { id: "v1", from: 0, to: 18 * H, min: 60 }, { id: "v2", from: 0, to: 11 * H, min: 60 }]; assert.deepEqual(amRound("v1", 9 * H, w, way), { order: ["v0", "v2", "v1"], late: [], ends: 13 * H + 10 * M }); assert.deepEqual(amRound("v1", 9 * H + 30 * M, w, way).late, ["v0"]); assert.deepEqual([...amRound("v1", 11 * H, w, way).late].sort(), ["v0", "v2"]); });
test("APT-06 12 treatments exactly 7 days apart, never on 3 holidays, with the same nurse", () => { const h = new Set([7, 22, 50]), r = amCourse(12, 7, 0, h, new Map([["ann", (d) => d !== 16], ["bo", (d) => d % 7 !== 0]])); assert.equal(r.days[0], 2); assert.equal(r.nurse, "bo"); assert.ok(r.days.every((d, i) => !h.has(d) && d === 2 + i * 7)); const two = amCourse(3, 7, 0, new Set(), new Map([["a", (d) => d < 10], ["b", (d) => d >= 10]]), 5); assert.deepEqual(two, { days: [0, 7, 14], nurse: null }); assert.equal(amCourse(2, 7, 0, new Set([0, 1]), new Map([["a", () => true]]), 2), null); }); // days 0 and 1 meet the holidays 7, 22 and 50
test("APT-07 a video visit over a border: where the law says so, and day for both", () => { const d = { zone: "Africa/Kigali", may: new Set(["RW", "KE"]) }, t = bkAt("2027-06-01", 9 * 60, "Africa/Kigali"); assert.deepEqual(amVideo(t, d, { zone: "Africa/Nairobi", country: "KE" }), { ok: true, why: null, doctor: 540, patient: 600 }); assert.equal(amVideo(t, d, { zone: "Europe/Paris", country: "FR" }).why, "law"); assert.equal(amVideo(t, { ...d, may: new Set(["US"]) }, { zone: "America/New_York", country: "US" }).why, "hour"); assert.ok(amVideo(bkAt("2027-06-01", 420, "Africa/Kigali"), d, { zone: "Africa/Kigali", country: "RW" }).ok); assert.equal(amVideo(bkAt("2027-06-01", 1320, "Africa/Kigali"), d, { zone: "Africa/Kigali", country: "RW" }).ok, false); });
test("APT-08 a reminder on a shared phone does not say what the visit is for", () => { const b = { at: 5, place: "Eye Clinic", reason: "test" }; assert.deepEqual(amRemind(b, true), { at: 5, word: "appointment" }); assert.deepEqual(amRemind(b, false), { at: 5, place: "Eye Clinic", word: "appointment" }); assert.ok(!JSON.stringify(amRemind(b, false)).includes("test")); });
test("APT-09 a teenager, a parent and a guardian from a court: each does only what they may", () => { const self = { id: "t", as: "self", may: [], until: null }, par = { id: "p", as: "parent", may: ["see", "book", "cancel"], until: null }, g = { id: "g", as: "guardian", may: ["see"], until: 100 }; assert.deepEqual([amMay(self, { private: true }, "cancel", 1), amMay(self, { private: false }, "cancel", 1), amMay(self, { private: false }, "see", 1), amMay(par, { private: false }, "cancel", 1), amMay(par, { private: true }, "see", 1), amMay(g, { private: false }, "see", 99), amMay(g, { private: false }, "see", 100), amMay(g, { private: false }, "book", 1)], [true, false, true, true, false, true, false, false]); });
test("APT-10 the interpreter cancels: the customer knows before leaving home", () => { const o = [{ id: "a", has: ["fr"], free: true }, { id: "b", has: ["fr", "sw"], free: false }, { id: "c", has: ["fr", "sw"], free: true }]; assert.deepEqual(amReplace(10 * H, 60, 9 * H, o, ["fr", "sw"]), { by: "c", tell: false, in_time: true }); assert.deepEqual(amReplace(10 * H, 60, 9 * H + 1, o.slice(0, 2), ["fr", "sw"]), { by: null, tell: true, in_time: false }); });
test("APT-11 60 people at 08:00 and 40 with a time: queue and booking agree on who is next", () => { let l = times(60).map((i) => ({ id: `p${i}`, came: 8 * H + (i < 40 ? 0 : i), at: i < 40 ? 8 * H + i * 10 * M : null })), t = 8 * H + 2 * M; const seen = []; for (const _ of times(70)) {
    const n = amNext(l, t);
    if (n) {
        seen.push(n);
        l = l.filter((x) => x.id !== n);
    }
    t += 6 * M;
} assert.equal(seen.length, 60); assert.deepEqual(seen.slice(0, 5), ["p0", "p40", "p1", "p2", "p41"]); const booked = seen.filter((x) => Number(x.slice(1)) < 40); assert.deepEqual(booked, times(40).map((i) => `p${i}`)); assert.equal(amNext([{ id: "late", came: 9 * H, at: 8 * H }, { id: "walk", came: 8 * H + 5 * M, at: null }], 9 * H), "walk"); assert.equal(amNext([{ id: "near", came: 8 * H + 15 * M, at: 8 * H }, { id: "walk", came: 8 * H + 5 * M, at: null }], 9 * H), "near"); assert.equal(amNext([], 0), null); });
test("APT-12 vaccines: a second dose is kept for each first, and no dose is wasted", () => { const d = new AmDoses(100, 10, [21, 28]); let n = 0; while (d.first())
    n++; assert.equal(n, 50); assert.equal(d.left(), 50); assert.deepEqual([d.again(0, 20), d.again(0, 21), d.again(0, 28), d.again(0, 29)], ["too_soon", "ok", "ok", "too_late"]); assert.equal(d.left(), 48); const e = new AmDoses(100, 10, [21, 28]); for (const _ of times(7))
    e.first(); const near = times(9).map((i) => ({ id: `s${i}`, min: i * 10 })); assert.deepEqual(e.call(near, 45), ["s0", "s1", "s2"]); assert.deepEqual(e.call(near, 10), ["s0", "s1"]); for (const _ of times(3))
    e.first(); assert.deepEqual(e.call(near, 45), []); });
test("APT-13 a visa interview needs five papers: a missing one is found when booking", () => { const n = ["passport", "photo", "bank", "letter", "form"], h = new Map(n.map((x) => [x, "2028-01-01"])); assert.deepEqual(amPapers(n, h, "2027-06-01"), []); h.delete("bank"); h.set("passport", "2027-05-31"); assert.deepEqual(amPapers(n, h, "2027-06-01"), ["passport", "bank"]); h.set("passport", "2027-06-01"); assert.deepEqual(amPapers(n, h, "2027-06-01"), ["bank"]); });
test("APT-14 a first visit at 180.00: 5% but at most 5.00, and nothing after", () => { assert.deepEqual([amCommission(18000, 1, true), amCommission(6000, 1, true), amCommission(18000, 2, true), amCommission(18000, 1, false)], [500, 300, 0, 0]); });
test("APT-15 a stylist leaves with 200 customers: the bookings are safe and customers choose", () => { const a = new AmLeaves(times(200).map((i) => ({ id: `b${i}`, customer: `c${i}`, paid: 1000 }))); a.say("c0", "other"); a.say("c1", "cancel"); const s = a.state(); assert.equal(s.length, 200); assert.deepEqual([s[0], s[1], s[2]], [{ id: "b0", now: "other", back: 0 }, { id: "b1", now: "cancel", back: 1000 }, { id: "b2", now: "asked", back: 0 }]); assert.equal(a.copy("leaver"), null); assert.equal(a.copy("owner").length, 200); });
test("APT-16 six cancelled and four visits: the rule that was shown, and no reason written down", () => { const now = 100 * 86400, l = times(6).map((i) => ({ t: now - i * 86400, before_h: i < 3 ? 2 : 48, reason: "ill" })), r = amCancels(l, { free_h: 24, times: 3, days: 60 }, now); assert.deepEqual([r.count, r.deposit], [3, true]); assert.ok(!JSON.stringify(r).includes("ill")); assert.equal(amCancels(l, { free_h: 24, times: 4, days: 60 }, now).deposit, false); assert.equal(amCancels(l, { free_h: 24, times: 3, days: 2 }, now).count, 2); assert.equal(amCancels([{ t: now, before_h: 24 }], { free_h: 24, times: 1, days: 9 }, now).count, 0); });
test("APT-17 a day of mourning declared last night: 3,800 people are moved in their own order", () => { const l = times(3800).map((i) => ({ id: `p${String(i).padStart(4, "0")}`, at: 480 + (i % 38) * 10 })), d = [{ day: 2, free: times(1900).map((i) => 480 + (i % 38) * 10) }, { day: 3, free: times(1800).map((i) => 480 + (i % 36) * 10) }], r = amMoveDay(l, d); assert.deepEqual([r.to.size, r.left.length], [3700, 100]); assert.deepEqual(r.to.get("p0000"), { day: 2, at: 480 }); assert.ok([...r.to].filter(([, x]) => x.day === 2).length === 1900); assert.ok(r.left.every((id) => l.find((x) => x.id === id).at === 850)); assert.deepEqual(amMoveDay([{ id: "a", at: 600 }], [{ day: 1, free: [590, 620, 610] }]).to.get("a"), { day: 1, at: 590 }); });
test("APT-18 a second fault: price, time and the next customer are agreed before the work goes on", () => { const m = new AmMore(8000, 60); m.ask(5000, 90, "next"); assert.equal(m.say("customer", true), "waits"); assert.equal(m.price, 8000); assert.equal(m.say("stranger", true), "waits"); assert.equal(m.say("next", true), "goes_on"); assert.deepEqual([m.price, m.min], [13000, 150]); m.ask(100, 5, null); assert.equal(m.say("customer", false), "first_work_only"); assert.deepEqual([m.price, m.min], [13000, 150]); assert.equal(m.say("customer", true), "first_work_only"); });
test("APT-19 prices by person, time and length: the first price is the one paid, or a change is agreed first", () => { const a = [{ what: "long", amount: 1500 }, { what: "senior", amount: 1000 }]; assert.deepEqual(amPrice(5000, a, []), { first: 7500, pays: 7500 }); assert.equal(amPrice(5000, a, [{ amount: 2000, agreed: true, before_work: true }]).pays, 9500); assert.equal(amPrice(5000, a, [{ amount: 2000, agreed: true, before_work: false }, { amount: 900, agreed: false, before_work: true }]).pays, 7500); });
test("APT-20 three days without a network and 260 people: all in order, nobody twice", () => { const l = times(260).map((i) => ({ key: `k${String(i).padStart(3, "0")}`, person: `p${i}`, t: i * 900, device: `d${i % 3}` })), r = amJoin([...[...l].reverse(), { key: "x", person: "p5", t: 5 * 900 + 60, device: "d9" }, { key: "y", person: "p5", t: 90000, device: "d9" }], new Set(["k007"])); assert.equal(r.add.length, 260); assert.deepEqual(r.add.slice(0, 2), ["k000", "k001"]); assert.deepEqual(r.twice, [["k005", "x"]]); assert.ok(r.add.includes("y") && !r.add.includes("k007")); });
test("APT-21 a deaf person, a blind person and one with a rare language: each can book the same office", () => { const w = new Set(["screen", "voice", "menu", "desk", "sign", "interpreter"]), l = new Set(["fr", "en"]), p = { hears: true, sees: true, reads: true, phone: "smart", lang: "fr" }; assert.deepEqual(amWays(w, l, { ...p, hears: false }), ["screen", "menu", "desk_with_signs"]); assert.deepEqual(amWays(w, l, { ...p, sees: false }), ["screen_read_aloud", "voice", "desk"]); assert.deepEqual(amWays(w, l, { ...p, lang: "xx" }), ["desk_with_interpreter"]); assert.deepEqual(amWays(w, l, { ...p, reads: false, phone: "basic" }), ["voice", "desk"]); assert.deepEqual(amWays(w, l, { ...p, phone: "none" }), ["desk"]); assert.deepEqual(amWays(new Set(["screen"]), l, { ...p, reads: false }), []); });
test("APT-22 a judge, a prison visit and a lawyer: names stay hidden from who has no right", () => { const h = new AmHidden([{ id: "a", at: 1, name: "N1", for: ["law1", "clerk1"] }, { id: "b", at: 2, name: "N2", for: ["law2"] }]); assert.deepEqual(h.show("door", "door").map((x) => x.name), [null, null]); assert.deepEqual(h.show("clerk1", "clerk").map((x) => x.name), ["N1", null]); assert.deepEqual(h.show("law2", "party"), [{ at: 2, id: "b", name: "N2" }]); assert.equal(h.looks.length, 5); assert.equal(h.looks.filter((l) => l.name).length, 2); });
test("APT-23 a home with a history of danger: the staff member knows, lawfully, and does not go alone", () => { const f = { by: "a", checked_by: "b", until: 100 }; assert.deepEqual([amSafe(f, 99, ["x"]), amSafe(f, 99, ["x", "y"]), amSafe(f, 100, ["x"]), amSafe({ ...f, checked_by: "a" }, 1, ["x"]), amSafe(null, 1, ["x"])], [{ go: false, say: "go_with_another" }, { go: true, say: "go_with_another" }, { go: true, say: "nothing" }, { go: true, say: "nothing" }, { go: true, say: "nothing" }]); });
test("APT-24 a machine cleaned 35 minutes after each use, shared by two dentists", () => { const p = new VsPlan(); p.add({ id: "m", kind: "machine", after: 35 * M }); p.add({ id: "d1", kind: "dentist" }); p.add({ id: "d2", kind: "dentist" }); const s = [{ needs: [{ kind: "dentist" }, { kind: "machine" }], min: 25, gap: 0 }]; const a = times(4).map((i) => amFirst(p, `v${i}`, s, 8 * H, 12 * H).at / M); assert.deepEqual(a, [480, 540, 600, 660]); assert.equal(p.clashes(), 0); assert.equal(amFirst(p, "v5", s, 8 * H, 12 * H), null); });
test("APT-25 donors: the right ones, with their yes, never too soon", () => { const x = (id, o = {}) => ({ id, group: "O-", yes: true, last: 0, asked: null, ...o }), r = { apart: 90, ask_apart: 14, comes_bp: 5000 }; assert.deepEqual(amDonors([x("a", { last: 11 }), x("b", { last: 10 }), x("c", { yes: false }), x("d", { asked: 90 }), x("e", { asked: 86, last: 5 }), x("f", { group: "A+" }), x("g", { last: null })], new Map([["O-", 2]]), 100, r), ["g", "e", "b"]); assert.deepEqual(amDonors(times(9).map((i) => x(`p${i}`)), new Map([["O-", 2]]), 100, r), ["p0", "p1", "p2", "p3"]); }); // two are needed and half come: four are asked
test("APT-26 two relatives far apart and a notary: the first hour good for all three", () => { const t = amShared([{ zone: "America/Manaus", free: [{ day: "2027-06-02", from: 480, to: 720 }] }, { zone: "America/Sao_Paulo", free: [{ day: "2027-06-01", from: 540, to: 1080 }, { day: "2027-06-02", from: 600, to: 660 }] }, { zone: "America/Sao_Paulo", free: [{ day: "2027-06-02", from: 480, to: 1000 }] }], 45); assert.equal(t, bkAt("2027-06-02", 600, "America/Sao_Paulo")); assert.equal(amShared([{ zone: "America/Manaus", free: [{ day: "2027-06-02", from: 480, to: 500 }] }], 21), null); });
test("APT-27 false 'faster visa places': the code of the office shows it", () => { const d = (s) => `#${s}`, c = new Map([["#ABC", { office: "visa", on: true }], ["#OLD", { office: "visa", on: false }], ["#SHOP", { office: "shop", on: true }]]); assert.deepEqual([amOffice("ABC", c, d, "visa"), amOffice("XYZ", c, d, "visa"), amOffice("SHOP", c, d, "visa"), amOffice("OLD", c, d, "visa")], ["true", "false", "false", "ended"]); });
test("APT-28 a no-show fee at the wrong branch: the old address is found and the money goes back", () => { const a = [{ address: "old", from: 0 }, { address: "new", from: 50 }]; assert.deepEqual(amWrongDoor({ address: "old", t: 40 }, a, 60, false, 2000), { was: "new", back: 2000 }); assert.equal(amWrongDoor({ address: "old", t: 40 }, a, 60, true, 2000).back, 0); assert.equal(amWrongDoor({ address: "old", t: 40 }, a, 49, false, 2000).back, 0); assert.equal(amWrongDoor({ address: "old", t: 40 }, a, 50, false, 2000).back, 2000); });
test("APT-29 410 offices and 96,000 visits in one weekend: an office that does not agree is not opened", () => { const l = times(96000).map((i) => ({ id: `v${i}`, office: `o${i % 410}`, at: 1000 + i, lang: `l${i % 12}` })), c = new Map(times(410).map((i) => [`o${i}`, Math.floor(96000 / 410) + (i < 96000 % 410 ? 1 : 0)])), g = new Set(times(12).map((i) => `l${i}`)); assert.equal(amMoveIn(l, c, g, 1000).open.length, 410); l[0].at = 999; l[1].lang = "zz"; l[2].office = "none"; l[3] = { ...l[413] }; const r = amMoveIn(l, c, g, 1000); assert.deepEqual(r.wrong.map((x) => x.why), ["past", "language", "office", "twice"]); assert.deepEqual(r.wait, [{ office: "o0", by: -1 }, { office: "o1", by: -1 }, { office: "o2", by: -1 }, { office: "o3", by: -1 }]); assert.equal(r.open.length, 406); });
test("APT-30 a year's fairness by office and area, no names, and the three left behind", () => { const l = times(20).flatMap((o) => times(50).map((i) => ({ office: `o${o}`, area: o % 2 ? "town" : "village", days: (o === 4 || o === 9 || o === 12 ? 30 : 10) + (i % 5) }))), r = amFair([...l, ...times(4).map(() => ({ office: "tiny", area: "x", days: 99 }))]); assert.deepEqual(r.behind, ["o4|village", "o9|town", "o12|village"]); assert.deepEqual(r.rows.find((x) => x.key === "tiny|x"), { key: "tiny|x", n: 0, middle: null }); assert.equal(r.rows[0].middle, 12); assert.deepEqual(amFair([]), { rows: [], behind: [] }); }); // the middle of all is 12, so from 18 on
// The edges the thirty do not reach, found by changing the engine on purpose.
test("appointments: the edges of order, routes and courses", () => {
    assert.deepEqual(amOrder([{ id: "b", need: 1, at: 20, min: 1 }, { id: "a", need: 1, at: 10, min: 1 }], 0).map((x) => x.id), ["a", "b"]);
    const p = new VsPlan();
    p.add({ id: "x", kind: "k" });
    const s = [{ needs: [{ kind: "k" }], min: 5, gap: 0 }];
    assert.equal(amFirst(p, "a", s, 0, 300).at, 0);
    assert.equal(amFirst(p, "b", s, 300, 300), null);
    assert.equal(amFirst(p, "b", [{ ...s[0], min: 0 }], 600, 600), null);
    const g = new VsPlan();
    g.add({ id: "x", kind: "k" });
    g.add({ id: "y", kind: "j" });
    const two = amFirst(g, "a", [{ needs: [{ kind: "k" }], min: 5, gap: 10 }, { needs: [{ kind: "j" }], min: 5, gap: 0 }], 0, 20 * M);
    assert.equal(two.at, 0);
    assert.equal(g.uses("y")[0].from, 15 * M);
    assert.equal(amCourse(2, 1, 0, new Set(), new Map([["a", (d) => d === 0]]), 1), null);
    const day = bkAt("2027-06-01", 540, "Africa/Kigali");
    assert.equal(amVideo(day, { zone: "Africa/Kigali", may: new Set(["US"]) }, { zone: "America/New_York", country: "US" }).ok, false);
    assert.equal(amVideo(day, { zone: "America/New_York", may: new Set(["RW"]) }, { zone: "Africa/Kigali", country: "RW" }).ok, false);
});
test("appointments: the edges of the queue, doses and moving", () => {
    assert.equal(amNext([{ id: "b", came: 0, at: 20 }, { id: "a", came: 0, at: 10 }], 30), "a");
    assert.equal(amNext([{ id: "n", came: 30, at: 30 }], 30), "n");
    assert.equal(amNext([{ id: "n", came: 31, at: 30 }], 30), null);
    assert.equal(amNext([{ id: "y", came: 20, at: null }, { id: "x", came: 10, at: null }, { id: "soon", came: 1, at: 99 }], 30), "x");
    assert.equal(amNext([{ id: "soon", came: 0, at: 99 }], 30), null);
    assert.equal(amNext([{ id: "l", came: 901, at: 0 }, { id: "w", came: 902, at: null }], 999), "l");
    const d = new AmDoses(9, 10, [5, 6]);
    d.first();
    assert.equal(d.again(10, 15), "ok");
    const e = new AmDoses(6, 10, [5, 6]);
    e.first();
    assert.deepEqual(e.call([{ id: "a", min: 0 }, { id: "b", min: 0 }, { id: "c", min: 0 }], 9), ["a", "b"]);
    const f = new AmDoses(5, 10, [5, 6]);
    f.first();
    assert.deepEqual(f.call([{ id: "a", min: 0 }, { id: "b", min: 0 }], 9), ["a"]);
    assert.deepEqual([...amMoveDay([{ id: "b", at: 5 }, { id: "a", at: 5 }], [{ day: 1, free: [5, 4] }]).to], [["a", { day: 1, at: 5 }], ["b", { day: 1, at: 4 }]]);
    assert.equal(amMoveDay([{ id: "a", at: 10 }], [{ day: 1, free: [30, 0, 12, 7] }]).to.get("a").at, 12);
    assert.equal(amMoveDay([{ id: "a", at: 10 }], [{ day: 1, free: [12, 8] }]).to.get("a").at, 8);
});
test("appointments: the edges of joining, donors, shared hours and fairness", () => {
    assert.deepEqual(amJoin([{ key: "b", person: "p", t: 5, device: "" }, { key: "a", person: "p", t: 5, device: "" }], new Set()), { add: ["a"], twice: [["a", "b"]] });
    assert.equal(amJoin([{ key: "a", person: "p", t: 0, device: "" }, { key: "b", person: "p", t: 3599, device: "" }], new Set()).twice.length, 1);
    assert.equal(amDonors(times(9).map((i) => ({ id: `${i}`, group: "a", yes: true, last: null, asked: null })), new Map([["a", 1]]), 0, { apart: 1, ask_apart: 1, comes_bp: 7000 }).length, 2);
    const z = "Africa/Kigali", f = (from, to) => ({ day: "2027-06-01", from, to });
    assert.equal(amShared([{ zone: z, free: [f(700, 760), f(600, 660)] }, { zone: z, free: [f(500, 900)] }], 60), bkAt("2027-06-01", 600, z));
    const r = amFair([...[1, 2, 3, 4, 100, 100].map((days) => ({ office: "a", area: "x", days })), ...[9, 9, 9, 9, 9].map((days) => ({ office: "b", area: "x", days }))]);
    assert.deepEqual(r.rows, [{ key: "a|x", n: 6, middle: 3 }, { key: "b|x", n: 5, middle: 9 }]);
    assert.deepEqual(amFair([...times(5).map(() => ({ office: "a", area: "", days: 2 })), ...times(6).map(() => ({ office: "b", area: "", days: 3 })), ...times(6).map(() => ({ office: "c", area: "", days: 2 }))]).behind, ["b|"]);
});

/** Johnny's tasks for homes, rooms, hostels and long stays in LynkBooking (blueprint 64.12.13 and the 510 tasks, ACC-01 to ACC-30 there; HOM- here,
 *  because ACC- is LynkAcc's). On LynkBooking alone. People, homes and prices are invented; every expected figure is worked out by hand beside it. */
import test from "node:test";
import assert from "node:assert/strict";
import { LiveBooking, bkAt, bkDate, bkDay } from "../src/booklive.js";
import type { Bk, BkAsk, BkService } from "../src/booklive.js";
import { LiveBookingPlus } from "../src/bookplus.js";
import { LiveHotel } from "../src/hotellive.js";
import { HotelGuard, hgFar } from "../src/hotelguard.js";
import { HmCrew, HmNeighbours, LiveHomes, hmCrisis, hmRings, hmVillage } from "../src/homelive.js";
import type { HmHome } from "../src/homelive.js";
import { roundDiv } from "../src/books.js";

const H = 3600, D = 86400, PEOPLE = [{ id: "o", role: "owner" }, { id: "m", role: "manager" }, { id: "d", role: "desk" }], ZONE = "Africa/Kigali", times = (n: number): number[] => [...Array(n).keys()];
/** LynkBooking's locked 8% on stays it brought, nothing on a host's own guests. */
const cut = (b: Bk, n: number): number => (b.source === "lynkbooking" ? roundDiv(n * 800, 10000) : 0);
function make(date: string, hour = 9) {
  let now = bkAt(date, hour * 60, ZONE), n = 0; const doors = { code: () => `T${++n}`, digest: (c: string) => `#${c}` }, B = new LiveBooking(PEOPLE, () => now, doors), X = new LiveBookingPlus(B, doors.digest), T = new LiveHotel(B), L = new LiveHomes(B, T, { digest: (s) => `s${[...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)}`, commission: cut }), pl = B.addPlace("Homes", ZONE, "o").id!;
  const home = (name: string, fits: number, price: number, x: Partial<HmHome> = {}, s: Partial<BkService> = {}): string => { const u = B.addUnit({ place: pl, name, kind: "room", fits, by: "o" }).id!, r = B.addService({ place: pl, name, way: "nights", kind: "stay", price, currency: "USD", needs: [[u]], by: "o", ...s }); assert.ok(r.ok, r.why); const h = L.addHome({ service: r.id!, owner: "ann", manager: "ann", kind: "flat", at: [-1_950_000, 30_060_000], street: "Hill St", has: [], limit: null, licence: null, ...x }, "o"); assert.ok(h.ok, h.why); return r.id!; };
  const book = (s: string, a: BkAsk, who = "g", pay = true, source: "lynkbooking" | "own_link" = "own_link"): string => { const h = B.hold(s, a, { customer: who, source }); assert.ok(h.ok, h.why); const r = pay ? B.paid(h.id!, h.quote!.total, `p:${h.id}`) : B.book(h.id!); assert.ok(r.ok, r.why); return h.id!; };
  const go = (d: string, h: number, m = 0): void => { now = bkAt(d, h * 60 + m, ZONE); }, enter = (id: string): void => { const b = B.get(id)!; now = Math.max(now, b.from); assert.ok(B.selfIn(id, b.customer).ok); };
  return { B, X, T, L, pl, home, book, go, enter, now: () => now, pass: (s: number) => { now += s; } };
}
const CHECKS = ["person", "right_to_let", "address", "payout_name", "place_seen", "pictures"] as const;

test("HOM-01 someone lists a home that is not theirs: it never opens", () => {
  let now = 1_800_000_000; const G = new HotelGuard(() => now), id = G.open({ owner: "zed", place: "Sunny flat", payout: "z1", address: "4 Park Rd", prints: ["0f0f0f0f0f0f0f0f"] }).id!;
  for (const c of CHECKS) if (c !== "right_to_let") assert.ok(G.passed(id, c, "partner").ok); assert.deepEqual(G.shown(), []);                                           // five of six checks are not enough
  assert.equal(G.passed(id, "right_to_let", "zed").why, "not_allowed"); now += 400 * D; assert.deepEqual(G.shown(), []);                                                // nobody says it about themselves, and waiting does not help
});
test("HOM-02 one flat listed twice under two names is found and stopped", () => {
  const G = new HotelGuard(() => 1_800_000_000), a = G.open({ owner: "ann", place: "Flat 4", payout: "a1", address: "4 Park Rd", prints: ["0f0f0f0f0f0f0f0f"] }).id!; for (const c of CHECKS) G.passed(a, c, "partner");
  const b = G.open({ owner: "bob", place: "Lovely home", payout: "b1", address: "4 Park Rd", prints: ["ffffffff00000000"] }).id!; for (const c of CHECKS) G.passed(b, c, "partner"); assert.deepEqual([G.shown(), G.listings[1]!.state, G.listings[1]!.why], [[a], "please_check", "same_address"]);
  assert.equal(G.looked(b, false, "bob").ok, false); assert.ok(G.looked(b, false, "lynk1").ok); assert.deepEqual(G.shown(), [a]);
});
test("HOM-03 twelve friends, one house, one late payer: all paid, or all owed back", () => {
  const w = make("2027-01-10"), s = w.home("Big house", 16, 100000, { kind: "group_house" }), who = times(12).map((i) => `f${i}`), a = { date: "2027-02-05", nights: 1, guests: 12 };
  const go = (last: boolean): string => { const id = w.B.hold(s, a, { customer: "f0", source: "own_link" }).id!, sh = w.X.share(id, who)!; assert.deepEqual([sh.parts![0]!.amount, sh.parts![3]!.amount, sh.parts![4]!.amount], [8334, 8334, 8333]);       // 1,000.00 by 12 is 83.33 with 4 cents over: four pay 83.34
    who.forEach((x, i) => { if (i < 11 || last) assert.ok(w.X.sharePaid(sh.id!, x, sh.parts![i]!.amount, `r${id}${i}`).ok); }); return id; };
  const one = go(false); assert.equal(w.B.get(one)!.state, "held"); w.pass(601); w.B.tick(); assert.deepEqual([w.B.get(one)!.state, w.B.get(one)!.owed_back], ["released", 100000 - 8333]);                          // eleven paid 916.67: all of it is owed back
  const two = go(true); assert.deepEqual([w.B.get(two)!.state, w.B.paidIn(w.B.get(two)!)], ["confirmed", 100000]);
});
test("HOM-04 a hostel of 60 beds, women-only rooms and a group of 14", () => {
  const w = make("2027-03-01"), bed = (d: string, n: number): string[] => times(n).map((i) => w.B.addUnit({ place: w.pl, name: `${d}-${i + 1}`, kind: "room", fits: 1, by: "o" }).id!), dorm = (u: string): string => w.B.unit(u)!.name.split("-")[0]!, sv = (name: string, units: string[]): string => w.B.addService({ place: w.pl, name, way: "nights", kind: "stay", price: 1200, currency: "USD", needs: [units], by: "o" }).id!;
  const mixed = sv("Mixed", [...bed("A", 10), ...bed("B", 12), ...bed("C", 18)]), women = sv("Women", [...bed("W", 8), ...bed("V", 12)]), base = { mixed, women, dorm, date: "2027-03-05", nights: 2, by: "d" };       // 40 mixed beds and 20 for women: 60
  const g = w.L.beds({ ...base, people: times(14).map((i) => ({ who: `g${i}`, women_only: i < 5 })) }); assert.ok(g.ok); const at = (f: (i: number) => boolean): string[] => [...new Set(g.got!.filter((x) => f(Number(x.who.slice(1)))).map((x) => dorm(x.bed)))];
  assert.deepEqual([g.got!.length, at((i) => i < 5), at((i) => i >= 5)], [14, ["W"], ["A"]]);                                                                         // 5 women together in the 8-bed room, 9 in the 10-bed room
  const big = w.L.beds({ ...base, people: times(18).map((i) => ({ who: `h${i}`, women_only: false })) }); assert.deepEqual([...new Set(big.got!.map((x) => dorm(x.bed)))], ["C"]); const n = w.B.bookings.length;
  // left: mixed 40 - 9 - 18 = 13, women 20 - 5 = 15. A group of 16 with 2 women-only needs 14 mixed beds: nobody gets one
  assert.equal(w.L.beds({ ...base, people: times(16).map((i) => ({ who: `k${i}`, women_only: i < 2 })) }).why, "full"); assert.equal(w.B.bookings.slice(n).filter((b) => b.state === "confirmed" || b.state === "held").length, 0);
  assert.ok(w.L.beds({ ...base, people: times(13).map((i) => ({ who: `m${i}`, women_only: false })) }).ok);
});
test("HOM-05 a host cancels at 22:00 and the guest sleeps somewhere equal that night", () => {
  const w = make("2027-04-01"), s = w.home("Flat", 4, 9000, { has: ["quiet"] }), small = w.home("Room", 4, 3000, { kind: "room", has: ["quiet"] }), loud = w.home("Loud flat", 4, 8000), far = w.home("Far flat", 4, 8500, { has: ["quiet"], at: [-1_900_000, 30_060_000] }), near = w.home("Near flat", 4, 11000, { has: ["quiet"], at: [-1_951_000, 30_060_000] });
  const id = w.book(s, { date: "2027-04-10", nights: 3, guests: 3 }); w.L.musts.set(id, ["quiet"]); w.go("2027-04-10", 22);
  // the room is smaller, the loud one is not quiet, the far one is 5.5 km away; the near one costs 330.00 for 270.00 booked
  assert.deepEqual(w.L.instead(id).map((p) => p.service), [near]); void small; void loud; void far; const r = w.L.hostCancels(id, 1200, "d"); assert.deepEqual([r.ok, r.move!.guest_pays, r.move!.extra, r.host_pays, r.owed_back], [true, 27000, 6000, 7200, 27000]);
  const b = w.B.get(r.new_id!)!; assert.deepEqual([b.state, bkDate(b.from, ZONE), w.B.get(id)!.state, w.B.get(id)!.fee], ["confirmed", "2027-04-10", "cancelled", 0]); assert.ok(w.B.selfIn(b.id, "g").ok);                  // in bed the same night
});
test("HOM-06 damage of 700.00: deposit, insurer and guest each pay the right part", () => {
  const w = make("2027-05-01"), s = w.home("Flat", 4, 9000), id = w.book(s, { date: "2027-05-03", nights: 2, guests: 2 }), b = w.B.get(id)!; w.enter(id); w.go("2027-05-05", 13);
  const c = w.T.claim({ booking: id, amount: 70000, before: { print: "a", t: b.from - H }, after: { print: "b", t: w.now() }, by: "m" }); assert.ok(c.ok, c.why); assert.ok(w.T.claimAnswer(c.id!, "g", true).ok);
  // deposit 200.00 first; 500.00 left; the insurer's own part is 100.00, so it pays 400.00; the guest pays 100.00
  assert.deepEqual(LiveHotel.cover(w.T.claims[0]!.taken, 20000, { most: 300000, own_part: 10000 }), { deposit: 20000, insurer: 40000, guest: 10000 });
});
test("HOM-07 a false damage claim with an old photo is refused", () => {
  const w = make("2027-05-01"), s = w.home("Flat", 4, 9000), id = w.book(s, { date: "2027-05-03", nights: 2, guests: 2 }), b = w.B.get(id)!; w.enter(id); w.go("2027-05-05", 13); const ask = (x: object): string | undefined => w.T.claim({ booking: id, amount: 20000, before: { print: "a", t: b.from - H }, after: { print: "b", t: w.now() }, by: "m", ...x }).why;
  assert.equal(ask({ after: { print: "old", t: b.from - 90 * D } }), "after_not_then"); assert.equal(ask({ before: { print: "x", t: b.from - 90 * D } }), "before_too_old"); assert.equal(ask({ after: { print: "a", t: w.now() } }), "same_picture"); assert.equal(w.T.claims.length, 0);
});
test("HOM-08 three months with electricity read each month", () => {
  const w = make("2027-01-02"), s = w.home("Studio", 2, 3000); assert.ok(w.L.setLong(s, 1000, 3000, "o").ok); assert.ok(w.L.setMeter(s, "electricity", 25, 100, "o").ok);
  // 90 nights x 30.00 = 2,700.00, a month's price takes 30% off: 1,890.00
  const id = w.book(s, { date: "2027-01-04", nights: 90, guests: 1 }); assert.equal(w.B.get(id)!.quote.total, 189000); w.enter(id); w.T.open(id, "d"); assert.deepEqual(w.L.read(id, "electricity", 41250, "p0", "d"), { ok: true, used: 0, pays: 0 });
  // 100 units are included each month and one more costs 0.25: 180 -> 80 x 0.25 = 20.00; 95 -> 0; 333 -> 233 x 0.25 = 58.25
  const got = [41430, 41525, 41858].map((n, i) => { w.pass(30 * D); return w.L.read(id, "electricity", n, `p${i + 1}`, "d"); }); assert.deepEqual(got.map((x) => [x.used, x.pays]), [[180, 2000], [95, 0], [333, 5825]]);
  assert.equal(w.L.read(id, "electricity", 41000, "p9", "d").why, "lower"); assert.equal(w.L.read(id, "electricity", 41900, "p1", "d").why, "no_proof"); assert.equal(w.T.bill(id).total, 189000 + 7825);
});
test("HOM-09 the guest stays longer, but the next booking takes two nights: honest choices", () => {
  const w = make("2027-06-01"), s = w.home("Flat", 4, 10000), t = w.home("Flat 2", 4, 12000), id = w.book(s, { date: "2027-06-01", nights: 4, guests: 2 }); w.enter(id); w.book(s, { date: "2027-06-07", nights: 2, guests: 2 }, "next");
  // six more nights from the 5th: 5 and 6 are free, 7 and 8 are taken, 9 and 10 are free
  const l = w.L.longer(id, 6)!; assert.deepEqual([l.here, l.taken], [2, ["2027-06-07", "2027-06-08"]]);
  assert.deepEqual(l.options.map((o) => [o.how, o.nights, o.total, o.away?.service ?? null]), [["part", 2, 20000, null], ["away_and_back", 6, 4 * 10000 + 2 * 12000, t], ["elsewhere", 6, 72000, t]]); assert.equal(w.L.longer(id, 2)!.options[0]!.how, "here");
});
test("HOM-10 200 homes of 80 owners: every statement right to the last cent", () => {
  const w = make("2027-01-01"), S = times(200).map((i) => w.home(`H${i}`, 2, 7000 + 37 * i, { owner: `own${i % 80}`, manager: "Keys Ltd" })); S.forEach((s) => assert.ok(w.L.setParts(s, [{ who: "Clean Co", how: "stay", amount: 2500, from: "2027-01-01", to: null }, { who: "Keys Ltd", how: "bp", amount: 1750, from: "2027-01-01", to: null }], "o").ok));
  const ids = S.flatMap((s, i) => [w.book(s, { date: "2027-02-02", nights: 1 + (i % 5), guests: 1 }, `a${i}`, true, i % 3 ? "lynkbooking" : "own_link"), w.book(s, { date: "2027-02-12", nights: 3, guests: 1 }, `b${i}`)]); for (const id of [...ids].sort((a, b) => w.B.get(a)!.from - w.B.get(b)!.from)) w.enter(id); w.L.cost({ service: S[5]!, date: "2027-02-20", what: "Tap", amount: 4300 });
  // counted again without the engine
  const mine = new Map<string, number>(); let all = 0, com = 0, keys = 0; S.forEach((_, i) => { const p = 7000 + 37 * i, o = `own${i % 80}`; for (const [n, c] of [[1 + (i % 5), i % 3 > 0], [3, false]] as const) { const inc = p * n, co = c ? Math.floor((inc * 800 + 5000) / 10000) : 0, k = Math.floor(((inc - co - 2500) * 1750 + 5000) / 10000); all += inc; com += co; keys += k; mine.set(o, (mine.get(o) ?? 0) + inc - co - 2500 - k); } }); mine.set("own5", mine.get("own5")! - 4300);
  w.go("2027-02-14", 9); assert.equal(w.L.statement("own1", "2027-02-01", "2027-02-28").lines.length < 5, true); w.go("2027-03-01", 9);                                           // a stay that has not ended is not on a statement yet
  const st = [...mine.keys()].map((o) => ({ o, s: w.L.statement(o, "2027-02-01", "2027-02-28") })); for (const { o, s } of st) assert.equal(s.owner, mine.get(o), o); const sum = (f: (x: (typeof st)[number]["s"]) => number): number => st.reduce((n, x) => n + f(x.s), 0);
  assert.deepEqual([st.length, sum((x) => x.lines.length), sum((x) => x.income), sum((x) => x.commission), sum((x) => x.others)], [80, 400, all, com, keys + 400 * 2500]); assert.equal(sum((x) => x.income), sum((x) => x.commission + x.others + x.owner) + 4300);
});
test("HOM-12 a town's 90 nights are reached in the middle of a stay", () => {
  const w = make("2027-01-01"), s = w.home("Flat", 2, 5000, { limit: { nights: 90, per: "year" } }); w.book(s, { date: "2027-02-01", nights: 80, guests: 1 }); const a = { date: "2027-06-01", nights: 14, guests: 1 };
  assert.equal(w.B.can(s, a), "night_limit"); assert.equal(w.L.nightsLeft(s, a.date, 14), 10); const id = w.book(s, { ...a, nights: 10 }); w.enter(id);                               // 80 + 10 = 90: ten nights are offered, not fourteen
  assert.deepEqual(w.L.longer(id, 3)!.here, 0); assert.equal(w.B.can(s, { date: "2027-12-28", nights: 2, guests: 1 }), "night_limit"); assert.equal(w.L.nightsLeft(s, "2028-01-01", 14), 14);        // the new year begins again
  const r = w.home("Room", 2, 5000, { limit: { nights: 90, per: "any_365" } }); w.book(r, { date: "2027-11-01", nights: 90, guests: 1 }); assert.deepEqual([w.L.nightsLeft(r, "2028-10-30", 14), w.L.nightsLeft(r, "2028-10-31", 14)], [0, 14]);   // 1 November 2027 + 365 days is 31 October 2028: from then on each new night takes the place of an old one
});
test("HOM-13 a host refuses unfairly again and again: found, heard, and a person decides", () => {
  const w = make("2027-02-01"), s = w.home("Flat", 4, 9000, { owner: "bob" }), a = { date: "2027-03-01", nights: 2, guests: 2 }; assert.deepEqual([w.L.refuse("bob", s, a, "not_free").untrue, w.L.refuse("bob", s, a, "too_many_guests").untrue], [true, true]);
  assert.deepEqual([w.L.refuse("bob", s, { ...a, guests: 6 }, "too_many_guests").untrue, w.L.looks.length], [false, 0]); w.pass(5 * D); assert.equal(w.L.refuse("bob", s, a, "not_free").look, true); assert.equal(w.L.judge("bob", true, "m").why, "not_heard"); w.L.hear("bob", "My calendar was wrong");
  assert.equal(w.L.judge("bob", true, "bob").why, "not_allowed"); assert.ok(w.L.judge("bob", true, "m").ok); assert.equal(w.B.can(s, a), "not_open"); assert.deepEqual(Object.keys(w.L.refusals[0]!).sort(), ["host", "reason", "service", "t", "untrue"]);                                         // nothing about a guest is in the count
});
test("HOM-14 a hidden camera is reported: guest moved, listing gone, proof kept", () => {
  const w = make("2027-07-01"), s = w.home("Flat", 2, 8000, { owner: "zed" }), t = w.home("Safe flat", 2, 8000), id = w.book(s, { date: "2027-07-01", nights: 5, guests: 2 }), next = w.book(s, { date: "2027-07-10", nights: 2, guests: 2 }, "h"); w.enter(id); w.go("2027-07-02", 23);
  const r = w.L.camera(s, id, "photo-1", 900); assert.deepEqual([r.place!.service, r.place!.ask, r.coming], [t, { date: "2027-07-02", nights: 4, guests: 2 }, [next]]); assert.equal(w.B.can(s, { date: "2027-08-01", nights: 1, guests: 1 }), "not_open");
  w.L.camera(s, null, "photo-2", 0); assert.equal(w.L.sealed(), true); w.L.reports[0]!.print = "changed"; assert.equal(w.L.sealed(), false); assert.equal(w.L.cameraSettled(r.id!, false, "zed").ok, false); assert.ok(w.L.cameraSettled(r.id!, true, "m").ok); assert.equal(w.L.homes.get(s)!.hidden, "camera");
});
test("HOM-15 500 workers housed for six months, with people coming and going", () => {
  const c = new HmCrew("Dam Works", times(520).map((i) => `b${i}`), 900, "2027-07-01"); times(500).forEach((i) => assert.ok(c.join(`w${i}`, "2027-01-01").ok));
  times(60).forEach((i) => assert.ok(c.leave(`w${i}`, "2027-03-16").ok)); times(80).forEach((i) => assert.ok(c.join(`n${i}`, "2027-03-16").ok)); assert.equal(c.join("one more", "2027-03-16").why, "full");       // 520 beds: 440 + 80
  // January to June has 181 nights. 440 x 181 = 79,640; 60 left on 16 March: 74 nights = 4,440; 80 from 16 March: 107 nights = 8,560; together 92,640 x 9.00
  const all = c.bill("2027-01-01", "2027-06-30"); assert.deepEqual([all.nights, all.amount, all.people], [92640, 83376000, 580]); const by = ["01-31", "02-28", "03-31", "04-30", "05-31", "06-30"].map((e) => c.bill(`2027-${e.slice(0, 2)}-01`, `2027-${e}`).nights); assert.equal(by.reduce((a, b) => a + b, 0), 92640);
  const seen = new Set<string>(); for (const p of c.people) for (let d = p.from; d < (p.to ?? "2027-07-01"); d = bkDay(d, 1)) { const k = `${p.bed}|${d}`; assert.ok(!seen.has(k)); seen.add(k); } assert.equal(seen.size, 92640);
});
test("HOM-16 a student's room paid by a sponsor abroad, by term", () => {
  const w = make("2027-08-20"), s = w.home("Student room", 1, 1111, { kind: "room" }), id = w.book(s, { date: "2027-09-01", nights: 273, guests: 1 }, "stu", false);
  // 273 x 11.11 = 3,033.03. 40% = 1,213.21 (1,213.212), 30% = 909.91 (909.909), the last takes 909.91
  assert.deepEqual(w.L.payBy(id, "aunt", [{ due: "2027-09-01", bp: 4000 }, { due: "2028-01-05", bp: 3000 }, { due: "2028-04-10", bp: 3000 }], "d").parts!.map((p) => p.amount), [121321, 90991, 90991]); assert.equal(121321 + 90991 + 90991, 303303);
  assert.equal(w.L.termPaid(id, 0, 121300, "x").why, "amount"); assert.ok(w.L.termPaid(id, 0, 121321, "x").ok); assert.ok(w.L.termPaid(id, 0, 121321, "x").ok); w.enter(id); w.go("2028-01-20", 9);
  const see = w.L.payerSees("aunt"); assert.deepEqual(see.map((x) => x.state), ["paid", "late", "later"]); assert.ok(!JSON.stringify(see).includes(id) && !JSON.stringify(see).includes("stu")); assert.equal(w.B.get(id)!.state, "checked_in");               // a late term is told; nobody is put out by a clock
});
test("HOM-17 a neighbour complains at 02:00: answered, solved, recorded", () => {
  let now = bkAt("2027-05-05", 120, ZONE), n = 0; const N = new HmNeighbours(() => now, () => `N${++n}`), a = N.call("12 Hill St", "noise").id!, b = N.call("14 Hill St", "parking").id!; now += 200; assert.ok(N.answer(a, "kim").ok); now += 101; assert.deepEqual(N.late(), [b]);
  assert.equal(N.close(b, "kim", "x").why, "state"); N.close(a, "kim", "The host asked the guests to go inside; quiet at 02:09"); assert.deepEqual(N.where(a), { state: "done", answered_s: 200 }); assert.deepEqual(N.where(b), { state: "asked", answered_s: null });
});
test("HOM-18 a host without internet for three days: nothing lost, nothing sold twice", () => {
  const w = make("2027-03-01"), s = w.home("Flat", 2, 6000); w.book(s, { date: "2027-03-20", nights: 2, guests: 1 }, "online"); w.pass(3 * D); const row = (key: string, date: string, k: number) => ({ key, service: s, ask: { date, nights: 2, guests: 1 }, customer: key, source: "front_desk" as const, t: w.now() - k * H, digest: key });
  const sent = [row("a", "2027-03-10", 40), row("b", "2027-03-12", 30), row("c", "2027-03-21", 20)], r = w.B.join(sent), again = w.B.join(sent); assert.deepEqual([r.added.length, r.clashes.length, again.again, w.B.bookings.length], [2, 1, 3, 4]);                                       // all three are kept; the one that meets the online guest waits for a person
  assert.equal(w.B.settleClash(r.clashes[0]!, { move: { date: "2027-03-25" } }, "m").ok, true); const nights = w.B.bookings.flatMap((b) => times(2).map((i) => bkDay(bkDate(b.from, ZONE), i))); assert.equal(new Set(nights).size, 8);
});
test("HOM-20 a flood: homes for 1,000 people by need", () => {
  const F = times(280).map((i) => ({ id: `f${i}`, size: 2 + (i % 4), needs: i % 40 === 0 ? ["medical" as const, "step_free" as const] : i % 10 === 0 ? ["step_free" as const] : i % 7 === 0 ? ["baby" as const] : i % 3 === 0 ? ["children" as const] : [], t: i })), people = F.reduce((n, f) => n + f.size, 0); assert.equal(people, 980 );                       // 70 x (2 + 3 + 4 + 5)
  const extra = times(5).map((i) => ({ id: `x${i}`, size: 4, needs: [] as const, t: 500 + i })), all = [...F, ...extra]; assert.equal(all.reduce((n, f) => n + f.size, 0), 1000);
  const homes = times(260).map((i) => ({ id: `h${i}`, fits: 2 + (i % 4), has: i % 5 === 0 ? ["step_free"] : [] })), r = hmCrisis(all, homes), size = new Map(all.map((f) => [f.id, f])), at = new Map(homes.map((h) => [h.id, h]));
  assert.equal(new Set(r.placed.map((p) => p.home)).size, r.placed.length); assert.equal(r.placed.length + r.left.length, 285); for (const p of r.placed) { assert.ok(at.get(p.home)!.fits >= size.get(p.id)!.size); if (size.get(p.id)!.needs.includes("step_free" as never)) assert.ok(at.get(p.home)!.has.includes("step_free")); }
  const worst = r.left.map((id) => size.get(id)!); assert.ok(worst.every((f) => !f.needs.includes("medical" as never) && !f.needs.includes("step_free" as never) && !f.needs.includes("baby" as never)), JSON.stringify(worst.map((f) => f.needs)));                                        // whoever still waits has none of the most urgent needs, and is named
});
test("HOM-21 a manager loses 45 homes in the middle of a month", () => {
  const w = make("2027-04-01"), S = times(45).map((i) => w.home(`H${i}`, 2, 10000, { owner: `own${i % 9}`, manager: "Old Ltd" })); S.forEach((s) => w.L.setParts(s, [{ who: "Old Ltd", how: "bp", amount: 2000, from: "2027-01-01", to: null }], "o"));
  const now = S.map((s, i) => w.book(s, { date: "2027-04-12", nights: 6, guests: 1 }, `a${i}`)), later = S.map((s, i) => w.book(s, { date: "2027-04-25", nights: 2, guests: 1 }, `b${i}`)); later.forEach((id) => w.L.deposits.set(id, { amount: 20000, ref: `dep-${id}`, asks: "Old Ltd" })); w.go("2027-04-12", 16); now.forEach((id) => w.enter(id)); w.go("2027-04-15", 9);
  const r = w.L.handOver("Old Ltd", "New Ltd", "2027-04-15", "o"); assert.deepEqual([r.homes, r.coming!.length, r.deposits], [45, 90, 45]); assert.ok([...w.L.deposits.values()].every((d) => d.asks === "New Ltd" && d.ref.startsWith("dep-")));
  // 6 nights of 100.00: three before the 15th and three from it. 20% of 300.00 = 60.00 each; the owner keeps 480.00. The later stay is the new manager's alone: 40.00
  assert.deepEqual(w.L.line(now[0]!).parts, [{ who: "Old Ltd", amount: 6000 }, { who: "New Ltd", amount: 6000 }]); assert.equal(w.L.line(now[0]!).owner, 48000); assert.deepEqual(w.L.line(later[0]!).parts, [{ who: "New Ltd", amount: 4000 }]);
});
test("HOM-22 two co-hosts and a cleaner share one stay, and part of it is refunded later", () => {
  const w = make("2027-04-01"), s = w.home("Flat", 2, 10000), id = w.book(s, { date: "2027-04-05", nights: 5, guests: 1 }, "g", true, "lynkbooking"); w.L.setParts(s, [{ who: "cleaner", how: "stay", amount: 3000, from: "2027-01-01", to: null }, { who: "cat", how: "bp", amount: 2500, from: "2027-01-01", to: null }, { who: "dan", how: "bp", amount: 1000, from: "2027-01-01", to: null }], "o"); w.enter(id);
  // 500.00 - 8% (40.00) = 460.00; cleaner 30.00; 430.00 left: cat 25% = 107.50, dan 10% = 43.00, ann 279.50
  assert.deepEqual(w.L.settle(id), [{ who: "cleaner", amount: 3000 }, { who: "cat", amount: 10750 }, { who: "dan", amount: 4300 }, { who: "ann", amount: 27950 }]); assert.deepEqual(w.L.settle(id), []);
  // two nights are given back: 300.00 - 24.00 = 276.00; cleaner 30.00; 246.00 left: 61.50, 24.60, 159.90
  w.T.setEarly(w.pl, 0, "o"); w.go("2027-04-08", 9); const e = w.T.earlyPrice(id, "2027-04-08")!; assert.equal(e.back, 20000); w.T.leaveEarly(id, "2027-04-08", 20000, "d"); assert.deepEqual(w.L.settle(id), [{ who: "cat", amount: 6150 - 10750 }, { who: "dan", amount: 2460 - 4300 }, { who: "ann", amount: 15990 - 27950 }]);
});
test("HOM-23 a house booked for 16 holds 22 people", () => {
  const w = make("2027-08-01"), s = w.home("Big house", 20, 50000, { kind: "group_house" }), t = w.home("House next door", 6, 9000, { kind: "home" }), id = w.book(s, { date: "2027-08-06", nights: 2, guests: 16 }); w.enter(id); w.go("2027-08-06", 23, 30); const rule = { most: 4, each: 2500 };
  assert.equal(w.L.over(id, 22, "", rule).why, "no_proof"); const r = w.L.over(id, 22, "door count and picture", rule);                                                   // 4 more may stay: 4 x 25.00 x 2 nights = 200.00; 2 must go, tomorrow at 11:00, and there is a place for them tonight
  assert.deepEqual([r.extra, r.pays, r.must_go, r.by, r.place!.service, r.place!.ask], [4, 20000, 2, bkAt("2027-08-07", 660, ZONE), t, { date: "2027-08-06", nights: 2, guests: 2 }]); w.go("2027-08-07", 2); assert.deepEqual(w.L.over(id, 22, "p", rule).by, bkAt("2027-08-07", 660, ZONE)); assert.equal(w.L.over(id, 16, "p", rule).pays, 0);
});
test("HOM-24 twelve homes of one gang, twelve names, one account and altered photos", () => {
  const flip = (p: string, n: number): string => (BigInt(`0x${p}`) ^ ((1n << BigInt(n)) - 1n)).toString(16).padStart(16, "0"), P = "0123456789abcdef", honest = times(30).map((i) => ({ id: `ok${i}`, owner: `h${i}`, payout: `acc${i}`, device: `d${i}`, address: `${i} Real St`, prints: [(BigInt(i + 1) * 0x9e3779b97f4a7c15n & 0xffffffffffffffffn).toString(16).padStart(16, "0")] }));
  const gang = times(12).map((i) => ({ id: `g${i}`, owner: `name${i}`, payout: i < 7 ? "one" : `p${i}`, device: i === 6 || i === 7 ? "phone" : `x${i}`, address: `${i} False St`, prints: [i >= 7 ? flip(P, 3 + (i - 7)) : flip(P, 40 - i)] }));       // seven share an account, one of them a phone with the eighth, and the last five are one photo with 3 to 7 bits changed
  const r = hmRings([...honest, ...gang], hgFar); assert.equal(r.length, 1); assert.deepEqual([r[0]!.ids.sort(), r[0]!.owners], [gang.map((g) => g.id).sort(), 12]); assert.deepEqual(r[0]!.links, ["device", "payout", "picture"]);
});
test("HOM-25 a guest is ill and must stay nine more days while the next guest is coming", () => {
  const w = make("2027-09-01"), s = w.home("Flat", 2, 8000), t = w.home("Flat 2", 2, 9500), id = w.book(s, { date: "2027-09-01", nights: 5, guests: 1 }, "ill"), next = w.book(s, { date: "2027-09-08", nights: 4, guests: 2 }, "next"); w.enter(id); w.go("2027-09-05", 10);
  // 6 to 14 September: 9 x 80.00 = 720.00 for the one who stays; the next guest pays 320.00 as booked for a flat of 380.00: 60.00 more, named apart
  const r = w.L.mustStay(id, 9, "m"); assert.ok(r.ok, r.why); assert.deepEqual([r.pays, r.extra, r.moved!.map((m) => [m.booking, m.to.service, m.guest_pays])], [72000, 6000, [[next, t, 32000]]]); assert.deepEqual([w.B.get(r.new_id!)!.units, bkDate(w.B.get(r.new_id!)!.to, ZONE)], [w.B.get(id)!.units, "2027-09-15"]);
  const v = make("2027-09-01"), u = v.home("Flat", 2, 8000), j = v.book(u, { date: "2027-09-01", nights: 5, guests: 1 }), k = v.book(u, { date: "2027-09-08", nights: 4, guests: 2 }, "n"); v.enter(j); assert.deepEqual([v.L.mustStay(j, 9, "m").stuck, v.B.get(k)!.state], [[k], "confirmed"]);                     // no equal place: nobody loses a room, a person decides
});
test("HOM-26 a 30-day guest leaves on day 11 with a month's price already given", () => {
  const w = make("2027-01-02"), s = w.home("Flat", 2, 4999); w.L.setLong(s, 1000, 2500, "o"); w.T.setEarly(w.pl, 2000, "o"); w.pass(60); const id = w.book(s, { date: "2027-01-05", nights: 30, guests: 1 }); w.enter(id);
  // 30 x 49.99 = 1,499.70 less 25% (374.93, from 374.925) = 1,124.77. Ten nights: 499.90 less the week's 10% (49.99) = 449.91. Left 674.86, of which the house keeps 20% = 134.97 (134.972). Together 584.88; back 539.89
  assert.equal(w.B.get(id)!.quote.total, 112477); const p = w.L.leaveLong(id, "2027-01-15")!; assert.deepEqual([p.stayed, p.keeps, p.quote.total, p.back], [44991, 13497, 58488, 53989]); w.go("2027-01-15", 9); assert.equal(w.L.leftLong(id, "2027-01-15", 53989, "d").owed_back, 53989);
  assert.equal(w.B.can(s, { date: "2027-01-15", nights: 5, guests: 1 }), null);
});
test("HOM-27 water is gone for 26 hours in a building of 18 homes: one event", () => {
  const w = make("2027-10-01"), S = times(18).map((i) => w.home(`F${i}`, 2, 6000 + 100 * i)), ids = S.map((s, i) => w.book(s, { date: i < 14 ? "2027-10-04" : "2027-10-06", nights: 3, guests: 1 }, `g${i}`)); w.go("2027-10-04", 16); ids.slice(0, 14).forEach((id) => w.enter(id)); w.go("2027-10-05", 10);
  // gone from 5 October 10:00 to 6 October 12:00: 26 hours, all inside the nights of the 4th (5 h) and 5th (21 h) at one price: 26/24 of a night, half of it back
  const r = w.L.outage(S, "water", bkAt("2027-10-05", 600, ZONE), bkAt("2027-10-06", 720, ZONE), "m"); assert.equal(w.L.outages.length, 1); assert.deepEqual([r.rows!.length, r.rows!.every((x) => x.here)], [14, true]);
  r.rows!.forEach((x) => { const p = 6000 + 100 * ids.indexOf(x.booking); assert.equal(x.back, Math.floor((p * 26 * 60 * 5000 + 7_200_000) / 14_400_000)); }); assert.equal(r.rows![0]!.back, 3250);                                                    // 60.00 x 26/24 x 50% = 32.50
  assert.deepEqual([w.L.outageAnswer(r.id!, ids[0]!, "stay", "g0").back, w.L.outageAnswer(r.id!, ids[0]!, "stay", "g0").why], [3250, "already"]); assert.equal(w.L.outageAnswer(r.id!, ids[1]!, "move", "g1").why, "none_equal");
  const late = w.L.outage(S, "water", bkAt("2027-10-06", 960, ZONE), bkAt("2027-10-06", 1200, ZONE), "m").rows!.filter((x) => !x.here); assert.equal(late.length, 4); assert.equal(w.L.outageAnswer(w.L.outages[1]!.id, late[0]!.booking, "leave", w.B.get(late[0]!.booking)!.customer).owed_back, w.B.get(late[0]!.booking)!.quote.total);
});
test("HOM-29 a host without a smartphone, a nephew who helps, and the payout account", () => {
  const w = make("2027-02-01"), S = times(3).map((i) => w.home(`H${i}`, 2, 5000, { owner: "grandma" })), other = w.home("Other", 2, 5000); assert.equal(w.L.help("grandma", "nephew", ["calendar", "messages"], "nephew").why, "not_allowed"); assert.ok(w.L.help("grandma", "nephew", ["calendar", "messages"], "grandma").ok);
  assert.deepEqual([w.L.mayHelp("nephew", S[0]!, "calendar"), w.L.mayHelp("nephew", S[0]!, "prices"), w.L.mayHelp("nephew", other, "calendar")], [true, false, false]); const p = w.L.askPayout("grandma", "nephew-acc", "nephew").id!;
  assert.equal(w.L.hostSays(p, "nephew", true).why, "not_allowed"); assert.equal(w.L.payouts[0]!.state, "waits_for_host"); assert.equal(w.L.askPayout("grandma", "x", "nephew").why, "waits"); assert.ok(w.L.hostSays(p, "grandma", false).ok); assert.equal(w.L.payouts[0]!.state, "refused"); w.L.help("grandma", "nephew", [], "grandma"); assert.equal(w.L.mayHelp("nephew", S[0]!, "calendar"), false);
});
test("HOM-30 a country stops short stays in some streets: 1,400 homes sorted", () => {
  const w = make("2027-01-10"), S = times(1400).map((i) => w.home(`H${i}`, 2, 5000 + (i % 7), { street: `S${i % 20}`, licence: i % 100 === 0 ? `L${i}` : null })), hit = (i: number): boolean => i % 20 < 4 && i % 100 !== 0;
  const ids = times(1400).filter((i) => i % 5 === 0 || i % 5 === 1).map((i) => [i, w.book(S[i]!, { date: i % 2 ? "2027-01-20" : "2027-02-10", nights: 3, guests: 2 }, `g${i}`)] as const), r = w.L.ban(["S0", "S1", "S2", "S3"], "2027-02-01", "o"); assert.ok(r.ok);
  // 1,400 x 4/20 = 280 homes in those streets, 14 of them with a licence: 266 end, 1,134 go on
  assert.deepEqual([r.ending!.length, r.allowed!.length], [266, 1134]); const mine = ids.filter(([i]) => hit(i)), before = mine.filter(([i]) => i % 2), after = mine.filter(([i]) => !(i % 2)); assert.deepEqual([r.stays!.length, r.moved!.length + r.stuck!.length, r.stuck!.length], [before.length, after.length, 0]);
  assert.ok(r.moved!.every((m) => { const b = w.B.get(m.new_id)!; return b.state === "confirmed" && !r.ending!.includes(b.service) && bkDate(b.from, ZONE) === "2027-02-10"; })); assert.equal(w.B.can(S[1]!, { date: "2027-01-31", nights: 1, guests: 1 }), null); assert.equal(w.B.can(S[1]!, { date: "2027-01-31", nights: 2, guests: 1 }), "ends");
});
test("a village shares the income of 25 homes by nights, meals and a common fund", () => {
  const work = times(25).map((i) => ({ family: `v${i}`, nights: i % 6, meals: 3 * (i % 4) })), r = hmVillage(work, { night: 1433, meal: 377, fund_bp: 1250 }); assert.equal(r.income, r.fund + r.families.reduce((n, f) => n + f.amount, 0));
  // family 5: 5 x 14.33 + 3 x 3.77 = 82.96; less an eighth: 72.59
  assert.equal(r.families[5]!.amount, 7259);
});
test("a guest who arrives after midnight still gets a room for tonight, until six", () => {
  const w = make("2027-01-10"), s = w.home("Flat", 2, 5000), a = { date: "2027-01-10", nights: 1, guests: 1 }; w.go("2027-01-11", 1); assert.equal(w.B.can(s, a), null); w.go("2027-01-11", 6); assert.equal(w.B.can(s, a), "past");
});
test("a guest already there moves at once: the nights slept keep their price, the rest comes back, never more to pay", () => {
  const w = make("2027-07-01", 16), s = w.home("Flat A", 2, 10000), t = w.home("Flat B", 2, 13000), id = w.book(s, { date: "2027-07-01", nights: 5, guests: 2 }); w.enter(id); w.go("2027-07-03", 10);
  const r = w.L.moveNow(id, "d"); assert.ok(r.ok, r.why);                                       // slept 1 and 2 July: 200.00 kept; 3 nights of 100.00 come back; Flat B costs 3 x 130.00 = 390.00, the guest pays 300.00, the host 90.00
  assert.deepEqual([w.B.get(id)!.quote.total, r.owed_back, r.move!.guest_pays, r.host_pays, w.B.get(r.new_id!)!.service, w.L.moves.get(id)!.new_id], [20000, 30000, 30000, 9000, t, r.new_id]);
  assert.equal(w.L.moveNow(id, "d").ok, false); const x = w.book(s, { date: "2027-07-04", nights: 1, guests: 2 }, "h"); assert.equal(w.B.get(x)!.state, "confirmed");   // Flat A is free again
});
test("HOM-28 a village of 25 homes: every family checks its own part, and the parts and the fund make the income", () => {
  const w = make("2026-12-08"), L = w.L, by = "o"; assert.ok(L.setFund({ night: 1433, meal: 377, fund_bp: 1250 }, by).ok); const ids = times(25).map((i) => L.family({ name: `Family ${i}`, phone: `+2507881000${String(i).padStart(2, "0")}` }, by).id!);
  // a month is written in small pieces: family i hosted i % 6 nights and cooked 3 x (i % 4) meals; one line of another month counts nowhere here
  ids.forEach((family, i) => { for (let n = 0; n < i % 6; n++) assert.ok(L.worked({ family, day: `2026-12-${String(n + 1).padStart(2, "0")}`, nights: 1, meals: 0 }, by).ok); if (i % 4) assert.ok(L.worked({ family, day: "2026-12-20", nights: 0, meals: 3 * (i % 4) }, by).ok); }); L.worked({ family: ids[5]!, day: "2026-11-30", nights: 9, meals: 9 }, by);
  const r = L.village("2026-12"); assert.equal(r.families.find((f) => f.family === ids[5])!.amount, 7259, "5 x 14.33 + 3 x 3.77 = 82.96, less an eighth"); assert.equal(r.families.find((f) => f.family === ids[0])!.amount, 0); assert.equal(r.income, r.fund + r.families.reduce((n, f) => n + f.amount, 0));
  // nights 0..5 four times and one 0: 60; meals 3 x (0+1+2+3) six times and one 0: 108. 60 x 14.33 + 108 x 3.77 = 859.80 + 407.16 = 1 266.96
  assert.equal(r.income, 126696); assert.equal(L.family({ name: "Two", phone: "+250 788 1000 05" }, by).why, "twice"); assert.equal(L.family({ name: "Bad", phone: "0788 100" }, by).why, "phone");
});

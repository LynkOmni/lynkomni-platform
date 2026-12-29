/** Johnny's CHAT tasks joined with LynkOmni's real services, third part: CHT-23 on LynkBooking, LynkMotion and LynkInv, CHT-45 on LynkMedix and
 *  LynkSchool, CHT-48 on LynkCheck's name desk. People, houses and prices are invented; every expected figure is worked out beside it (TST-001). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveBooking, bkAt } from "../src/booklive.js";
import { LiveHotel } from "../src/hotellive.js";
import { LiveDispatch } from "../src/dispatchlive.js";
import { LiveInvoices } from "../src/invlive.js";
import { LiveMed } from "../src/medcare.js";
import { LiveSchool } from "../src/schoollive.js";
import { LookDesk } from "../src/lookreview.js";
import { LiveInbox } from "../src/inboxlive.js";
import { Plans } from "../src/chatdeal.js";
import { strict } from "../src/chattrust.js";
import { checkLook } from "../src/chatlook.js";
import { cdBillMove, cdClinic, cdHotelMove, cdNames, cdSchool, cdTripMove } from "../src/chatdoors.js";
const ZONE = "Africa/Kigali", D = Date.parse("2026-12-14T09:00:00Z") / 60_000;
function trip(rooms = 14, low = 8_500) {
    let now = bkAt("2027-01-20", 600, ZONE), n = 0;
    const B = new LiveBooking([{ id: "o", role: "owner" }, { id: "m", role: "manager" }, { id: "d", role: "desk" }], () => now, { code: () => `T${++n}`, digest: (c) => `#${c}` }), H = new LiveHotel(B), pl = B.addPlace("House", ZONE, "o").id;
    const units = Array.from({ length: rooms }, (_, i) => B.addUnit({ place: pl, name: `R${i}`, kind: "room", fits: 2, by: "o" }).id), s = B.addService({ place: pl, name: "Room", way: "nights", kind: "stay", price: 9_000, currency: "USD", needs: [units], rule: "flexible", seasons: [{ from: "2027-02-06", to: "2027-02-06", days: null, minutes: null, bp: Math.round((low * 10_000) / 9_000) }], by: "o" });
    assert.ok(s.ok, s.why);
    const g = H.group({ name: "Team", company: "ana", rooms: [{ service: s.id, ask: { date: "2027-02-04", nights: 1, guests: 1 }, count: 14 }], route: {}, source: "own_link", by: "d" });
    assert.ok(g.ok, g.why);
    const J = new LiveDispatch([{ id: "m", role: "manager" }, { id: "sam", role: "driver" }], () => now), at = bkAt("2027-02-04", 900, ZONE);
    assert.ok(J.add({ ref: "TRIP-7", place: [-1_950_000, 30_060_000], from: at, to: at + 1_800, by: "m" }).ok);
    J.offer(J.jobs[0].id, "sam", "m");
    assert.ok(J.answer(J.jobs[0].id, "sam", true).ok);
    const L = new LiveInvoices([{ id: "m", role: "manager" }, { id: "owner", role: "owner" }], () => "2027-01-20");
    L.base = "USD";
    const c = L.addCustomer({ name: "Ana's team", currency: "USD" }).id, no = L.issue(L.draft({ customer: c, currency: "USD", lines: [{ text: "14 rooms (sample)", qty: 14_000, unit: 9_000, tax_bp: 0 }] }, "m").id, "m");
    assert.ok(no.ok && L.invoices[0].no, no.why);
    const hotel = cdHotelMove(H, "ana", "m"), change = () => hotel.check({ group: g.id, date: "2027-02-06" }).cents, P = new Plans({ hotel, trip: cdTripMove(J, "m"), bill: cdBillMove(L, "m"), broken: { check: () => ({ ok: true, cents: 0, effect: "x" }), do: () => ({ ok: false, why: "no_answer" }) } });
    const steps = [{ door: "hotel", args: { group: g.id, date: "2027-02-06" } }, { door: "trip", args: { ref: "TRIP-7", days: 2 } }, { door: "bill", args: { bill: L.invoices[0].no, change: change() } }];
    return { B, H, J, L, P, steps, s: s.id, g: g.id, at, change, pass: (x) => { now += x; } };
}
test("CHT-23 joined: one sentence moves 14 rooms in LynkBooking, the driver in LynkMotion and the bill in LynkInv, once each", () => {
    const w = trip(), made = w.P.make("ana", "Move my team's hotel from the 4th to the 6th, same price or less, and tell the driver", w.steps, 0, D);
    assert.ok(made.ok, made.why);
    // 14 x 90.00 = 1,260.00; the 6th costs 8,500 of 9,000 = 9,444 parts in 10,000, so 84.996, rounded to 85.00; 14 x 85.00 = 1,190.00: 70.00 less
    assert.equal(made.plan.total, -7_000);
    assert.deepEqual(made.plan.steps.map((s) => s.cents), [-7_000, 0, 0]);
    assert.equal(w.B.get(w.H.groups[0].bookings[0]).ask.date, "2027-02-04", "nothing moves before the yes");
    assert.equal(w.P.run(made.id, D).why, "yes");
    assert.equal(w.P.yes(made.id, "ben", 0).why, "not_yours");
    for (const i of [0, 1, 2])
        assert.ok(w.P.yes(made.id, "ana", i).ok);
    for (let i = 0; i < 3; i++)
        assert.ok(w.P.run(made.id, D + 1).ok);
    const rooms = w.H.groups[0].bookings.map((b) => w.B.get(b));
    assert.ok(rooms.every((b) => b.ask.date === "2027-02-06" && b.state === "confirmed" && b.quote.total === 8_500));
    assert.equal(new Set(rooms.flatMap((b) => b.units)).size, 14);
    assert.deepEqual([w.H.freeOn(w.s, "2027-02-04"), w.H.freeOn(w.s, "2027-02-06")], [14, 0]);
    const live = w.J.jobs.filter((j) => j.state !== "cancelled");
    assert.deepEqual([w.J.jobs.length, live.length, live[0].from, live[0].state, live[0].driver], [2, 1, w.at + 2 * 86_400, "offered", "sam"], "the driver is asked, and answers for himself");
    assert.equal(w.L.open(w.L.invoices[0]), 119_000);
    assert.equal(w.L.invoices.filter((i) => i.kind === "credit_note").length, 1);
    assert.equal(w.L.invoices[0].total, 126_000, "an issued bill never changes");
});
test("CHT-23 joined: a dearer day is never offered, a full house moves nobody, and a step that fails puts the others back", () => {
    const dear = trip(14, 9_100);
    assert.equal(dear.P.make("ana", "same price or less", dear.steps, 0, D).why, "too_much");
    const full = trip(20);
    full.H.group({ name: "Others", company: "zed", rooms: [{ service: full.s, ask: { date: "2027-02-06", nights: 1, guests: 1 }, count: 7 }], route: {}, source: "own_link", by: "d" });
    assert.equal(full.P.make("ana", "the same", full.steps, 0, D).why, "hotel_full");
    assert.equal(full.H.freeOn(full.s, "2027-02-04"), 6); // 20 rooms, 7 taken: 13 left for 14
    const other = trip();
    assert.equal(other.P.make("ben", "the same", [{ door: "hotel", args: { group: other.g, date: "2027-02-06" } }], 0, D).ok, true);
    assert.equal(cdHotelMove(other.H, "ben", "m").check({ group: other.g, date: "2027-02-06" }).why, "missing", "nobody moves another person's stay");
    // the bill is paid between the yes and the change: nothing runs at all, and only that step is asked about again
    const w = trip(), p = w.P.make("ana", "again", w.steps, 0, D);
    for (const i of [0, 1, 2])
        w.P.yes(p.id, "ana", i);
    const pay = w.L.receive({ customer: w.L.invoices[0].customer, currency: "USD", amount: 126_000, way: "card", ref: "sample" }, "m");
    w.L.confirmReceipt(pay.id, true, "m");
    assert.equal(w.L.open(w.L.invoices[0]), 0);
    const r = w.P.run(p.id, D + 1);
    assert.deepEqual([r.why, r.changed], ["changed", [2]]);
    assert.equal(w.J.jobs.length, 1);
    // a last step that gets no answer: the rooms and the driver go back to the 4th
    const q = w.P.make("ana", "once more", [w.steps[0], w.steps[1], { door: "broken", args: {} }], 0, D);
    for (const i of [0, 1, 2])
        w.P.yes(q.id, "ana", i);
    assert.equal(w.P.run(q.id, D + 1).why, "no_answer");
    assert.deepEqual(w.P.all.get(q.id).steps.map((s) => s.state), ["undone", "undone", "failed"]);
    assert.ok(w.H.groups[0].bookings.every((b) => w.B.get(b).ask.date === "2027-02-04" && w.B.get(b).quote.total === 9_000));
    const live = w.J.jobs.filter((j) => j.state !== "cancelled");
    assert.deepEqual([live.length, live[0].from], [1, w.at]);
    assert.equal(w.L.invoices.filter((i) => i.kind === "credit_note").length, 0);
});
test("CHT-45 joined: the clinic follows LynkMedix's rights, the school LynkSchool's, the bank its own, and nothing crosses over", () => {
    const med = new LiveMed("clinic-1", [{ id: "doc", role: "doctor" }, { id: "nina", role: "nurse" }, { id: "rec", role: "reception" }, { id: "till", role: "billing" }], () => D * 60), C = cdClinic(med, strict);
    assert.deepEqual(["doc", "nina", "rec", "till", "eve"].map((w) => C(w).ok), [true, true, false, false, false]);
    assert.equal(C("doc", "diagnosis_by_assistant").why, "never_here");
    assert.equal(C("doc", "offer").why, "never_here");
    const S = new LiveSchool([{ id: "head", name: "Ama", role: "head" }, { id: "own", name: "Olga", role: "owner" }, { id: "off", name: "Omar", role: "office" }, { id: "ta", name: "Tia", role: "teacher" }, { id: "tb", name: "Ben", role: "teacher" }, { id: "tc", name: "Cy", role: "teacher" }], () => "2026-12-14", () => D * 60);
    assert.ok(S.addTerm("head", "Term 1", "2026-09-07", "2026-12-18").ok);
    const cls = S.addClass("off", "Primary 4", "ta", [{ subject: "Science", teacher: "tb" }]).id;
    S.addClass("off", "Primary 5", "tc", []);
    const zoe = S.enrol("off", { name: "Zoe", adult: false, cls }).id, kai = S.enrol("off", { name: "Kai", adult: false, cls }).id;
    for (const [l, p] of [[zoe, "mum"], [zoe, "ex"], [kai, "dad"]])
        assert.ok(S.addGuardian("off", l, p, `home-${p}`, "Parent").ok);
    assert.ok(S.limit("head", zoe, "ex", "no_contact", "Paper 12 (sample)").ok);
    const R = cdSchool(S, strict);
    assert.deepEqual(["ta", "tb", "head", "tc", "off", "mum", "ex", "dad", "doc"].map((w) => R(w, zoe).ok), [true, true, true, false, false, true, false, false, false]);
    assert.equal(R("ta", zoe, "learner_photo_without_yes").why, "never_here");
    assert.equal(R("dad", kai).ok, true);
    assert.ok(!["ta", "tb", "head", "mum"].some((w) => C(w).ok) && !["doc", "nina"].some((w) => R(w, zoe).ok), "a right in one place is no right in the other");
    // the same family writes to all three: 200 chats each, every one read only by its own people, and a card number never reaches the bank's screen
    const I = new LiveInbox(), team = { clinic: ["nina"], bank: ["bo"], school: ["ta"] };
    for (const [o, ps] of Object.entries(team))
        for (const p of ps) {
            I.addAgent({ id: p, name: p, groups: [o], capacity: { chat: 300 } });
            I.setStatus(p, "online", D);
        }
    for (let i = 0; i < 600; i++) {
        const o = ["clinic", "bank", "school"][i % 3], id = I.open("chat", "mum", o, "en", "", D, { group: o }).id;
        I.fromCustomer(id, o === "bank" ? `My card is 4111 1111 1111 1111 (sample ${i})` : `Private to the ${o} (sample ${i})`, D);
    }
    I.route(D);
    let read = 0;
    for (const c of I.convs) {
        const who = c.offered.to;
        assert.ok(I.accept(c.id, who, D).ok);
        const may = c.org === "clinic" ? C(who) : c.org === "school" ? R(who, zoe) : strict("bank", c.assignee === who ? "assigned" : "other");
        assert.ok(may.ok);
        read++;
        for (const x of ["nina", "bo", "ta"])
            if (x !== who)
                assert.equal((c.org === "clinic" ? C(x) : c.org === "school" ? R(x, zoe) : strict("bank", c.assignee === x ? "assigned" : "other")).ok, false);
        assert.ok(!I.of(c.id)[0].text.includes("4111 1111 1111 1111"));
    }
    assert.equal(read, 600);
});
test("CHT-48 joined: a copied name waits for a person at LynkOmni, who is never the one who asked, and LynkOmni's own names are never given", () => {
    const known = [{ name: "Umoja Bank", business: "bank" }], desk = new LookDesk({ lena: "check_reviewer", kim: "check_reviewer", lee: "check_lead" }), N = cdNames(desk, known), look = (name) => ({ name, colours: { main: "#FFE680" }, ready: 0, welcome: [], footer: { kind: "contact", text: "x" }, poweredBy: true, button: 0, before: [], address: null });
    const why = (n, b) => checkLook(look(n), "plus", known, b).problems.find((p) => p.part === "name")?.why ?? "";
    assert.deepEqual([why("Umoja Bank Help", "me"), why("Um0ja Bank", "me"), why("LynkSupp0rt", "me"), why("Kivu Fresh Market", "me")], ["copies", "copies", "reserved", ""]);
    assert.equal(N.ask("me", "LynkSupp0rt", "reserved", D).why, "reserved");
    assert.equal(desk.cases.size, 0);
    assert.ok(N.ask("me", "Um0ja Bank", "copies", D).ok);
    assert.ok(N.ask("branch", "Umoja Bank Help", "copies", D).ok);
    assert.deepEqual([N.after("me", "Um0ja Bank"), why("Um0ja Bank", "me")], ["waiting", "copies"]);
    // two cases, two people: the false one is refused, the bank's own branch is allowed, each with words and a reason
    for (let i = 0; i < 2; i++) {
        const who = i ? "kim" : "lena", [id] = desk.next(who, D + i);
        const mine = id.startsWith("chat:me:");
        assert.equal(desk.decide(who, id, "fine", "copies", "x", D + i), "reason");
        assert.equal(desk.decide(who, id, mine ? "not_fine" : "fine", mine ? "copies" : "own", "Checked (sample)", D + i), "");
    }
    assert.deepEqual([N.after("me", "Um0ja Bank"), N.after("branch", "Umoja Bank Help")], ["no", "yours"]);
    assert.equal(why("Um0ja Bank", "me"), "copies");
    assert.equal(N.ask("me", "Um0ja Bank", "copies", D + 9).why, "settled", "asking again changes nothing");
    const pale = checkLook(look("Kivu Fresh Market"), "plus", known, "me");
    assert.deepEqual([pale.problems.length, pale.words["main"]], [0, "#000000"], "a pale colour gets words that read");
});

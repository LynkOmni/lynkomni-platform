/** Johnny's tasks CHT-20 to CHT-39 against LynkChat's leaders (CHAT, locked 25 December 2026; project doc
 *  claude/lynkomni-support-chat-leader-tasks.md). Invented companies of enterprise size; LynkChat works alone in every one of them, with
 *  sample doors where another service or a partner would stand. Every expected figure is worked out by hand beside it (TST-001).
 *  Times are whole minutes since 1970 (UTC); money is whole minor units. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveInbox } from "../src/inboxlive.js";
import { LiveReach, OfflineDesk, findBusiness } from "../src/chatreach.js";
import { Agreements, Plans, RefundMirror, SharedBaskets, ShopRequests, zoneDayEnd } from "../src/chatdeal.js";
import { checkMeaning, exactIn, exNumber } from "../src/chatexact.js";
import { MyData, OutsideDoor, Senders, fairHour, outsideSign, scam } from "../src/chattrust.js";
import { Branches, CallDesk, DayLine, SideThreads, practise } from "../src/chatteam.js";
import { CHAT_WORLD } from "../src/chatworld.generated.js";
import { ALWAYS } from "../src/bizcal.js";
const T = (iso) => Date.parse(iso) / 60_000;
const D = T("2026-12-14T09:00:00Z");
const pad = (n, l = 4) => String(n).padStart(l, "0");
/** A fixed order of chance, so each run is the same run. */
const chance = (seed) => { let s = seed >>> 0; return (n) => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return Math.floor((s / 4294967296) * n); }; };
const shop = (free, price) => {
    const left = { ...free }, took = new Map();
    return { left, price: (s) => price[s] ?? null, free: (s) => left[s] ?? 0, take(k, l) { if (took.has(k))
            return true; if (l.some((x) => (left[x.sku] ?? 0) < x.quantity))
            return false; for (const x of l)
            left[x.sku] -= x.quantity; took.set(k, l.map((x) => ({ ...x }))); return true; }, give(k) { for (const x of took.get(k) ?? [])
            left[x.sku] += x.quantity; took.delete(k); }, sell(s, n) { if ((left[s] ?? 0) < n)
            return false; left[s] -= n; return true; } };
};
test("CHT-20: the festival code: 5,000 people scan in 10 minutes, 3,500 of them without an account, on a weak network", () => {
    const I = new LiveInbox();
    I.addAgent({ id: "max", name: "Max", role: "lead" });
    const R = new LiveReach(I, "festival", "pro");
    const links = Array.from({ length: 10 }, (_, s) => { I.addAgent({ id: `p${s}`, name: `p${s}`, groups: [`stand${s}`], capacity: { chat: 600 } }); I.setStatus(`p${s}`, "online", D); return R.addLink({ place: "stand", name: `Stand ${s}`, group: `stand${s}` }).id; });
    assert.equal(R.link(links[0]), `https://shop.lynkomni.com/festival/chat?at=${links[0]}`);
    // person i stands at stand i mod 10, so 500 at each. Every third message is sent twice by the weak network: i = 0, 3, ... 4,998 is 1,667.
    let twice = 0, asked = 0;
    for (let i = 0; i < 5_000; i++) {
        const at = D + Math.floor(i / 500), g = R.scan(links[i % 10], `phone-${i}`, "en", at);
        assert.ok(g.ok);
        const w = R.guestWrite(g.guest, `Question ${pad(i)} for stand ${i % 10} (sample)`, at, "1");
        assert.ok(w.ok);
        if (i % 3 === 0) {
            assert.equal(R.guestWrite(g.guest, `Question ${pad(i)} for stand ${i % 10} (sample)`, at, "1").id, w.id);
            twice++;
        }
        if (i < 3_500 && R.asksContact(g.guest))
            asked++; // asked only now, because an answer is still to come; writing never waited for it
    }
    assert.equal(twice, 1_667);
    assert.equal(asked, 3_500);
    assert.equal(I.messages.length, 5_000);
    assert.equal(I.convs.length, 5_000);
    I.route(D + 10);
    let right = 0;
    for (const c of I.convs) {
        assert.ok(c.offered, "someone at the stand has it");
        assert.ok(I.accept(c.id, c.offered.to, D + 10).ok);
        const s = I.of(c.id)[0].text.match(/stand (\d)/)[1];
        if (c.assignee === `p${s}`)
            right++;
    }
    assert.equal(right, 5_000);
    assert.deepEqual(R.links.map((l) => l.uses), Array(10).fill(500));
    // the number a guest leaves is only a vault reference, and the business still does not see it
    const g = [...R.guests.values()][0];
    assert.equal(R.leaveContact(g.id, "phone", "+0 000 000 (sample)").why, "vault");
    assert.ok(R.leaveContact(g.id, "phone", "vault:1").ok);
    assert.deepEqual(R.seenBy(g.conv), { name: "guest", reach: true, contact: null });
});
test("CHT-21: three phones, one order: 800 members order seed by voice and text, lines drop, the price read is the price charged", () => {
    const I = new LiveInbox(), price = { maize: 1_250, beans: 980, rice: 2_100 }, items = () => Object.entries(price).map(([id, p]) => ({ id, name: id, price: p, currency: "RWF", per: "kg" })), R = new LiveReach(I, "cooperative", "pro", items);
    const heard = [];
    let n = 0;
    for (let i = 0; i < 800; i++) {
        const ph = `vault:${i}`, key = (way, said, at = D + i) => R.phone(ph, way, said, at, `${++n}`);
        key("voice", "");
        key("voice", String((i % 3) + 1));
        if (i % 4 === 0)
            key("voice", ""); // the line drops and they ring again: the same step
        key(i % 2 ? "text" : "voice", String((i % 5) + 1));
        if (i === 400)
            price["maize"] = 1_400; // the price goes up in the middle of the morning
        const conf = key("text", `village ${i % 7}`);
        heard.push(conf.vars["total"]);
        const last = `${++n}`, done = R.phone(ph, "text", "1", D + i, last);
        assert.ok(done.order);
        assert.deepEqual(R.phone(ph, "text", "1", D + i, last), done); // the same key press twice
    }
    assert.equal(R.orders.length, 800);
    assert.deepEqual(R.orders.map((o) => o.total), heard);
    assert.equal(I.convs.length, 800);
    // By hand: quantity is i mod 5 + 1, item i mod 3. Maize is ordered by i = 0, 3, ... 798 (267 people), the first 134 of them (0 to 399) at 1,250.
    // 15 people in a row take 1 to 5 five... of each item: 1+4+2+5+3 = 15 kg by 5 people. 0 to 389 is 26 rounds of 15 (390 kg maize) and 390, 393, 396, 399 take 1, 4, 2, 5 = 12: 402 kg.
    // 402 to 798 is 133 people: 402 takes 3, then 405 to 794 is 26 rounds (390 kg), then 795 and 798 take 1 and 4: 398 kg at 1,400.
    const kg = (item) => R.orders.filter((o) => o.item === item).reduce((s, o) => s + o.quantity, 0), sum = (item) => R.orders.filter((o) => o.item === item).reduce((s, o) => s + o.total, 0);
    assert.equal(kg("maize"), 800);
    assert.equal(sum("maize"), 402 * 1_250 + 398 * 1_400);
    assert.equal(sum("maize"), 1_059_700);
    assert.equal(sum("beans"), kg("beans") * 980);
    assert.equal(sum("rice"), kg("rice") * 2_100);
    assert.equal(kg("maize") + kg("beans") + kg("rice"), 2_400); // 160 rounds of 1+2+3+4+5
});
test("CHT-22: the dark afternoon: two hours without internet, 300 messages in and 260 answers by 9 staff", () => {
    const I = new LiveInbox();
    for (let s = 0; s < 9; s++)
        I.addAgent({ id: `s${s}`, name: `s${s}` });
    const conv = Array.from({ length: 150 }, (_, i) => I.open("chat", `c${i}`, "market", "en", "", D).id), desks = Array.from({ length: 9 }, () => new OfflineDesk());
    // 150 customers write twice: message k at minute k mod 120. Every message is heard by two of the nine devices.
    const at = (k) => D + Math.floor((k * 120) / 300);
    for (let k = 0; k < 300; k++)
        for (const d of [k % 9, (k + 4) % 9])
            desks[d].hear({ ref: `m${pad(k)}`, conv: conv[k % 150], text: `Question ${pad(k)} (sample)`, at: at(k) });
    // 260 answers: 240 to different messages (0 to 239), and 20 by a second person to messages 0 to 19 that a colleague has answered.
    for (let a = 0; a < 260; a++) {
        const k = a < 240 ? a : a - 240;
        desks[(a < 240 ? k : k + 4) % 9].write({ ref: `a${pad(a)}`, conv: conv[k % 150], person: `s${(a < 240 ? k : k + 4) % 9}`, text: `Answer to ${pad(k)} (sample)`, at: at(k) + (a < 240 ? 0 : 1), seen: `m${pad(k)}` });
    }
    assert.deepEqual(OfflineDesk.settle(I, desks, D + 120), { messages: 300, sent: 240, held: 20 });
    assert.deepEqual(OfflineDesk.settle(I, desks, D + 121), { messages: 0, sent: 0, held: 0 }); // the devices connect once more
    const mine = I.messages.filter((m) => m.fromCustomer), ans = I.messages.filter((m) => !m.fromCustomer);
    assert.equal(mine.length, 300);
    assert.equal(new Set(mine.map((m) => m.ref)).size, 300);
    assert.equal(ans.length, 240);
    for (const c of conv) {
        const l = I.of(c).filter((m) => m.fromCustomer).map((m) => m.ref);
        assert.deepEqual(l, [...l].sort());
    } // each customer's messages in the order they wrote them
    assert.ok(ans.every((a) => a.answers.length === 1 && I.messages.find((m) => m.id === a.answers[0]).text.slice(9, 13) === a.text.slice(10, 14)), "each answer belongs to its own question");
    assert.equal(I.messages.filter((m) => m.fromCustomer && !m.answeredBy).length, 60);
    assert.equal(desks.flatMap((d) => d.held).length, 20);
    assert.ok(desks.flatMap((d) => d.held).every((h) => h.why === "answered_meanwhile"));
});
/** A sample service behind a plan: what it holds, how often it was really changed, and whether it should fail. */
const door = (cents, effect, fail = () => false) => { const done = [], undone = []; return { done, undone, check: () => ({ ok: true, cents: cents(), effect }), do: (k) => { if (done.includes(k))
        return { ok: true, proof: `again ${k}` }; if (fail())
        return { ok: false, why: "hotel_full" }; done.push(k); return { ok: true, proof: `ref ${k}` }; }, undo: (k) => { undone.push(k); return true; } }; };
test("CHT-23: one sentence moves a hotel for 14 travellers, the bill and the driver, with every yes asked once", () => {
    // 14 rooms at 90.00 on the 4th are 1,260.00; at 85.00 on the 6th 1,190.00: 70.00 comes back. Same price or less means at most 0 more.
    let night = 8_500;
    const hotel = door(() => 14 * night - 14 * 9_000, "14 rooms from the 4th to the 6th"), bill = door(() => 0, "the bill shows the 6th"), trip = door(() => 0, "the driver comes on the 6th"), P = new Plans({ hotel, bill, trip });
    const made = P.make("ana", "Move my team's hotel from the 4th to the 6th, same price or less, and tell the driver", [{ door: "hotel", args: {} }, { door: "bill", args: {} }, { door: "trip", args: {} }], 0, D);
    assert.ok(made.ok);
    assert.equal(made.plan.total, -7_000);
    assert.equal(made.plan.steps.length, 3);
    assert.equal(P.run(made.id, D).why, "yes");
    assert.equal(P.yes(made.id, "ben", 0).why, "not_yours");
    for (const i of [0, 1, 2])
        assert.ok(P.yes(made.id, "ana", i).ok);
    night = 8_800;
    const moved = P.run(made.id, D + 1);
    assert.deepEqual([moved.why, moved.changed], ["changed", [0]]);
    assert.equal(hotel.done.length, 0); // 14 x 88.00 = 1,232.00: 28.00 back
    assert.equal(P.all.get(made.id).total, -2_800);
    assert.ok(P.yes(made.id, "ana", 0).ok);
    assert.ok(P.run(made.id, D + 2).ok);
    assert.ok(P.run(made.id, D + 3).ok);
    assert.deepEqual([hotel.done.length, bill.done.length, trip.done.length], [1, 1, 1]);
    assert.ok(P.all.get(made.id).steps.every((s) => s.state === "done" && s.proof));
    // dearer than before is never offered; and when the last step fails, the ones before it are put back
    night = 9_100;
    assert.equal(P.make("ana", "the same", [{ door: "hotel", args: {} }], 0, D).why, "too_much");
    night = 8_500;
    let full = true;
    const taxi = door(() => 0, "the driver", () => full), Q = new Plans({ hotel, bill, trip: taxi }), two = Q.make("ana", "again", ["hotel", "bill", "trip"].map((d) => ({ door: d, args: {} })), 0, D);
    for (const i of [0, 1, 2])
        Q.yes(two.id, "ana", i);
    full = true;
    assert.equal(Q.run(two.id, D).why, "hotel_full");
    assert.deepEqual(Q.all.get(two.id).steps.map((s) => s.state), ["undone", "undone", "failed"]);
});
test("CHT-24: 200 baskets with two hands each, while the last 30 pieces sell in three other places", () => {
    const S = shop({ coat: 30, hat: 5_000 }, { coat: 4_999, hat: 725 }), B = new SharedBaskets(S), r = chance(24), ids = Array.from({ length: 200 }, () => B.open());
    let elsewhere = 0, sold = 0, short = 0;
    for (const [i, id] of ids.entries()) {
        B.change(id, "customer", "c1", { sku: "hat", add: 1 });
        B.change(id, "seller", "s1", { sku: "hat", add: 2 });
        B.change(id, "seller", "s1", { sku: "hat", add: 2 });
        const seen = B.see(id).rev;
        B.change(id, "customer", "c2", { sku: "coat", set: 1, rev: seen });
        assert.equal(B.change(id, "seller", "s2", { sku: "coat", set: 2, rev: seen }).why, "changed", String(i));
    }
    assert.equal(B.see(ids[0]).total, 3 * 725 + 4_999);
    assert.equal(B.see(ids[0]).total, 7_174); // both hands count, and the same tap twice counts once
    for (const id of ids) {
        if (r(3) === 0 && S.sell("coat", 1))
            elsewhere++;
        const v = B.see(id), a = B.agree(id, v.rev);
        if (a.ok)
            sold++;
        else {
            short++;
            assert.equal(a.why, "short");
            assert.deepEqual(a.short, ["coat"]);
            assert.ok(v.lines.find((l) => l.sku === "coat").short >= 1);
        }
    }
    assert.equal(elsewhere + sold, 30);
    assert.equal(sold + short, 200);
    assert.equal(S.left["coat"], 0);
    assert.equal(S.left["hat"], 5_000 - 3 * sold); // a basket that was short took no hat either
    const won = ids.find((id) => B.all.get(id).state === "agreed");
    B.cancel(won);
    assert.equal(S.left["coat"], 1);
    assert.equal(B.agree(won, 0).why, "closed");
});
test("CHT-25: 90 prices agreed with buyers in 11 time zones, each ending at midnight there", () => {
    // Midnight at the end of 31 December 2026 in each place, as UTC, by hand from its clock that day.
    const z = [["Pacific/Auckland", "2026-12-31T11:00Z"], ["Asia/Tokyo", "2026-12-31T15:00Z"], ["Asia/Kolkata", "2026-12-31T18:30Z"], ["Asia/Kathmandu", "2026-12-31T18:15Z"], ["Asia/Dubai", "2026-12-31T20:00Z"], ["Africa/Nairobi", "2026-12-31T21:00Z"], ["Africa/Kigali", "2026-12-31T22:00Z"], ["Europe/Paris", "2026-12-31T23:00Z"], ["Africa/Accra", "2027-01-01T00:00Z"], ["America/Sao_Paulo", "2027-01-01T03:00Z"], ["America/New_York", "2027-01-01T05:00Z"]];
    const A = new Agreements(), t = (i, price) => ({ what: `Lot ${i} (sample)`, price, currency: "USD", quantity: 10, date: null, notes: "" }), ids = [];
    for (let i = 0; i < 90; i++) {
        const [zone, end] = z[i % 11], a = A.propose("wholesale", `buyer${i}`, t(i, 10_000 + i), { day: "2026-12-31", zone }, D);
        ids.push(a.id);
        assert.equal(A.all.get(a.id).ends, T(end), zone);
    }
    // the first 60 say yes one minute before their own midnight, the last 30 exactly at it
    for (const [i, id] of ids.entries()) {
        const e = T(z[i % 11][1]);
        if (i < 60) {
            assert.ok(A.sayYes(id, `buyer${i}`, 1, e - 1).ok);
            assert.equal(A.price(id, e + 100_000), 10_000 + i);
            assert.equal(A.counter(id, "wholesale", t(i, 1), e).why, "agreed");
        }
        else {
            assert.equal(A.sayYes(id, `buyer${i}`, 1, e).why, "ended");
            assert.equal(A.price(id, e), null);
        }
    }
    // the night the clock changes in New York (14 March 2027): midnight before it is 05:00 UTC, midnight after it 04:00 UTC
    assert.equal(zoneDayEnd("2027-03-13", "America/New_York"), T("2027-03-14T05:00Z"));
    assert.equal(zoneDayEnd("2027-03-14", "America/New_York"), T("2027-03-15T04:00Z"));
    // a yes to the old price is never a yes to the new one
    const f = A.propose("wholesale", "zoe", t(1, 500), { day: "2026-12-31", zone: "Africa/Kigali" }, D).id;
    A.counter(f, "zoe", t(1, 450), D + 1);
    assert.equal(A.sayYes(f, "wholesale", 1, D + 2).why, "changed");
    assert.ok(A.sayYes(f, "wholesale", 2, D + 2).ok);
    assert.equal(A.price(f, D + 3), 450);
    assert.equal(A.history(f, "zoe").length, 2);
    assert.equal(A.history(f, "stranger"), null);
});
test("CHT-26: a builder asks five suppliers for 48 items; two answer in part, one late", () => {
    const Q = new ShopRequests(), items = Array.from({ length: 48 }, (_, i) => ({ sku: `i${pad(i, 2)}`, quantity: 10 })), who = ["north", "south", "east", "west", "late"], id = Q.ask("builder", items, who, "EUR", D).id;
    assert.equal(Q.ask("builder", items, [...who, "six"], "EUR", D).why, "shops");
    const all = (p, n = 48) => items.slice(0, n).map((x, i) => ({ sku: x.sku, price: p(i), quantity: 10 }));
    Q.offer(id, "north", all((i) => 100 + i), D + 10);
    Q.offer(id, "south", all((i) => 147 - i), D + 20);
    Q.offer(id, "east", all(() => 90, 30), D + 30);
    Q.offer(id, "west", all(() => 80, 12).map((l) => ({ ...l, quantity: 5 })), D + 40);
    assert.equal(Q.offer(id, "late", all(() => 1), D + 1_440).why, "late");
    for (const s of who) {
        const v = JSON.stringify(Q.shopView(id, s, D + 50));
        assert.ok(!v.includes("builder"));
        for (const o of who)
            assert.ok(!v.includes(o), `${s} learns nothing of ${o}`);
    }
    const c = Q.compare(id, "builder");
    assert.equal(Q.compare(id, "north"), null);
    // north: 10 x (100 + ... + 147) = 10 x 48 x 123.5 = 59,280; south is the same prices the other way round: 59,280. A tie goes by name. east: 30 x 10 x 90 = 27,000; west: 12 x 5 x 80 = 4,800
    assert.deepEqual(c.offers.map((o) => [o.shop, o.total, o.missing.length]), [["north", 59_280, 0], ["south", 59_280, 0], ["east", 27_000, 18], ["west", 4_800, 48]]);
    assert.deepEqual(c.offers[3].missing[0], { sku: "i00", quantity: 5 });
    assert.equal(c.cheapestWhole, "north");
    // item by item, only whole quantities: east at 90 for the first 30, then south (147 - i: 117 at 30 down to 100) against north (130 up)
    assert.deepEqual([c.best[0], c.best[29], c.best[30], c.best[47]], [{ sku: "i00", shop: "east", price: 90 }, { sku: "i29", shop: "east", price: 90 }, { sku: "i30", shop: "south", price: 117 }, { sku: "i47", shop: "south", price: 100 }]);
    assert.ok(Q.choose(id, "builder", "south").ok);
    assert.equal(Q.shopView(id, "south", D + 60).person, "builder");
    assert.deepEqual([Q.shopView(id, "north", D + 60).state, Q.shopView(id, "north", D + 60).person], ["ended", null]);
});
test("CHT-27: an airline returns 1,200 fares, 90 in parts, 40 refused, in 6 currencies: the chat equals the partner's record", () => {
    const M = new RefundMirror(), cur = ["USD", "EUR", "GBP", "JPY", "RWF", "XAF"], r = chance(27), notices = [];
    // fare i costs 10,000 + i. 0 to 89 come back as 4,000 and the rest; 90 to 129 are refused; the other 1,070 come back whole.
    for (let i = 0; i < 1_200; i++) {
        const id = `f${i}`, a = 10_000 + i;
        M.ask(id, a, cur[i % 6], D);
        const add = (s, amount, k) => { notices.push({ id, n: { ref: `${id}-${k}`, step: s, amount, at: D + k } }); };
        add("sent_to_partner", 0, 1);
        add("partner_working", 0, 2);
        if (i < 90) {
            add("returned", 4_000, 3);
            add("returned", a - 4_000, 4);
        }
        else
            add(i < 130 ? "refused" : "returned", a, 3);
    }
    for (let i = 0; i < 1_200; i++)
        assert.ok(!M.maySayReturned(`f${i}`, 1), "nobody may say it is returned yet");
    const mixed = [...notices, ...notices.filter((_, i) => i % 5 === 0)];
    for (let i = mixed.length - 1; i > 0; i--) {
        const j = r(i + 1);
        [mixed[i], mixed[j]] = [mixed[j], mixed[i]];
    }
    for (const x of mixed)
        assert.ok(M.partner(x.id, x.n).ok); // out of order, one in five twice
    let returned = 0, refused = 0;
    for (let i = 0; i < 1_200; i++) {
        const s = M.state(`f${i}`);
        assert.equal(s, i >= 90 && i < 130 ? "refused" : "returned");
        if (s === "returned")
            returned++;
        else
            refused++;
        assert.deepEqual(M.all.get(`f${i}`).steps.map((x) => x.at), i < 90 ? [D, D + 1, D + 2, D + 3, D + 4] : [D, D + 1, D + 2, D + 3]);
    }
    assert.deepEqual([returned, refused], [1_160, 40]);
    // All fares: 1,200 x 10,000 + (0 + ... + 1,199) = 12,000,000 + 719,400. Refused: 40 x 10,000 + (90 + ... + 129) = 400,000 + 4,380. Returned is the rest.
    const t = Object.values(M.totals()), sum = (k) => t.reduce((s, x) => s + x[k], 0);
    assert.equal(t.length, 6);
    assert.deepEqual([sum("asked"), sum("refused"), sum("returned"), sum("waiting")], [12_719_400, 404_380, 12_315_020, 0]);
    assert.equal(M.partner("f0", { ref: "more", step: "returned", amount: 1, at: D + 9 }).why, "amount"); // never more than was asked
    M.ask("half", 100, "USD", D);
    M.partner("half", { ref: "h1", step: "returned", amount: 40, at: D + 1 });
    assert.deepEqual([M.state("half"), M.maySayReturned("half", 40), M.maySayReturned("half", 100)], ["part_returned", true, false]);
});
test("CHT-28: doses, dates and addresses stay exact between Amharic, Arabic, French and Portuguese", () => {
    const ar = (s) => s.replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)]), kept = ["KN 4 Ave 12"];
    let same = 0, caught = 0;
    // 17 March 2027 is 8 Megabit 2019 in Ethiopia (New Year 2019 is 11 September 2026; six months of 30 days are 180 days, to 10 March 2027, so 8 Megabit is 17 March).
    const say = {
        fr: (d, n) => `Livrez ${n} boîtes de ${d.replace(".", ",")} mg le 17 mars 2027 à KN 4 Ave 12.`, pt: (d, n) => `Entregue ${n} caixas de ${d.replace(".", ",")} mg em 17 de março de 2027 em KN 4 Ave 12.`,
        ar: (d, n) => `سلّم ${ar(String(n))} علبة من ${ar(d).replace(".", "٫")} ملغ في ${ar("17")} مارس ${ar("2027")} إلى KN 4 Ave 12.`, am: (d, n) => `${n} ሳጥን የ${d} ሚግ በመጋቢት 8 ቀን 2019 ወደ KN 4 Ave 12 ያድርሱ።`
    };
    const langs = Object.keys(say);
    for (let i = 0; i < 1_200; i++) {
        const from = langs[i % 4], to = langs[(i + 1 + (i % 3)) % 4], dose = ["2.5", "0.25", "12.5", "500", "7.5"][i % 5], n = 11 + (i % 80), a = say[from](dose, n);
        if (i % 4 !== 3) {
            const r = checkMeaning(a, from, say[to](dose, n), to, kept);
            assert.ok(r.ok, `${from} to ${to}: ${a} | ${say[to](dose, n)} | ${JSON.stringify(r)}`);
            same++;
        }
        else {
            const wrong = [() => say[to](dose === "2.5" ? "25" : "2.5", n), () => say[to](dose, n + 1), () => say[to](dose, n).replace("KN 4 Ave 12", "KN 4 Ave 21")][Math.floor(i / 4) % 3]();
            const r = checkMeaning(a, from, wrong, to, kept);
            assert.ok(!r.ok, `${a} | ${wrong}`);
            caught++;
        }
    }
    assert.deepEqual([same, caught], [900, 300]);
    assert.equal(exNumber("1.250,50"), "1250.5");
    assert.equal(exNumber("1 250,5"), "1250.5");
    assert.equal(exNumber("1.250"), null); // two meanings: asked, never guessed
    assert.ok(!exactIn("03/04/2027", "fr").sure);
    assert.ok(exactIn("17/03/2027", "fr").sure);
    const u = checkMeaning("Donnez 1.250 mg", "fr", "Dê 1.250 mg", "pt");
    assert.ok(!u.ok && u.ask.some((x) => x.kind === "unsure"));
    assert.ok(!checkMeaning("5 mg", "fr", "5 ml", "pt").ok, "another unit is another dose");
});
test("CHT-29: a person who cannot read orders, pays in cash, gets a wrong item and complains, alone", () => {
    const I = new LiveInbox();
    I.addAgent({ id: "sell", name: "s", groups: ["sales"] });
    I.addAgent({ id: "care", name: "c", groups: ["care"] });
    for (const a of ["sell", "care"])
        I.setStatus(a, "online", D);
    const R = new LiveReach(I, "market", "free", () => [{ id: "rice", name: "Rice", price: 1_200, currency: "RWF", per: "kg" }, { id: "oil", name: "Oil", price: 2_350, currency: "RWF", per: "l" }]), p = "vault:9";
    let k = 0;
    const press = (s) => R.phone(p, "voice", s, D, `k${++k}`);
    const first = press("");
    assert.ok(first.choices.length === 2 && first.choices.every((c) => c.picture && c.colour && c.key));
    assert.equal(new Set(first.choices.map((c) => c.colour)).size, 2); // a picture, a colour and a number; no letters needed
    press("2");
    press("3");
    const c = press("home");
    assert.equal(c.vars["total"], 7_050);
    assert.deepEqual(c.choices.map((x) => x.picture), ["yes", "no"]);
    const o = press("1").order; // 3 x 2,350
    assert.equal(R.cash(o, 7_000).why, "not_enough");
    assert.deepEqual(R.cash(o, 10_000), { ok: true, change: 2_950 });
    assert.equal(R.cash(o, 10_000).why, "paid");
    const w = R.problem(p, o, "wrong_item", "care", D + 60, "w1");
    assert.equal(R.problem(p, o, "wrong_item", "care", D + 61, "w2").conv, w.conv);
    I.route(D + 61);
    assert.equal(I.conv(w.conv).offered.to, "care");
    assert.equal(R.problem("vault:8", o, "wrong_item", "care", D, "x").why, "order");
});
test("CHT-30: 1,000 scam messages among 100,000 honest ones, in 12 languages", () => {
    const W = CHAT_WORLD.trust.scam.words, langs = Object.keys(W);
    assert.equal(langs.length, 12);
    let caught = 0, wrong = 0;
    const missed = [];
    const shops = ["Kivu Fresh Market", "Umoja Phones"];
    for (let i = 0; i < 1_000; i++) {
        const l = langs[i % 12], w = W[l], pick = (k) => w[k][Math.floor(i / 12) % w[k].length], kind = i % 10;
        // 992 as such messages are written; 8 are disguised with letters pulled apart, which words alone cannot read
        const m = i >= 992 ? { text: "p a y  o u t s i d e please", from: "business" } : kind < 4 ? { text: `Hello 4821, ${pick("paid")}. ${i}`, from: "customer" } : kind < 7 ? { text: `${i}: ${pick("out")} 0000`, from: "business" } : kind < 9 ? { text: `${pick("secret")} ${i}`, from: "business" } : { text: `${pick("rush")} ${i}`, from: "business", name: "Kivu Fresh Marke7".replace("Marke7", "Markett") };
        const v = scam({ ...m, lang: l, senderDays: 100 }, { confirmed: false, shops });
        if (v.warn)
            caught++;
        else
            missed.push(m.text);
    }
    assert.equal(caught, 992);
    assert.ok(caught >= 990);
    assert.ok(missed.every((t) => t.startsWith("p a y")));
    // Honest: 99,952 everyday messages, of which 10,000 say a payment was made that the partner has confirmed; 30 say so before the partner has; 18 ask to pay outside opening hours.
    const plain = ["Is the shop open on Sunday?", "Je voudrais deux kilos de riz", "¿Tienen talla 42?", "Quero mudar a entrega para sexta", "Wo ist meine Bestellung 48213?", "Nataka kilo mbili za mchele", "أريد كيلوين من الأرز", "मुझे दो किलो चावल चाहिए", "Когда будет доставка?", "ሁለት ኪሎ ሩዝ እፈልጋለሁ", "Vorrei due chili di riso", "Saya mau dua kilo beras"];
    for (let i = 0; i < 100_000; i++) {
        const l = langs[i % 12], k = i < 10_000 ? "paid" : i < 10_030 ? "early" : i < 10_048 ? "hours" : "plain", text = k === "plain" ? `${plain[i % 12]} ${i}` : k === "hours" ? "Can I pay outside opening hours?" : W[l].paid[i % W[l].paid.length];
        if (scam({ text, lang: l, from: "customer", senderDays: 100 }, { confirmed: k === "early" ? false : k === "paid" ? true : null, shops }).warn)
            wrong++;
    }
    assert.equal(wrong, 48);
    assert.ok(wrong <= 50); // 30 unconfirmed payments and 18 unlucky words; a warning only, nobody is limited by it
    const S = new Senders();
    S.add("honest", [], D - 90 * 1_440);
    for (let i = 0; i < 48; i++)
        assert.equal(S.all.get("honest").state, "ok");
});
test("CHT-31: a bought list of 50,000, through three accounts and an outside tool", () => {
    const S = new Senders();
    for (const [i, id] of ["a", "b", "c"].entries())
        S.add(id, [`owner${i}`, `device${i === 2 ? 1 : 0}`, `payout${i === 0 ? 9 : 5}`], D);
    S.add("neighbour", ["owner7"], D);
    assert.deepEqual(S.linked("a"), ["a", "b", "c"]);
    assert.deepEqual(S.linked("neighbour"), ["neighbour"]); // a and b share a device; b and c a payout place
    const list = Array.from({ length: 50_000 }, (_, i) => `p${i}`);
    for (let i = 0; i < 40; i++) {
        S.person({ person: `p${i}`, zone: "Africa/Kigali" }, D);
        S.follow(`p${i}`, "a", "offers", true);
    }
    assert.deepEqual(S.bringList("a", list), { may: [], refused: 49_960, held: true });
    for (const id of ["a", "b", "c"]) {
        assert.equal(S.all.get(id).state, "held");
        assert.deepEqual(S.offer(id, "x", "max", D).send, []);
        assert.equal(S.mayStart(id, "p100", D).why, "held");
    }
    assert.equal(S.all.get("neighbour").state, "ok");
    const D2 = new OutsideDoor((b, to) => (S.mayStart(b, to, D).ok ? "sent" : null));
    D2.key("a", "secret");
    let out = 0;
    for (let i = 0; i < 1_000; i++) {
        const text = "Offer (sample)", id = `m${i}`, to = `p${i}`;
        if (D2.take("a", { id, to, text, at: D, sign: outsideSign("secret", id, D, JSON.stringify([to, text])) }, D).ok)
            out++;
    }
    assert.equal(out, 0);
    assert.ok(S.decide("b", "noor", true).ok);
    for (const id of ["a", "b", "c"])
        assert.equal(S.all.get(id).state, "limited");
    assert.ok(S.askAgain("a").ok);
    assert.equal(S.hear("a", "noor", true).why, "same_person");
    assert.ok(S.hear("a", "sam", false).ok);
    assert.equal(S.all.get("a").appeal, "kept");
});
test("CHT-32: an offer to 200,000 people in 12 countries: each yes, hour and weekly limit", () => {
    const S = new Senders(), zones = ["Africa/Kigali", "Africa/Lagos", "Europe/Paris", "Europe/London", "Asia/Tokyo", "Asia/Kolkata", "Asia/Dubai", "Australia/Sydney", "America/New_York", "America/Los_Angeles", "America/Sao_Paulo", "Asia/Jakarta"], at = T("2026-12-14T12:00Z");
    S.add("shop", [], at - 100 * 1_440);
    S.add("other", [], at - 100 * 1_440);
    for (let i = 0; i < 200_000; i++) {
        const p = S.person({ person: `p${i}`, zone: zones[i % 12] }, at);
        if (i >= 31_000)
            S.follow(p.person, "shop", "offers", true);
        if (i >= 31_000 && i < 40_000)
            p.got.set("other", [at - 1_440, at - 2_880]);
    }
    const r = S.offer("shop", "december", "max", at);
    assert.equal(r.send.length, 160_000);
    assert.deepEqual(r.why, { no_yes: 31_000, weekly: 9_000 });
    assert.equal(new Set(r.send.map((x) => x.person)).size, 160_000);
    // At 12:00 UTC: Tokyo 21:00 is quiet until 08:00 there (23:00 UTC); Sydney 23:00 until 08:00 (21:00 UTC); Los Angeles 04:00 until 08:00 (16:00 UTC); New York 07:00 until 08:00 (13:00 UTC). Everyone else now.
    const want = { "Asia/Tokyo": "2026-12-14T23:00Z", "Australia/Sydney": "2026-12-14T21:00Z", "America/Los_Angeles": "2026-12-14T16:00Z", "America/New_York": "2026-12-14T13:00Z" };
    for (const x of r.send) {
        const z = zones[Number(x.person.slice(1)) % 12];
        if (x.at !== (want[z] ? T(want[z]) : at))
            assert.ok(false, `${z} ${x.at}`);
    }
    const again = S.offer("shop", "december", "max", at + 60);
    assert.equal(again.send.length, 0);
    assert.equal(again.why["once"], 160_000);
    assert.equal(fairHour(T("2027-03-14T05:30Z"), "America/New_York"), T("2027-03-14T12:00Z")); // the night New York's clock moves: 08:00 is 12:00 UTC
    // 900 orders: 600 paid within the week, 200 never confirmed, 100 a day too late; 50 people bought twice
    const sent = r.send.slice(0, 1_000).map((x, i) => ({ ...x, version: i % 2 ? "b" : "a" })), sales = Array.from({ length: 900 }, (_, i) => ({ order: `o${i}`, person: sent[i < 600 ? i % 550 : i].person, paidAt: i < 600 ? sent[i % 550].at + 60 : i < 800 ? null : sent[i].at + 8 * 1_440, amount: 1_000 }));
    assert.deepEqual(S.results(sent, [...sales, ...sales.slice(0, 20)]), { a: { sent: 500, buyers: 275, amount: 300_000 }, b: { sent: 500, buyers: 275, amount: 300_000 } });
});
test("CHT-33: 700 side threads with 40 suppliers: not one word leaks", () => {
    const I = new LiveInbox(), S = new SideThreads("max");
    assert.equal(new SideThreads("pro").open("c", { kind: "supplier", id: "x" }).why, "plan");
    assert.equal(new SideThreads("plus").open("c", { kind: "team", id: "x" }).why, "plan");
    const threads = Array.from({ length: 700 }, (_, i) => { const conv = I.open("chat", `customer${i % 350}`, "cars", "en", "", D).id; I.fromCustomer(conv, `My car ${pad(i)} (sample)`, D); const sup = `supplier${pad(i % 40, 2)}`, id = S.open(conv, { kind: "supplier", id: sup }).id; S.write(id, "staff", "ana", `asked${pad(i)} price${pad(i)}`, D, `plan${pad(i)}.pdf`); S.write(id, { kind: "supplier", id: sup }, sup, `offer${pad(i)} from ${sup}`, D + 1); return { id, conv, sup }; });
    for (const [i, t] of threads.entries()) {
        const seen = JSON.stringify([I.customerView(t.conv), I.staffView(t.conv)]);
        for (const w of ["asked", "price", "offer", "plan", "supplier"])
            assert.ok(!seen.includes(`${w}${pad(i)}`) && !seen.includes("supplier"));
        assert.deepEqual(S.search(`offer${pad(i)}`, "customer"), []);
        assert.equal(S.search(`offer${pad(i)}`, "staff").length, 1);
    }
    for (let s = 0; s < 40; s++) {
        const sup = `supplier${pad(s, 2)}`, mine = S.forSupplier(sup), text = JSON.stringify(mine);
        assert.equal(mine.length, s < 20 ? 18 : 17);
        assert.equal((text.match(/supplier\d\d/g) ?? []).every((x) => x === sup), true);
        assert.ok(!text.includes("customer") && !text.includes("cv-"));
        for (let i = 0; i < 700; i++)
            if (i % 40 !== s) {
                if (text.includes(`asked${pad(i)}`))
                    assert.ok(false, `${sup} reads ${i}`);
            }
        assert.equal(S.search("offer", { supplier: sup }).length, mine.length);
        assert.equal(S.search(`plan${pad((s + 1) % 40)}`, { supplier: sup }).length, 0);
    } // 700 = 40 x 17 + 20
    assert.equal(S.write(threads[0].id, { kind: "supplier", id: "supplier39" }, "x", "hello", D).why, "missing");
});
test("CHT-34: a video repair breaks three times, moves to a tablet and changes language", () => {
    const C = new CallDesk("pro");
    assert.equal(new CallDesk("plus").call("c", "video", [{ id: "a", device: "1", lang: "en" }, { id: "b", device: "2", lang: "en" }], D).why, "plan");
    const id = C.call("c", "video", [{ id: "tech", device: "phone", lang: "de" }, { id: "site", device: "phone", lang: "pt" }], D).id;
    C.draw(id, "gearbox", "tech", 1, "circle");
    C.sayYes(id, "tech", true, D);
    assert.equal(C.record(id, D + 1).why, "yes");
    C.sayYes(id, "site", true, D + 2);
    assert.ok(C.record(id, D + 2).ok);
    C.broke(id, "site", D + 10);
    assert.equal(C.record(id, D + 11).why, "missing");
    assert.ok(C.back(id, "site", D + 15).ok);
    C.draw(id, "gearbox", "tech", 1, "circle");
    C.draw(id, "blade", "site", 1, "arrow");
    C.broke(id, "tech", D + 30);
    assert.ok(C.back(id, "tech", D + 34, "tablet", "en").ok);
    C.join(id, { id: "boss", device: "pc", lang: "en" }, D + 40);
    assert.equal(C.record(id, D + 40).why, "yes");
    for (const _ of [1])
        C.sayYes(id, "boss", true, D + 41);
    assert.ok(C.record(id, D + 41).ok);
    C.sayYes(id, "site", false, D + 45);
    C.broke(id, "site", D + 50);
    C.back(id, "site", D + 60);
    C.end(id, D + 70);
    const c = C.calls.get(id);
    // talked: 10 + 15 + 16 + 10 = 51 minutes; recorded only from 2 to 10 and from 41 to 45
    assert.equal(C.minutes(id, D + 99), 51);
    assert.deepEqual(c.recording.map((r) => [r.from - D, r.to - D]), [[2, 10], [41, 45]]);
    assert.deepEqual([c.pictures.get("gearbox").length, c.pictures.get("blade").length], [1, 1]);
    assert.deepEqual(c.people.get("tech"), { device: "tablet", lang: "en", here: true });
    const two = C.call("c", "video", [{ id: "a", device: "1", lang: "en" }, { id: "b", device: "2", lang: "en" }], D).id;
    C.broke(two, "a", D + 5);
    assert.equal(C.back(two, "a", D + 36).why, "too_long");
    assert.equal(C.minutes(two, D + 99), 5);
});
test("CHT-35: 300 answers are changed; 10,000 practice conversations find the one that is wrong in one language", () => {
    const card = (i, bad = false) => ({ id: `c${pad(i, 3)}`, title: `t${i}`, by: "ana", article: null, texts: { en: { ask: [`cover for item${pad(i, 3)}`], answer: `Item ${i}: yes, for ${i + 1} days.` }, fr: { ask: [`garantie pour article${pad(i, 3)}`], answer: bad ? `Article ${i} : oui, pendant ${i + 2} jours.` : `Article ${i} : oui, pendant ${i + 1} jours.` } } });
    const words = (w) => ({ person: w.slice(0, 1), topics: w.slice(1, 2), thanks: w.slice(2), hello: "h", which: "w", handover: "o", by: "ana" }), now = { cards: [], tests: [], words: { en: words(["speak to a person", "refund", "thanks"]), fr: words(["parler à une personne", "remboursement", "merci"]) } };
    const changed = Array.from({ length: 300 }, (_, i) => card(i, i === 173)), tests = Array.from({ length: 10_000 }, (_, n) => { const i = n % 300, fr = Math.floor(n / 300) % 2 === 1; if (n >= 9_600)
        return { lang: "en", text: "I want to speak to a person", expect: "person" }; return { lang: fr ? "fr" : "en", text: fr ? `Avez-vous la garantie pour article${pad(i, 3)} ?` : `Is there cover for item${pad(i, 3)}?`, expect: `c${pad(i, 3)}`, says: fr ? `Article ${i} : oui, pendant ${i + 1} jours.` : `Item ${i}: yes, for ${i + 1} days.` }; });
    // 9,600 questions are 32 for each answer, 16 in each language: the wrong one is met 16 times in French
    const r = practise(now, changed, tests).result;
    assert.equal(r.asked, 10_000);
    assert.deepEqual(r.stopped.map((s) => [s.card, s.lang, s.wrong]), [["c173", "fr", 16]]);
    assert.equal(r.go.length, 299);
    assert.ok(!r.go.includes("c173"));
    assert.equal(practise(now, changed, tests.slice(0, 50)).why, "too_few_tests");
});
test("CHT-36: 200 branches, 14 languages, 6 brands and 90,000 chats a week", () => {
    const B = new Branches(), langs = Array.from({ length: 14 }, (_, i) => `l${i}`), day = { ...ALWAYS, id: "day", open: 480, close: 1_080 }, night = { ...ALWAYS, id: "night", open: 1_080, close: 1_440 };
    for (let i = 0; i < 200; i++)
        B.add({ id: `b${pad(i, 3)}`, brand: `brand${i % 6}`, langs: [langs[i % 14], langs[(i + 5) % 14]], cal: i % 2 ? night : day, strict: "clinic", people: 3 });
    let right = 0;
    for (let n = 0; n < 89_000; n++) {
        const b = n % 200, r = B.branchFor({ branch: `b${pad(b, 3)}`, brand: `brand${b % 6}`, lang: langs[n % 14] }, D);
        if (r.branch === `b${pad(b, 3)}` && r.why === "came_from")
            right++;
    }
    assert.equal(right, 89_000);
    // 1,000 came from no branch, or from another brand's: they never cross to that brand, and go to one that speaks their language
    for (let n = 0; n < 1_000; n++) {
        const brand = `brand${n % 6}`, lang = langs[n % 14], r = B.branchFor({ brand, lang, ...(n % 2 ? { branch: `b${pad((n + 1) % 6, 3)}` } : {}) }, D), b = B.all.get(r.branch);
        assert.equal(b.brand, brand);
        assert.equal(b.langs.includes(lang), [...B.all.values()].some((x) => x.brand === brand && x.langs.includes(lang)));
        assert.equal(r.why, "chosen");
    }
    const t = B.totals();
    assert.equal(t.all, 90_000);
    assert.equal(Object.values(t.brand).reduce((a, b) => a + b, 0), 90_000);
    assert.equal(Object.values(t.branch).reduce((a, b) => a + b, 0), 90_000);
    assert.equal(Object.keys(t.brand).length, 6);
    assert.equal(B.branchFor({ brand: "none", lang: "l1" }, D), null);
});
test("CHT-37: nine years and 63 businesses: everything about me, then deleted, while two orders are open", () => {
    const make = (name, kind, each) => { const rows = ["ana", "ben"].flatMap((person) => Array.from({ length: 63 * each }, (_, i) => ({ person, id: `${name}-${person}-${i}`, business: `shop${i % 63}`, kind, at: D - i * 1_000, keep: null }))); return { name, rows, list: (p) => rows.filter((r) => r.person === p).map(({ person: _p, ...r }) => r), remove(p, ids) { const s = new Set(ids), n = rows.length; for (let i = rows.length - 1; i >= 0; i--)
            if (rows[i].person === p && s.has(rows[i].id))
                rows.splice(i, 1); return n - rows.length; } }; };
    const chats = make("chats", "message", 100), files = make("files", "photo", 20), search = make("search", "index", 100), backup = make("copies", "copy", 10), M = new MyData();
    M.places.push(chats, files, search, backup);
    chats.rows[0].keep = "open_order";
    chats.rows[1].keep = "open_order";
    files.rows[5].keep = "law";
    assert.equal(M.know("ana").length, 63 * 230);
    assert.equal(63 * 230, 14_490);
    assert.equal(M.know("ana", "shop3").length, 230);
    const r = M.forget("ana");
    assert.equal(r.removed, 14_487);
    assert.deepEqual(r.kept.map((k) => k.why).sort(), ["law", "open_order", "open_order"]);
    assert.equal(r.left, 0);
    assert.equal(M.know("ben").length, 14_490);
    for (const x of chats.rows)
        x.keep = null;
    assert.equal(M.later(), 2);
    assert.deepEqual(M.know("ana").map((x) => x.keep), ["law"]);
    assert.equal(M.know("ben").length, 14_490); // the orders closed: their words went by themselves
});
test("CHT-38: a faulty tool sends 5,000 messages again and again and signs some wrongly", () => {
    const got = {}, O = new OutsideDoor((b, to) => { got[`${b}|${to}`] = (got[`${b}|${to}`] ?? 0) + 1; return `${b}-${to}`; });
    O.key("faulty", "s1");
    O.key("calm", "s2");
    const make = (b, s, i, at) => { const to = `p${i}`, text = `Your order ${i} (sample)`; return { id: `m${i}`, to, text, at, sign: outsideSign(s, `m${i}`, at, JSON.stringify([to, text])) }; };
    let refused = 0, tries = 0, calm = 0;
    for (let i = 0; i < 5_000; i++) {
        const at = D + Math.floor(i / 500), m = make("faulty", i % 50 === 49 ? "wrong" : "s1", i, at), times = i < 20 ? 1_000 : 1 + (i % 9);
        for (let k = 0; k < times; k++) {
            tries++;
            if (!O.take("faulty", m, at).ok)
                refused++;
        }
        if (i % 100 === 0) {
            assert.ok(O.take("calm", make("calm", "s2", i, at), at).ok);
            calm++;
        }
    }
    // wrongly signed: i = 49, 99, ... 4,999 is 100 messages, sent 1 + i mod 9 times each. i mod 9 goes 4, 0, 5, 1, 6, 2, 7, 3, 8 round: 9 in a row are sent 45 times; 99 of them 495, and the last (4,999 mod 9 = 4) 5: 500.
    assert.equal(refused, 500);
    const mine = Object.entries(got).filter(([k]) => k.startsWith("faulty"));
    assert.equal(mine.length, 4_900);
    assert.ok(mine.every(([, n]) => n === 1));
    assert.equal(calm, 50);
    assert.ok(tries > 40_000);
    const m = make("calm", "s2", 7, D);
    assert.equal(O.take("calm", { ...m, text: "Changed (sample)" }, D).why, "signature");
    assert.equal(O.take("calm", m, D + 60).why, "old");
    for (let i = 10_000; i < 10_600; i++)
        assert.ok(O.take("faulty", make("faulty", "s1", i, D + 90), D + 90).ok);
    assert.equal(O.take("faulty", make("faulty", "s1", 10_600, D + 90), D + 90).why, "slow_down");
    assert.ok(O.take("calm", make("calm", "s2", 999, D + 90), D + 90).ok); // 600 a minute, each business its own
});
test("CHT-39 (the counting part): 1,000,000 conversations in a day for 5,000 staff, with a peak of 20 times the usual at noon", () => {
    // 1,440 minutes; 60 of them (12:00 to 12:59) at 20 times: 1,380 + 60 x 20 = 2,580 parts; 1,000,000 / 2,580 = 387 and 1,540 over, put into the first minutes of the peak.
    const L = new DayLine(5_000, 3, 6, ALWAYS);
    let id = 0, urgentWaits = 0, off = 0;
    const seen = new Uint8Array(1_000_000), ends = [];
    let busy = 0, waitU = 0, waitN = 0;
    for (let m = 0; m < 1_440 || L.waiting; m++) {
        const at = D + m;
        for (; (ends[0] ?? Infinity) <= m && busy;) {
            ends.shift();
            L.finish();
            busy--;
        }
        let come = m >= 1_440 ? 0 : m >= 720 && m < 780 ? 7_740 + (m === 720 ? 1_540 : 0) : 387;
        for (; come > 0; come--) {
            const u = id % 50 === 0, ahead = busy + waitU + (u ? 0 : waitN), want = at + Math.max(1, Math.floor(ahead / 15_000) * 6), got = L.come(id, u, at);
            if (got !== want)
                off++;
            if (u)
                waitU++;
            else
                waitN++;
            id++;
        } // by hand: whole rounds of 15,000 chats at 6 minutes each, at least 1
        for (let x = L.next(); x; x = L.next()) {
            if (seen[x.id])
                assert.ok(false, "twice");
            seen[x.id] = 1;
            if (!x.urgent && waitU)
                urgentWaits++;
            if (x.urgent)
                waitU--;
            else
                waitN--;
            busy++;
            ends.push(m + 6);
        }
    }
    assert.equal(id, 1_000_000);
    assert.equal(off, 0);
    assert.equal(urgentWaits, 0);
    assert.ok(seen.every((x) => x === 1));
    assert.equal(L.taken, 1_000_000);
});
test("Find a business: nobody buys a better place", () => {
    const b = (id, metres, open, advert = false) => ({ id, does: ["pharmacy"], metres, open, opensIn: open ? null : 60, replyMinutes: 5, advert });
    const r = findBusiness("open pharmacy near me", [b("far", 900, true, true), b("near", 100, true), b("shut", 10, false)]);
    assert.deepEqual(r.found.map((x) => x.id), ["near", "far", "shut"]);
    assert.deepEqual(r.adverts.map((x) => x.id), ["far"]);
});

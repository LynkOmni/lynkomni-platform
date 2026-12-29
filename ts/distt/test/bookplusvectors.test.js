/** Rules, last-minute offers, passes, gifts, questions and reviews of LynkBooking: the page and the cloud give the same answer to every act (contract/vectors/booking-plus.v1.json, made from core/bookings_plus.py). */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { LiveBooking } from "../src/booklive.js";
import { LiveBookingPlus } from "../src/bookplus.js";
const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/booking-plus.v1.json", import.meta.url).pathname, "utf8"));
const plain = (x) => JSON.parse(JSON.stringify(x));
for (const [n, c] of V.cases.entries())
    test(`every act in ${c.zone}`, () => {
        let t = 0, code = 0;
        const S = (a) => a, N = (a) => a, dg = (x) => `d:${x}`;
        const L = new LiveBooking(Object.entries(V.people).map(([id, role]) => ({ id, role })), () => t, { code: () => `C${++code}`, digest: dg }), X = new LiveBookingPlus(L, dg);
        const DO = {
            add_place: (a) => L.addPlace(S(a[0]), S(a[1]), S(a[2])), add_unit: (a) => L.addUnit({ place: S(a[0]), name: S(a[1]), kind: a[2], by: S(a[3]), fits: N(a[4]), hours: a[5] }),
            add_service: (a) => L.addService({ by: S(a[0]), place: S(a[1]), name: S(a[2]), way: a[3], kind: a[4], price: N(a[5]), currency: S(a[6]), ...a[7] }),
            add_session: (a) => L.addSession({ by: S(a[0]), service: S(a[1]), from: N(a[2]), ...(a[3] === null ? {} : { minutes: N(a[3]) }), room: N(a[4]), ...(a[5] ? { seats: a[5] } : {}) }),
            hold: (a) => L.hold(S(a[0]), a[1], { customer: S(a[2]), source: a[3] }), book: (a) => L.book(S(a[0])), paid: (a) => L.paid(S(a[0]), N(a[1]), S(a[2])), cancel: (a) => L.cancel(S(a[0]), a[1], S(a[2])), door: (a) => L.door(S(a[0]), S(a[1]), S(a[2])),
            set_rules: (a) => X.setRules(S(a[0]), a[1], S(a[2])), set_last: (a) => X.setLast(S(a[0]), N(a[1]), N(a[2]), S(a[3])), prices: (a) => X.prices(S(a[0]), S(a[1]), N(a[2]), N(a[3]), N(a[4])),
            repeat: (a) => X.repeat(S(a[0]), a[1], { every: N(a[2]), times: N(a[3]), customer: S(a[4]), source: a[5], all: !!a[6] }),
            sell_pass: (a) => X.sellPass({ name: S(a[0]), services: a[1], uses: N(a[2]), days: N(a[3]), price: N(a[4]), currency: S(a[5]), customer: S(a[6]), by: S(a[7]) }), pass_paid: (a) => X.passPaid(S(a[0]), N(a[1]), S(a[2])), use_pass: (a) => X.usePass(S(a[0]), S(a[1])),
            gift: (a) => X.gift({ amount: N(a[0]), currency: S(a[1]), days: N(a[2]), code: S(a[3]) }), gift_paid: (a) => X.giftPaid(S(a[0]), N(a[1]), S(a[2])), use_gift: (a) => X.useGift(S(a[0]), S(a[1]), a[2] ?? undefined), gift_back: (a) => X.giftBack(S(a[0]), S(a[1])),
            read_calendar: (a) => X.readCalendar(S(a[0]), S(a[1]), S(a[2]), S(a[3])), set_form: (a) => X.setForm(S(a[0]), a[1], S(a[2])), answer: (a) => X.answer(S(a[0]), N(a[1]), S(a[2]), S(a[3])), missing: (a) => X.missing(S(a[0])), review: (a) => X.review(S(a[0]), N(a[1]), a[2], S(a[3])), reply: (a) => X.reply(S(a[0]), S(a[1]), S(a[2])), stars: (a) => X.stars(S(a[0])),
        };
        c.steps.forEach((s, i) => {
            t = s.t;
            assert.deepEqual(plain(DO[s.do](structuredClone(s.args)) ?? null), s.out, `case ${n}, step ${i}: ${s.do} ${JSON.stringify(s.args)}`);
            if (s.all)
                assert.deepEqual(plain({ bookings: L.bookings.map((b) => [b.id, b.state, b.pass, b.owed_back, L.paidIn(b)]), left: X.passes.map((p) => [p.id, X.usesLeft(p.id)]), busy: L.busy.length, gifts: X.gifts.map((g) => [g.id, g.amount, g.paid, g.used, g.until]), stars: L.services.map((x) => x.id).sort().map((x) => X.stars(x)) }), s.all, `case ${n}, step ${i}: everything`);
        });
    });

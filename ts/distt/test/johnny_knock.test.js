/** Johnny's crash tasks SEN-21 and SEN-22 (LynkSentry alone; build section 7B). Invented readings of invented drivers, five a second;
 *  every expected figure is worked by hand beside it. They show the rules, not how a real phone feels a real crash. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveKnock } from "../src/crashsense.js";
import { LiveSentry } from "../src/sentrylive.js";
import { mlCrash } from "../src/movelinks.js";
const PEOPLE = [{ id: "olga", role: "owner" }, { id: "max", role: "manager" }, ...Array.from({ length: 60 }, (_, i) => ({ id: `d${i}`, role: "driver" }))];
test("SEN-21: sixty drivers, a day of bumps, falls and hard brakes, and three crashes", () => {
    const clock = { s: 0 }, sentry = new LiveSentry(PEOPLE, () => clock.s);
    let asked = 0;
    for (let i = 0; i < 60; i++) {
        let t = 0;
        const who = `d${i}`, k = new LiveKnock({ raise: (a) => mlCrash(sentry, { id: `${who}-${a.id}`, about: who, t: Math.floor(a.t / 1000), answered_ok: false }).ok });
        k.turn(true);
        const run = (n, pull, speed) => { for (let j = 0; j < n; j++) {
            t += 200;
            clock.s = Math.floor(t / 1000);
            k.read({ t, pull, speed_mms: speed });
        } };
        for (let hour = 0; hour < 8; hour++) {
            run(100, 1_000, 16_000);
            run(1, 4_500 + i * 10, 16_000);
            run(110, 1_000, 15_000); // a pothole at 58 km an hour: it drives on
            run(60, 1_000, 16_000);
            run(3, 3_600, 9_000);
            run(60, 1_000, 0); // a hard stop at a light: under the line
            run(60, 1_000, 0);
            run(3, 90, 0);
            run(1, 11_000, 0);
            run(60, 1_000, 0); // the phone falls while the van stands
        }
        if (i < 3) {
            run(100, 1_000, 18_000);
            run(1, 7_000, 18_000);
            run(30, 1_000, 0);
            assert.ok(k.now_asking, who);
            if (i === 0)
                k.answer(t, true);
            else if (i === 1)
                k.answer(t, false);
            else
                for (let s = 0; s < 61; s++) {
                    t += 1000;
                    clock.s = Math.floor(t / 1000);
                    k.tick(t);
                }
        }
        asked += k.asks.length;
        assert.equal(k.asks.length, i < 3 ? 1 : 0, who);
    }
    assert.equal(asked, 3, "of 60 x 8 x 3 = 1 440 other knocks none");
    assert.deepEqual(sentry.incidents.map((i) => [i.about, i.kind, i.level]), [["d1", "crash", "urgent"], ["d2", "crash", "urgent"]], "d0 is fine, and nobody is told");
    assert.ok(!JSON.stringify(sentry).includes("d0-"));
});
test("SEN-22: a crash at night with no internet waits on the phone, goes when a link is back, and a person closes it", () => {
    let t = 0, link = false;
    const told = [], sentry = new LiveSentry(PEOPLE, () => Math.floor(t / 1000), (to) => { told.push(to); });
    sentry.chain = ["max", "olga"];
    const find = (a) => sentry.incidents.find((i) => i.alarms.some((x) => x.id === `crash:${a.id}`)), k = new LiveKnock({ raise: (a) => link && mlCrash(sentry, { id: a.id, about: "d7", t: Math.floor(a.t / 1000), answered_ok: false }).ok, fine: (a) => { const i = find(a); return link && !!i && sentry.heard(i.id, "d7").ok; } });
    k.turn(true);
    const run = (n, pull, speed) => { for (let j = 0; j < n; j++) {
        t += 200;
        k.read({ t, pull, speed_mms: speed });
    } }, wait = (s) => { for (let j = 0; j < s; j++) {
        t += 1000;
        k.tick(t);
        sentry.tick();
    } };
    run(100, 1_000, 22_000);
    run(1, 9_000, 22_000);
    run(26, 1_000, 0);
    const a = k.now_asking;
    assert.equal(a.t, 20_200, "101 readings of 200 ms");
    wait(60);
    assert.equal(a.what, "silent");
    wait(600);
    assert.equal(sentry.incidents.length, 0, "ten minutes in a valley");
    link = true;
    wait(1);
    const i = sentry.incidents[0];
    assert.equal(i.alarms[0].t, 20, "with the time of the crash, not of the link");
    assert.equal(told[0], "max");
    assert.ok(sentry.hasIt(i.id, "max").ok);
    assert.ok(k.fineAfterAll(t));
    assert.equal(i.closed, null);
    assert.equal(i.steps.at(-1).what, "safe");
    assert.ok(sentry.close(i.id, "max", "resolved", "Spoke with him").ok);
    wait(30);
    assert.equal(sentry.incidents.length, 1, "nothing goes twice");
});

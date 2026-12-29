import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { OcFull, ocDayHours, ocLevel, ocSlots, ocSummary, ocWeekday } from "../src/occupancylive.js";
const C = JSON.parse(readFileSync(new URL("../../../contract/vectors/occupancy.v1.json", import.meta.url), "utf8"));
test("the same answers as the Python reference", () => {
    for (const [s, st, now, want] of C.hours)
        assert.deepEqual([...ocDayHours(s, st, now)].map(([h, v]) => [h, ...v]).sort((a, b) => a[0] - b[0]), want);
    for (const [d, room, want] of C.summaries)
        assert.deepEqual(ocSummary(d, room), want);
    for (const [n, m, want] of C.levels)
        assert.equal(ocLevel(n, m), want, `${n} of ${m}`);
    for (const [tz, day, want] of C.zones)
        assert.deepEqual(ocSlots(tz, day), want, tz);
});
const H = 3600, DAY = 86_400, D0 = 20_828, NOW = D0 * DAY + 10 * H;
const L = { t: (k, v = {}) => `${k} ${Object.values(v).join(" ")}`.trim(), locale: "en-GB", dir: "ltr", place: "Shop", sample: false };
const make = (stays) => new OcFull({ now: () => NOW * 1000, tz: () => "UTC", stays: () => stays });
test("now, a usual week and the number that is enough", () => {
    assert.equal(new Date(D0 * DAY * 1000).getUTCDay(), (ocWeekday(D0) + 1) % 7);
    const st = [[NOW - H, null], [NOW - 17 * H, null], [NOW - 2 * H, NOW - H]];
    for (const back of [7, 14, 21])
        for (let i = 0; i < back / 7 + 1; i++)
            st.push([(D0 - back) * DAY + 9 * H, (D0 - back) * DAY + 12 * H]);
    const o = make(st), s = ocSummary(o.days(), null), w = ocWeekday(D0);
    assert.equal(o.inside(), 1, "an open stay counts for at most 16 hours");
    assert.equal(s.week[w][9], 3, "2, 3 and 4 people: usually 3");
    assert.equal(s.week[w][13], 0);
    assert.equal(s.week[(w + 1) % 7][9], null);
    assert.equal(s.top[0], 4);
    assert.equal(o.hoursOf(D0)[8], 2, "the forgotten check-out still counts until 9, 16 hours after it began");
    assert.equal(o.hoursOf(D0)[11], undefined, "an hour to come has no number");
});
test("the most people allowed is typed by the business and only warns", () => {
    const o = make([[NOW - H, null], [NOW - H, null], [NOW - H, null]]);
    for (const bad of ["0", "-1", "2.5", "ten", "1000000"]) {
        o.input("oc:room", bad);
        o.act("oc:save", () => L);
        assert.ok(o.wrong, bad);
        assert.match(o.html(L), /oc_e_room/);
        assert.match(o.html(L), new RegExp(`value="${bad}"`));
    }
    o.input("oc:room", " 2 ");
    o.act("oc:save", () => L);
    assert.equal(o.room, 2);
    assert.match(o.html(L), /oc_l_over/);
    o.input("oc:room", "٤");
    o.act("oc:save", () => L);
    assert.equal(o.room, 4);
    assert.match(o.html(L), /oc_l_busy/);
    o.input("oc:room", "");
    o.act("oc:save", () => L);
    assert.equal(o.room, null);
    assert.doesNotMatch(o.html(L), /oc_l_/);
});
test("too few days say so, and a copy holds the screen's own figures", () => {
    assert.match(make([]).html(L), /oc_few/);
    const d = make([[NOW - H, null]]).doc(L), t = d.sections[1].table;
    assert.deepEqual(t.rows.map((r) => r[8]), ["1", "1"].slice(0, t.rows.length));
    assert.equal(t.head.length, 9);
});

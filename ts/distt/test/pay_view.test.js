/** LynkHR's payroll page (ts/src/payview.ts) by its own buttons: a run goes from the page to LynkAcc and is paid, an open shift is
 *  posted by a button of its own, and a run in another currency shows that currency. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { PayView, moneyIn } from "../src/payview.js";
import { WorkforceView } from "../src/workforceview.js";
import { TRIP_HOURS } from "../src/triphours.js";
import { LiveBooks } from "../src/acclive.js";
const t = (k) => k, money = (n) => `€${n}`;
test("the payroll page posts a run to LynkAcc and marks it paid; posting an open shift is another button", () => {
    const books = new LiveBooks([{ id: "owner", role: "owner" }, { id: "acc", role: "manager" }]);
    books.gl.entity = { ...books.gl.entity, currency: "EUR" };
    const wf = new WorkforceView({ t, money, icon: () => "", today: "2027-02-10", currency: () => "EUR" }), v = new PayView({ t, money, icon: () => "", today: "2027-02-10", wf, books: () => books });
    assert.ok(v.act("wk:py:sample"));
    const id = v.P.runs[0].id;
    assert.equal(v.P.runs[0].state, "approved");
    const page = v.draw("hr_payroll");
    assert.ok(page.includes(`data-act="wk:py:post:${id}"`));
    assert.ok(v.draw("hr_time").includes('data-act="wk:py:postopen"'));
    const shifts = v.P.openShifts.length;
    v.act(`wk:py:post:${id}`);
    assert.equal(v.P.runs[0].state, "posted", "the run, not an open shift");
    assert.equal(v.P.openShifts.length, shifts);
    assert.ok(books.approvePending(v.P.runs[0].journal, "acc").ok);
    v.act(`wk:py:send:${id}`);
    v.act(`wk:py:confirm:${id}`);
    assert.equal(v.P.runs[0].state, "paid");
    for (const [k, x] of [["osd", "2027-02-12"], ["oss", "09:00"], ["ose", "17:00"], ["osb", "30"]])
        v.input(`wk:py:f:${k}`, x);
    v.act("wk:py:postopen");
    assert.equal(v.P.openShifts.length, shifts + 1);
});
test("money in another currency is written with its own code and decimals", () => {
    assert.equal(moneyIn(money, 12_345, "EUR", "EUR"), "€12345");
    assert.equal(moneyIn(money, 12_345, "USD", "EUR"), "USD 123.45");
    assert.equal(moneyIn(money, -12_345, "JPY", "EUR"), "-JPY 12345");
});
test("link motion-hr: the trips fill in the timesheet table, the person changes a day, and only then it is sent", () => {
    const wf = new WorkforceView({ t, money, icon: () => "", today: "2027-02-10", currency: () => "EUR" }), v = new PayView({ t, money, icon: () => "", today: "2027-02-10", wf, books: () => new LiveBooks([{ id: "owner", role: "owner" }]) });
    v.act("wk:py:sample");
    assert.doesNotMatch(v.draw("hr_time"), /wk:py:trips/, "LynkHR alone has no such button");
    const asked = [];
    TRIP_HOURS.ask = (name, monday) => { asked.push(`${name}|${monday}`); return monday === "2027-02-01" ? [{ day: "2027-02-01", minutes: 465 }, { day: "2027-02-02", minutes: 360 }] : []; };
    try {
        const person = wf.E.scope(wf.who, "2027-02-10").find((p) => !v.P.sheets.some((s) => s.person === p.id && s.week === "2027-02-01")), had = v.P.sheets.length;
        assert.match(v.draw("hr_time"), /wk:py:trips/);
        v.input("wk:py:f:tsp", person.id);
        v.act("wk:py:trips");
        assert.equal(v.note?.text, "pay_why_week");
        v.input("wk:py:f:tsw", "2027-01-25");
        v.act("wk:py:trips");
        assert.equal(v.note?.text, "py_no_trips");
        v.input("wk:py:f:tsw", "2027-02-01");
        v.act("wk:py:trips");
        assert.ok(v.note?.ok);
        assert.equal(asked.at(-1), `${person.name}|2027-02-01`);
        assert.deepEqual(v.tg.rows.map((r) => [r["day"], r["hours"]]), [["2027-02-01", "7:45"], ["2027-02-02", "6:00"]]);
        assert.equal(v.P.sheets.length, had, "nothing is sent by itself");
        v.tg.rows[1]["hours"] = "6:30";
        v.act("wk:py:sheet");
        assert.equal(v.P.sheets.length, had + 1, v.note?.text);
        assert.deepEqual(v.P.sheets.at(-1).lines.map((l) => l.minutes), [465, 390]);
    }
    finally {
        TRIP_HOURS.ask = null;
    }
});

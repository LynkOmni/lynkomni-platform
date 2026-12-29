import test from "node:test";
import assert from "node:assert/strict";
import { MyWork, mwAhead, mwHalf } from "../src/mywork.js";
import { mwSample } from "../src/worksample.js";
import { MW_SAMPLE } from "../src/worksample.generated.js";
const make = (today = "2026-06-01") => { const S = { today: MW_SAMPLE.today, view: MW_SAMPLE.view }, st = { on: true }; const M = new MyWork({ t: (k, v) => `${k}${v ? JSON.stringify(v) : ""}`, lang: () => "en", today: () => today, prefix: "mw:", online: () => st.on, chip: (s) => `[${s}]`, later: () => undefined, draw: () => undefined }, mwAhead(S, today)); return { M, st }; };
test("the sample is what the real LynkHR engines give (node tools/work_sample.mjs)", () => { assert.deepEqual(JSON.parse(JSON.stringify(mwSample())), JSON.parse(JSON.stringify(MW_SAMPLE))); });
test("the view never carries a colleague's leave or pay, and moves ahead by whole weeks", () => {
    const v = make("2026-12-25").M.v;
    assert.deepEqual(Object.keys(v.colleagues[0]).sort(), ["id", "name"]);
    assert.ok(v.shifts[0].day >= "2026-12-25");
    assert.equal(new Date(v.shifts[0].day).getUTCDay(), 2, "still a Tuesday");
    assert.doesNotMatch(JSON.stringify(v), /budget|yearly|EUR/);
});
test("days asked for are working days without holidays, in halves", () => {
    const v = make().M.v; // Monday to Saturday; Friday 5 June is a holiday
    assert.equal(mwHalf(v, "2026-06-01", "2026-06-07"), 10);
    assert.equal(mwHalf(v, "2026-06-01", "2026-06-07", true), 9);
    assert.equal(mwHalf(v, "2026-06-05", "2026-06-05"), 0);
    assert.equal(mwHalf(v, "2026-06-07", "2026-06-01"), 0);
});
test("asking for time off: checked against what is left, never twice for a day, and offline it waits", () => {
    const { M, st } = make();
    const ask = (from, to) => { M.input("mw:from", from); M.input("mw:to", to); M.act("mw:ask"); return M.html(); };
    assert.match(M.html(), /mw_left\{&quot;n&quot;:&quot;16&quot;\}/);
    assert.match(ask("2026-06-05", "2026-06-05"), /wf_why_no_days/);
    assert.match(ask("2026-07-10", "2026-07-13"), /mw_why_overlap/);
    assert.match(ask("2026-08-03", "2026-08-31"), /mw_why_left/);
    assert.match(ask("2026-05-01", "2026-05-02"), /wf_why_day/);
    st.on = false;
    assert.match(ask("2026-08-03", "2026-08-08"), /state_offline_body/);
    assert.match(M.html(), /\[queued\]/);
    assert.match(M.html(), /mw_left\{&quot;n&quot;:&quot;10&quot;\}/);
    st.on = true;
    M.act("mw:cancel:new-1");
    assert.match(M.html(), /mw_left\{&quot;n&quot;:&quot;16&quot;\}/);
});
test("shifts: take an open one, offer one's own, answer a colleague", () => {
    const { M } = make();
    M.act("mw:take:OPN-1001");
    assert.match(M.html(), /py_ok_claimed/);
    assert.doesNotMatch(M.html(), /mw:take:OPN/);
    M.act("mw:give:SHF-1001");
    M.input("mw:who", M.v.colleagues[1].id);
    M.act("mw:offer:SHF-1001");
    assert.match(M.html(), /mw_offered_to\{&quot;name&quot;:&quot;Ama/);
    assert.match(M.html(), /mw_asks/);
    M.act("mw:no:SWP-1001");
    assert.doesNotMatch(M.html(), /mw_asks/);
});

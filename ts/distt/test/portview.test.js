/** LynkProj's portfolio pages (ts/src/portview.ts): every page draws empty and with the sample, every word it asks for exists in
 *  web/work, a team member sees no money, and the buttons go through the engine's rules (nobody approves their own bill). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PortView, PORT_PAGES, PORT_DOORS } from "../src/portview.js";
const EN = JSON.parse(readFileSync(new URL("../../../web/work/strings.en.json", import.meta.url), "utf-8"));
const OF = JSON.parse(readFileSync(new URL("../../../web/office/strings.en.json", import.meta.url), "utf-8"));
const asked = new Set();
const t = (k, v) => { asked.add(k); let s = EN[k] ?? OF[k] ?? `!!${k}`; for (const [a, b] of Object.entries(v ?? {}))
    s = s.split(`{${a}}`).join(String(b)); return s; };
const mk = () => new PortView({ t, money: (n) => `$${(n / 100).toFixed(2)}`, icon: () => "", today: "2027-03-01" });
test("portfolio pages draw empty and with the sample, with no missing words", () => {
    const v = mk();
    for (const p of PORT_PAGES)
        assert.match(v.draw(p), /data-act="wk:po:sample"/);
    assert.equal(v.act("wk:po:sample"), true);
    for (const who of ["po-own", "po-pm", "po-fin", "po-ana"]) {
        v.input("wk:po:who", who);
        for (const pick of v.P.projects.map((p) => p.id)) {
            v.input("wk:po:pick", pick);
            for (const p of PORT_PAGES) {
                const h = v.draw(p);
                assert.ok(!h.includes("!!"), `${p} ${who}: ${h.match(/!![a-z_0-9]+/)?.[0]}`);
                assert.ok(!/undefined|NaN/.test(h), p);
            }
        }
    }
    for (const who of ["po-own", "po-ana"]) {
        v.input("wk:po:who", who);
        for (const d of PORT_DOORS) {
            const h = v.door(d, d);
            assert.ok(!h.includes("!!") && !/undefined|NaN/.test(h), `${d} ${who}`);
        }
    }
    v.input("wk:po:who", "po-own");
    assert.match(v.door("acc_projects", "x"), /Total/);
    assert.match(v.door("hr_projects", "x"), /Ben/);
    assert.deepEqual([...asked].filter((k) => !(k in EN) && !(k in OF)), []);
});
test("a team member sees no rates or margins; billing goes through the rules", () => {
    const v = mk();
    v.act("wk:po:sample");
    v.input("wk:po:who", "po-ana");
    assert.match(v.draw("pj_money"), /only to managers and finance/);
    assert.ok(!v.draw("pj_portfolio").includes("Forecast margin"));
    // The fixed-price project: its first schedule line is due.
    const p2 = v.P.project("P-02").id;
    v.input("wk:po:pick", p2);
    v.input("wk:po:who", "po-pm2");
    assert.match(v.draw("pj_billing"), /Total \$10000\.00/);
    v.act("wk:po:bill");
    assert.equal(v.note?.ok, true);
    const bill = v.P.bills[0];
    v.act(`wk:po:billyes:${bill.id}`);
    assert.equal(v.note?.ok, false); // the person who prepared it
    v.input("wk:po:who", "po-fin");
    v.act(`wk:po:billyes:${bill.id}`);
    assert.equal(v.P.bills[0].state, "approved");
    assert.match(v.draw("pj_billing"), /Record the invoice number/);
    // Adding tasks by the table: one good row and one bad row; the bad one stays with its reason.
    v.input("wk:po:who", "po-pm2");
    v.draw("pj_plan");
    v.input("wk:po:grid:pot:0:name", "Review");
    v.input("wk:po:grid:pot:0:days", "3");
    v.act("wk:po:grid:pot:add");
    v.input("wk:po:grid:pot:1:name", "Broken");
    v.input("wk:po:grid:pot:1:days", "x");
    v.act("wk:po:tasks");
    assert.equal(v.P.tasks.filter((x) => x.project === p2).length, 2);
    assert.equal(v.tg.rows.length, 1);
    assert.equal(v.tg.rows[0]["name"], "Broken");
});

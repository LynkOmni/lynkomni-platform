/** The Control Center's watch agrees with core/control_watch.py on every step, and its parts open only for their roles. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { ControlWatch, cwJudge, cwTotals } from "../src/controlwatch.js";
import { cpAct, cpBarHtml, cpFindsHtml, cpHealthHtml, cpNamesHtml, cpParts } from "../src/controlview.js";
const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/control-watch.v1.json", import.meta.url), "utf8"));
const L = { t: (k, v = {}) => `${k}${Object.keys(v).length ? `(${Object.values(v).join("|")})` : ""}`, esc: (s) => s, lang: "en", name: (i) => i, plain: (i) => `plain ${i}`, language: (c) => c };
test("every step of every run", () => { let n = 0; for (const run of V.runs) {
    const w = new ControlWatch();
    for (const s of run) {
        assert.deepEqual(s.rows.map(cwJudge), s.judged);
        assert.deepEqual(w.look(s.rows), { told: s.told, over: s.over });
        assert.deepEqual([...w.open].sort(), s.open);
        n += 1;
    }
} assert.ok(n >= 19); });
test("totals: only the last days, only from 5 up, most first", () => { assert.deepEqual(cwTotals({ "2026-12-01": { a: 50 }, "2026-12-20": { b: 3, c: 4, d: 7 }, "2026-12-21": { b: 2, a: 7 } }, "2026-12-10", 5), [{ key: "a", n: 7 }, { key: "d", n: 7 }, { key: "b", n: 5 }]); });
test("parts by role: how things stand is the owner's own", () => {
    assert.deepEqual(cpParts("feedback_staff"), ["feedback", "finds", "names"]);
    assert.equal(cpParts("owner").length, 13);
    assert.deepEqual(cpParts("assist_staff"), ["assist"]);
    assert.deepEqual(cpParts("cashier"), []);
    assert.equal(cpBarHtml(L, "cashier", "feedback"), "");
    assert.equal(cpAct("feedback_lead", "cp:part:health"), null);
    assert.equal(cpAct("owner", "cp:part:health"), "health");
    assert.equal(cpAct("owner", "cc:tab:week"), null);
});
test("the screens: a fall is said with both weeks, too few shows no figure, and a word keeps its language", () => {
    const d = { min: 5, names: [{ key: "stat", n: 34 }], finds: [{ key: "sw\tmshahara", n: 11 }], rows: [{ kind: "revenue", id: "all", now: { cents: 80_000_00, businesses: 9 }, before: { cents: 100_000_00, businesses: 9 } }, { kind: "partner", id: "P2", now: { good: 1, all: 3 }, before: { good: 0, all: 0 } }] };
    const h = cpHealthHtml(L, d);
    assert.match(h, /cp_a_low\(cp_revenue\|\$80,000\|\$100,000\)/);
    assert.match(h, /P2<\/span><span>cp_few/);
    assert.doesNotMatch(h, /33/);
    assert.match(cpNamesHtml(L, d), /stat<\/strong> · plain stat.*cp_asked\(34\)/);
    assert.match(cpFindsHtml(L, d), /lang="sw">mshahara/);
    assert.match(cpFindsHtml(L, { ...d, finds: [] }), /cc_none/);
});

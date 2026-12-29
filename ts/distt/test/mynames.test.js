import assert from "node:assert/strict";
import { test } from "node:test";
import { MyNames } from "../src/mynames.js";
const DAY = 86400, T0 = 1_800_000_000;
const page = (o = {}) => new MyNames({ t: (k, v) => k + (v ? JSON.stringify(v) : ""), icon: () => "", lang: () => "en", prefix: "mn:", online: () => o.online ?? true, now: () => T0, chip: (s) => `[${s}]`, later: (f) => f() }, { history: [["Grace", T0 - (o.age ?? 100) * DAY]], latin: "", username: "grace.k", legal: "Grace Uwase", signedUp: T0 - (o.age ?? 100) * DAY, checked: o.checked ?? false, mark: false, went: [{ use: "employment", at: T0 }, { use: "marketing", at: T0 }], asked: null, partner: o.partner ?? true });
test("your names: three changes in 30 days, the earlier name for a while, and the rules of a name", () => {
    const m = page();
    for (const n of ["Gracie", "Gigi", "Gee"]) {
        m.act("mn:display");
        m.input("mn:display", n);
        m.act("mn:savedisplay");
        assert.equal(m.display(), n);
    }
    assert.match(m.html(), /wy_nm_too_often/);
    assert.match(m.html(), /wy_nm_was.*Gigi/);
    assert.doesNotMatch(m.html(), /data-act="mn:display"/);
    const b = page();
    b.act("mn:display");
    b.input("mn:display", "grace@example.org");
    b.act("mn:savedisplay");
    assert.match(b.html(), /wy_display_contact/);
    assert.equal(b.display(), "Grace");
});
test("the legal name: a typo in the first week, then only the partner", () => {
    const w = page({ age: 7 });
    w.act("mn:legal");
    w.input("mn:legal", "Grace Uwaze");
    w.act("mn:savelegal");
    assert.equal(w.d.legal, "Grace Uwaze");
    assert.equal(w.d.went.length, 2);
    const m = page({ age: 8 });
    m.act("mn:legal");
    m.input("mn:legal", "Grace 2");
    m.act("mn:savelegal");
    assert.match(m.html(), /wy_legal_no_digits/);
    m.input("mn:legal", "Grace Keza");
    m.act("mn:savelegal");
    assert.deepEqual([m.d.legal, m.d.went.length, m.d.checked], ["Grace Keza", 3, true]);
    assert.match(page({ partner: false }).html(), /wy_nm_soon/);
    const h = page().html();
    assert.match(h, /wy_nm_to_employer/);
    assert.doesNotMatch(h, /marketing/);
    const c = page({ checked: true });
    c.act("mn:mark");
    assert.match(c.html(), /wy_nm_checked/);
    const o = page({ checked: true, online: false });
    o.act("mn:mark");
    assert.equal(o.d.mark, false);
});

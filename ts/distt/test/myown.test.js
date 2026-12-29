/** A person's own picture choices, ideas, ratings, early access and the leaving question (build section 7; ts/src/myown.ts). */
import test from "node:test";
import assert from "node:assert/strict";
import { Leaving, MyIdeas, MyPicture } from "../src/myown.js";
import { IdeasHost } from "../src/ideasview.js";
import { MY_DATA } from "../src/mydata.generated.js";
const look = () => ({ t: (k, v) => (v ? `${k} ${JSON.stringify(v)}` : k), icon: () => "", lang: () => "en", online: () => true, chip: (s) => `[${s}]`, later: () => { }, draw: () => { } });
test("a picture is seen by the businesses a person deals with until they choose otherwise", () => {
    const p = new MyPicture(look(), () => "Grace K.");
    assert.equal(p.see, "businesses");
    assert.match(p.html(), /op:see:businesses" checked/);
    assert.match(p.html(), /bd_rule_square/);
    p.act("op:see:nobody");
    assert.equal(p.see, "nobody");
    p.act("op:see:strangers");
    assert.equal(p.see, "nobody");
});
test("their own ideas and ratings, deleted only after a second tap", () => {
    const h = new IdeasHost("me", () => ({ service: "lynkinv" })), at = Date.UTC(2026, 11, 1), r = h.L.suggest("me", { kind: "idea", service: "lynkinv", title: "Repeat an invoice", text: "", lang: "en", country: "RW", public: true }, at);
    assert.ok(r.ok && "id" in r.value);
    const id = r.value.id;
    h.L.rate("me", "lynkpos", 4, { service: "lynkpos" }, at);
    h.L.rate("other", "lynkpos", 1, { service: "lynkpos" }, at);
    const m = new MyIdeas(look(), h, () => [{ id: "lynkinv", name: "LynkInv" }, { id: "lynkpos", name: "LynkPOS" }]);
    assert.match(m.html(), /Repeat an invoice/);
    assert.match(m.html(), /4 \/ 5 · fk_star_good/);
    assert.doesNotMatch(m.html(), /1 \/ 5/);
    m.act(`oi:delete:${id}`);
    assert.equal(h.L.mine("me").ideas.length, 1);
    assert.match(m.html(), /fk_my_sure/);
    m.act(`oi:really:${id}`);
    assert.equal(h.L.mine("me").ideas.length, 0);
    assert.match(m.html(), /fk_my_none/);
    assert.equal(m.early, false);
    m.act("oi:early");
    assert.equal(m.early, true);
});
test("why people leave is a total with nobody's name, hidden under five", () => {
    const h = new IdeasHost("me"), q = new Leaving(look(), h);
    assert.match(q.html(), /fk_leave_cost/);
    q.act("ol:nonsense");
    assert.equal(q.done, false);
    q.act("ol:cost");
    assert.match(q.html(), /fk_leave_thanks/);
    for (let i = 0; i < 3; i++)
        h.L.leaving("account", "cost");
    const four = h.L.leavingTotals("lynkomni-staff", 0);
    assert.ok(four.ok);
    assert.deepEqual(four.value, {}); // 1 + 3 = 4, under 5
    h.L.leaving("account", "cost");
    const five = h.L.leavingTotals("lynkomni-staff", 0);
    assert.ok(five.ok);
    assert.deepEqual(five.value, { "account:cost": 5 });
    assert.equal(h.L.leavingTotals("someone", 0).ok, false);
});
test("Recent and early access follow the person like their pins", () => {
    const ids = MY_DATA.follow.choices.map((c) => c.id);
    assert.ok(ids.includes("menu_recent") && ids.includes("early_access"));
});

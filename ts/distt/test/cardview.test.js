/** LynkVCard's office pages: every page draws, the sample's figures are right, and each act goes through the engine's own rules. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { CardView, KP_PAGES } from "../src/cardview.js";
const view = () => new CardView({ t: (k, v) => `${k}${v ? JSON.stringify(v) : ""}`, icon: () => "", today: "2026-11-20", money: (n) => String(n), currency: () => "EUR" });
const act = (v, ...a) => { for (const x of a)
    assert.ok(v.act(`of:kp:${x}`), x); }, put = (v, f) => { for (const [k, x] of Object.entries(f))
    v.input(`of:kp:f:${k}`, x); };
test("empty: a first budget, then a card asked for, approved by another person and made", () => {
    const v = view();
    for (const p of KP_PAGES)
        assert.ok(v.draw(p).includes(`of_page_${p}`));
    assert.match(v.draw("kp_cards"), /kp_first/);
    v.draw("kp_asks");
    put(v, { bname: "Fairs", bmonth: "1000" });
    act(v, "budget");
    assert.equal(v.C.budgets[0].month, 100_000);
    v.input("of:kp:who", "u-amina");
    act(v, "budget");
    assert.match(v.draw("kp_asks"), /crl_why_name/);
    v.draw("kp_asks");
    put(v, { name: "Oslo", kind: "team", holder: "u-amina", budget: "b1", life: "250.50", why: "fair" });
    act(v, "ask");
    assert.equal(v.C.requests[0].life, 25_050);
    act(v, "yes:r1");
    assert.match(v.draw("kp_asks"), /iv_why_role/);
    v.input("of:kp:who", "u-jean");
    act(v, "yes:r1");
    assert.equal(v.C.requests[0].state, "approved");
    assert.doesNotMatch(v.draw("kp_asks"), /iv_sample_yes/, "only the card company makes a real card");
});
test("the sample: what is spent, a question only its holder answers, rules tried and a file with one difference", () => {
    const v = view();
    act(v, "sample");
    assert.match(v.draw("kp_cards"), /742400/); /* 8,000.00 less 39 + 39 + 45 + 95 + 24 + 24 + 310 = 576.00 */
    assert.doesNotMatch(v.draw("kp_cards"), /of:kp:mine/);
    v.input("of:kp:who", "u-jean");
    assert.match(v.draw("kp_cards"), /of:kp:mine:q1/);
    act(v, "mine:q1");
    assert.equal(v.C.free("EUR"), 734_900);
    v.input("of:kp:who", "u-owner");
    v.draw("kp_rules");
    put(v, { rc: "k1" });
    v.draw("kp_rules");
    put(v, { each: "50" });
    act(v, "try");
    assert.match(v.draw("kp_rules"), /kp_tried\{&quot;n&quot;:1,&quot;of&quot;:3\}|kp_tried\{"n":1,"of":3\}/);
    act(v, "rules");
    assert.equal(v.C.card("k1").rules.each, 5_000);
    assert.equal(v.C.card("k1").rules.life, 200_000);
    act(v, "samplefile", "check");
    assert.match(v.draw("kp_file"), /kp_differs/);
    assert.match(v.draw("kp_file"), /acl_icr_wrong_amount/);
    put(v, { file: "t1;x" });
    act(v, "check");
    assert.match(v.draw("kp_file"), /kp_why_file/);
});
test("payments: a receipt joined by hand, an account by finance or above only, a dispute with its words", () => {
    const v = view();
    act(v, "sample");
    const L = v.C.receipts[0].maybe;
    assert.equal(L.length, 2);
    act(v, `join:r1:${L[0]}`);
    assert.equal(v.C.receipts[0].took, L[0]);
    const t = v.C.took.at(-1).id;
    v.input("of:kp:who", "u-amina");
    v.input(`of:kp:code:${t}`, "6000");
    assert.equal(v.C.took.at(-1).code, undefined);
    v.input("of:kp:who", "u-owner");
    v.input(`of:kp:code:${t}`, "6000");
    assert.equal(v.C.took.at(-1).code, "6000");
    act(v, `dis:${t}`);
    v.draw("kp_pays");
    put(v, { dreason: "not_received" });
    act(v, "disputeit");
    assert.match(v.draw("kp_pays"), /ag_why_reason/);
    put(v, { words: "Nothing came" });
    act(v, "disputeit");
    assert.equal(v.C.disputes[0].state, "sent");
    act(v, "stop:k2:rv_sample_subscription");
    assert.deepEqual(v.C.card("k2").stopped, ["rv_sample_subscription"]);
    for (const p of KP_PAGES)
        assert.doesNotMatch(v.draw(p), /undefined|NaN/, p);
});
test("one phone's copy is stopped, the card goes on; kinds of shop are a rule, and what the page does not show stays", () => {
    const v = view();
    act(v, "sample");
    assert.match(v.draw("kp_cards"), /walletoff:k1:w2/);
    act(v, "walletoff:k1:w2");
    assert.doesNotMatch(v.draw("kp_cards"), /walletoff:k1:w2/);
    assert.match(v.draw("kp_cards"), /walletoff:k1:w1/);
    assert.equal(v.C.card("k1").state, "active");
    v.C.rules = { not_merchants: ["bad"] };
    v.input("of:kp:who", "u-owner");
    v.draw("kp_rules");
    put(v, { mccs: "58" });
    act(v, "rules");
    assert.match(v.draw("kp_rules"), /kp_why_rules/);
    put(v, { mccs: "5812, 4511" });
    act(v, "rules");
    assert.deepEqual(v.C.rules.mccs, ["5812", "4511"]);
    assert.deepEqual(v.C.rules.not_merchants, ["bad"]);
});

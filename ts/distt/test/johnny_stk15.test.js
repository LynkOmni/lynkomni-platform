/** Johnny's STK-15: people, planet and honest business, at Microsoft with invented suppliers. Every figure is worked by hand beside it. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveSourcing } from "../src/sourcelive.js";
import { FAIR, LiveFair } from "../src/fairlive.js";
const TEAM = [{ id: "owner", role: "owner" }, { id: "johnny", role: "manager" }, { id: "maya", role: "manager" }, { id: "ana", role: "staff" }];
function start() {
    const clock = { day: "2026-12-01" }, S = new LiveSourcing(() => clock.day);
    S.people = TEAM;
    const reg = (name) => {
        const id = S.register({ name, legal_name: `${name} Ltd`, tax_id: `TX${name.length}0001`, country: "GB", currency: "GBP", terms: 30, bank: { iban: "GB33 BUKB 2020 1555 5555 55", holder: name }, categories: [] }, "ana").id;
        S.tick(id, "tax_registration", "D-1", "ana");
        S.tick(id, "bank_letter", "D-2", "ana");
        S.screen(id);
        S.screeningAnswer(S.reg(id).screeningTicket, "clear");
        assert.ok(S.approve(id, "johnny").ok);
        return id;
    };
    const F = new LiveFair(S), all = (id, no = {}) => { for (const { id: q } of FAIR.questions)
        assert.ok(F.answer(id, q, no[q] ?? { answer: "yes", ref: `E-${q}` }, `portal:${id}`).ok); };
    return { clock, S, F, a: reg("Contoso"), b: reg("Fabrikam Parts"), all };
}
test("STK-15: a yes counts half until somebody checked it, and what does not apply is left out", () => {
    const { F, a, all } = start();
    assert.equal(F.answer(a, "waste", { answer: "yes" }, "p").why, "acl_why_state");
    assert.equal(F.ask(a, "ana").why, "so_why_role");
    assert.ok(F.ask(a, "johnny").ok);
    assert.equal(F.answer(a, "waste", { answer: "not_us" }, "p").why, "so_why_reason");
    assert.equal(F.send(a, "p").why, "fr_why_open");
    assert.equal(F.score(a), null);
    all(a, { chemicals: { answer: "not_us", why: "We use none" }, water: { answer: "no" } });
    assert.ok(F.send(a, "p").ok);
    // Weights: planet is waste 2, water 1, energy 2, chemicals 2. Without chemicals 5. Waste and energy half: (2 + 2) x 5000 = 20000; 20000 / 5 = 4000.
    assert.equal(F.score(a, "planet"), 4000);
    assert.equal(F.look(a, "waste", true, "", "ana").why, "so_why_role");
    assert.ok(F.look(a, "waste", true, "", "johnny").ok);
    // Waste in full: 2 x 10000 + 2 x 5000 = 30000; / 5 = 6000. Energy turned down: 20000 / 5 = 4000.
    assert.equal(F.score(a, "planet"), 6000);
    assert.equal(F.look(a, "energy", false, " ", "johnny").why, "so_why_reason");
    assert.ok(F.look(a, "energy", false, "The bill is another company's", "johnny").ok);
    assert.equal(F.score(a, "planet"), 4000);
    // People weighs 3+3+2+2+3+1+1 = 15, all unseen: 5000. Honesty 2+1, unseen: 5000.
    assert.equal(F.score(a, "people"), 5000);
    assert.equal(F.score(a, "honesty"), 5000);
    // Everything: 15 + 5 + 3 = 23; 15 x 5000 + 20000 + 3 x 5000 = 110000; / 23 = 4782 (rounded down).
    assert.equal(F.score(a), 4782);
    assert.equal(F.state(a), "to_look");
    // Refusing 'does not apply' brings the question back with nothing: 20000 / 7 = 2857.
    assert.ok(F.look(a, "chemicals", false, "You sell paint", "maya").ok);
    assert.equal(F.score(a, "planet"), 2857);
});
test("STK-15: a stop answer holds new orders until the owner goes on with a plan, and a late plan holds them again", () => {
    const { clock, S, F, b, all } = start();
    F.ask(b, "johnny");
    assert.ok(S.eligible(b));
    all(b, { forced_labour: { answer: "no" } });
    F.send(b, "p");
    assert.equal(S.standing(S.reg(b)), "held");
    assert.ok(!S.eligible(b));
    assert.deepEqual(F.stopped(b), ["forced_labour"]);
    assert.equal(F.todo()[0].what, "held");
    assert.equal(F.goOn(b, "forced_labour", "Papers go back", "johnny").why, "sr_why_owner");
    assert.equal(F.goOn(b, "forced_labour", "Papers go back", "owner").why, "fr_held_how");
    assert.equal(F.plan(b, "forced_labour", "Give the papers back", "2028-01-01", "johnny").why, "acl_why_date");
    const p = F.plan(b, "forced_labour", "Give the papers back", "2026-12-20", "johnny").id;
    assert.ok(F.goOn(b, "forced_labour", "Papers go back", "owner").ok);
    assert.ok(S.eligible(b));
    clock.day = "2026-12-21";
    assert.ok(!S.eligible(b));
    assert.equal(F.late(b).length, 1);
    assert.equal(F.done(p, b, "", "p").why, "sr_why_evidence");
    assert.ok(F.done(p, b, "E-papers", "p").ok);
    assert.equal(F.settle(p, true, "johnny").why, "so_why_own");
    assert.ok(F.settle(p, true, "maya").ok);
    assert.ok(S.eligible(b));
    // The same no, sent again a day later with another reason, is a new answer: the owner decides again.
    clock.day = "2026-12-22";
    F.answer(b, "forced_labour", { answer: "no", why: "One new site" }, "p");
    assert.deepEqual(F.stopped(b), ["forced_labour"]);
    assert.ok(F.log.some((x) => !x.ok && x.what === "go_on"));
});
test("STK-15: answers last a year; a supplier reads only its own; an outside rating never moves the figure", () => {
    const { clock, F, a, b, all } = start();
    F.ask(a, "johnny");
    all(a);
    F.send(a, "p");
    for (const { id } of FAIR.questions)
        assert.ok(F.look(a, id, true, "", "johnny").ok);
    assert.equal(F.score(a), 10_000);
    assert.equal(F.state(a), "looked");
    assert.equal(F.until(a), "2027-12-01");
    clock.day = "2027-11-05";
    assert.equal(F.todo().find((x) => x.reg === a).what, "soon");
    clock.day = "2027-12-02";
    assert.equal(F.state(a), "lapsed");
    clock.day = "2026-12-02";
    assert.equal(F.rate(a, { org: "Sample Ratings", words: "Silver", ref: "", until: "2027-06-01" }, "johnny").why, "sr_why_evidence");
    assert.ok(F.rate(a, { org: "Sample Ratings", words: "Silver", ref: "R-1", until: "2027-06-01" }, "johnny").ok);
    assert.equal(F.score(a), 10_000);
    assert.equal(F.rating(b).length, 0);
    const v = F.forSupplier(b);
    assert.equal(v.asked, null);
    assert.ok(v.lines.every((l) => l.answer === null));
    assert.ok(Object.isFrozen(v));
    // 70,000 of 200,000 went to the supplier that was checked: 3500 basis points.
    assert.deepEqual(F.covered({ [a]: 70_000, [b]: 130_000 }), { bp: 3500, looked: 70_000, all: 200_000 });
});
test("the page and the supplier's own part: asked, answered on the supplier's page, looked at on the business's", async () => {
    const { FrView } = await import("../src/fairview.js"), { frSupplierHtml, frSupplierAct } = await import("../src/fairpage.js");
    const { S, a } = start();
    S.people = [...TEAM, { id: "u-owner", role: "owner" }];
    const t = (k, v = {}) => `${k}${Object.values(v).join(" ")}`, L = { t, money: (n) => String(n), icon: () => "", prefix: "su:", role: "supplier_admin" };
    const V = new FrView({ t, icon: () => "", today: "2026-12-01", src: () => S, sample: () => { }, sampleOn: () => false }), F = V.fair;
    assert.match(V.draw(), /fr_st_not_asked/);
    assert.equal(frSupplierHtml(F.forSupplier(a), L, {}), "");
    assert.ok(V.act(`of:fr:ask:${a}`));
    const f = {};
    assert.equal(frSupplierAct(F, a, "p", ["send"], f).why, "fr_why_open");
    for (const { id } of FAIR.questions) {
        f[`a:${id}`] = "yes";
        f[`r:${id}`] = `E-${id}`;
    }
    assert.match(frSupplierHtml(F.forSupplier(a), L, f), /su:fr:f:r:waste/);
    assert.ok(!/<select/.test(frSupplierHtml(F.forSupplier(a), { ...L, role: "viewer" }, f)));
    assert.ok(frSupplierAct(F, a, "p", ["send"], f).ok);
    assert.deepEqual(f, {});
    V.act(`of:fr:open:${a}`);
    assert.match(V.draw(), /of:fr:yes:waste/);
    V.act("of:fr:yes:waste");
    assert.equal(F.lines[a].waste.state, "accepted");
    V.act("of:fr:no:energy");
    assert.equal(V.note.ok, false);
    V.input("of:fr:f:why", "Another company's bill");
    V.act("of:fr:no:energy");
    assert.equal(F.lines[a].energy.note, "Another company's bill");
    V.act("of:fr:planfor:energy");
    V.input("of:fr:f:todo", "Send your own bill");
    V.input("of:fr:f:due", "2026-12-20");
    V.act("of:fr:plan");
    assert.equal(F.plans.length, 1);
    assert.match(frSupplierHtml(F.forSupplier(a), L, {}), /su:fr:done:FP-1/);
    assert.ok(frSupplierAct(F, a, "p", ["done", "FP-1"], { "d:FP-1": "E-bill" }).ok);
    V.act("of:fr:settle:FP-1:1");
    assert.equal(V.note.ok, false);
    V.who = "maya";
    V.act("of:fr:settle:FP-1:1");
    assert.ok(F.plans[0].accepted);
});

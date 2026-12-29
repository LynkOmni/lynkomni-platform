import test from "node:test";
import assert from "node:assert/strict";
import { MC_WORDS, MyChecks, mcDoc, mcMay, myChecksHtml } from "../src/mychecks.js";
import { readFileSync } from "node:fs";
const words = JSON.parse(readFileSync(new URL("../../../web/check/strings.en.json", import.meta.url), "utf-8"));
const t = (k, v = {}) => (words[k] ?? k).replace(/\{(\w+)\}/g, (_m, x) => String(v[x] ?? ""));
const L = { t, esc: (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;"), icon: () => "", day: (d) => d, usd: (c) => `$${(c / 100).toFixed(2)}`, prefix: "mc:" };
const mk = (o = {}) => ({ id: "a", name: "Shop <b>", handle: "shop", why: "New job", months: 12, fee: 132, steps: [{ step: "identity", result: "waiting" }], reuse: ["identity"], state: "asked", looked: 0, ...o });
test("nothing starts before the person's yes, and offline nothing changes", () => {
    const c = mk(), M = new MyChecks([c], () => "2027-01-04");
    assert.equal(M.act("yes", "a", false), false);
    assert.equal(c.state, "asked");
    assert.match(myChecksHtml(M, L), /This needs the internet/);
    assert.equal(M.act("yes", "a", true), true);
    assert.equal(c.state, "running");
    assert.equal(M.act("yes", "a", true), false);
});
test("a check already passed is used again and costs nothing", () => {
    const c = mk(), M = new MyChecks([c], () => "");
    assert.match(myChecksHtml(M, L), /You pay \$1\.32/);
    M.act("reuse", "a", true);
    assert.match(myChecksHtml(M, L), /Free for you/);
    M.act("yes", "a", true);
    assert.equal(c.state, "passed");
});
test("stop, say it is wrong with a reason, and delete only after asking once more", () => {
    const c = mk({ state: "not_passed", steps: [{ step: "address", result: "not_passed", fix: "recent_paper" }] }), M = new MyChecks([c, mk({ id: "b", state: "passed" })], () => "2027-01-04", (x) => (x.id === "b" ? "2027-12-24" : null));
    assert.match(myChecksHtml(M, L), /Send a newer paper/);
    assert.equal(M.act("wrong", "a", true), false);
    M.act("write", "a", true);
    M.words = "Mine";
    assert.equal(M.act("wrong", "a", true), true);
    assert.equal(c.state, "review");
    assert.match(myChecksHtml(M, L), /answer by 2027-01-04/);
    assert.equal(M.act("delete", "a", true), false);
    M.act("stop", "a", true);
    assert.equal(c.state, "withdrawn");
    M.act("delete", "a", true);
    assert.equal(M.list.length, 2);
    M.act("delete", "a", true);
    assert.equal(M.list.length, 1);
    M.act("delete", "b", true);
    M.act("keep", "b", true);
    M.act("delete", "b", true);
    assert.equal(M.list.length, 1);
    M.act("delete", "b", true);
    assert.equal(M.list[0].lawDay, "2027-12-24");
    assert.equal(mcMay(M.list[0], "delete"), false);
});
test("a doubtful step is never shown as failed, names are escaped, and every word exists", () => {
    const h = myChecksHtml(new MyChecks([mk(), mk({ id: "r", state: "review", steps: [{ step: "background", result: "please_check" }] })], () => ""), L);
    assert.ok(!h.includes("<b>"));
    assert.ok(!h.includes("Not passed"));
    assert.match(h, /A person is looking/);
    for (const w of MC_WORDS)
        assert.ok(words[w], w);
    assert.match(myChecksHtml(new MyChecks([], () => ""), L), /No checks yet/);
});
test("only the ones the person ticks hear that a detail changed, and never the detail itself", () => {
    const M = new MyChecks([mk()], () => "", () => null, { detail: "address", who: [{ id: "s", name: "Shop <b>" }, { id: "k", name: "Kitchen" }], on: [] });
    const h = myChecksHtml(M, L);
    assert.match(h, /You have a new address/);
    assert.ok(!h.includes(" checked>"));
    assert.ok(!h.includes("<b>")); // nobody is chosen beforehand
    assert.equal(M.act("told", "", true), false);
    assert.equal(M.told?.word, "mc_up_pick");
    assert.equal(M.act("tell", "nobody", true), false);
    M.act("tell", "s", true);
    assert.match(myChecksHtml(M, L), / checked>/);
    assert.equal(M.act("told", "", false), false);
    assert.equal(M.told?.word, "mc_online");
    assert.ok(M.update);
    assert.equal(M.act("told", "", true), true);
    assert.equal(M.update, null);
    assert.equal(M.told?.word, "mc_ok_told");
});
test("the messages and the file say the same as the page", () => {
    const M = new MyChecks([mk({ state: "passed", until: "2027-12-01" }), mk({ id: "z" })], () => "", () => null, null, [{ kind: "check_request", at: "2026-12-20", name: "Kitchen" }]);
    assert.match(myChecksHtml(M, L), /Kitchen/);
    const d = mcDoc(M, L, "My checks", "en", "ltr"), rows = d.sections[0].table.rows;
    assert.equal(rows.length, 1);
    assert.equal(rows[0][0], "Shop <b>");
    assert.equal(rows[0][4], "2027-12-01");
});

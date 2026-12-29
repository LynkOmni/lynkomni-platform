import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { adDetails, adLine, maProblems, adSeen, MyAddresses } from "../src/myaddresses.js";
const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/my-data.v1.json", import.meta.url), "utf8"));
test("the same answers as core/my_data.py", () => {
    for (const c of V["address_full"])
        assert.deepEqual(maProblems(c["label"], c["text"], c["more"], c["held"]), c["expect"]);
    for (const c of V["address_kept"])
        assert.deepEqual(adDetails(c["more"]), c["expect"]);
    for (const c of V["address_seen"])
        assert.deepEqual(adSeen(c["who"], c["step"]), c["expect"]);
});
const PIN = [1_950_000, 30_060_000];
const make = (list = [], here = { pin: PIN }) => new MyAddresses({ t: (k) => k, icon: () => "", prefix: "ad:", online: () => true, draw: () => undefined, here: async () => here }, list);
test("a place without a street name: a pin and what to look for", async () => {
    const M = make();
    M.act("ad:add");
    M.act("ad:save");
    assert.match(M.html(), /ad_not_yet.*ad_err_where/s);
    M.act("ad:here");
    await Promise.resolve();
    await Promise.resolve();
    assert.match(M.html(), /ad_pin_on/);
    M.act("ad:save");
    assert.match(M.html(), /ad_err_look/);
    M.input("ad:look_for", "  blue  gate ");
    M.act("ad:wish:ring");
    M.act("ad:wish:no_ring");
    M.act("ad:save");
    assert.match(M.html(), /ad_err_ring/);
    M.act("ad:wish:ring");
    M.act("ad:save");
    assert.deepEqual(M.list, [{ id: "n1", label: "home", text: "", look_for: "blue gate", floor: "", note: "", pin: PIN, wishes: ["no_ring"] }]);
    assert.equal(adLine(M.list[0]), "blue gate");
    assert.match(M.html(), /pd_ok_time/);
});
test("a typed code, a refusal, changing, using first and deleting", async () => {
    const M = make([{ id: "a", label: "home", text: "12 Market Street" }, { id: "b", label: "work", text: "Main Road 4" }], { why: "blocked here" });
    M.act("ad:change:b");
    M.act("ad:here");
    await Promise.resolve();
    await Promise.resolve();
    assert.match(M.html(), /blocked here/);
    M.input("ad:code", "nonsense");
    M.act("ad:save");
    assert.match(M.html(), /ad_err_pin/);
    M.input("ad:code", "1.95, 30.06");
    M.act("ad:save");
    assert.deepEqual([M.list[1].pin, M.list.length], [PIN, 2]);
    M.act("ad:first:b");
    assert.deepEqual(M.list.map((x) => x.id), ["b", "a"]);
    M.act("ad:drop:b");
    assert.deepEqual(M.list.map((x) => x.id), ["a"]);
});
test("kept once, never a card number, full says so, and typed marks stay text", () => {
    const M = make(), save = (text) => { M.act("ad:add"); M.input("ad:text", text); M.act("ad:save"); };
    save("4111 1111 1111 1111");
    assert.match(M.html(), /pd_err_secret/);
    M.act("ad:close");
    for (let i = 0; i < 9; i++)
        save(`${i} <i>Market Street`);
    save("0 <I>market street");
    assert.equal(M.list.length, 9);
    save("ten");
    assert.equal(M.list.length, 10);
    assert.doesNotMatch(M.html(), /<i>|ad:add"/);
    assert.match(M.html(), /pd_err_full/);
    save("one more");
    assert.equal(M.list.length, 10);
});

import test from "node:test";
import assert from "node:assert/strict";
import { MyReceipts, rpDoc, rpFind, rpMonths, rpSample } from "../src/myreceipts.js";
import { readCode } from "../src/personscan.js";
const make = (answer) => {
    const st = { on: true }, late = [], rows = rpSample("2026-12-25", 100, "USD", (k) => k);
    return { st, late, M: new MyReceipts({ t: (k) => k, icon: () => "", lang: () => "en", prefix: "rp:", online: () => st.on, money: (n, c) => `${c} ${(n / 100).toFixed(2)}`, chip: (s) => `[${s}]`, later: (f) => { late.push(f); }, draw: () => undefined, keep: answer, expense: (r) => r.number !== "T-88", download: () => undefined }, rows) };
};
const NEW = { id: "n1", kind: "receipt", shop: "Bakery", day: "2026-12-25", number: "B-1", total: 450, currency: "EUR", lines: [{ name: "Crème brûlée", milli: 1000, total: 450 }] };
test("a scanned paper joins only on the person's yes, once, and the code is never shown", () => {
    assert.deepEqual([readCode("https://account.lynkomni.com/keep#SAMPLE-RECEIPT").kind, readCode("https://account.lynkomni.com/keep#SAMPLE-RECEIPT").value], ["keep_paper", ""]);
    const { M, st } = make((c) => (c === "abc-123" ? NEW : "ended")), n = M.rows.length;
    M.scanned("https://account.lynkomni.com/keep#abc-123");
    assert.match(M.html(), /rp_private/);
    assert.doesNotMatch(M.html(), /abc-123/);
    assert.equal(M.rows.length, n);
    st.on = false;
    M.act("rp:keep");
    assert.equal(M.rows.length, n);
    st.on = true;
    M.act("rp:keep");
    assert.equal(M.rows.length, n + 1);
    assert.match(M.html(), /Crème brûlée/);
    M.scanned("x#abc-123");
    M.act("rp:keep");
    assert.equal(M.rows.length, n + 1);
    M.scanned("x#old");
    M.act("rp:keep");
    assert.match(M.html(), /rp_ended/);
    M.scanned("x#abc-123");
    M.act("rp:no");
    assert.doesNotMatch(M.html(), /rp_private/);
});
test("a till that is offline: it waits, and arrives when the till is back", () => {
    const { M, late } = make((c) => (c === "late" ? NEW : "waiting"));
    M.scanned("x#code");
    M.act("rp:keep");
    assert.match(M.html(), /rp_waiting/);
    late[0]();
    assert.doesNotMatch(M.html(), /rp_waiting/);
    assert.ok(M.rows.some((r) => r.id === "n1"));
});
test("months add up in each currency apart, and find ignores accents", () => {
    const rows = [...rpSample("2026-12-25", 100, "USD", (k) => k), NEW], m = rpMonths(rows);
    assert.deepEqual(m.map((x) => x.month), ["2026-12", "2026-11"]);
    assert.deepEqual(m[0].spent, { USD: 5050, EUR: 450 }); // 9.00 + 29.50 + 12.00; the ticket is free
    assert.equal(rpFind(rows, "creme").length, 1);
    assert.equal(rpFind(rows, "a-04").length, 1);
    assert.equal(rpFind(rows, "  ").length, rows.length);
    assert.equal(rpDoc(NEW, (k) => k, String, "en", "ltr").sections[0].table.rows.length, 2);
    const { M } = make(() => "ended");
    M.act("rp:claim:r1");
    assert.match(M.html(), /rp_added/);
    M.act("rp:claim:r2");
    assert.match(M.html(), /ex_why_duplicate/);
});

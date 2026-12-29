import test from "node:test";
import assert from "node:assert/strict";
import { LiveOrderBoard, obBoardHtml, obNext, obStaffHtml, obVoice, obWait } from "../src/orderboard.js";
const M = 60_000, T = 1_800_000_000_000;
let k = 0;
const fact = (order, what, at, number) => ({ id: `f${++k}`, order, what, at, ...(number ? { number } : {}) });
test("two tills without a network never give the same number, and one on the board is never given again", () => {
    assert.deepEqual(obNext("A", 0, new Set()), { number: "A1", count: 1 });
    assert.deepEqual(obNext("B", 16, new Set(["A17"])), { number: "B17", count: 17 });
    assert.deepEqual(obNext("A", 999, new Set(["A1", "A2"])), { number: "A3", count: 3 }); // after 999 it starts again, past the two still waiting
    assert.throws(() => obNext("I", 0, new Set()));
    assert.throws(() => obNext("O", 0, new Set())); // too like 1 and 0
});
test("an order goes from being prepared to ready to collected", () => {
    const b = new LiveOrderBoard();
    b.take(fact("o1", "placed", T, "A1"), T);
    b.take(fact("o2", "placed", T + 1, "A2"), T + 1);
    let v = b.view(T + 2, "upright");
    assert.deepEqual([v.preparing, v.ready, v.call], [["A1", "A2"], [], null]);
    b.take(fact("o2", "ready", T + M), T + M);
    v = b.view(T + M, "upright");
    assert.deepEqual([v.preparing, v.ready, v.call?.number], [["A1"], ["A2"], "A2"]);
    b.take(fact("o2", "not_ready", T + M + 1), T + M + 1);
    assert.deepEqual(b.view(T + M + 2, "upright").preparing, ["A1", "A2"]);
    b.take(fact("o2", "ready", T + 2 * M), T + 2 * M);
    b.take(fact("o2", "collected", T + 3 * M), T + 3 * M);
    assert.deepEqual(b.view(T + 3 * M, "upright").ready, []);
    assert.equal(b.undoable(T + 3 * M + 120_001), null, "too late");
    assert.deepEqual(b.undoable(T + 3 * M + 120_000), { order: "o2", number: "A2" });
    b.take(fact("o2", "back", T + 3 * M + 9), T + 3 * M);
    assert.deepEqual(b.view(T + 3 * M, "upright").ready, ["A2"]);
});
test("facts that come twice or in the wrong order end the same", () => {
    const l = [fact("o1", "placed", T, "A1"), fact("o1", "ready", T + M), fact("o2", "placed", T + 5, "B1"), fact("o1", "not_ready", T + 2 * M), fact("o1", "ready", T + 3 * M), fact("o2", "cancelled", T + M), fact("o3", "placed", T + 9, "A2"), fact("o3", "ready", T + 20), fact("o3", "collected", T + 30), fact("o3", "back", T + 40)];
    const run = (x) => { const b = new LiveOrderBoard(); for (const f of x)
        b.take(f, T + 4 * M); return JSON.stringify([b.view(T + 4 * M, "upright"), b.orders(T + 4 * M).map((o) => o.number).sort()]); };
    const want = run(l);
    let r = 7;
    for (let i = 0; i < 200; i++) {
        const x = [...l, ...l];
        for (let j = x.length - 1; j > 0; j--) {
            r = (r * 16807) % 2147483647;
            const q = r % (j + 1);
            [x[j], x[q]] = [x[q], x[j]];
        }
        assert.equal(run(x), want);
    }
    const b = new LiveOrderBoard();
    b.take(l[1], T);
    assert.deepEqual(b.orders(T), [], "ready before anyone heard of it: it waits for its number");
    assert.throws(() => b.take(fact("o9", "placed", T), T));
    assert.throws(() => b.take(fact("o9", "placed", T, "Ama Mensah"), T), "a name is never a number");
});
test("who does not come is called three times, then asked to the counter, then off the board", () => {
    const b = new LiveOrderBoard();
    b.take(fact("o1", "placed", T, "A1"), T);
    b.take(fact("o1", "ready", T), T);
    assert.equal(b.due(T + 179_999).length, 0);
    const again = b.again(b.due(T + 180_000)[0], T + 180_000);
    assert.equal(b.take(again, T), true);
    assert.equal(b.take({ ...again, at: T + 180_400 }, T), false, "two screens call it once");
    assert.equal(b.due(T + 359_999).length, 0);
    b.take(fact("o1", "call", T + 360_000), T);
    assert.equal(b.due(T + 10 * M).length, 0);
    assert.deepEqual([b.view(T + 20 * M - 1, "upright").ready, b.view(T + 20 * M, "upright").ready, b.view(T + 20 * M, "upright").missed], [["A1"], [], ["A1"]]);
    assert.deepEqual(b.view(T + 90 * M + 1, "upright").missed, []);
    assert.equal(b.taken(T + 91 * M).has("A1"), false);
});
test("the wait is the middle of the last ten, rounded up, and never a guess", () => {
    const d = (m, ago = 1) => m.map((x, i) => ({ ready: T - ago * M - i, took: x * M }));
    assert.equal(obWait(d([4, 6, 7, 9]), T), null, "four are too few");
    assert.equal(obWait(d([4, 6, 7, 9, 30]), T), 10); // the middle one is 7: said as 10
    assert.equal(obWait(d([5, 5, 5, 5, 5]), T), 5);
    assert.equal(obWait(d([5, 5, 5, 5, 5], 61), T), null, "an hour ago says nothing about now");
    assert.equal(obWait(d([70, 70, 70, 70, 70]), T), null, "too long to promise");
    assert.equal(obWait([...d([12, 12, 12, 12, 12, 12, 12, 12, 12, 12]), ...d([1, 1, 1, 1, 1, 1], 30)], T), 15, "only the last ten count");
});
test("a board that no longer hears from the till says so and calls nobody", () => {
    const b = new LiveOrderBoard();
    assert.equal(b.fresh(T), false);
    b.take(fact("o1", "placed", T, "A1"), T);
    b.take(fact("o1", "ready", T), T);
    assert.ok(b.view(T + 45_000, "upright").call);
    const v = b.view(T + 45_001, "upright");
    assert.deepEqual([v.fresh, v.call, v.ready], [false, null, ["A1"]]);
    const h = obBoardHtml(v, { t: (x) => x, place: "P", clock: "1", flash: true, bell: "", digits: String, footer: "" });
    assert.match(h, /ob_stale/);
    assert.doesNotMatch(h, /ob_wait/);
    b.heard(T + 50_000);
    assert.equal(b.fresh(T + 50_000), true);
});
test("a long list turns its pages and every number is shown", () => {
    const b = new LiveOrderBoard();
    for (let i = 1; i <= 30; i++)
        b.take(fact(`o${i}`, "placed", T + i, `A${i}`), T);
    b.take(fact("o30", "ready", T + 40), T);
    const seen = new Set();
    for (let p = 0; p < 3; p++) {
        const v = b.view(T + 100 + p * 8000, "sideways");
        assert.equal(v.pages, 3);
        assert.deepEqual(v.ready, ["A30"], "the short list stays");
        v.preparing.forEach((n) => seen.add(n));
    }
    assert.equal(seen.size, 29);
});
test("the screen holds numbers only, and the voice reads them one by one", () => {
    const b = new LiveOrderBoard();
    b.take(fact("order-of-ama", "placed", T, "A17"), T);
    b.take(fact("order-of-ama", "ready", T), T);
    const t = (x, v = {}) => (x === "ob_say" ? `Order ${v["n"]} is ready.` : x);
    assert.equal(obVoice("A17", t), "Order A 1 7 is ready.");
    const h = obBoardHtml(b.view(T, "upright"), { t, place: "<b>", clock: "1", flash: true, bell: "B", digits: String, footer: "" });
    assert.doesNotMatch(h, /order-of-ama|<b>/);
    assert.match(h, /ob-num on/);
    assert.match(obStaffHtml(b, T, t), /ob:collected:order-of-ama/);
});

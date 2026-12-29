import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { moveKind, addressProblems, keyAction, leaveCheck, BrowserTrail } from "../src/history.js";
import { runScript } from "../src/historyscript.js";
import { HISTORY_RULES as R } from "../src/history.generated.js";
const root = new URL("../../..", import.meta.url).pathname;
const V = JSON.parse(readFileSync(`${root}/contract/vectors/history.v1.json`, "utf8"));
test("moves, addresses, keys and leaving agree with the Python reference (NAVIGATION UPDATE 102)", () => {
    for (const c of V.moves)
        assert.equal(moveKind(R, c.kind, c.device), c.expect, `${c.kind} ${c.device}`);
    for (const c of V.addresses)
        assert.deepEqual(addressProblems(R, c.address), c.expect, c.address);
    for (const c of V.keys)
        assert.equal(keyAction(R, c), c.expect, JSON.stringify(c));
    for (const c of V.leave)
        assert.deepEqual(leaveCheck(R, c.screen, c.dirty), c.expect, JSON.stringify(c));
});
test("every scripted trail agrees step by step", () => {
    for (const s of V.scripts)
        assert.deepEqual(JSON.parse(JSON.stringify(runScript(R, s))), s.expect, s.name);
});
/** A stand-in for the browser's history: a list, a position and popstate fired on go(). */
function fakeWindow(path) {
    const list = [{ s: null, u: path }];
    let at = 0;
    const on = {};
    const fire = (t, e) => (on[t] ?? []).forEach((f) => f(e));
    const win = {
        list, at: () => at, fire,
        history: {
            pushState(s, _t, u) { list.splice(at + 1); list.push({ s, u: u ?? list[at].u }); at += 1; },
            replaceState(s, _t, u) { list[at] = { s, u: u ?? list[at].u }; },
            go(n) { const to = at + n; if (to < 0 || to >= list.length)
                return; at = to; fire("popstate", { state: list[at].s }); },
            get state() { return list[at].s; },
        },
        location: { get pathname() { return list[at].u.split(/[?#]/)[0]; }, search: "", hash: "" },
        addEventListener(type, fn) { (on[type] ??= []).push(fn); },
    };
    return win;
}
test("on the browser's history: Back and Forward restore the view, a filter adds no entry, keys and mouse buttons work", () => {
    const w = fakeWindow("/invoicing");
    const shown = [];
    let scroll = 0;
    const b = new BrowserTrail(R, w, { show: (a, s, how) => shown.push([a, s, how]), view: () => ({ scroll, secret: "never kept" }) }, { keys: true });
    scroll = 300;
    b.go("filter", "/invoicing?view=overdue");
    b.go("record", "/invoicing/LOINV-7Q2M4K");
    assert.equal(w.list.length, 2, "the filter replaced the entry");
    b.back();
    assert.deepEqual(shown.at(-1), ["/invoicing?view=overdue", { scroll: 300 }, "back"]);
    w.fire("keydown", { key: "ArrowRight", altKey: true, target: null });
    assert.equal(shown.at(-1)[0], "/invoicing/LOINV-7Q2M4K");
    w.fire("mouseup", { button: 3 });
    assert.equal(shown.at(-1)[0], "/invoicing?view=overdue");
    assert.equal(b.go("page", "/sign-in?code=123456").did, "refused");
    assert.equal(w.list.length, 2, "a secret never reaches history");
});
test("a finished payment takes its steps out; after sign-out Back never shows a private page", () => {
    const w = fakeWindow("/pos");
    const shown = [];
    const b = new BrowserTrail(R, w, { show: (a) => shown.push(a) });
    b.go("step", "/pos/basket", {}, "payment");
    b.go("step", "/pos/pay", {}, "payment");
    b.complete("payment", "/pos/receipt");
    assert.equal(w.list[w.at()].u, "/pos/receipt");
    assert.equal(w.at(), 1, "the receipt sits where the basket was");
    b.back();
    assert.equal(shown.at(-1), "/pos");
    b.forward();
    b.go("page", "/payroll");
    b.clear("sign_out", "/sign-in");
    b.back();
    assert.equal(w.list[w.at()].u, "/sign-in", "an entry from before sign-out is replaced by the sign-in");
    assert.equal(shown.at(-1), "/sign-in");
    assert.deepEqual(b.trail.recent(), []);
});
test("past max_entries Back still moves one place at a time and lands on the right page", () => {
    const w = fakeWindow("/home");
    const shown = [];
    const b = new BrowserTrail(R, w, { show: (a) => shown.push(a) });
    const n = R.max_entries + 10; // 60 pages: the first 11 entries leave the kept trail
    for (let i = 1; i <= n; i++)
        b.go("page", `/p${i}`);
    assert.equal(b.trail.entries.length, R.max_entries);
    assert.equal(b.trail.dropped, n + 1 - R.max_entries);
    for (let i = n - 1; i >= n + 1 - R.max_entries; i--) { // back through every kept page, one at a time
        const before = b.trail.index;
        b.back();
        assert.equal(b.trail.index, before - 1);
        assert.equal(shown.at(-1), `/p${i}`);
    }
    b.forward();
    assert.equal(shown.at(-1), `/p${n + 2 - R.max_entries}`);
});
test("on a phone Back closes the pop-up first; unsaved work asks before leaving; from outside Back goes up", async () => {
    const w = fakeWindow("/stock");
    const closed = [];
    const shown = [];
    let dirty = true;
    let answer = "stay";
    const b = new BrowserTrail(R, w, {
        show: (a) => shown.push(a), closePopup: (n) => closed.push(n),
        leaving: () => ({ screen: null, dirty }), ask: async () => answer,
    }, { device: "phone" });
    b.go("page", "/stock/new");
    b.openPopup("scanner");
    b.back();
    assert.deepEqual(closed, ["scanner"]);
    b.back();
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(w.list[w.at()].u, "/stock/new", "Stay keeps the person on the page");
    answer = "leave";
    b.back();
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(shown.at(-1), "/stock");
    dirty = false;
    const o = fakeWindow("/invoicing/LOINV-7Q2M4K");
    const seen = [];
    const ob = new BrowserTrail(R, o, { show: (a) => seen.push(a) }, { outside: true, parent: "/invoicing" });
    assert.equal(o.list.length, 2);
    ob.back();
    assert.equal(seen.at(-1), "/invoicing", "Back stays inside LynkOmni");
});
test("the in-memory browser behaves like the browser's own history", async () => {
    const { MemoryWindow } = await import("../src/history.js");
    const m = new MemoryWindow("/");
    const shown = [];
    const b = new BrowserTrail(R, m, { show: (a) => shown.push(a) });
    b.go("page", "/pricing");
    b.go("page", "/pos");
    assert.equal(m.location.pathname, "/pos");
    b.back();
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(shown.at(-1), "/pricing");
    assert.ok(m.canGo(1));
    b.go("page", "/about");
    assert.equal(m.canGo(1), false, "a new page drops the forward trail");
});
test("a link inside an open phone menu takes the menu's step, so Back is never wasted", async () => {
    const { MemoryWindow } = await import("../src/history.js");
    const m = new MemoryWindow("/");
    const shown = [];
    const b = new BrowserTrail(R, m, { show: (a) => shown.push(a) }, { device: "phone" });
    b.openPopup("menu");
    b.go("page", "/pricing");
    b.back();
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(shown.at(-1), "/");
    assert.equal(m.canGo(-1), false);
});
test("ScreenTrail: a screen-based app gets Back, finished sign-in and sales leave no step, a Lock clears the trail", async () => {
    const { ScreenTrail } = await import("../src/history.js");
    const S = { screen: "/sign-in", sheet: false };
    const flows = { "/sign-in": "sign_in", "/pos/basket": "payment", "/pos/payment": "payment" };
    let trail;
    const draw = () => trail?.seen();
    trail = new ScreenTrail(R, { address: () => S.screen, snapshot: () => ({ ...S }), restore: (c) => { Object.assign(S, c); draw(); },
        flowOf: (a) => flows[a] ?? null, popup: () => (S.sheet ? "sheet" : null), closePopup: () => { S.sheet = false; } }, { keys: false });
    const to = (a) => { S.screen = a; draw(); };
    const tick = () => new Promise((r) => setTimeout(r, 0));
    to("/");
    assert.deepEqual(trail.nav.trail.entries.map((e) => e.address), ["/"], "sign-in left history once signed in");
    to("/pos");
    to("/pos/basket");
    to("/pos/payment");
    to("/pos/receipt");
    assert.deepEqual(trail.nav.trail.entries.map((e) => e.address), ["/", "/pos", "/pos/receipt"]);
    S.sheet = true;
    draw();
    trail.back();
    await tick();
    assert.equal(S.sheet, false, "Back closed the sheet first");
    assert.equal(S.screen, "/pos/receipt");
    trail.back();
    await tick();
    assert.equal(S.screen, "/pos");
    trail.clear("staff_lock");
    assert.equal(trail.canBack(), false);
});
test("a place that is no longer there: Back shows the nearest one and the trail takes its address", async () => {
    const { ScreenTrail } = await import("../src/history.js");
    const S = { at: "/booking" };
    let ended = false;
    const tick = () => new Promise((r) => setTimeout(r, 0));
    let trail;
    const draw = () => { if (ended && S.at === "/booking?step=offer")
        S.at = "/booking"; trail.seen(); };
    trail = new ScreenTrail(R, { address: () => S.at, snapshot: () => ({ ...S }), restore: (c) => { Object.assign(S, c); draw(); } }, { keys: false });
    for (const a of ["/booking?step=offer", "/booking?step=order"]) {
        S.at = a;
        draw();
    }
    ended = true;
    trail.back();
    await tick();
    const p = trail.probe();
    assert.deepEqual([p.here, p.shown, p.index], ["/booking", "/booking", 1]);
    assert.ok(trail.canForward());
});
test("deviceTrail: a device's places come from its panel place, a lock is never behind, payments collapse and Back holds while a payment waits", async () => {
    const { deviceTrail } = await import("../src/history.js");
    const S = { screen: "lock", locked: true };
    const PATH = { home: "/", sell: "/pos", cart: "/pos/basket", pay: "/pos/payment", cash: "/pos/payment", waiting: "/pos/payment", done: "/pos/receipt" };
    let trail = null;
    const draw = () => { if (S.locked)
        trail?.clear("staff_lock");
    else
        trail?.seen(); };
    trail = deviceTrail(R, { where: () => (S.locked ? null : { id: S.screen, path: PATH[S.screen], step: ["cash", "waiting"].includes(S.screen) ? S.screen : undefined }),
        state: S, keys: ["screen"], draw, flows: { "/pos/basket": "payment", "/pos/payment": "payment" }, hold: () => S.screen === "waiting" });
    const to = (s) => { S.screen = s; draw(); };
    const tick = () => new Promise((r) => setTimeout(r, 0));
    const addrs = () => trail.nav.trail.entries.map((e) => e.address);
    S.locked = false;
    to("home");
    assert.deepEqual(addrs(), ["/"], "the first place after the PIN starts the trail; the lock is never behind it");
    to("sell");
    to("cart");
    to("pay");
    to("cash");
    assert.deepEqual(addrs(), ["/", "/pos", "/pos/basket", "/pos/payment", "/pos/payment?step=cash"]);
    trail.back();
    await tick();
    assert.equal(S.screen, "pay", "Back from a payment way goes to the choice of ways");
    to("waiting");
    trail.back();
    await tick();
    assert.equal(S.screen, "waiting", "Back never leaves a payment waiting for the provider");
    to("done");
    assert.deepEqual(addrs(), ["/", "/pos", "/pos/receipt"], "a finished sale leaves no step to go back into");
    trail.back();
    await tick();
    assert.equal(S.screen, "sell");
    S.locked = true;
    to("lock");
    assert.equal(trail.canBack(), false, "a Lock clears the trail");
    S.locked = false;
    to("sell");
    assert.deepEqual(addrs(), ["/pos"], "the next person starts fresh");
});
test("private pages are never cached and typing counts as unsaved only where it should (NAVIGATION UPDATE 102.5)", async () => {
    const { cacheHeaders, unsavedField, wirePrivatePage } = await import("../src/history.js");
    const { HISTORY_PUBLIC_HOSTS } = await import("../src/history.generated.js");
    assert.deepEqual([...HISTORY_PUBLIC_HOSTS], V.public_hosts);
    for (const c of V.cache)
        assert.deepEqual(cacheHeaders(R, HISTORY_PUBLIC_HOSTS, c.host), c.expect, c.host);
    for (const c of V.unsaved)
        assert.equal(unsavedField(R, c.name, c.kind, c.kept), c.expect, c.name);
    let shown = null;
    const went = [];
    let signed = true;
    wirePrivatePage({ addEventListener: (_t, f) => { shown = f; }, location: { replace: (to) => { went.push(to); } } }, () => signed, "/sign-in");
    shown({ persisted: true });
    assert.deepEqual(went, [], "signed in: the page may come back");
    signed = false;
    shown({ persisted: false });
    assert.deepEqual(went, []);
    shown({ persisted: true });
    assert.deepEqual(went, ["/sign-in"], "after sign-out a page from the back-forward cache goes to sign-in");
});

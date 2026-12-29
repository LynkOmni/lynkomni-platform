import { test } from "node:test";
import assert from "node:assert/strict";
import { SavedShelf, spHomeHtml, SP, spListHtml, spReadHtml, spWhy } from "../src/savedposts.js";
import { SP_SAMPLE } from "../src/savedsample.generated.js";
import { LiveBlog } from "../src/bloglive.js";
import { BL_STAFF } from "../src/blogview.js";
const mem = () => {
    const store = new Map();
    return { store, read: (k) => store.get(k) ?? null, write: (k, v) => { store.set(k, v); } };
};
const pack = (key, at = 1000, version = 1, words = 20) => ({ key, slug: `post-${key}`, title: `Title ${key}`, description: `About ${key}`,
    blocks: [{ k: "paragraph", text: "word ".repeat(words) }, { k: "fact", fact: "languages" }], facts: { 1: 51 }, version, savedAt: at });
const shelf = (m = mem(), most = 3, room = 4000) => new SavedShelf("k", most, room, m.read, m.write);
const look = { t: (k, v) => (v ? `${k}(${Object.entries(v).map(([a, b]) => `${a}=${b}`).join(",")})` : k), esc: (s) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`), icon: (id) => `<i data-ic="${id}"></i>`,
    tx: (s) => s, date: (ms) => `D${ms}`, usd: (c) => `$${(c / 100).toFixed(2)}`, tier: (id) => id, num: (n) => String(n), btn: { primary: "primary", secondary: "secondary" } };
test("the rules come from the blog register and the storage register", () => {
    assert.equal(SP.most, 5);
    assert.deepEqual([...SP.notes], ["updated", "moved", "gone"]);
    assert.equal(SP.storage_item, "saved_posts");
    const real = new SavedShelf();
    assert.deepEqual(real.list(), []);
    assert.equal(real.left(), 5);
});
test("a post is kept on the device, read back, and removed; saving again replaces the copy", () => {
    const m = mem(), s = shelf(m);
    assert.deepEqual(s.save(pack("a", 1000)), { ok: true });
    assert.deepEqual(s.save(pack("b", 2000)), { ok: true });
    assert.deepEqual(s.list().map((p) => p.key), ["b", "a"], "newest first");
    assert.deepEqual(shelf(m).list().map((p) => p.key), ["b", "a"], "a new visit reads the same shelf");
    assert.deepEqual(s.save(pack("a", 3000, 2)), { ok: true });
    assert.equal(s.list().length, 2);
    assert.equal(s.get("a").version, 2);
    assert.equal(s.remove("a"), true);
    assert.equal(s.remove("a"), false);
    assert.equal(s.has("a"), false);
    s.remove("b");
    assert.equal(m.store.get("k"), null, "an empty shelf keeps nothing on the device");
});
test("a full shelf, no room and an unpublished post are refused with the reason", () => {
    const s = shelf(mem(), 2, 4000);
    s.save(pack("a"));
    s.save(pack("b"));
    assert.deepEqual(s.save(pack("c")), { ok: false, why: "full" });
    assert.deepEqual(s.save(pack("a", 5, 2)), { ok: true }, "a copy already kept is replaced, not counted twice");
    assert.deepEqual(s.save(null), { ok: false, why: "not_published" });
    const small = shelf(mem(), 5, 600);
    assert.deepEqual(small.save(pack("a")), { ok: true });
    assert.deepEqual(small.save(pack("big", 1, 1, 200)), { ok: false, why: "no_room" });
    assert.equal(small.list().length, 1);
    for (const w of ["full", "no_room", "not_published"])
        assert.equal(spWhy(w).length, 2);
});
test("what was kept is read with care: anything else is an empty shelf", () => {
    for (const raw of ["", "not json", "[]", '{"v":2,"packs":[]}', '{"v":1,"packs":"x"}', '{"v":1,"packs":[{"key":1}]}'])
        assert.deepEqual(SavedShelf.parse(raw), [], raw);
    assert.equal(SavedShelf.parse(JSON.stringify({ v: 1, packs: [pack("a"), { key: "x" }] })).length, 1);
});
test("online again, only the cloud's answer changes a copy: corrected, moved, no longer published", () => {
    const s = shelf(mem(), 5, 8000);
    s.save(pack("a"));
    s.save(pack("b"));
    s.save(pack("c"));
    s.save(pack("d"));
    const answers = { a: { state: "refresh", fresh: pack("a", 9000, 2) }, b: { state: "moved", to: "/blog/post-a" }, c: { state: "gone" }, d: { state: "current" } };
    assert.deepEqual(s.settle((p) => answers[p.key]).sort(), ["a", "b", "c"]);
    assert.deepEqual([s.get("a").version, s.get("a").note], [2, "updated"]);
    assert.deepEqual([s.get("b").note, s.get("b").to], ["moved", "/blog/post-a"]);
    assert.equal(s.get("c").note, "gone");
    assert.equal(s.get("d").note, undefined);
    assert.deepEqual(s.settle((p) => (p.key === "a" ? { state: "current" } : answers[p.key])), [], "the same answer again changes nothing");
    // a "fresh" copy of another post, or an older version, is never taken
    assert.deepEqual(s.settle((p) => (p.key === "d" ? { state: "refresh", fresh: pack("a", 1, 9) } : { state: "current" })), []);
    assert.deepEqual(s.settle((p) => (p.key === "d" ? { state: "refresh", fresh: pack("d", 1, 1) } : { state: "current" })), []);
    // no room for the corrected copy: the old one stays as it was
    const tight = shelf(mem(), 5, 700);
    tight.save(pack("a"));
    assert.deepEqual(tight.settle(() => ({ state: "refresh", fresh: pack("a", 2, 2, 300) })), []);
    assert.equal(tight.get("a").version, 1);
});
test("the sample is the real engine's own work: packs from savePack and answers from packState", () => {
    assert.equal(SP_SAMPLE.offered.length, 2);
    const states = Object.values(SP_SAMPLE.later).map((x) => x.state).sort();
    assert.deepEqual(states, ["moved", "refresh"]);
    for (const p of SP_SAMPLE.offered) {
        assert.match(p.title, /^lb_s[12]_title$/);
        assert.equal(p.version, 1);
    }
    // the engine itself: a saved copy asks for a fresh one only after an approved correction, and an archived post says where it went
    const facts = { price: () => 1500, count: () => 51, name: () => "LynkPOS", page: () => "/pos", isAddress: () => true };
    const blog = new LiveBlog(BL_STAFF, facts);
    assert.equal(blog.savePack("nothing", 1), null);
});
test("the list shows what is on the device, what can be saved online, and the designed empty state", () => {
    const s = shelf(mem(), 3, 8000), offered = [pack("a"), pack("b")];
    const empty = spListHtml({ shelf: s, online: true, open: null, offered, told: null }, look);
    assert.match(empty, /lb_sv_empty/);
    assert.match(empty, /lb_sv_empty_next/);
    assert.match(empty, /sp:save:a/);
    assert.match(empty, /lb_sv_private/);
    s.save(offered[0]);
    const one = spListHtml({ shelf: s, online: true, open: null, offered, told: { level: "success", word: "lb_sv_ok_saved" } }, look);
    assert.match(one, /sp:open:a/);
    assert.match(one, /sp:remove:a/);
    assert.doesNotMatch(one, /sp:save:a/);
    assert.match(one, /sp:save:b/);
    assert.match(one, /lb_sv_count\(n=1,most=5\)/);
    assert.match(one, /lb_sv_ok_saved/);
    const off = spListHtml({ shelf: s, online: false, open: null, offered, told: null }, look);
    assert.match(off, /lb_sv_offline_list/);
    assert.doesNotMatch(off, /sp:save:/);
    assert.match(off, /sp:open:a/, "saved posts still open offline");
    const full = spListHtml({ shelf: s, online: true, open: null, offered, told: { level: "error", word: "full" } }, look);
    assert.match(full, /lb_sv_e_full/);
    assert.match(full, /lb_sv_e_full_how/);
    s.save(offered[1]);
    assert.match(spListHtml({ shelf: s, online: true, open: null, offered, told: null }, look), /lb_sv_all_saved/);
});
test("a saved post reads from the device with its facts as saved and what changed since", () => {
    const s = shelf(mem(), 3, 8000);
    s.save(pack("a", 5000));
    s.save(pack("b", 6000));
    const read = spReadHtml({ shelf: s, online: false, open: "a", offered: [], told: null }, look);
    assert.match(read, /Title a/);
    assert.match(read, /lb_fact_languages\(n=51\)/);
    assert.match(read, /lb_sv_facts_as_saved\(date=D5000\)/);
    assert.match(read, /lb_sv_offline_copy/);
    assert.match(read, /sp:back/);
    s.settle((p) => (p.key === "a" ? { state: "refresh", fresh: pack("a", 7000, 2) } : { state: "moved", to: "/blog/post-a" }));
    assert.match(spReadHtml({ shelf: s, online: true, open: "a", offered: [], told: null }, look), /lb_sv_updated/);
    const moved = spReadHtml({ shelf: s, online: true, open: "b", offered: [], told: null }, look);
    assert.match(moved, /lb_sv_moved\(address=lynkomni\.com\/blog\/post-a\)/);
    assert.doesNotMatch(moved, /<a /, "the new address is words, never a link out of the app");
    assert.match(spReadHtml({ shelf: s, online: true, open: "zzz", offered: [], told: null }, look), /lb_sv_e_gone/);
    const price = { ...pack("p"), blocks: [{ k: "fact", fact: "price", family: "lynkpos", tier: "plus" }, { k: "fact", fact: "price", family: "lynkpos", tier: "free" }, { k: "image", visual: "x", alt: "A picture of a shop" }], facts: { 0: 1500, 1: 0 } };
    s.save(price);
    const pr = spReadHtml({ shelf: s, online: true, open: "p", offered: [], told: null }, look);
    assert.match(pr, /lb_price\(price=\$15\.00\)/);
    assert.match(pr, /lb_free/);
    assert.match(pr, /A picture of a shop/);
    assert.doesNotMatch(pr, /<img/);
});
test("the generated sample is current (stale: run node tools/saved_sample.mjs)", async () => {
    const { execFileSync } = await import("node:child_process");
    const { fileURLToPath } = await import("node:url");
    const { dirname, join } = await import("node:path");
    const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
    assert.match(execFileSync("node", [join(root, "tools", "saved_sample.mjs"), "--check"], { cwd: root, encoding: "utf8" }), /up to date/);
});
test("new posts come to Home only for a person who chose it, one at a time, and never one already saved or put away", () => {
    const m = mem(), a = shelf(m), posts = [pack("p3"), pack("p2"), pack("p1")];
    assert.equal(a.onHome(posts, true), null);
    assert.equal(m.store.size, 0); // off until chosen, and nothing is kept
    a.showOnHome(true);
    assert.equal(a.onHome(posts, true).key, "p3");
    assert.equal(a.onHome(posts, false), null);
    a.putAway("p3");
    assert.ok(a.save(posts[1]).ok);
    assert.equal(shelf(m).onHome(posts, true).key, "p1"); // kept on the device: the next opening goes on from here
    assert.match(spHomeHtml(posts[2], look), /data-act="sp:save:p1"[\s\S]*data-act="sp:away:p1"/);
    assert.equal(spHomeHtml(null, look), "");
    a.remove("p2");
    a.showOnHome(false);
    assert.equal(m.store.get("k"), null);
    assert.equal(shelf(m).onHome(posts, true), null);
});

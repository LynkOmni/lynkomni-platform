/** LynkQuery's enterprise tasks a person does on the page, against the real door of the cloud: typed or brought in on the device, sent,
 *  kept by the cloud, and drawn again from what comes back. Every figure is worked out by hand beside it; the websites are made up. */
import assert from "node:assert/strict";
import test from "node:test";
import { C, W, device, say, tick, view } from "./query_cloud.js";
const range = (n) => Array.from({ length: n }, (_, i) => i), S = "ama-cafe.example", bought = [];
const { link } = device("Ama", "owner", undefined, undefined, "desk", { ads: (d) => { bought.push(d); return "LOAD-1"; } });
await link.sync();
const v = view(link.world, link);
const sync = async () => { assert.equal(await link.sync(), "fresh"); v.fresh(link.world); }, at = (p) => { v.page = p; return v.draw(); }, card = (h, title) => { const i = h.indexOf(`>${W[title]}<`); assert.ok(i > 0, title); return h.slice(i, h.indexOf("</section>", i)); };
v.f["site"] = S;
v.act("site");
await sync();
await say({ sql: "update qy_site set proven=1, google_ref='secret://g'" });
test("QRY-01 a messy list: 800 of 1,000 rows stay", () => {
    // 800 words, 180 of them again in another spelling, 20 that are no words
    v.f["words"] = [...range(800).map((i) => `bread ${i}`), ...range(180).map((i) => `  BREAD   ${i} `), ...range(20).map(() => "!!!")].join("\n");
    v.act("clean");
    assert.ok(at("words").includes("Rows: 1000. Kept: 800. Removed: 200."));
});
test("QRY-02 words share a page only when their results do", async () => {
    // rye and dark rye show the same three pages, cakes other ones: two groups
    const a = ["https://one.example/r", "https://two.example/r", "https://three.example/r"], b = range(3).map((i) => `https://c${i}.example/c`);
    await say({ pages: Object.fromEntries([...a, ...b].map((x) => [x, `<html lang=en><title>${x}</title><h1>Bread</h1><h2>Prices</h2><p>${"word ".repeat(300)}</p>`])) });
    v.f["follow"] = "rye loaf\ndark rye loaf\nwedding cakes";
    v.act("follow");
    for (const [w, l] of [["rye loaf", a], ["dark rye loaf", a], ["wedding cakes", b]]) {
        v.f["ppword"] = w;
        v.f["ppfrom"] = l.join("\n");
        v.act("plan");
    }
    await sync();
    await tick(8);
    await sync();
    const g = card(at("words"), "qy_groups");
    assert.ok(g.includes("rye loaf"));
    assert.equal((g.match(/<li/g) ?? []).length, 2);
});
test("QRY-03 one word, a meaning in each country, with its pages", async () => {
    // Great Britain: the car on two of three pages. Brazil: the animal on two of three
    const land = { GB: ["Jaguar car dealer", "Used Jaguar engine", "Jaguar the animal"], BR: ["Jaguar wild cat", "The jaguar, an animal of the forest", "Jaguar car"] };
    await say({ pages: Object.fromEntries(Object.entries(land).flatMap(([c, l]) => l.map((h, i) => [`https://${c.toLowerCase()}${i}.example/jaguar`, `<html lang=en><title>${h}</title><body><h1>${h}</h1>`]))) });
    v.page = "words";
    v.f["mcword"] = "Jaguar";
    v.f["mckinds"] = "car: car, engine, dealer\nanimal: animal, wild cat";
    v.act("mckeep");
    assert.equal(v.note.ok, true);
    for (const c of ["GB", "BR"]) {
        v.f["mcland"] = c;
        v.f["mcfrom"] = range(3).map((i) => `${c.toLowerCase()}${i}.example/jaguar`).join("\n");
        v.act("mcread");
    }
    await sync();
    await tick(12);
    await sync();
    const m = card(at("words"), "qy_mc");
    assert.ok(m.includes("Mostly: car. Pages: 2 of 3.") && m.includes("Mostly: animal. Pages: 2 of 3."), m);
});
test("QRY-04 and QRY-35 the forecast from the business's own file, and the ad plan it becomes", async () => {
    v.f["rows"] = "Keyword;Avg. monthly searches;Top of page bid (low range);Top of page bid (high range)\nbreadone;10000;0.30;0.50\nbreadtwo;4000;0.90;1.20\nbreadthree;1000;1.10;2.00";
    v.act("rows");
    v.act("bring");
    await sync();
    const n = () => card(at("words"), "qy_forecast");
    v.f["budget"] = "1000";
    v.f["sales"] = "3";
    assert.ok(n().includes(W["qy_ad_need"]), "how many click is not known, so nothing is worked out");
    v.f["ctr"] = "5";
    v.act("sum");
    // 5 of 100: 500 clicks at 0.50, 200 at 1.20 and 50 at 2.00 = 750 clicks for 250 + 240 + 100 = 590.00; 3 of 100 buy: 22.5
    let h = n();
    assert.ok(h.includes("<dd>750</dd>"));
    assert.ok(h.includes("59000"));
    v.f["budget"] = "250";
    v.act("sum");
    h = n();
    assert.ok(h.includes("<dd>500</dd>") && h.includes("25000"), "250.00 buys exactly the 500 cheapest");
    v.act("advert");
    assert.equal(v.note.ok, true);
    const d = bought[0];
    assert.equal(d.per_day.reduce((a, b) => a + b, 0), 25_000);
    assert.equal(d.state, "draft");
});
test("QRY-09 rivals' words the business does not have, each once and the most searched first", async () => {
    // 1,000 words; each of five rivals holds a fifth and every third word more. The business has the first 100: 900 are missing
    for (const k of range(5)) {
        v.f["rival"] = `rival${k}.example`;
        v.act("rival");
    }
    await sync();
    const all = range(1000).map((i) => [`gap ${i}`, (i * 7919) % 100_003]);
    v.f["follow"] = all.slice(0, 100).map(([x]) => x).join("\n");
    v.act("follow");
    for (const k of range(5)) {
        v.f["wordsof"] = `rival${k}.example`;
        v.f["rows"] = ["Keyword;Searches", ...all.filter((_, i) => i % 5 === k || i % 3 === 0).map(([w, n]) => `${w};${n}`)].join("\n");
        v.act("rows");
        v.act("bring");
        assert.equal(v.note.ok, true);
    }
    await sync();
    const top = all.slice(100).sort((a, b) => b[1] - a[1])[0];
    const h = card(at("links") + at("words"), "qy_gp");
    assert.ok(h.includes(top[0]));
    assert.ok(!h.includes(">gap 5<"));
});
test("QRY-13 three websites become one, and QRY-23 a move in one step each", () => {
    // three websites with ten pages; two titles stand on all three: 30 pages, 26 homes
    v.f["mvold"] = range(3).flatMap((s) => range(10).map((i) => `s${s}.example/p${s}-${i}; ${i < 2 ? `Same ${i}` : `Own ${s} ${i}`}`)).join("\n");
    v.f["mvnew"] = "one.example";
    v.act("mv");
    const m = v.moved;
    assert.equal(m.map.length, 30);
    assert.equal(new Set(m.map.map((x) => x[1])).size, 26);
    assert.ok(m.map.every((x) => x[1].startsWith("https://one.example/")));
    v.f["mvold"] = range(200).map((i) => `${S}/old/item-${i}.php`).join("\n");
    v.f["mvnew"] = range(200).map((i) => `${S}/shop/item-${i}`).join("\n");
    v.act("mv");
    assert.ok(at("tools").includes("Matched: 200. You choose: 0."));
});
test("QRY-17, 18 and 19 lost links, the gap to rivals, and gone pages others still link to", async () => {
    // 30 websites linked, 18 still do: 12 lost
    const own = (l) => l.map((i) => `s${i}.example/a; ${S}/${i % 2 ? "gone-page" : "rye"}`).join("\n");
    v.f["lkof"] = "";
    v.f["lkrows"] = own(range(30));
    v.act("links");
    await sync();
    await tick(4400);
    v.f["lkrows"] = own(range(18));
    v.act("links");
    await sync();
    let h = at("links");
    assert.equal((card(h, "qy_lk").split(W["qy_lk_lost"])[1].match(/<li/g) ?? []).length, 12);
    // rival r is linked by websites g0 to g(99 - 10r): 3 rivals or more reach g0 to g79, and s0 to s4 link to the business already
    for (const r of range(4)) {
        v.f["lkof"] = "new";
        v.f["lkname"] = `R${r}`;
        v.f["lkrows"] = [...range(100 - 10 * r).map((i) => `g${i}.example/x`), ...range(5).map((i) => `s${i}.example/x`)].join("\n");
        v.act("links");
        assert.equal(v.note.ok, true);
    }
    await sync();
    const gap = v.linkFigures().g;
    assert.deepEqual([gap.least, gap.sites.length], [3, 80]);
    assert.ok(gap.sites.every((x) => x.site.startsWith("g")));
    // the check finds /gone-page dead and /gone page's nearest home is proposed, never a circle
    await say({ pages: { [`https://${S}/`]: `<html lang=en><title>Start</title><h1>Start</h1><a href="/rye">Rye</a><a href="/gone-page">Gone</a>`, [`https://${S}/rye`]: "<html lang=en><title>Rye</title><h1>Rye</h1>" } });
    v.act("check");
    await sync();
    await tick(60);
    await sync();
    h = card(at("links"), "qy_rescue");
    assert.ok(h.includes("/gone-page"));
});
test("QRY-20 letters: nobody who said no, and never money for a link", async () => {
    v.f["ltto"] = range(50).map((i) => `p${i}.example news@p${i}.example`).join("\n");
    v.f["lttext"] = "Hello {a}, our baking guide may help your readers.";
    v.act("letters");
    assert.ok(at("links").includes("Letters: 50. Left out: 0."));
    const q = link.world.live;
    for (const i of range(4))
        q.noLetter("Ama", `p${i}.example`);
    await sync();
    v.act("letters");
    assert.ok(at("links").includes("Letters: 46. Left out: 4."), "a no is kept by the cloud");
    v.f["lttext"] = "We pay $50 for a link";
    v.act("letters");
    assert.ok(!at("links").includes("Letters: "));
    assert.ok(v.draw().includes(W["qy_lt_pays"]));
});
test("QRY-27 and QRY-33 did the change work, apart from what everybody saw that day", () => {
    // changed pages rise by 10, untouched ones fall by 20: the update took 20, the change gave 30
    const l = (up) => range(20).map((i) => `100; ${100 + up + (i % 2 ? 2 : -2)}`).join("\n");
    v.f["pva"] = l(10);
    v.f["pvb"] = l(-20);
    v.act("pv");
    const h = card(at("tools"), "qy_pv");
    assert.ok(h.includes(W["qy_pv_worked"]));
    assert.ok(h.includes("changed by -20% by themselves"));
    v.f["pva"] = "100; 110\n100; 112";
    v.act("pv");
    assert.ok(card(at("tools"), "qy_pv").includes(W["qy_pv_not_sure"]));
});
void C;
test("a price column is read in the shapes tools write it, and a word that holds a number stays a word", async () => {
    const { qfPrice, qyFindTable, qyReadTable } = await import("../src/queryfile.js");
    assert.deepEqual(["1.20", "1,2", "$0.05", "US$3", "3 €", "EUR 2.50", "0,99 €", "", "gap 5", "1.234", "-1"].map(qfPrice), [120, 120, 5, 300, 300, 250, 99, null, null, null, null]);
    const t = qyFindTable("Keyword,Searches,CPC\ntop 10 breads,900,0.40\nrye 5,100,\n");
    assert.deepEqual([t.word, t.count, t.price], [0, 1, 2]);
    const r = qyReadTable(t);
    assert.deepEqual([[...r.good], [...r.prices]], [[["top 10 breads", 900], ["rye 5", 100]], [["top 10 breads", 40]]]);
    assert.equal(qyFindTable("bread,900\ncake,100").price, -1);
});
test("QRY-16 a person leaves a website out, saves the file, and staff may only look", async () => {
    const { qsWorld } = await import("../src/querysample.js"), w = qsWorld(1_798_156_800), s = view(w, link);
    s.who = "Ama";
    s.page = "links";
    let h = s.draw();
    assert.ok(h.includes(W["qy_hm"]));
    assert.ok(h.includes(": 1260.") && h.includes(": 1140."));
    assert.ok(h.includes(W["qy_hs_hidden_link"]));
    s.who = "Keza";
    assert.ok(!s.draw().includes('data-qy="hmsave"'));
    s.act("hmsave");
    assert.ok(w.harm);
    s.who = "Ama";
    s.act("hmout:link-farm.example");
    assert.ok(s.draw().includes(W["qy_hm_back"]));
    const saved = [], g = globalThis;
    g["document"] = { createElement: () => ({ click() { }, remove() { } }), body: { appendChild() { } } };
    const make = URL.createObjectURL;
    URL.createObjectURL = ((b) => { void b.text().then((x) => saved.push(x)); return "blob:x"; });
    s.act("hmsave");
    await new Promise((r) => setTimeout(r, 20));
    delete g["document"];
    URL.createObjectURL = make;
    assert.deepEqual(saved, ["domain:best-pills.example\ndomain:win-cash.example\n"]);
    assert.equal(w.harm, null);
    assert.deepEqual(w.live.changes.at(-1).data, { site: w.site, since: "2026-12-18", answer: "saved" });
    h = s.draw();
    assert.ok(!h.includes(W["qy_hm"]));
});

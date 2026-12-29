/** A made-up bakery, Ama's Bread in Kigali, worked through the real LynkQuery engines. Nothing on it is a real business or a real figure. */
import { QUERY_REG } from "./query.generated.js";
import { qyCheck, qyFacts, qyFirst, qyHealth, qyWhole } from "./querycheck.js";
import { LiveQuery } from "./querylive.js";
import { qySpeedLevel } from "./querysite.js";
const QS_SITE = "https://amas-bread.example";
const qsPage = (path, title, desc, h1, body, extra = "") => qyFacts({ address: QS_SITE + path, status: 200, hops: 0, ms: path === "/order" ? 2_400 : 300, headers: { "content-encoding": "gzip", "cache-control": "max-age=600", "x-content-type-options": "nosniff" }, html: `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title}</title>${desc ? `<meta name="description" content="${desc}">` : ""}<meta name="viewport" content="width=device-width, initial-scale=1"><\link rel="icon" href="/i.png"><\link rel="canonical" href="${QS_SITE}${path}">${extra}</head><body><nav><a href="/">Start page</a> <a href="/rye">Rye bread page</a> <a href="/order">Order page</a> <a href="/cakes">Cakes page</a></nav><main><h1>${h1}</h1><p>${body}</p></main></body></html>` });
/** Made-up reviews of the bakery's shop. */
export const QS_REVIEWS = ["Fresh bread every morning", "The rye bread is the best in town", "Fresh bread and friendly people", "Birthday cake was late", "Rye bread still warm, friendly people", "Lovely cakes, fair price"];
/** A made-up answer for one word: three branches, strong at the door and weaker further away. */
export function qsNear(word, day) {
    const side = 7, one = (name, from, weak, was, above) => ({ name, was, above, spots: Array.from({ length: side * side }, (_, i) => { const r = Math.floor(i / side), c = i % side, p = from + Math.max(Math.abs(r - 3), Math.abs(c - 3)) + (weak(r, c) ? 7 : 0); return p > QUERY_REG.grid.shown ? 0 : p; }) });
    const branches = [one("Station Road", 2, (r) => r > 3, 9, ["Sunrise Bakery", "City Loaf"]), one("Hill Street", 1, (r, c) => r < 3 && c > 3, null, ["City Loaf"]), one("Old Market", 1, () => false, 25, [])];
    return { word, day, all: branches.length, good: branches.reduce((n, b) => n + b.spots.filter((x) => x > 0 && x <= QUERY_REG.grid.good).length, 0), branches };
}
/** Another website of the same business, whose pages were not read in this sample. */
export function qsOther(w, site) { return { ...qsNew(Math.floor(Date.parse(`${w.today}T12:00:00Z`) / 1000)), live: w.live, site, all: w.all, health: w.all.find((x) => x.site === site)?.health ?? null }; }
/** A business that began a moment ago: one website, and nothing known of it yet. */
export function qsNew(now) {
    const live = new LiveQuery("Ama", "free", () => now, { check: () => true, everything: () => true }), site = "new-bakery.example";
    live.addSite("Ama", site);
    const s = live.sites.get(site);
    s.proof = "not_asked";
    s.mark = "lynkquery-sample0line0only0123456";
    live.send();
    live.answered(live.changes.map((c) => ({ seq: c.seq, state: "accepted", why: null })));
    return { live, site, today: new Date(now * 1000).toISOString().slice(0, 10), speeds: [], moves: [], listed: [], checked: 0, lands: [], proofs: [], near: null, shop: null, drafts: [], harm: null, linkFacts: [], drafted: [], serverLog: [], all: [{ site, health: null, visits: null, before: null, up: 0, down: 0 }], robots: {}, tell: { key: "6b".repeat(16), state: "" }, pages: [], health: null, findings: [], asked: 0, things: [], words: [], drop: [], told: [], texts: [], old: [], ai: { assistants: [], accounts: [], result: { asked: 0, assistants: [], rivals: [], cited: [], tone: null, look: [] } }, rivals: [], rising: [], inside: [], open: null, band: null, gone: [], voice: [], outlines: [], report: { running: false, last: null, history: [] } };
}
export function qsWorld(now) {
    const ai = { assistants: [{ id: "sample-a", name: "Assistant A" }, { id: "sample-b", name: "Assistant B" }, { id: "sample-c", name: "Assistant C" }], accounts: [{ assistant: "sample-a", name: "Assistant A", most: 200, used: 48, state: "on" }], result: { asked: 48, assistants: [{ assistant: "Assistant A", asked: 48, low_bp: 3_333, high_bp: 5_833 }], rivals: [{ name: "Good Oven", n: 21 }, { name: "Sun Bakery", n: 9 }], cited: [{ name: "city-news.example", n: 17 }, { name: "amas-bread.example", n: 12 }, { name: "food-map.example", n: 8 }], tone: { good: 13, bad: 3, both: 1, none: 5 }, look: [{ id: 1, assistant: "Assistant A", question: "How much is rye bread in Kigali?", fact: "Price of rye bread", text: "Rye bread in Kigali costs between 3,000 and 4,000 francs, depending on the bakery." }] } };
    const RP = (address, title, heads, words) => ({ address: ["https", address].join("://"), read: new Date((now - 3 * 86_400) * 1000).toISOString().slice(0, 10), title, heads, words, status: 200 }), rday = (n) => new Date((now - n * 86_400) * 1000).toISOString().slice(0, 10);
    const rivals = [{ rival: "good-oven.example", band: { month: "2026-11", band: 100_000, before: 500_000 }, visits: { low: 9_000, high: 40_000, owners: 14 }, pages: [RP("good-oven.example/", "Good Oven: fresh bread in Kigali every day", ["Fresh bread every morning", "Birthday cake and party orders"], 640), RP("good-oven.example/rye", "Rye bread from 3,200", ["Our rye bread", "Fresh bread every morning"], 410)], changes: [{ address: "https://good-oven.example/rye", day: rday(3), what: "title_changed", was: "Rye bread", now: "Rye bread from 3,200" }, { address: "https://good-oven.example/fair", day: rday(10), what: "gone", was: "Summer fair", now: "" }] }, { rival: "sun-bakery.example", band: { month: "2026-11", band: null, before: null }, visits: null, pages: [RP("sun-bakery.example/", "Sun Bakery", ["Birthday cake in Kigali", "Fresh bread every morning"], 220)], changes: [] }];
    const drafted = [], outlines = [], report = { running: false, last: { ended: now - 2 * 86_400, new: 3, fixed: 5, back: 1 }, history: [61, 68, 74, 79].map((health, i) => ({ at: now - (30 - i * 7) * 86_400, health })) }, told = [];
    let ago = 0;
    const put = {}, live = new LiveQuery("Ama", "pro", () => now - ago * 86_400, { everything: () => true, page: (a, p, v) => { put[`${a} ${p}`] = v; return true; }, ads: () => "sample-1", task: (title) => { told.push(`task ${title}`); return `sample-task-${told.length}`; }, taskOpen: () => true, connectAi: (id, most) => { const a = ai.assistants.find((x) => x.id === id); if (!a)
            return false; ai.accounts = [...ai.accounts.filter((x) => x.assistant !== id), { assistant: id, name: a.name, most, used: 0, state: "on" }]; return true; }, check: () => { report.running = true; return true; }, draftText: (_s, p) => { drafted.splice(0, drafted.length, { word: p.word, text: `${p.word[0].toUpperCase()}${p.word.slice(1)} from Kigali, baked every morning.\n\n${p.parts.map((x) => `${x[0].toUpperCase()}${x.slice(1)}\n${/price/i.test(x) ? "Our rye bread costs 3,500." : "Write here, in your own words, what your customers ask most."}`).join("\n\n")}`, out: ["We have baked since 1987."] }); return true; }, lineFix: (page, part) => { const p = pages.find((x) => x.address === page), after = { "title /rye": "Rye bread in Kigali, baked every morning", "title /cakes": "Birthday cakes in Kigali, ready in two days", "description /rye": "Rye bread baked every morning in Kigali. Order before nine and collect it warm the same day.", "description /order": "Order bread in Kigali for today and collect it warm from seven in the morning." }[`${part} ${new URL(page).pathname}`]; return p && after ? { before: part === "title" ? p.title : p.desc, after } : null; }, logKey: () => "lqlog_sample-key-not-real", outline: (_s, word, l) => { const i = outlines.findIndex((o) => o.word === word), o = { word, waiting: 0, closed: 0, results: l.map((address, n) => ({ address, lang: "en", headings: ["Fresh every morning", "Prices", n % 2 ? "Opening hours" : "How to order", ...(n === 0 ? ["Our story"] : [])], words: 420 + n * 90 })) }; if (i < 0)
            outlines.unshift(o);
        else
            outlines[i] = o; return true; }, tell: (w, k) => { told.push(`${w} ${k}`); } });
    live.addPerson("Ama", "Joel", "manager");
    live.addPerson("Ama", "Keza", "staff");
    live.addSite("Ama", QS_SITE);
    const hill = live.addClient("Ama", "Hill Tea", "");
    if (hill.ok)
        live.letIn("Ama", hill.id, "Cora");
    const site = "amas-bread.example";
    const long = "We bake every morning before the sun is up with flour from the hills around the city and you can collect your order warm from seven. ".repeat(4), pages = [qsPage("/", "Fresh bread in Kigali, baked every day", "Order fresh bread in Kigali before nine and collect it warm the same morning.", "Fresh bread in Kigali", long), qsPage("/rye", "Rye bread", "", "Rye bread", long + "Our rye costs 3,500.", `<script type="application/ld+json">{"@type":"Product","name":"Rye bread","image":"${QS_SITE}/rye.webp","offers":{"@type":"Offer","price":"3000","priceCurrency":"RWF"}}<\/script>`), qsPage("/cakes", "Birthday cakes", "Birthday cakes made to order in Kigali, ready in two days, with your own words on top.", "", "Cakes for every birthday. ".repeat(20), `<meta name="robots" content="noindex">`), qsPage("/order", "Rye bread", "", "Order", "Order here. +250 788 000 000")];
    const whole = qyWhole(pages, { robots_status: 200, robots_text: `User-agent: *\nAllow: /\nSitemap: ${QS_SITE}/sitemap.xml`, list_status: 200, list: ["/", "/rye", "/cakes"].map((p) => ({ address: QS_SITE + p, changed: "2026-12-01" })), two_hosts: false, http_open: false, now }, `${QS_SITE}/`), visits = { "/": 900, "/rye": 400, "/cakes": 1_200, "/order": 250 };
    const r = [...pages.map((p) => qyCheck(p.facts, p.address, p.data)), qyCheck(whole, `${QS_SITE}/`)], findings = qyFirst(r.flatMap((x) => x.findings), (p) => visits[new URL(p).pathname] ?? 0);
    live.draftFix("LynkAssist", { site, page: `${QS_SITE}/rye`, check: "description", before: "", after: "Dark rye bread baked in Kigali every morning. Order before nine and collect it warm." });
    live.draftFix("Keza", { site, page: `${QS_SITE}/cakes`, check: "search", before: "noindex", after: "index" });
    live.draftFix("LynkAssist", { site, page: `${QS_SITE}/order`, check: "title", before: "Rye bread", after: "Order bread in Kigali for today" });
    const f = (a, b) => [{ source: "lynkomni_searches", value: a, day: "2026-12-20" }, ...(b === null ? [] : [{ source: "planner_file", value: b, day: "2026-12-01" }])], P = (k) => Array.from({ length: 10 }, (_, i) => `${k}/${i}`), half = (a, b) => [...P(a).slice(0, 6), ...P(b).slice(0, 4)];
    const words = [{ word: "bread kigali", figs: f(8_000, 12_000), click_bp: 400, price: 50, now: 21, before: 34, results: P("a") }, { word: "fresh bread near me", figs: f(3_900, 4_400), click_bp: 500, price: 120, now: 48, before: 45, results: half("a", "z") }, { word: "birthday cake kigali", figs: f(2_600, null), click_bp: 700, price: 160, now: 190, before: 62, results: P("b") }, { word: "rye bread", figs: f(900, 1_000), click_bp: 1_000, price: 200, now: 12, before: 12, results: P("c") }, { word: "sourdough price", figs: [], click_bp: 0, price: 0, now: 0, before: 0, results: P("d") }];
    const came = [["search", "phone", 620], ["direct", "phone", 210], ["social", "phone", 160], ["search", "computer", 140], ["assistant", "computer", 90], ["website", "tablet", 40]];
    for (const [kind_of_source, kind_of_device, n] of came)
        for (let i = 0; i < n; i++)
            live.count(site, { day: "2026-12-24", page: ["/", "/rye", "/", "/cakes", "/", "/cakes/wedding", "/order"][i % 7], kind_of_source, kind_of_device });
    for (const [w, found, n] of [["rye bread", true, 41], ["birthday cake", true, 33], ["opening hours", false, 27], ["gluten free", false, 14], ["wedding cake", false, 9], ["samosa", false, 3]])
        for (let i = 0; i < n; i++)
            live.searched(site, w, found);
    live.follow("Ama", site, words.map((w) => w.word));
    const in3 = new Date(Date.UTC(new Date(now * 1000).getUTCFullYear(), new Date(now * 1000).getUTCMonth() + 4, 0)).toISOString().slice(0, 10);
    live.setGoal("Ama", { site, kind: "visits", word: null, target: 1_500, by_day: in3 });
    live.setGoal("Ama", { site, kind: "place", word: "bread kigali", target: 3, by_day: in3 });
    live.addPerson("Ama", "Lina", "viewer");
    const side = (shows, clicks, position_x10) => ({ shows, clicks, position_x10, counted: null });
    const drop = [{ page: "/cakes", before: side(4_000, 420, 62), after: side(300, 60, 190), status: 200, hidden: true }, { page: "/rye", before: side(3_000, 400, 12), after: side(2_100, 280, 12), status: 200, hidden: false }, { page: "/order", before: side(900, 80, 45), after: side(900, 74, 46), status: 200, hidden: false }];
    const things = [{ id: "cakes", kind: "fix", worth: 540_000, minutes: 2, what: "qy_thing_cakes" }, { id: "rye", kind: "write", worth: 180_000, minutes: 10, what: "qy_thing_rye" }, { id: "links", kind: "link", worth: 90_000, minutes: 15, what: "qy_thing_links" }, { id: "advert", kind: "advert", worth: 60_000, minutes: 20, what: "qy_thing_advert" }];
    live.setMeanings("Ama", site, "roll", "bread: bread, dinner, bake, flour\nsushi: sushi, tuna");
    live.setFact("Ama", site, "Price of rye bread", "3,500", `${QS_SITE}/rye`);
    live.setFact("Ama", site, "Opening hours", "07:00 – 19:00", "");
    const ask = (assistant, named, fact, said) => { live.noteAnswer("Keza", site, { assistant, question: "Where can I buy rye bread in Kigali?", named, fact, said }); for (const [i, question] of ["Who bakes fresh bread in Kigali?", "Where can I order a birthday cake?", "Which bakery opens early?"].entries())
        live.noteAnswer("Keza", site, { assistant, question, named: i === (ago % 2) || (i === 2 && named && ago < 5), fact: null, said: null }); };
    ago = 20;
    ask("Assistant A", true, "Price of rye bread", "3,000");
    ask("Assistant B", false, "Opening hours", "08:00 – 18:00");
    live.corrected("Keza", site, "Assistant B", "Opening hours");
    ago = 9;
    ask("Assistant A", false, null, null);
    ask("Assistant B", true, null, null);
    ago = 1;
    ask("Assistant A", true, null, null);
    ask("Assistant B", true, "Opening hours", "07:00 – 19:00");
    ago = 0;
    live.addName("Ama", site, "Ama's Bread", true);
    live.addName("Ama", site, "Good Oven", false);
    live.addName("Ama", site, "Sun Bakery", false);
    live.addQuestions("Ama", site, ["Where can I buy fresh bread in Kigali?", "Which bakery opens early?"], null);
    live.addQuestions("Ama", site, ["How much is rye bread in Kigali?"], "Price of rye bread");
    live.addRival("Ama", site, "good-oven.example");
    live.addRival("Ama", site, "sun-bakery.example");
    live.notePlace("Ama", site, "bread kigali", "", 2);
    live.notePlace("Ama", site, "bread kigali", "good-oven.example", 1);
    live.bringRivalWords("Ama", site, "good-oven.example", [["rye bread", 900], ["sandwich platter", 1_400], ["bread delivery kigali", 2_100]]);
    const L = (list) => list.split(" ").map((x) => { const [from, to] = x.split(">"); return { from: ["https", from].join("://"), to: to ? QS_SITE + to : null }; });
    ago = 60;
    live.setLinks("Ama", site, "", L("city-news.example/a>/ old-blog.example/x>/rye food.example/1>/old/rye"));
    ago = 3;
    live.setLinks("Ama", site, "", L("city-news.example/a>/ city-news.example/b>/cakes food.example/1>/old/rye travel.example/kigali>/old/rye school.example/lunch>/old/cakes.html market.example/fair>/summer-fair"));
    live.setLinks("Ama", site, "Good Oven", L("city-news.example/a food-map.example/k visit-kigali.example/b"));
    live.setLinks("Ama", site, "Sun Bakery", L("food-map.example/k visit-kigali.example/c"));
    live.setLinks("Ama", site, "Hill Bread", L("food-map.example/h school-board.example/d"));
    ago = 0;
    const day = (n, x) => ({ word: "", clicks: 0, shows: 0, sales: 0, linking: 0, law: false, ...x, address: QS_SITE + x.address, changed_days: n }), old = [day(40, { address: "/", word: "bread kigali", clicks: 900, shows: 9_000, sales: 60, linking: 12 }), day(30, { address: "/rye", word: "rye bread", clicks: 400, shows: 3_000, sales: 22, linking: 4 }), day(500, { address: "/rye-2021", word: "rye bread", clicks: 14, shows: 260 }), day(700, { address: "/easter-2020", word: "easter bread 2020", shows: 8 }), day(420, { address: "/cakes", word: "birthday cake kigali", clicks: 60, shows: 7_000, sales: 9, linking: 2 }), day(900, { address: "/terms", shows: 3, law: true })];
    for (const p of old)
        if (p.law)
            live.setLaw("Ama", p.address, true);
    report.history.push({ at: now - 2 * 86_400, health: qyHealth(r) ?? 0 });
    {
        const s = live.sites.get(site);
        s.proven = true;
        s.proof = "proven";
        s.google = { by: "Ama", at: now };
        s.counter = true;
        s.key = "sample-code";
    }
    live.send();
    live.answered(live.changes.map((c) => ({ seq: c.seq, state: "accepted", why: null }))); // the sample's own start is already with the cloud
    const mon = (n) => { const d = new Date(now * 1000); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - n, 0)).toISOString().slice(0, 10); }, old1 = [58, 55, 51, 52, 47, 44, 40, 38, 39, 36, 34, 31, 28, 30, 27, 25, 24, 22].map((p, i) => ({ word: "bread kigali", country: "", day: mon(18 - i), value: p * 10 }));
    live.bringHistory("Ama", site, "Rank Book", "place", [...old1, ...old1.map((r) => ({ ...r, word: "rye bread", value: Math.max(10, r.value - 200) }))]);
    live.bringHistory("Ama", site, "Old List", "place", old1.slice(0, 9).map((r, i) => ({ ...r, value: r.value + (i % 3 === 0 ? 20 : 0) })));
    live.send();
    live.answered(live.changes.map((c) => ({ seq: c.seq, state: "accepted", why: null })));
    outlines.push({ word: "rye bread", waiting: 0, closed: 0, results: [["good-oven.example/rye", ["Our rye bread", "Prices", "How we bake it"], 640, ["Product"], 100_000], ["sun-bakery.example/loaves", ["Loaves", "Prices"], 380, ["Product", "FAQPage", "Product"], null], ["food-map.example/rye", ["Rye bread in Kigali", "How we bake it"], 900, ["Article"], undefined], ["hill-bread.example/rye", ["Rye bread", "Prices", "Order"], 520, ["Product"], 1_000_000]].map(([a, headings, n, kinds, band]) => ({ address: ["https", a].join("://"), lang: "en", headings: headings, words: n, kinds: kinds, ...(band === undefined ? {} : { band: band }) })) });
    live.addSite("Ama", "https://amas-cafe.example");
    live.sites.get("amas-cafe.example").mark = "lynkquery-sample1line1only0123456";
    for (const [w, good] of [["friendly", true], ["fresh", true], ["expensive", false], ["slow", false]])
        live.tone("Ama", site, w, good);
    live.mark("Ama", site, rday(3), "New rye recipe");
    live.mark("Ama", site, rday(12), "Opened on Sundays");
    for (const [before, page, n] of [["/", "/rye", 210], ["/", "/cakes", 160], ["/rye", "/order", 140], ["/cakes", "/cakes/wedding", 48], ["/cakes/wedding", "/order", 21], ["/order", "/terms", 3]])
        for (let i = 0; i < n; i++)
            live.count(site, { day: "2026-12-24", page, kind_of_source: "website", kind_of_device: "phone", before });
    live.tag("Ama", site, "rye bread", "Loaves", true);
    live.tag("Ama", site, "sourdough price", "Loaves", true);
    live.send();
    live.answered(live.changes.map((c) => ({ seq: c.seq, state: "accepted", why: null })));
    const open = { day: rday(14), wait: false, sites: [{ site: "city-news.example", links: 3, more: false }, { site: "food-map.example", links: 1, more: false }], lost: ["old-blog.example"], rivals: [{ rival: "good-oven.example", sites: 27 }, { rival: "sun-bakery.example", sites: 8 }], least: 2, gap: [{ site: "visit-kigali.example", rivals: ["good-oven.example", "sun-bakery.example"] }], mentions: [{ site: "travel-notes.example", title: "Three mornings with Ama's Bread", address: "https://travel-notes.example/kigali" }], titles: [{ site: "food-map.example", text: "Sourdough bread and fresh bread in Kigali" }] };
    live.keepSheet("Ama", site, { name: "Hill Bread", note: "A good month for rye bread.", parts: ["visits", "places", "todo"], monthly: true });
    live.send();
    live.answered(live.changes.map((c) => ({ seq: c.seq, state: "accepted", why: null })));
    live.bringHistory("Ama", site, "Search Numbers", "searches", ["birthday cake kigali", "bread kigali"].flatMap((word) => Array.from({ length: 24 }, (_, i) => { const day = mon(23 - i), m = Number(day.slice(5, 7)); return { word, country: "", day, value: word === "bread kigali" ? 8_000 : m === 12 ? 4_600 : 1_900 }; })));
    for (const [clicks, cost, orders, expected] of [[210, 25_400, 7, 240], [180, 23_100, 5, 200], [330, 39_900, 12, 300]])
        live.adResult("Ama", site, { clicks, cost, orders, expected });
    live.send();
    live.answered(live.changes.map((c) => ({ seq: c.seq, state: "accepted", why: null })));
    for (const x of ["food-map.example/amas-bread", "city-guide.example/kigali/bakeries", "map-book.example/p/441"])
        live.addListing("Ama", site, x);
    live.send();
    live.answered(live.changes.map((c) => ({ seq: c.seq, state: "accepted", why: null })));
    const at = (kind, within) => ({ within, level: qySpeedLevel(kind, within) }), speeds = [{ page: "", visits: 2_140, shown: at("shown", 2_500), answered: at("answered", 150), jumped: at("jumped", 50) }, { page: "/", visits: 1_180, shown: at("shown", 2_000), answered: at("answered", 100), jumped: at("jumped", 25) }, { page: "/cakes", visits: 610, shown: at("shown", 5_000), answered: at("answered", 300), jumped: at("jumped", 200) }, { page: "/order", visits: 96, shown: at("shown", 3_000), answered: null, jumped: at("jumped", 10) }];
    const til = new Date((now + 61 * 86_400) * 1000).toISOString().slice(0, 10), moves = [["/old/fair", "/cakes/wedding", "broken"], ["/old/loaves", "/rye", "long_way"], ["/old/start", "/", "right"]].map(([a, b, state]) => ({ old: QS_SITE + a, new: QS_SITE + b, state: state, day: rday(2), until: til }));
    const listed = [{ address: "food-map.example/amas-bread", state: "read", missing: [], day: rday(2) }, { address: "city-guide.example/kigali/bakeries", state: "read", missing: ["Opening hours"], day: rday(2) }, { address: "map-book.example/p/441", state: "not_read", missing: [], day: rday(2) }].map((x) => ({ ...x, address: ["https", x.address].join("://") }));
    const past = new Date(Date.UTC(Number(rday(0).slice(0, 4)), Number(rday(0).slice(5, 7)) - 1, 0)).toISOString().slice(0, 7), top = (o) => Object.entries(o).sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1)).slice(0, 5);
    return { invited: { from: "Ama's Bread", client: "Hill Tea" }, drafts: [{ id: 2, kind: "redirects", site, name: "", month: null, rows: [[`${QS_SITE}/old-cakes`, `${QS_SITE}/cakes`], [`${QS_SITE}/fair`, null]], all: 2 }, { id: 1, kind: "own_report", site, name: "Hill Tea", month: past, rows: [], all: 0, figs: { [site]: { visits: Object.values(live.visitsOf(site, "day", past)).reduce((n, x) => n + x, 0) || null, sources: top(live.visitsOf(site, "source", past)), pages: top(live.visitsOf(site, "page", past)), places: words.slice(0, 5).map((x) => [x.word, x.before || null]), health: 58 } } }], speeds, moves, listed, checked: 34, lands: [{ word: "roll", country: "GB", waiting: 0, results: ["Soft bread rolls recipe", "Bake rolls with flour", "Sushi roll"].map((heads, i) => ({ address: ["https:", "", `uk${i}.example/roll`].join("/"), heads })) }, { word: "roll", country: "US", waiting: 0, results: ["Sushi roll menu", "Tuna roll with rice", "Dinner rolls"].map((heads, i) => ({ address: ["https:", "", `us${i}.example/roll`].join("/"), heads })) }], proofs: [{ part: "description", day: "2026-12-24", answer: "worked", low: 8, high: 21, pages: 14 }, { part: "title", day: "2026-12-24", answer: "not_sure", low: -4, high: 9, pages: 11 }], shop: { reviews: QS_REVIEWS.length, out: ["Birthday cake"] }, near: { branches: 3, words: [qsNear("bread", rday(1))] }, harm: { since: "2026-12-18", until: "2026-12-24", bad: 1_140, all: 1_260, sites: [{ site: "best-pills.example", signs: ["same_words", "no_topic"] }, { site: "win-cash.example", signs: ["same_words", "no_topic", "hidden_link"] }, { site: "link-farm.example", signs: ["links_everywhere", "copied_site"] }], left_out: ["city-forum.example"], read: 38, of: 41 }, linkFacts: [{ site: "city-news.example", popular: true, topic: false, counts: true }, { site: "food-map.example", popular: false, topic: true, counts: true }, { site: "link-list.example", popular: false, topic: false, counts: true }, { site: "forum.example", popular: true, topic: true, counts: false }], drafted, serverLog: [{ name: "Googlebot", real: 412, fake: 38, unchecked: 0, wasted: 27 }, { name: "GPTBot", real: 96, fake: 0, unchecked: 0, wasted: 4 }, { name: "ClaudeBot", real: 0, fake: 0, unchecked: 51, wasted: 2 }], all: [{ site, health: qyHealth(r), visits: 1_260, before: 1_410, up: 1, down: 1 }, { site: "amas-cafe.example", health: 72, visits: 480, before: 395, up: 3, down: 0 }], robots: { Googlebot: ["192.0.2.0/27"], bingbot: ["198.51.100.0/28"], GPTBot: ["203.0.113.0/28"] }, tell: { key: "5a6d706c652d6b65792d6e6f742d7265", state: "" }, open, rising: [{ word: "sourdough price", day: rday(2), sources: [{ source: "search_box", ratio_pct: 240 }, { source: "wikipedia", ratio_pct: 280 }] }], inside: [{ from: `${QS_SITE}/`, to: `${QS_SITE}/cakes`, words: "birthday cakes" }, { from: `${QS_SITE}/order`, to: `${QS_SITE}/rye`, words: "rye bread" }], today: new Date(now * 1000).toISOString().slice(0, 10), live, site, pages, health: qyHealth(r), findings, asked: r.reduce((n, x) => n + x.asked, 0), things, words, drop, told, report, old, ai, rivals, band: 500_000, gone: ["/old/rye", "/old/cakes.html", "/summer-fair"].map((p) => QS_SITE + p), voice: [{ word: "bread kigali", mine: 300, all: 1_000 }, { word: "birthday cake kigali", mine: 200, all: 2_000 }, { word: "rye bread", mine: 0, all: 500 }], outlines, texts: [{ address: `${QS_SITE}/rye`, text: "Rye bread \"price\":\"3000\" Our rye costs 3,500." }] };
}

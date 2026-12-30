/** LynkQuery reads the web: addresses, the robots file, the page list, a page's parts, the crawler's manners, and every one of the
 *  register's checks firing on a real broken page and staying quiet on a good one. Nothing here opens a connection. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { QUERY_REG } from "../src/query.generated.js";
import { QyCrawl, QySeen, qyAddress, qyAllowed, qyPageList, qyParts, qyRobots, qySearchEngine, qySite, qyRobotsStrange, qyStrangeOrders } from "../src/queryweb.js";
import { qyApart, qyCheck, qyChecksTotal, qyFacts, qyFirst, qyHealth, qyMark, qyWhole } from "../src/querycheck.js";
import type { QyFinding, QyPage, QyRead, QySiteFacts } from "../src/querycheck.js";

const NOW = Date.UTC(2026, 11, 25) / 1000;
const read = (address: string, html: string, more: Partial<QyRead> = {}): QyRead => ({ address, status: 200, hops: 0, html, headers: {}, ms: 100, ...more });
const words = (n: number, w = "bread"): string => Array.from({ length: n }, (_, i) => `${w}${i}`).join(" ");
const SAFE = { "content-encoding": "gzip", "cache-control": "max-age=600", "strict-transport-security": "max-age=1", "content-security-policy": "default-src 'self'; frame-ancestors 'none'", "x-content-type-options": "nosniff", "referrer-policy": "origin", "permissions-policy": "camera=()", "content-type": "text/html; charset=utf-8" };

test("addresses keep one form, and a search engine's result pages are never read", () => {
  assert.equal(qyAddress("HTTPS://Shop.Example:443/a?utm_source=x&b=1#part"), "https://shop.example/a?b=1");
  assert.equal(qyAddress("../c", "https://shop.example/a/b"), "https://shop.example/c");
  for (const bad of ["", "javascript:alert(1)", "ftp://x.example/", "https://me:secret@x.example/", "not an address"]) assert.equal(qyAddress(bad), null, bad);
  assert.equal(qySite("https://www.shop.example/a"), "shop.example");
  assert.deepEqual(["https://www.google.com/search?q=x", "https://google.co.uk/", "https://www.bing.com/search?q=x", "https://support.google.com/webmasters", "https://bakery.example/search"].map(qySearchEngine), [true, true, true, false, false]);
});

test("the robots file: own group first, the longest rule decides, stars and ends", () => {
  const t = "User-agent: *\nDisallow: /private\nCrawl-delay: 4\n\nUser-agent: lynkquerybot\nDisallow: /shop/*.pdf$\nAllow: /shop/open.pdf\nDisallow: /cart\n\nSitemap: https://a.example/pages.xml";
  const me = qyRobots(t), all = qyRobots(t, "OtherBot");
  assert.deepEqual(["/private", "/shop/x.pdf", "/shop/open.pdf", "/shop/x.pdf?a", "/cart/1"].map((p) => qyAllowed(me, `https://a.example${p}`)), [true, false, true, true, false]);
  assert.deepEqual([all.delay_s, qyAllowed(all, "https://a.example/private/x"), me.lists], [4, false, ["https://a.example/pages.xml"]]);
  assert.equal(qyAllowed(qyRobots("User-agent: *\nDisallow:"), "https://a.example/x"), true, "an empty rule closes nothing");
});

test("the page list and lists of lists", () => {
  const l = qyPageList("<urlset><url><loc>https://a.example/?a=1&amp;b=2</loc><lastmod>2026-12-01</lastmod></url><url><loc>https://a.example/b</loc></url></urlset>");
  assert.deepEqual(l, { pages: [{ address: "https://a.example/?a=1&b=2", changed: "2026-12-01" }, { address: "https://a.example/b", changed: null }], lists: [], ok: true });
  assert.deepEqual(qyPageList("<sitemapindex><sitemap><loc>https://a.example/1.xml</loc></sitemap></sitemapindex>").lists, ["https://a.example/1.xml"]);
  assert.equal(qyPageList("<html>").ok, false);
});

test("a page's words and parts, also from careless code", () => {
  const p = qyParts("<!doctype html><title>A &amp; B</title><body><h1>Fresh <b>bread</b></h1><script>if (a < b) x('</b>')</script><p hidden>secret</p><a href=/x title='go'>Go</a><img alt=Loaf src=l.png><p>5 < 6 &#233;");
  assert.equal(p.tags.find((t) => t.name === "title")!.text, "A & B"); assert.equal(p.tags.find((t) => t.name === "h1")!.text, "Fresh bread");
  assert.equal(p.text, "Fresh bread Go 5 < 6 é"); assert.deepEqual([p.doctype, p.tags.find((t) => t.name === "a")!.attrs], [true, { href: "/x", title: "go" }]);
  for (const odd of ["<", "<a", "<a b=\"", "</", "<!--", "<script>", "<p<p>", "&#x110000;", "<a b=c d"]) assert.doesNotThrow(() => qyParts(odd));
  const t0 = Date.now(); qyParts("<a ".repeat(200_000)); qyParts("<!--".repeat(100_000)); qyParts("&#".repeat(200_000)); assert.ok(Date.now() - t0 < 3_000, "a hostile page never holds the reader up");
});

test("the crawler waits, slows down for a busy website, obeys the robots file, visits once and carries on where it stopped", () => {
  const c = new QyCrawl("https://a.example/", 100);
  assert.equal(c.next(), null, "nothing is read before the robots file has answered");
  assert.equal(c.rules(503, ""), "closed"); assert.equal(c.next(), null, "a failing robots file keeps the crawler out");
  c.rules(200, "User-agent: *\nDisallow: /no\nCrawl-delay: 2"); assert.equal(c.pace, 2_000);
  const a = c.next()!; assert.equal(c.got(a, { status: 429, ms: 5, links: [], retry_after_s: 9 }), 9_000);
  assert.equal(c.next(), a, "tried again later"); assert.equal(c.got(a, { status: 200, ms: 50, links: ["/b", "/b#x", "/no/1", "https://other.example/", "https://www.a.example/c"] }), 4_500);
  assert.deepEqual([c.known, c.left], [4, 3], "another website is never followed");
  const d = QyCrawl.from(structuredClone(c.save())), seen: string[] = [];
  for (let x = d.next(); x; x = d.next()) { seen.push(x); d.got(x, { status: 200, ms: 50, links: ["/", "/b"] }); }
  assert.deepEqual(seen.sort(), ["https://a.example/b", "https://www.a.example/", "https://www.a.example/b", "https://www.a.example/c"], "each address once"); assert.equal(d.closed, 1);
  const few = new QyCrawl("https://a.example/", 2); few.rules(404, ""); let n = 0; for (let x = few.next(); x; x = few.next()) { n++; few.got(x, { status: 200, ms: 1, links: [`/${n}`, `/${n}a`] }); } assert.equal(n, 2, "never past the plan's pages");
  const s = new QySeen(); let fresh = 0; for (let i = 0; i < 200_000; i++) if (s.add(`https://a.example/p/${i % 100_000}`)) fresh++; assert.equal(fresh, 100_000);
});

// ---- every check fires
const BAD = `<html lang="xx-yyyyyyy"><head><meta name="viewport" content="width=900, user-scalable=no"><meta name="viewport" content="x"><!--${"-".repeat(1100)}--><meta charset="utf-8">
<title>BREAD BREAD BREAD SHOP WITH A VERY LONG TITLE THAT GOES ON AND ON AND ON</title><title>two</title><meta name="description" content="short"><meta name="description" content="b"><meta name="robots" content="noindex,nofollow,nosnippet,noai,no-index">
<meta http-equiv="refresh" content="0;url=/x"><link rel="canonical" href="//other.example/x#part"><link rel="canonical" href="/b"><link rel="alternate" hreflang="zz-q" href="/fr"><link rel="alternate" hreflang="fr" href="/fr"><link rel="alternate" hreflang="fr" href="/fr2">
<meta property="og:image" content="/i.png"><meta property="og:url" content="https://bad.example/else"><style>${"a".repeat(50_001)}</style><script>${"b".repeat(100_001)}</script>
${Array.from({ length: 16 }, (_, i) => `<script src="https://cdn${i}.example/a.js"></script>`).join("")}${Array.from({ length: 7 }, (_, i) => `<link rel="stylesheet" href="/s${i}.css">`).join("")}${Array.from({ length: 5 }, (_, i) => `<link rel="preload" as="font" href="/f${i}.woff2">`).join("")}
<script src="http://bad.example/unsafe.js"></script><script type="application/ld+json">{broken</script>
<script type="application/ld+json">[{"@type":"Product","name":"Bread &amp; Cake","description":"Fish & chips","url":"/p","offers":{"@type":"Offer","price":"12,50 euro","priceCurrency":"EURO","availability":"Maybe"}},{"@type":"Product","offers":{"@type":"Offer","price":"98765.00"}},{"@type":"Article","datePublished":"2026-13-40"},{"@type":"AggregateRating","ratingValue":"9"}]</script><div>in head</div></head>
<body><title>late</title><link rel="canonical" href="/late"><h1>${"long ".repeat(20)}</h1><h1>b</h1><h4></h4><p>${"Lorem"} ipsum. Call +250 788 000 000</p><p style="text-indent:-9999px">hidden</p><object></object><marquee>go</marquee>
<img src="${"http"}://bad.example/a.gif" loading="lazy"><img alt="photo.jpg" src="/gone.png"><img alt="${"x".repeat(251)}" src="/big.png"><img alt="" src=""><img alt="d" src="data:image/png;base64,${"A".repeat(8_001)}">${"<img alt='x' src='/ok.png'>".repeat(11)}
<a href="/gone">gone</a><a href="/moved">moved</a><a href="https://dead.example/">dead</a><a href="/e"></a><a href="/c">Click here</a><a href="javascript:go()">go</a><a href="http://bad.example/old">old</a><a href="/n" rel="nofollow">n</a><a href="http://localhost/x">test</a><a href="#nothing">part</a><a href="/a b">space</a><a href="tel:abc">call</a><a href="mailto:x">mail</a><a href="https://o.example/" target="_blank">o</a><a href="/s1">same</a><a href="/s2">same</a>
${Array.from({ length: 301 }, (_, i) => `<a href="/l${i}">l${i}</a>`).join("")}<form action="http://bad.example/send"><input><input type="email"></form><button></button><iframe src="http://bad.example/f"></iframe><table><tr><td>1</table><i id="z"></i><i id="z"></i><i tabindex="3"></i><video src="v.mp4" autoplay></video><i role="wizard"></i><a href="/h" aria-hidden="true">h</a>
${"<div>".repeat(40)}${"<i>x</i>".repeat(1_200)}</body></html>`;

test("every check of the register fires on a page or a website that has the fault", () => {
  const fired = new Set<string>(), run = (p: QyPage): QyFinding[] => { const r = qyCheck(p.facts, p.address, p.data); for (const x of r.findings) fired.add(x.id); return r.findings; };
  const robots = qyRobots("User-agent: *\nDisallow: /Bad\nDisallow: /s"), files = { "https://bad.example/gone": { status: 404, bytes: 0 }, [["https://bad.example/gone", "png"].join(".")]: { status: 404, bytes: 0 }, "https://bad.example/moved": { status: 301, bytes: 0 }, "https://dead.example/": { status: 0, bytes: 0 }, [["https://bad.example/big", "png"].join(".")]: { status: 200, bytes: 2_000_000 }, "https://cdn1.example/a.js": { status: 200, bytes: 600_000 }, "https://cdn2.example/a.js": { status: 404, bytes: 0 }, "https://bad.example/s1.css": { status: 200, bytes: 200_000 }, "https://bad.example/s2.css": { status: 404, bytes: 0 } };
  run(qyFacts(read(`https://bad.example/Bad//x_x/x/x/d/e/f%20g/${"y".repeat(80)}?a=1&b=2&PHPSESSID=9`, BAD, { files, ms: 2_000, hops: 2, loop: true, temporary: true, headers: { "x-robots-tag": "index", server: "nginx/1.2", "set-cookie": "a=b" } }), robots));
  run(qyFacts(read("http://bad.example/list?page=2", "<title></title><meta name=description content=''><link rel=canonical href='https://bad.example/list'><input type=password>", { hops: 1 })));
  run(qyFacts(read("https://bad.example/unsafe-main", "<title>Same words</title><meta name=description content='Same words'><link rel=canonical href='http://bad.example/unsafe-main'>")));
  run(qyFacts(read("https://bad.example/404", "<title>Page not found</title><p>Sorry</p>"))); run(qyFacts(read("https://bad.example/none", ""))); run(qyFacts(read("https://bad.example/call", "<title>Call</title><p>Call +250 788 000 000 today</p>")));
  run(qyFacts(read("https://bad.example/story", `<html lang=en><head><title>${"A title that is much too long for any result page ".repeat(2)}</title><meta name=description content="${"d".repeat(170)}"><meta property="og:url" content="https://bad.example/z"><link rel=canonical href="https://bad.example/story"><link rel=alternate hreflang=fr href="https://bad.example/story"></head><article><h1>Story</h1>${words(850)} ${"same ".repeat(200)}</article>`)));
  run(qyFacts(read("https://bad.example/heavy", `<title>t</title><p>${words(20)}</p><!--${"x".repeat(160_000)}-->`))); run(qyFacts(read("https://bad.example/data", "<title>t</title><script type='application/ld+json'>{\"name\":\"x\"}</script><video muted></video>")));
  run(qyFacts(read("https://bad.example/app", "<title>Wait</title><link rel=canonical href=/app>", { rendered: `<title>App</title><link rel=canonical href=/other><meta name=robots content=noindex><h1>App</h1><a href=/z>z</a>${words(100)}<script type='application/ld+json'>{}</script>` })));
  for (const s of [404, 403, 429, 0, 500]) run(qyFacts(read(`https://bad.example/s${s}`, "", { status: s })));
  // too long to be read whole, marked links, a last day, the own search box, sharing said twice, a sharing picture that is gone
  run(qyFacts(read("https://bad.example/long", `<title>x</title><meta name=robots content="unavailable_after: 2027-01-01"><meta property="og:title" content=a><meta property="og:title" content=b><a href="/a?utm_source=news">a</a><!--${"x".repeat(2_000_001)}-->`))); run(qyFacts(read("https://bad.example/?s=bread", "<title>x</title>")));
  const gone = qyFacts(read("https://bad.example/share", "<title>x</title>")); gone.facts["og_image_broken"] = 1; run(gone); assert.equal(qyFacts(read("https://bad.example/search?q=a", "<title>x</title><meta name=robots content=noindex>")).facts["own_search_open"], 0);
  // the page data each kind needs
  for (const t of Object.keys(QUERY_REG.page_data)) run(qyFacts(read(`https://bad.example/${t}`, `<title>x</title><script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"${t}"}]}</script>`)));
  // the whole website
  const pg = (path: string, body: string, more: Partial<QyRead> = {}): QyPage => qyFacts(read(`https://w.example${path}`, body, more), qyRobots("User-agent: *\nDisallow: /closed")), text = words(600, "loaf"), chain = Array.from({ length: 8 }, (_, i) => pg(`/deep${i}`, `<title>deep ${i}</title><a href="/deep${i + 1}">next</a>`));
  const two = "<title>Same</title><meta name=description content='Same text'><h1>Same</h1>";
  const pages = [pg("/", `<title>Front</title><a href="/deep0">a</a><a href="/a">a2</a><a href="/hl">h</a>`), pg("/a", `${two}<p>${text}</p>`), pg("/b", `${two}<p>${text}</p>`), pg("/c", `<title>Near</title><p>${text} extra</p>`), pg("/hid", "<title>h</title><meta name=robots content=noindex><a href=/only>o</a>"), pg("/only", "<title>only</title>"), pg("/closed", "<title>c</title>"), pg("/moved", "<title>m</title>", { hops: 1 }), pg("/broken", "", { status: 404 }),
    pg("/nm", "<title>nm</title><link rel=canonical href=/a>"), pg("/c1", "<link rel=canonical href=/broken>"), pg("/c2", "<link rel=canonical href=/moved>"), pg("/c3", "<link rel=canonical href=/hid>"), pg("/c4", "<link rel=canonical href=/nm>"),
    pg("/hl", `<html lang=en><link rel=alternate hreflang=en href=/hl><link rel=alternate hreflang=fr href=/a><link rel=alternate hreflang=de href=/broken><link rel=alternate hreflang=es href=/moved><link rel=alternate hreflang=it href=/hid><link rel=alternate hreflang=pt href=/nm>`), pg("/rtl", `<html lang=ar><body><i role=checkbox>x</i><i aria-labelledby=gone>y</i>`), ...chain];
  const list = ["/", "/hid", "/closed", "/moved", "/broken", "/nm"].map((p) => ({ address: `https://w.example${p}`, changed: null }));
  const S: QySiteFacts = { robots_status: 200, robots_text: "User-agent: *\nCrawl-delay: 30\nDisallow: /", list_status: 200, list, two_hosts: true, http_open: true, unknown_status: 200, llms_status: 404, cert_days: 5, old_tls: true, now: NOW };
  const site = (s: QySiteFacts, ps = pages): void => { for (const x of qyCheck(qyWhole(ps, s, "https://w.example/"), "https://w.example/").findings) fired.add(x.id); };
  site(S); for (const p of pages) run(p);
  site({ ...S, robots_text: "Alow: /\nSitemap: /list.xml" }); site({ ...S, robots_status: 404 }); site({ ...S, robots_status: 503 }); site({ ...S, list_status: 404, list: null }); site({ ...S, list: null }); site({ ...S, list: [{ address: "https://w.example/", changed: "2027-01-01" }] }); site({ ...S, list: Array.from({ length: 50_001 }, (_, i) => ({ address: `https://w.example/${i}`, changed: "2026-01-01" })) });
  const all = [...QUERY_REG.checks.map((c) => c.id), ...Object.entries(QUERY_REG.page_data).flatMap(([t, v]) => Object.keys(v).map((p) => `data_${t}_${p}`)), ...QUERY_REG.answers_robots.map((b) => `reader_${b}`)];
  assert.deepEqual(all.filter((i) => !fired.has(i)), [], "checks that never fired");
  assert.equal(all.length, 366); assert.equal(qyChecksTotal(), 366); assert.equal(new Set(all).size, 366);
});

test("a good page is quiet, a check with no figure is not counted as passed, and the first fix is the one worth most", () => {
  const good = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Fresh bread in Kigali, baked daily</title><meta name="description" content="Order fresh bread in Kigali before nine and collect it warm the same morning."><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="canonical" href="https://good.example/bread"><link rel="icon" href="/i.png">
  <meta property="og:title" content="Fresh bread"><meta property="og:description" content="Baked daily"><meta property="og:image" content="${"https"}://good.example/b.webp"><meta property="og:url" content="https://good.example/bread"><meta property="og:type" content="website"><meta name="twitter:card" content="summary"><script type="application/ld+json">{"@type":"Product","name":"Loaf","image":"${"https"}://good.example/b.webp","description":"White","brand":"Good","sku":"1","offers":{"@type":"Offer","price":"12.50","priceCurrency":"RWF","availability":"https://schema.org/InStock"}}</script></head>
  <body><nav><a href="/">Start</a></nav><main><h1>Fresh bread</h1><p>${words(200)} 12.50</p><img src="/b.webp" alt="A white loaf" width="10" height="10"><label for="n">Name</label><input id="n"></main></body></html>`;
  const p = qyFacts(read("https://good.example/bread", good, { headers: SAFE })), r = qyCheck(p.facts, p.address, p.data);
  assert.deepEqual(r.findings.map((x) => x.id), []); assert.ok(r.asked > 150 && r.not_asked > 0); assert.equal(qyHealth([r]), 100); assert.equal(qyHealth([]), null, "no figures, no score");
  const f = (id: string, level: QyFinding["level"], page: string): QyFinding => ({ id, group: "x", level, page, count: 1 });
  assert.deepEqual(qyFirst([f("a", "high", "quiet"), f("b", "low", "busy"), f("c", "medium", "busy")], (x) => (x === "busy" ? 99 : 0)).map((x) => x.id), ["c", "b", "a"]);
  const w = words(300).split(" "), w2 = [...w]; w2[150] = "other"; assert.ok(qyApart(qyMark(w), qyMark(w2)) <= 12 && qyApart(qyMark(w), qyMark(words(300, "car").split(" "))) > 16);
});

test("lines of a robots file nobody understands, and orders that do not exist", () => {
  assert.deepEqual(qyRobotsStrange("\ufeff# a note\n\nDisallow: /early\nUser-agent: *\nDisallow:\nDisallow: private\nAllow: *.pdf\nNoindex: /x\nsome words\nSitemap: https://a.example/s.xml\nContent-Signal: ai-train=no\nCrawl-delay: 5 # slow\nUser-agent:\n"), ["Disallow: /early", "Disallow: private", "Noindex: /x", "some words", "User-agent:"]);
  assert.deepEqual(qyStrangeOrders("NOINDEX, follow, max-snippet: -1, max-image-preview:large, unavailable_after: Wed, 25 Jun 2030 15:00:00 PST, noarchive\ngooglebot: noindex, nofollow"), []); assert.deepEqual(qyStrangeOrders("no-index noindex, nofolow; x: y, bingbot: hide"), ["no-index", "nofolow;", "x:y", "bingbot:hide"]); assert.deepEqual(qyStrangeOrders("\n"), []);
});

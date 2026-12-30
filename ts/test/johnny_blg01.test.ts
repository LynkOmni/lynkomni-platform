/** Johnny's task BLG-01 (catalog/leaders.v1.json, LynkBlog): "Run LynkOmni's blog for a product launch", with LynkOmni's own
 *  sample staff (Johnny writes, Ana and Cleo edit, Ben checks claims, Grace publishes, Sam from support only reads). A
 *  release-notes post goes from draft to published only after every check and both approvals; typed prices, absolute claims,
 *  competitor and retired names and broken inside links are refused; the price comes live from billing; it goes out at its
 *  scheduled minute by itself; LynkLetter reaches only the subscribers who chose it and the weekly digest is never empty;
 *  LynkAssist drafts are accepted by a person and Ask about this post answers only from the post; a correction needs a second
 *  editor; an archived address forwards forever; reading figures under 5 stay hidden; feeds, sitemap and structured data follow.
 *  Every expected figure is worked out beside it (TST-001). LynkBlog is proven on its own: nothing else of LynkOmni is brought in. */
import { test } from "node:test";
import "../src/blogdesk.js";
import assert from "node:assert/strict";
import { LiveBlog, blBodyWords, blReadingMinutes, blSlug, blToc, blFactValue, blNeedsClaims } from "../src/bloglive.js";
import type { BlBlock, BlogFacts, BlSubscriber } from "../src/bloglive.js";

const DAY = 86_400_000;
const T0 = Date.UTC(2027, 0, 4, 9, 0);                 // Monday 4 January 2027, 09:00 UTC
/** Sample facts: LynkPOS Plus at 1500 cents (the locked price), 51 languages, 35 products; only these addresses exist. */
const FACTS: BlogFacts = {
  price: (f, t) => (f === "lynkpos" && t === "plus" ? 1500 : null),
  count: (k) => (k === "languages" ? 51 : k === "products" ? 35 : null),
  name: (f) => ({ lynkpos: "LynkPOS", lynkstock: "LynkStock" } as Record<string, string>)[f] ?? null,
  page: (f) => (f === "lynkpos" ? "/pos" : null),
  isAddress: (p) => ["/pos", "/pricing", "/blog"].includes(p),
};
const STAFF = [{ id: "johnny", name: "Johnny (sample)", role: "writer" as const }, { id: "ana", name: "Ana (sample)", role: "editor" as const },
  { id: "cleo", name: "Cleo (sample)", role: "editor" as const }, { id: "ben", name: "Ben (sample)", role: "claims_reviewer" as const },
  { id: "grace", name: "Grace (sample)", role: "publisher" as const }, { id: "sam", name: "Sam (sample)", role: "support" as const }];
/** Exactly 40 words (counted one by one: Every ... night). */
const FORTY = "Every shop can sell offline and online from one place with LynkPOS while stock stays right on every device and the books follow by themselves so the owner sees the whole day at once without typing anything twice at night";
const body = (): BlBlock[] => [
  { k: "heading", level: 2, text: "What is new" }, { k: "paragraph", text: FORTY }, { k: "paragraph", text: FORTY },
  { k: "heading", level: 2, text: "How to start" }, { k: "list", items: [FORTY, FORTY] },
  { k: "product", family: "lynkpos" }, { k: "fact", fact: "price", family: "lynkpos", tier: "plus" },
  { k: "image", visual: "spot-blog", alt: "A page of the blog with a heading and text lines" },
];
const DESC = "Sell at the counter and online from one place: stock stays right on every device and the books follow by themselves.";

function launch() {
  const blog = new LiveBlog(STAFF, FACTS);
  const id = blog.create("johnny", T0, { kind: "release_notes", topic: "sell", title: "LynkPOS sells offline and online in one place", description: DESC, blocks: body() }).id!;
  return { blog, id };
}
function approve(blog: LiveBlog, id: string, at = T0 + 3_600_000) {
  assert.ok(blog.submit("johnny", at, id).ok);
  assert.ok(blog.review("ana", at, id, "editor", true).ok);
  assert.ok(blog.review("ben", at, id, "claims", true).ok);
}

test("BLG-01 1: the post's figures come from its own words", () => {
  const { blog, id } = launch();
  const p = blog.get(id)!;
  assert.equal(blBodyWords(p.blocks), 166);              // headings 3 + 3 = 6; two paragraphs and two list items 4 x 40 = 160; 6 + 160 = 166
  assert.equal(blReadingMinutes(p.blocks), 1);           // 166 / 230 words a minute = 0.72, rounded up to 1
  assert.equal(p.slug, "lynkpos-sells-offline-and-online-in-one-place");
  assert.deepEqual(blToc(p.blocks).map((x) => x.anchor), ["what-is-new", "how-to-start"]);
  assert.equal(blSlug("Été & café: 50% off!"), "ete-and-cafe-50-off");   // plain letters, & as and, hyphens
  assert.ok(blNeedsClaims(p));                           // release notes, a product block and a price fact
  assert.deepEqual(blFactValue({ k: "fact", fact: "price", family: "lynkpos", tier: "plus" }, FACTS), { kind: "price", cents: 1500, family: "lynkpos", tier: "plus" });
  assert.deepEqual(blFactValue({ k: "fact", fact: "languages" }, FACTS), { kind: "count", n: 51 });
});

test("BLG-01 2: the claims check refuses typed figures, absolute words, competitors, retired names and broken links", () => {
  const { blog, id } = launch();
  const bad = [...body(), { k: "paragraph", text: "Now only $15 a month, 100% secure and guaranteed, better than Salesforce and LynkDash. See [prices](/price-list)." } as BlBlock];
  assert.ok(blog.edit("johnny", T0, id, { blocks: bad }).ok);
  const r = blog.submit("johnny", T0, id);
  assert.equal(r.ok, false); assert.equal(r.why, "checks");
  const checks = new Set(r.problems!.map((x) => x.check));
  for (const c of ["typed_figures", "banned_words", "competitor_names", "retired_names", "inside_links"]) assert.ok(checks.has(c as never), c);
  assert.equal(blog.get(id)!.state, "draft");
  assert.ok(blog.edit("johnny", T0, id, { blocks: body() }).ok);
  assert.ok(blog.submit("johnny", T0, id).ok);
});

test("BLG-01 3: nobody approves their own post; editor and claims reviewer are different people; support only reads", () => {
  const { blog, id } = launch();
  assert.equal(blog.create("sam", T0, { kind: "article", topic: "company", title: "A post by support staff, refused at once" }).why, "role");
  assert.ok(blog.submit("johnny", T0, id).ok);
  assert.equal(blog.review("johnny", T0, id, "editor", true).why, "own_post");
  assert.equal(blog.review("ben", T0, id, "editor", true).why, "role");
  assert.ok(blog.review("ana", T0, id, "editor", true).ok);
  assert.equal(blog.get(id)!.state, "in_review");         // the claims part is still missing
  assert.equal(blog.publish("grace", T0, id).why, "approvals");
  assert.ok(blog.review("ben", T0, id, "claims", true).ok);
  assert.equal(blog.get(id)!.state, "approved");
  assert.equal(blog.publish("ana", T0, id).why, "role");  // an editor does not publish
});

test("BLG-01 4: sent back with a reason, edited, approved again from the start", () => {
  const { blog, id } = launch();
  assert.ok(blog.submit("johnny", T0, id).ok);
  assert.equal(blog.review("ana", T0, id, "editor", false).why, "reason");
  assert.ok(blog.review("ana", T0, id, "editor", false, "Say who it is for").ok);
  assert.equal(blog.get(id)!.state, "changes_asked");
  assert.ok(blog.edit("johnny", T0, id, { description: DESC.replace("Sell", "Shops: sell") }).ok);
  assert.equal(blog.get(id)!.version, 2);
  approve(blog, id);
  assert.equal(blog.get(id)!.editor!.version, 2);
});

test("BLG-01 5: scheduled for Tuesday 10:00, published by itself at that minute and not before", () => {
  const { blog, id } = launch(); approve(blog, id);
  const at = Date.UTC(2027, 0, 5, 10, 0);
  assert.equal(blog.schedule("grace", T0, id, T0 - 1).why, "time");
  assert.equal(blog.schedule("grace", T0, id, T0 + 366 * DAY).why, "time");   // more than 365 days ahead
  assert.ok(blog.schedule("grace", T0, id, at).ok);
  assert.deepEqual(blog.tick(at - 60_000), []);
  assert.deepEqual(blog.tick(at), [id]);
  const p = blog.get(id)!;
  assert.equal(p.state, "published"); assert.equal(p.publishedAt, at);
  assert.equal(blog.events.filter((e) => e.type === "BlogPostPublished").length, 1);
  assert.equal(blog.indexed.length, 1);                  // IndexNow told once
  assert.equal(blog.social.length, 1);                   // a social draft for a person to post
  assert.equal(blog.edit("johnny", at, id, { title: "A silent change after publishing" }).why, "use_correction");
});

test("BLG-01 6: LynkLetter goes only to those who chose it; the digest is never empty", () => {
  const { blog, id } = launch(); approve(blog, id); assert.ok(blog.publish("grace", T0 + 7_200_000, id).ok);
  const subs: BlSubscriber[] = [
    { ref: "s1", choice: "every_post", topics: [], lang: "fr", consent: true },
    { ref: "s2", choice: "every_post", topics: ["run_the_office"], lang: "en", consent: true },   // another topic
    { ref: "s3", choice: "every_post", topics: ["sell"], lang: "sw", consent: true },
    { ref: "s4", choice: "every_post", topics: [], lang: "en", consent: false },                 // never agreed
    { ref: "s5", choice: "weekly", topics: [], lang: "ja", consent: true },
    { ref: "s6", choice: "off", topics: [], lang: "en", consent: true },
  ];
  assert.deepEqual(blog.letterFor(id, subs), ["s1", "s3"]);
  const d = blog.digest(T0 + 7 * DAY, subs)!;
  assert.deepEqual(d.posts, [id]); assert.deepEqual(d.to, [{ ref: "s5", posts: [id] }]);
  assert.equal(blog.digest(T0 + 15 * DAY, subs), null);  // nothing new in the following week: nothing is sent
});

test("BLG-01 7: LynkAssist drafts are accepted by a person; Ask about this post answers only from the post", () => {
  const { blog, id } = launch();
  const d = blog.suggest(id, "description")[0]!;
  assert.ok([...d].length <= 160);
  assert.equal(blog.suggest(id, "titles").length <= 3, true);
  assert.ok(blog.accept("johnny", T0, id, "description", d.length >= 70 ? d : DESC).ok);
  assert.deepEqual(blog.get(id)!.assisted.map((x) => x.by), ["johnny"]);
  approve(blog, id); assert.ok(blog.publish("grace", T0 + 7_200_000, id).ok);
  assert.equal(blog.ask(id, "Does stock stay right on every device?"), FORTY);
  assert.equal(blog.ask(id, "What is the capital of Peru?"), null);
});

test("BLG-01 8: a correction needs a dated note and a second editor; the feeds and sitemap carry the new date", () => {
  const { blog, id } = launch(); approve(blog, id); const pub = T0 + 7_200_000; assert.ok(blog.publish("grace", pub, id).ok);
  const fix = pub + 2 * DAY;
  assert.equal(blog.correct("johnny", fix, id, " ", { description: DESC }).why, "note");
  assert.ok(blog.correct("ana", fix, id, "Clarified who it is for", { description: `${DESC} For every shop.` }).ok);
  assert.equal(blog.approveCorrection("ana", fix, id).why, "same_person");
  assert.ok(blog.approveCorrection("cleo", fix, id).ok);
  const p = blog.get(id)!;
  assert.equal(p.corrections.length, 1); assert.equal(p.corrections[0]!.approvedBy, "cleo");
  assert.equal(blog.sitemap("https://lynkomni.com")[1]!.lastmod, "2027-01-06");   // corrected on 6 January
  const f = blog.feeds("https://lynkomni.com", fix);
  assert.ok(f.rss.includes("<link>https://lynkomni.com/blog/lynkpos-sells-offline-and-online-in-one-place</link>"));
  assert.ok(f.atom.includes("<updated>2027-01-06T11:00:00.000Z</updated>"));       // 09:00 + 2 h on 4 January, plus 2 days
  assert.equal(JSON.parse(f.json).items.length, 1);
  const data = blog.data(id, "https://lynkomni.com", "Johnny (sample)")!;
  assert.equal(data["@type"], "BlogPosting"); assert.equal(data["wordCount"], 166);
});

test("BLG-01 9: an archived address forwards forever and is never reused", () => {
  const { blog, id } = launch(); approve(blog, id); assert.ok(blog.publish("grace", T0 + 7_200_000, id).ok);
  const two = blog.create("johnny", T0, { kind: "guide", topic: "sell", title: "LynkPOS guide for the first week in a new shop", description: DESC, blocks: body() }).id!;
  approve(blog, two); assert.ok(blog.publish("grace", T0 + 8_000_000, two).ok);
  assert.ok(blog.archive("grace", T0 + DAY, id, blog.get(two)!.slug).ok);
  assert.deepEqual(blog.resolve("lynkpos-sells-offline-and-online-in-one-place"), { post: null, redirect: "/blog/lynkpos-guide-for-the-first-week-in-a-new-shop" });
  const three = blog.create("johnny", T0, { kind: "article", topic: "sell", title: "LynkPOS sells offline and online in one place" }).id!;
  assert.equal(blog.get(three)!.slug, "lynkpos-sells-offline-and-online-in-one-place-2");
});

test("BLG-01 10: reading figures under 5 stay hidden; one helpful vote per reader; stale posts go back for review", () => {
  const { blog, id } = launch(); approve(blog, id); const pub = T0 + 7_200_000; assert.ok(blog.publish("grace", pub, id).ok);
  for (let i = 0; i < 6; i++) blog.read(id, i < 4);
  assert.ok(blog.helpful(id, "d1", true)); assert.equal(blog.helpful(id, "d1", true), false);
  assert.deepEqual(blog.figures(id), { reads: 6, finished: null, yes: null, no: null });   // 4 finished and 1 yes are under 5
  assert.deepEqual(blog.staleReview(pub + 364 * DAY), []);
  assert.deepEqual(blog.staleReview(pub + 365 * DAY), [id]);
  blog.translate(id, ["en", "fr", "ja"], (l) => l === "fr");
  assert.deepEqual(blog.get(id)!.translations, { fr: "machine", ja: "kept_english" });
});

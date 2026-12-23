/** Johnny's tasks BLG-02 to BLG-20 (catalog/leaders.v1.json, LynkBlog): LynkOmni's own blog run by its sample staff (Johnny
 *  writes, Ana and Cleo edit, Ben checks claims, Pat publishes, Grace is the owner, Sam from support only reads). Every expected
 *  figure is worked out beside it (TST-001). LynkBlog is proven on its own: nothing else of LynkOmni is brought in. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveBlog, blBodyWords, blReadingMinutes, blSlug, blToc, blNeedsClaims, blFactValue } from "../src/bloglive.js";
import type { BlBlock, BlogFacts, BlSubscriber } from "../src/bloglive.js";

const HOUR = 3_600_000, DAY = 86_400_000;
const T0 = Date.UTC(2027, 0, 4, 9, 0);                 // Monday 4 January 2027, 09:00 UTC
/** Sample facts that can change, as billing and the registers do: LynkPOS Plus at 1500 cents, 51 languages. */
const PRICES: Record<string, number> = { "lynkpos:plus": 1500 };
const ADDRESSES = new Set(["/pos", "/pricing", "/blog", "/stock"]);
const FACTS: BlogFacts = {
  price: (f, t) => PRICES[`${f}:${t}`] ?? null,
  count: (k) => (k === "languages" ? 51 : k === "products" ? 35 : null),
  name: (f) => ({ lynkpos: "LynkPOS", lynkstock: "LynkStock", lynkacc: "LynkAcc" } as Record<string, string>)[f] ?? null,
  page: (f) => ({ lynkpos: "/pos", lynkstock: "/stock" } as Record<string, string>)[f] ?? null,
  isAddress: (p) => ADDRESSES.has(p),
};
const STAFF = [{ id: "johnny", name: "Johnny (sample)", role: "writer" as const }, { id: "ana", name: "Ana (sample)", role: "editor" as const },
  { id: "cleo", name: "Cleo (sample)", role: "editor" as const }, { id: "ben", name: "Ben (sample)", role: "claims_reviewer" as const },
  { id: "pat", name: "Pat (sample)", role: "publisher" as const }, { id: "grace", name: "Grace (sample)", role: "owner" as const },
  { id: "sam", name: "Sam (sample)", role: "support" as const }];
/** Exactly 40 words (counted one by one: Every ... night). */
const FORTY = "Every shop can sell offline and online from one place with LynkPOS while stock stays right on every device and the books follow by themselves so the owner sees the whole day at once without typing anything twice at night";
const DESC = "Sell at the counter and online from one place: stock stays right on every device and the books follow by themselves.";
/** 166 words: headings 3 + 3, two paragraphs and two list items of 40. */
const body = (family = "lynkpos", extra: BlBlock[] = []): BlBlock[] => [
  { k: "heading", level: 2, text: "What is new" }, { k: "paragraph", text: FORTY }, { k: "paragraph", text: FORTY },
  { k: "heading", level: 2, text: "How to start" }, { k: "list", items: [FORTY, FORTY] }, { k: "product", family }, ...extra,
];
function blog(): LiveBlog { return new LiveBlog(STAFF, FACTS); }
/** A post through every approval and published by Pat. */
function live(b: LiveBlog, title: string, at = T0, o: { topic?: "sell" | "run_the_office" | "guides"; family?: string; extra?: BlBlock[]; kind?: "article" | "guide" | "release_notes" } = {}): string {
  const id = b.create("johnny", at, { kind: o.kind ?? "guide", topic: o.topic ?? "sell", title, description: DESC, blocks: body(o.family, o.extra) }).id!;
  assert.ok(b.submit("johnny", at, id).ok, title);
  assert.ok(b.review("ana", at, id, "editor", true).ok);
  if (blNeedsClaims(b.get(id)!)) assert.ok(b.review("ben", at, id, "claims", true).ok);
  assert.ok(b.publish("pat", at, id).ok);
  return id;
}

test("BLG-02: every address is plain, readable and never taken twice, in any language of the title", () => {
  assert.equal(blSlug("Ça marche: café & crème au comptoir"), "ca-marche-cafe-and-creme-au-comptoir");
  //   cut at a whole word at 60 characters: "selling ... every" is exactly 60.
  assert.equal(blSlug("Selling offline and online with one stock count across every branch and every device"), "selling-offline-and-online-with-one-stock-count-across-every");
  const b = blog();
  const a = b.create("johnny", T0, { kind: "guide", topic: "sell", title: "Selling at the counter made simple" }).id!;
  const c = b.create("johnny", T0, { kind: "guide", topic: "sell", title: "Selling at the counter made simple" }).id!;
  assert.deepEqual([b.get(a)!.slug, b.get(c)!.slug], ["selling-at-the-counter-made-simple", "selling-at-the-counter-made-simple-2"]);
  assert.equal(b.get(b.create("johnny", T0, { kind: "guide", topic: "sell", title: "New" }).id!)!.slug, "new-2");   // "new" is reserved
  assert.equal(b.get(b.create("johnny", T0, { kind: "guide", topic: "sell", title: "Продажи без сети" }).id!)!.slug, "post");
  assert.equal(b.edit("johnny", T0, a, { slug: "feed" }).why, "slug");
  assert.equal(b.edit("johnny", T0, a, { slug: "Bad Slug" }).why, "slug");
});

test("BLG-03: reading time and contents come from the post's own words", () => {
  const blocks: BlBlock[] = [{ k: "heading", level: 2, text: "Part one" }, ...Array.from({ length: 5 }, (): BlBlock => ({ k: "paragraph", text: FORTY })), { k: "heading", level: 3, text: "Detail" }, { k: "list", items: [FORTY] }, { k: "code", text: "one two three" }];
  //   2 + 5 × 40 + 1 + 40 = 243 words (code is not counted); 243 / 230 = 1.06, rounded up to 2 minutes.
  assert.equal(blBodyWords(blocks), 243);
  assert.equal(blReadingMinutes(blocks), 2);
  assert.deepEqual(blToc(blocks), [{ text: "Part one", anchor: "part-one" }]);                // only level-2 headings
});

test("BLG-04: a claims reviewer is needed for sensitive kinds, figures and products, and nothing publishes without every approval", () => {
  assert.equal(blNeedsClaims({ kind: "engineering", title: "How we test", description: "Plain words only", blocks: [{ k: "paragraph", text: FORTY }] }), false);
  assert.equal(blNeedsClaims({ kind: "engineering", title: "How we test 51 languages", description: "x", blocks: [] }), true);   // a number
  assert.equal(blNeedsClaims({ kind: "security", title: "Our security", description: "x", blocks: [] }), true);
  const b = blog();
  const id = b.create("johnny", T0, { kind: "release_notes", topic: "sell", title: "LynkPOS release notes for January", description: DESC, blocks: body() }).id!;
  b.submit("johnny", T0, id); b.review("ana", T0, id, "editor", true);
  assert.equal(b.get(id)!.state, "in_review");                                                   // still waiting for the claims part
  assert.equal(b.publish("pat", T0, id).why, "approvals");
  b.review("ben", T0, id, "claims", true);
  assert.ok(b.publish("pat", T0, id).ok);
});

test("BLG-05: the owner may do either part, but never both on one post", () => {
  const b = blog();
  const id = b.create("johnny", T0, { kind: "product_news", topic: "sell", title: "LynkPOS now prints a gift receipt", description: DESC, blocks: body() }).id!;
  b.submit("johnny", T0, id);
  assert.ok(b.review("grace", T0, id, "editor", true).ok);
  assert.equal(b.review("grace", T0, id, "claims", true).why, "same_person");
  assert.ok(b.review("ben", T0, id, "claims", true).ok);
  assert.equal(b.get(id)!.state, "approved");
});

test("BLG-06: sending back needs a reason, and any edit after that needs every approval again", () => {
  const b = blog();
  const id = b.create("johnny", T0, { kind: "guide", topic: "sell", title: "Count stock at the end of the day", description: DESC, blocks: body() }).id!;
  b.submit("johnny", T0, id);
  b.review("ana", T0, id, "editor", true);
  assert.equal(b.review("ben", T0, id, "claims", false).why, "reason");
  assert.ok(b.review("ben", T0, id, "claims", false, "Say which plans include counting").ok);
  assert.deepEqual([b.get(id)!.state, b.get(id)!.editor], ["changes_asked", null]);           // Ana's yes is gone too
  assert.ok(b.edit("johnny", T0 + HOUR, id, { description: `${DESC} On every plan.` }).ok);
  assert.ok(b.submit("johnny", T0 + HOUR, id).ok);
  assert.equal(b.get(id)!.version, 2);
});

test("BLG-07: an approved post goes out at its scheduled minute by itself, within a year, and can be taken back before", () => {
  const b = blog();
  const id = b.create("johnny", T0, { kind: "guide", topic: "sell", title: "Open a second branch in a day", description: DESC, blocks: body() }).id!;
  b.submit("johnny", T0, id); b.review("ana", T0, id, "editor", true); b.review("ben", T0, id, "claims", true);
  assert.equal(b.schedule("pat", T0, id, T0 - HOUR).why, "time");
  assert.equal(b.schedule("pat", T0, id, T0 + 366 * DAY).why, "time");                         // 366 > 365 days
  assert.equal(b.schedule("johnny", T0, id, T0 + DAY).why, "role");
  assert.ok(b.schedule("pat", T0, id, T0 + DAY).ok);
  assert.ok(b.unschedule("pat", T0, id).ok);
  assert.ok(b.schedule("pat", T0, id, T0 + 2 * DAY).ok);
  assert.deepEqual(b.tick(T0 + 2 * DAY - 1), []);
  assert.deepEqual(b.tick(T0 + 2 * DAY), [id]);
  assert.equal(b.get(id)!.publishedAt, T0 + 2 * DAY);
  assert.deepEqual(b.indexed.map((x) => x.slug), ["open-a-second-branch-in-a-day"]);            // search engines told once
});

test("BLG-08: a published post changes only by a dated correction a second editor approves, and the sitemap follows", () => {
  const b = blog();
  const id = live(b, "Gift cards at the counter");
  assert.equal(b.edit("johnny", T0, id, { title: "x" }).why, "use_correction");
  assert.equal(b.correct("johnny", T0 + DAY, id, " ", { description: DESC }).why, "note");
  assert.equal(b.correct("johnny", T0 + DAY, id, "Price added", { blocks: [...body(), { k: "paragraph", text: "Only $15 a month." }] }).why, "checks");
  assert.ok(b.correct("ana", T0 + DAY, id, "Step 2 named the wrong button", { blocks: body("lynkpos", [{ k: "callout", tone: "tip", text: "Tap Gift card, then Sell." }]) }).ok);
  assert.equal(b.approveCorrection("ana", T0 + DAY, id).why, "same_person");
  assert.ok(b.approveCorrection("cleo", T0 + 2 * DAY, id).ok);
  const p = b.get(id)!;
  assert.deepEqual([p.version, p.corrections.length, p.corrections[0]!.note], [2, 1, "Step 2 named the wrong button"]);
  assert.equal(b.sitemap("https://lynkomni.com").find((x) => x.loc.endsWith("gift-cards-at-the-counter"))!.lastmod, "2027-01-06");
});

test("BLG-09: an archived post's address forwards forever and is never given to another post", () => {
  const b = blog();
  const old = live(b, "Stock counts the old way"), next = live(b, "Stock counts the new way");
  assert.equal(b.archive("pat", T0, old, "stock-counts-the-old-way").why, "to");                // not to itself
  assert.equal(b.archive("pat", T0, old, "no-such-post").why, "to");
  assert.ok(b.archive("pat", T0, old, b.get(next)!.slug).ok);
  assert.deepEqual(b.resolve("stock-counts-the-old-way"), { post: null, redirect: "/blog/stock-counts-the-new-way" });
  const again = b.create("johnny", T0, { kind: "guide", topic: "sell", title: "Stock counts the old way" }).id!;
  assert.equal(b.get(again)!.slug, "stock-counts-the-old-way-2");
  assert.equal(b.feature("pat", T0, old).why, "state");
});

test("BLG-10: one featured post at a time, and only a published one", () => {
  const b = blog();
  const a = live(b, "The first featured post here"), c = live(b, "The second featured post here");
  b.feature("pat", T0, a); b.feature("pat", T0, c);
  assert.deepEqual(b.posts.filter((p) => p.featured).map((p) => p.key), [c]);
  assert.equal(b.feature("johnny", T0, a).why, "role");
});

test("BLG-11: related posts share a topic or products, best first, at most three", () => {
  const b = blog();
  const me = live(b, "Selling with LynkPOS every day", T0, { topic: "sell" });
  const same = live(b, "Another LynkPOS selling tip", T0 + 1, { topic: "sell" });                          // topic 2 + product 1 = 3
  const prod = live(b, "LynkPOS in the back office", T0 + 2, { topic: "run_the_office" });                 // product 1
  const topic = live(b, "Selling with LynkStock counts", T0 + 3, { topic: "sell", family: "lynkstock" });  // topic 2
  live(b, "Books with LynkStock only", T0 + 4, { topic: "run_the_office", family: "lynkstock" });          // 0: left out
  assert.deepEqual(b.related(me).map((p) => p.key), [same, topic, prod]);
});

test("BLG-12: search finds only published posts holding every word asked", () => {
  const b = blog();
  const id = live(b, "Close the till at night");
  b.create("johnny", T0, { kind: "guide", topic: "sell", title: "Close the till draft", description: DESC, blocks: body() });
  assert.deepEqual(b.search("till night").map((p) => p.key), [id]);
  assert.deepEqual(b.search("till spaceship"), []);
  assert.deepEqual(b.search("   "), []);
});

test("BLG-13: prices are live: a new price shows at once, and a price that no longer exists is flagged for a person", () => {
  const b = blog();
  const id = live(b, "What LynkPOS Plus costs", T0, { extra: [{ k: "fact", fact: "price", family: "lynkpos", tier: "plus" }] });
  const fact = b.get(id)!.blocks.find((x) => x.k === "fact") as Extract<BlBlock, { k: "fact" }>;
  assert.deepEqual(blFactValue(fact, FACTS), { kind: "price", cents: 1500, family: "lynkpos", tier: "plus" });
  PRICES["lynkpos:plus"] = 1700;
  assert.equal((blFactValue(fact, FACTS) as { cents: number }).cents, 1700);                   // no post was edited
  delete PRICES["lynkpos:plus"];
  assert.deepEqual(b.watch(), [{ post: id, check: "unknown_product" }]);
  PRICES["lynkpos:plus"] = 1500;
  assert.deepEqual(b.watch(), []);
});

test("BLG-14: a link to a page that was removed is flagged, never silently left broken", () => {
  const b = blog();
  const id = live(b, "Where to find your stock", T0, { extra: [{ k: "paragraph", text: "Open [stock](/stock) to see every branch." }] });
  assert.deepEqual(b.watch(), []);
  ADDRESSES.delete("/stock");
  assert.deepEqual(b.watch(), [{ post: id, check: "inside_links" }]);
  assert.equal(b.events.filter((e) => e.type === "BlogCheckFlagged").length, 1);
  ADDRESSES.add("/stock");
});

test("BLG-15: every language is machine-translated with its checks or keeps English and says so; a staff fix marks it edited", () => {
  const b = blog();
  const id = live(b, "Selling in many languages");
  b.translate(id, ["en", "fr", "sw", "ja"], (l) => l !== "ja");
  assert.deepEqual(b.get(id)!.translations, { fr: "machine", sw: "machine", ja: "kept_english" });
  assert.equal(b.editTranslation("sam", T0, id, "ja").why, "role");
  assert.ok(b.editTranslation("cleo", T0, id, "ja").ok);
  assert.equal(b.get(id)!.translations["ja"], "edited");
  assert.equal(b.events.filter((e) => e.type === "BlogPostTranslated").length, 3);             // en is the source
});

test("BLG-16: LynkAssist only drafts from the post itself, a person accepts, and Ask about this post answers only from it", () => {
  const b = blog();
  const id = b.create("johnny", T0, { kind: "guide", topic: "sell", title: "Selling offline and online with one stock", description: "", blocks: body() }).id!;
  const titles = b.suggest(id, "titles");
  assert.ok(titles.length >= 1 && titles.length <= 3 && titles.every((t) => [...t].length <= 70));
  const desc = b.suggest(id, "description")[0]!;
  assert.ok([...desc].length <= 160);
  assert.ok(b.accept("johnny", T0, id, "description", desc).ok);
  assert.deepEqual(b.get(id)!.assisted.map((a) => [a.field, a.by]), [["description", "johnny"]]);
  b.submit("johnny", T0, id); b.review("ana", T0, id, "editor", true); b.review("ben", T0, id, "claims", true); b.publish("pat", T0, id);
  assert.equal(b.ask(id, "Does stock stay right on every device?"), FORTY);
  assert.equal(b.ask(id, "What is the weather on Mars?"), null);
});

test("BLG-17: one Was this helpful? vote per reader, and every reading figure under 5 stays hidden", () => {
  const b = blog();
  const id = live(b, "Reading figures done right");
  for (let k = 0; k < 7; k++) b.read(id, k < 3);
  assert.ok(b.helpful(id, "device1", true)); assert.equal(b.helpful(id, "device1", false), false);
  for (let k = 2; k <= 5; k++) b.helpful(id, `device${k}`, true);
  //   reads 7; finished 3 (hidden); yes 5 (devices 1 to 5); no 0 (hidden).
  assert.deepEqual(b.figures(id), { reads: 7, finished: null, yes: 5, no: null });
});

test("BLG-18: LynkLetter sends a new post only to those who chose every post (and its topic), and the weekly digest is never empty", () => {
  const b = blog();
  const subs: BlSubscriber[] = [
    { ref: "s1", choice: "every_post", topics: [], lang: "en", consent: true }, { ref: "s2", choice: "every_post", topics: ["run_the_office"], lang: "en", consent: true },
    { ref: "s3", choice: "every_post", topics: [], lang: "en", consent: false }, { ref: "s4", choice: "weekly", topics: ["sell"], lang: "fr", consent: true },
    { ref: "s5", choice: "weekly", topics: ["run_the_office"], lang: "en", consent: true }, { ref: "s6", choice: "off", topics: [], lang: "en", consent: true }];
  assert.equal(b.digest(T0, subs), null);                                                       // nothing published
  const id = live(b, "Selling news for this week", T0 - DAY, { topic: "sell" });
  assert.deepEqual(b.letterFor(id, subs), ["s1"]);                                              // s2 wants another topic; s3 no consent
  const d = b.digest(T0, subs)!;
  assert.deepEqual(d.to, [{ ref: "s4", posts: [id] }]);                                         // s5's topic had nothing new
  assert.equal(b.digest(T0 + 8 * DAY, subs), null);                                             // the post is now older than 7 days
});

test("BLG-19: feeds carry the newest 20 posts as escaped text, and the structured data names CruxOmni Group as the publisher's parent", () => {
  const b = blog();
  for (let k = 0; k < 22; k++) live(b, `Weekly selling tip number ${k + 1}`, T0 + k * HOUR);
  live(b, "Tips <for> shops & stalls", T0 + 30 * HOUR);
  const f = b.feeds("https://lynkomni.com", T0 + 31 * HOUR);
  assert.equal((f.rss.match(/<item>/g) ?? []).length, 20);
  assert.ok(f.rss.includes("Tips &lt;for&gt; shops &amp; stalls"));
  assert.equal((JSON.parse(f.json) as { items: unknown[] }).items.length, 20);
  assert.equal((f.atom.match(/<entry>/g) ?? []).length, 20);
  const data = b.data(b.published()[0]!.key, "https://lynkomni.com", "Johnny (sample)") as { publisher: { parentOrganization: { name: string } }; wordCount: number };
  assert.deepEqual([data.publisher.parentOrganization.name, data.wordCount], ["CruxOmni Group", 166]);
});

test("BLG-20: a post unreviewed for a year goes back to its editor, and a saved offline copy knows when to refresh or where its post moved", () => {
  const b = blog();
  const id = live(b, "Saved for the bus ride home", T0, { extra: [{ k: "fact", fact: "languages" }] });
  assert.deepEqual(b.staleReview(T0 + 364 * DAY), []);
  assert.deepEqual(b.staleReview(T0 + 365 * DAY), [id]);
  const saved = b.savePack(id, T0 + DAY)!;
  //   the fact block is the 7th part (index 6): 51 languages, kept as it was when saved.
  assert.deepEqual([saved.facts, saved.version], [{ 6: 51 }, 1]);
  assert.deepEqual(b.packState(saved), { state: "current" });
  b.correct("johnny", T0 + 2 * DAY, id, "A clearer first step", { description: `${DESC} Updated.` });
  b.approveCorrection("ana", T0 + 2 * DAY, id);
  assert.deepEqual(b.packState(saved), { state: "refresh" });
  const next = live(b, "Saved for the train ride home");
  b.archive("pat", T0 + 3 * DAY, id, b.get(next)!.slug);
  assert.deepEqual(b.packState(saved), { state: "moved", to: "/blog/saved-for-the-train-ride-home" });
  assert.equal(b.savePack(id, T0 + 4 * DAY), null);                                             // an archived post is not saved again
});

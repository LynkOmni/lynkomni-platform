import { test } from "node:test";
import assert from "node:assert/strict";
import { mkAct, mkAddress, mkAlertsDue, mkBasketCount, mkHtml, mkInput, mkReceive, mkStart, mkTogether } from "../src/marketview.js";
import type { McOrder } from "../src/marketcare.js";
import type { MkLook, MkWorld } from "../src/marketview.js";
import type { MkListing } from "../src/market.js";

const item = (id: string, shop: string, name: string, category: string, price: number, o: Partial<MkListing> = {}): MkListing => ({ id, shop, name, category, price, currency: "KES", live: true, in_stock: true, listed: 1, ...o });
const world = (o: Partial<MkWorld> = {}): MkWorld => ({ currency: "KES", shareBps: 1000, online: true,
  listings: [item("a", "s1", "Rice", "pantry", 300, { unit: { qty_milli: 1000, per: "kg" } }), item("b", "s1", "Oil", "pantry", 500), item("c", "s2", "Soup", "restaurants", 800), item("d", "s2", "Lesson", "lessons", 900), item("e", "s1", "Soap", "pantry", 100, { in_stock: false }), item("w", "s1", "Wine", "alcohol", 100)],
  shops: [{ id: "s1", name: "Corner", handle: "corner.shop", metres: 1500, avatarHtml: "", own: { rule: "distance", base: 100, per_km: 50, most_metres: 5000, by: "own_rider" }, show_offers: true, pays_up_to: 60 }, { id: "s2", name: "Mama", handle: "mama", metres: 100, avatarHtml: "" }],
  offers: [{ id: "p", verified: true, fee: 200, minutes: 20, stars: 46 }, { id: "x", verified: false, fee: 1 }], ...o });
const look: MkLook = { t: (k, v) => (v ? `${k}(${Object.entries(v).map(([a, b]) => `${a}=${b}`).join(",")})` : k), esc: (s) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`), icon: () => "", lang: "en", money: (n, c) => `${c} ${n}`, num: (n) => String(n), btn: { primary: "p", secondary: "s" }, searchHint: "", listHint: "", amountHint: "0" };
const run = (w: MkWorld, ...acts: string[]) => { const s = mkStart(); acts.forEach((a) => mkAct(s, w, a)); return s; };

test("a closed category is never shown, and a seller's own words never become page code", () => {
  const w = world({ listings: [...world().listings, item("z", "s1", "<img onerror=x>", "pantry", 1)] }), h = mkHtml(mkStart(), w, look);
  assert.doesNotMatch(h, /Wine|alcohol/); assert.doesNotMatch(h, /<img/); assert.match(h, /&#60;img/); assert.match(h, /mk_found\(n=6\)/);
});
test("each place has its own address", () => {
  const w = world();
  assert.equal(mkAddress({ at: "category", id: "fresh_food" }, w), "/explore/fresh-food"); assert.equal(mkAddress({ at: "item", id: "c" }, w), "/mama/restaurants/c"); assert.equal(mkAddress({ at: "receive", shop: "s1" }, w), "/corner.shop?step=receive");
});
test("a basket is kept for each shop, and an item out of stock is never added", () => {
  const w = world(), s = run(w, "add:a", "add:a", "add:c", "add:e");
  assert.deepEqual(s.baskets, { s1: { a: 2 }, s2: { c: 1 } }); assert.equal(mkBasketCount(s), 3);
  mkAct(s, w, "less:c"); assert.equal(mkReceive(s, w, "s2").lines.length, 0);
});
test("the full amount, delivery included, is worked before paying", () => {
  const w = world(), s = run(w, "add:a", "add:a", "add:b", "receive:s1", "way:delivery"), r = mkReceive(s, w, "s1");
  // goods 2 x 300 + 500 = 1100; the partner: 200, the shop pays 60 of it, the buyer 140; the shop's own: 100 + 2 started km x 50 = 200
  assert.deepEqual(r.choices.map((c) => [c.id, c.buyer_pays]), [["p", 140], ["own", 200]]); assert.equal(r.totals?.total, 1240);
  mkAct(s, w, "by:own"); assert.equal(mkReceive(s, w, "s1").totals?.total, 1300);
  mkAct(s, w, "way:pickup"); assert.deepEqual(mkReceive(s, w, "s1").totals, { goods: 1100, delivery: 0, total: 1100, cash: true });
  assert.match(mkHtml(s, w, look), /KES 1100/);
});
test("offline, or with nothing chosen, nothing is paid or ordered", () => {
  const s = run(world(), "add:a", "receive:s1");
  assert.equal(mkAct(s, world({ online: false }), "pay"), null); assert.match(mkHtml(s, world({ online: false }), look), /data-act="mk:pay" disabled/); assert.equal(mkAct(s, world(), "pay"), "pay"); assert.equal(mkAct(s, world(), "cash"), "cash");
  assert.equal(mkAct(run(world(), "add:a"), world(), "pay"), null);
});
test("items that cannot be received the same way are never sold as one order", () => {
  const w = world(), s = run(w, "add:c", "add:d", "basket"), h = mkHtml(s, w, look);
  assert.match(h, /mk_split/); assert.doesNotMatch(h, /mk:receive:s2/);
});
test("no more than four items are compared, and the reason comes with its fix", () => {
  const w = world({ listings: ["1", "2", "3", "4", "5"].map((n) => item(n, "s1", `Item ${n}`, "pantry", 100)) }), s = run(w, "compare:1", "compare:2", "compare:3", "compare:4", "compare:5");
  assert.equal(s.compare.length, 4); assert.match(mkHtml(s, w, look), /mk_compare_full\(n=4\)[\s\S]*mk_compare_full_how/);
});
test("typing never redraws, and a price that is not an amount filters nothing", () => {
  const s = mkStart(), num = (x: string) => (/^\d+$/.test(x) ? Number(x) : null);
  assert.equal(mkInput(s, "query", "rice", num), false); assert.equal(mkInput(s, "price", "abc", num), false); assert.equal(s.filters.price_to, undefined); assert.equal(s.priceText, "abc");
  mkInput(s, "price", "400", num); assert.match(mkHtml({ ...s, query: "" }, world(), look), /mk_found\(n=2\)/); assert.equal(mkInput(s, "sort", "price_low", num), true);
});
test("a list keeps the price of the day an item was saved, and two lists never share a name", () => {
  const w = world(), s = run(w, "keep:first~a", "keep:first~c"); s.newList = " Party "; mkAct(s, w, "newlist");
  assert.deepEqual(s.place, { at: "saved", list: "l1" }); s.newList = "Party"; mkAct(s, w, "newlist"); assert.equal(s.lists.length, 2); assert.equal(s.told?.word, "mk_list_named");
  const cheap = world({ listings: w.listings.map((x) => (x.id === "a" ? { ...x, price: 250 } : x)) }); s.place = { at: "saved", list: "first" };
  assert.match(mkHtml(s, cheap, look), /mk_was_saved\(price=KES 300\)/); assert.equal(mkHtml(s, cheap, look).match(/mk_was_saved/g)?.length, 1);
  assert.equal(mkAct(s, w, "share:first"), "share"); assert.equal(mkAct(s, w, "share:l1"), null); s.lists[0]!.share = "x"; mkAct(s, w, "keep:first~a"); mkAct(s, w, "keep:first~c"); assert.equal(s.lists[0]!.share, "");   // an emptied list is no longer shared
  mkAct(s, w, "dropl:first"); assert.equal(s.lists.length, 2); mkAct(s, w, "dropl:l1"); assert.equal(s.lists.length, 1);
});
test("a message is off until it is asked for, and off again in one tap", () => {
  const w = world(), s = run(w, "item:e"), now = Math.floor(Date.now() / 1000), back = world({ listings: w.listings.map((x) => (x.id === "e" ? { ...x, in_stock: true } : x)) });
  assert.doesNotMatch(mkHtml(s, w, look), /checked/); mkAct(s, w, "tell:back_in_stock~e"); assert.equal(mkAlertsDue(s, w, now).length, 0); assert.equal(mkAlertsDue(s, back, now).length, 1);
  mkAct(s, w, "tell:back_in_stock~e"); assert.equal(s.alerts.length, 0); mkAct(s, w, "tell:anything~e"); assert.equal(s.alerts.length, 0);
});
test("buying again shows today's price first and puts only what is sold in the basket", () => {
  const w = world(), s = mkStart(), line = (id: string, price: number, qty: number) => ({ id, name: id, category: "groceries", price, currency: "KES", qty });
  s.past = [{ order: "O1", shop: "s1", when: "", lines: [line("a", 350, 2), line("b", 500, 1), line("e", 100, 4), line("w", 100, 1)], step: "received", since: 0, delivery: 0, back: 0, cash: false, rule: null, problem: null, rets: {}, revs: {}, owed: null }]; mkAct(s, w, "again");
  const h = mkHtml(s, w, look); assert.match(h, /mk_t_lower<br>mk_last_time\(price=KES 350\)/); assert.match(h, /mk_t_same/); assert.match(h, /mk_out/); assert.match(h, /mk_t_gone/);
  mkAct(s, w, "again:O1"); assert.deepEqual(s.baskets, { s1: { a: 2, b: 1 } }); assert.deepEqual(s.place, { at: "basket" });
});
test("a shared list shows its items still sold and nothing that belongs to its owner", () => {
  const w = world(), s = mkStart(); s.place = { at: "list", name: "<b>Party", items: ["a", "w", "gone"] }; const h = mkHtml(s, w, look);
  assert.match(h, /&#60;b&#62;Party/); assert.match(h, /mk:item:a/); assert.doesNotMatch(h, /mk:item:w|mk:keep|mk:share|mk:dropl/);
});
const order = (o: Partial<McOrder> = {}): McOrder => ({ order: "O1", shop: "s1", when: "", step: "received", since: 1000, delivery: 50, back: 0, cash: false, rule: { days: 14, who_pays: "shop" }, problem: null, rets: {}, revs: {}, owed: null,
  lines: [{ id: "a", name: "Rice", category: "pantry", price: 300, currency: "KES", qty: 2 }, { id: "c", name: "Soup", category: "restaurants", price: 800, currency: "KES", qty: 1 }], ...o });
test("an order offers only the help that is possible, and a problem reaches the shop once it is complete", () => {
  const w = world({ now: 2000 }), s = mkStart(); s.past = [order()]; mkAct(s, w, "order:O1"); let h = mkHtml(s, w, look); for (const a of ["report", "return", "review"]) assert.match(h, new RegExp(`mk:${a}:O1`));
  mkAct(s, w, "report:O1"); assert.equal(mkAct(s, w, "send:report"), null); assert.match(mkHtml(s, w, look), /mk_need_kind_how/);
  mkAct(s, w, "kind:damaged"); assert.equal(mkAct(s, w, "send:report"), null); assert.match(mkHtml(s, w, look), /mk_need_item_how/);
  mkAct(s, w, "pick:a"); assert.match(mkHtml(s, w, look), /mk_up_to\(amount=KES 600\)/); mkAct(s, w, "pick:c"); assert.match(mkHtml(s, w, look), /mk_up_to\(amount=KES 1450\)/);   // 600 + 800 + the delivery 50
  assert.equal(mkAct(s, world({ now: 2000, online: false }), "send:report"), null); assert.equal(mkAct(s, w, "send:report"), "send"); assert.equal(s.past[0]!.problem?.step, "open");
  h = mkHtml(s, w, look); assert.match(h, /mk_p_open\(n=48\)/); assert.doesNotMatch(h, /mk:report:O1/);
});
test("food is not offered for return, and a late order offers less", () => {
  const w = world({ now: 2000 }), s = mkStart(); s.past = [order()]; mkAct(s, w, "return:O1"); const h = mkHtml(s, w, look); assert.match(h, /mk:pick:a/); assert.doesNotMatch(h, /mk:pick:c/);
  const late = world({ now: 1000 + 14 * 86400 }); mkAct(s, late, "order:O1"); assert.doesNotMatch(mkHtml(s, late, look), /mk:return:O1/); assert.match(mkHtml(s, late, look), /mk:report:O1/);
});
test("a review needs an item and stars and holds no contact details", () => {
  const w = world({ now: 2000 }), s = mkStart(); s.past = [order()]; mkAct(s, w, "review:O1"); mkAct(s, w, "only:a"); assert.equal(mkAct(s, w, "send:review"), null); assert.match(mkHtml(s, w, look), /mk_need_stars_how/);
  mkAct(s, w, "star:2"); mkInput(s, "caretext", "call 0788 123 456", () => null); assert.equal(mkAct(s, w, "send:review"), null); assert.match(mkHtml(s, w, look), /mk_no_contact_how/);
  mkInput(s, "caretext", "Not <fresh>", () => null); assert.match(mkHtml(s, w, look), /Not &#60;fresh/); assert.equal(mkAct(s, w, "send:review"), "send"); assert.deepEqual(s.past[0]!.revs, { a: 2 });
});
test("a shop's return rule shows before anyone pays", () => {
  const w = world(), s = run(w, "item:a"); assert.match(mkHtml(s, w, look), /mk_r_none/); w.shops[0]!.returns = { days: 14, who_pays: "shop" }; assert.match(mkHtml(s, w, look), /mk_r_days\(n=14\) mk_r_shop/);
  assert.doesNotMatch(mkHtml(run(w, "item:c"), w, look), /mk_r_/);   // food
});
test("a regular order takes the shop's discount, shows the most, and stops at once", () => {
  const w = world({ now: 100 * 86400 }), s = run(w, "add:a", "add:a", "receive:s1"); w.shops[0]!.regular_off_bps = 500;
  assert.match(mkHtml(s, w, look), /mk:often:week/); assert.equal(mkReceive(s, w, "s1").totals?.total, 600); mkAct(s, w, "often:week"); assert.equal(mkReceive(s, w, "s1").totals?.total, 570);        // 2 x 285
  assert.match(mkHtml(s, w, look), /mk_up_to\(amount=KES 627\)/); assert.match(mkHtml(s, w, look), /mk_reg_online/);                                                                                  // and 10% more
  s.regulars = [{ id: "r", shop: "s1", what: "Rice", every: "week", first: 103, n: 0, total: 570, most: 627, currency: "KES", state: "on" }]; mkAct(s, w, "again"); assert.match(mkHtml(s, w, look), /Apr 14, 1970/);
  mkAct(s, w, "skip:r"); assert.match(mkHtml(s, w, look), /Apr 21, 1970/); mkAct(s, world({ online: false }), "stop:r"); assert.equal(s.regulars[0]!.state, "on"); mkAct(s, w, "stop:r"); assert.match(mkHtml(s, w, look), /mk_reg_stopped/);
  const t = run(w, "add:d", "receive:s2"); w.shops[1]!.regular_off_bps = 0; assert.doesNotMatch(mkHtml(t, w, look), /mk:often/);       // a lesson does not repeat
});
test("a picture in a review shows once it is checked, and never again to the person who reported it", () => {
  const w = world({ now: 2000 }), s = mkStart(); s.past = [order()]; const pic = (id: string, state: "queued" | "confirmed" | "held") => ({ id, src: "data:image/png;base64,AA==", state });
  mkAct(s, w, "review:O1"); mkAct(s, w, "only:a"); mkAct(s, w, "star:4"); s.care.pics = [pic("x", "queued"), pic("y", "held"), pic("z", "queued")]; assert.match(mkHtml(s, w, look), /bd_rule_best/);
  mkAct(s, w, "pic:drop:2"); assert.equal(s.care.pics.length, 2); s.care.pics.push(pic("z", "queued"), pic("q", "queued")); assert.doesNotMatch(mkHtml(s, w, look), /id="mcPic"/);       // 4 at most
  assert.equal(mkAct(s, w, "send:review"), "send"); assert.match(mkHtml(s, w, look), /bd_asked/); mkAct(s, w, "item:a"); assert.doesNotMatch(mkHtml(s, w, look), /mk:picture:/);
  s.past[0]!.said!["a"]!.pics![0]!.state = "confirmed"; assert.match(mkHtml(s, w, look), /mk:picture:a~x/); assert.doesNotMatch(mkHtml(s, w, look), /a~y/);
  mkAct(s, w, "picture:a~x"); assert.equal(mkAddress(s.place, w), "/corner.shop/pantry/a?step=picture"); assert.match(mkHtml(s, w, look), /mk:picwhy:copies_a_brand/);
  mkAct(s, w, "picwhy:other"); assert.deepEqual(s.place, { at: "item", id: "a" }); assert.match(mkHtml(s, w, look), /mk_v_pic_told/); assert.doesNotMatch(mkHtml(s, w, look), /mk:picture:/);
});

test("LynkSaver: the price is said before paying, the delivery stays whole, and the bigger discount counts", () => {
  // Rice 300 and Oil 500 at 10% off: 270 + 450 = 720; own delivery at 1.5 km: 100 + 50 x 1.5 = 175; 895 in all
  const saver: MkWorld["saver"] = (shop, lines) => (shop === "s1" && lines.length > 1 ? { count: 2, saved: 80, percent: 10, next: null, off: lines.map((l) => l.price / 10) } : null);
  const w = world({ saver }), s = run(w, "add:a", "add:b", "receive:s1", "way:delivery"), r = mkReceive(s, w, "s1"), own = r.choices.find((c) => c.by !== "matched")!; s.choice = own.id;
  const g = mkReceive(s, w, "s1").totals!; assert.equal(g.goods, 720); assert.equal(g.total, 720 + own.buyer_pays);
  const h = mkHtml(s, w, look); assert.match(h, /ck_c_sv_on\(n=2,amount=KES 80,pct=10%\)/); assert.match(h, /KES 800/); assert.match(h, /KES -80/);
  const reg = world({ saver, shops: world().shops.map((x) => ({ ...x, regular_off_bps: 1500 })) }), q = run(reg, "add:a", "add:b", "receive:s1", "way:pickup"); q.often = "week";
  const z = mkReceive(q, reg, "s1"); assert.equal(z.on, false); assert.equal(z.totals!.total, 680); assert.doesNotMatch(mkHtml(q, reg, look), /ck_c_sv_on/);      // 15% for a regular order: 255 + 425, never both
});
test("all shops with one yes: each its own order, the joint offer only where the cloud says so", () => {
  const joint = () => ({ count: 3, saved: 90, percent: 6, off: { s1: [60], s2: [30] } }), w = world({ joint }), s = run(w, "add:a", "add:a", "add:c", "basket"), h = mkHtml(s, w, look);
  assert.match(h, /data-act="mk:together"/); assert.match(h, /mk_all_save/); mkAct(s, w, "together");
  const q = mkTogether(s, w)!, plain = mkTogether(s, world())!; assert.equal(q.shops.length, 2); assert.equal(q.total, q.shops.reduce((n, x) => n + x.total, 0));
  for (const x of q.shops) mkAct(s, w, `way:${x.id}~pickup`);
  assert.equal(mkTogether(s, world())!.total - mkTogether(s, w)!.total, 90); assert.equal(plain.saver, null);
  assert.equal(mkAct(s, w, "pay"), "pay"); assert.equal(mkAct(s, world({ online: false }), "pay"), null);
  assert.equal(mkTogether(run(w, "add:a"), w), null); assert.equal(mkTogether(run(w, "add:a", "add:c", "add:d"), w), null);      // one shop, or things that cannot come the same way
});

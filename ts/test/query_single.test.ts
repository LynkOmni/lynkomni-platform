import { test } from "node:test";
import assert from "node:assert/strict";
import { qyEndings, qyLinkedPages, qyLostSites, qyNextLinks, qyPickLinks, qyReadLinks } from "../src/queryown.js";

const O = "me.example", U = (p: string): string => `https://${O}${p}`;
const FILE = `Referring page URL,Target URL,Anchor,Type,Nofollow,Sponsored,UGC,First seen
https://a.example/1,${U("/cakes")},birthday cakes,text,FALSE,FALSE,FALSE,2026-12-01 10:00:00
https://a.example/2,${U("/")},,image,TRUE,FALSE,FALSE,2026-10-05
https://b.example.rw/x,${U("/cakes")},Me,text,TRUE,TRUE,FALSE,05/11/2026
https://c.example.uk/y,${U("/rye")},rye,text,TRUE,FALSE,TRUE,`;

test("a list says for each link whether it counts, its kind and its first day; what it does not say is left out", () => {
  const { links } = qyReadLinks(FILE, O); assert.deepEqual(links.map((x) => [x.way, x.pic, x.since]), [["follow", false, "2026-12-01"], ["nofollow", true, "2026-10-05"], ["sponsored", false, undefined], ["ugc", false, undefined]], "a day that can be read in two ways is not guessed");
  assert.deepEqual(qyReadLinks(`https://a.example/1;${U("/")}`, O).links, [{ from: "https://a.example/1", to: U("/") }]);
});
test("new and lost links over several lists", () => {
  const l = (...s: string[]) => s.map((x) => ({ from: `https://${x}.example/`, to: U("/") })), from = (x: { from: string }[]) => x.map((y) => y.from.slice(8, 9)).join("");
  const one = qyNextLinks(undefined, l("a", "b", "c"), "2026-10-01"); assert.ok(one.links.every((x) => !x.since) && !one.before); assert.equal(from(qyPickLinks(one, { state: "new" })), "", "the first list says nothing about when");
  const two = qyNextLinks(one, l("a", "c", "d"), "2026-11-01"), three = qyNextLinks(two, l("a", "d", "e"), "2026-12-01"); assert.deepEqual(three.links.map((x) => x.since), [undefined, "2026-11-01", "2026-12-01"]);
  assert.deepEqual(three.lost!.map((x) => [x.from.slice(8, 9), x.last]), [["c", "2026-11-01"], ["b", "2026-10-01"]]); assert.deepEqual(qyLostSites(three), ["c.example"], "since the list before");
  assert.equal(from(qyPickLinks(three, { state: "new", since: "2026-11-15" })), "e"); assert.equal(from(qyPickLinks(three, { state: "new", since: "2026-10-15" })), "ed"); assert.equal(from(qyPickLinks(three, { state: "lost", since: "2026-10-15" })), "c"); assert.equal(from(qyPickLinks(three, { state: "lost" })), "cb");
  const again = qyNextLinks(three, l("a", "b", "f"), "2026-12-01"); assert.deepEqual(again.links.map((x) => x.since), [undefined, "2026-12-01", "2026-12-01"], "a second list on one day takes the first one's place"); assert.deepEqual(again.before, three.before);
});
test("filters, own pages, endings", () => {
  const l = qyNextLinks(undefined, qyReadLinks(FILE, O).links, "2026-12-20"); assert.equal(qyPickLinks(l, { way: "follow" }).length, 1); assert.equal(qyPickLinks(l, { form: "pic" }).length, 1); assert.equal(qyPickLinks(l, { find: "Birthday" }).length, 1); assert.equal(qyPickLinks(l, { one: true }).length, 3); assert.equal(qyPickLinks({ day: "2026-12-20", links: [{ from: "https://a.example/", to: null }], before: null }, { form: "text" }).length, 0, "not known, not shown");
  assert.deepEqual(qyLinkedPages(l.links).map((x) => [x.page.slice(U("").length), x.sites, x.links]), [["/cakes", 2, 2], ["/", 1, 1], ["/rye", 1, 1]]);
  assert.deepEqual(qyEndings(["a.example", "b.example.rw", "c.co.uk", "d.io", "a.example", "e.eu"]), [{ ending: "eu", country: null, sites: 1 }, { ending: "example", country: null, sites: 1 }, { ending: "io", country: null, sites: 1 }, { ending: "rw", country: "RW", sites: 1 }, { ending: "uk", country: "GB", sites: 1 }]);
});

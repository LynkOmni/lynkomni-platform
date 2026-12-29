import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { slAddress, slPageHtml, slProblem } from "../src/shoplinks.js";
import { PublicDemo } from "../src/marketpublic.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/market.v1.json", import.meta.url), "utf8")) as { links: { held: string[]; name: string; address: string; out: string | null; kept: string }[] };
const t = (k: string): string => k, esc = (s: string): string => s;

test("a link is accepted or refused exactly as in the cloud", () => {
  for (const c of V.links) { assert.equal(slProblem(c.held, c.name, c.address), c.out, `${c.name} ${c.address}`); assert.equal(slAddress(c.address), c.kept); }
});
test("the page shows the shop, its chat, the way there and the site each own link leads to", () => {
  const h = slPageHtml({ name: "Kitchen", handle: "kitchen", avatarHtml: "", links: [{ id: "a", name: "Our blog", url: "https://blog.example/x" }] }, "mk:shop:kitchen", { t, esc, icon: () => "", link: (u, l) => `<a href="${u}">${l}</a>` });
  for (const x of ["mk:shop:kitchen", "/kitchen/chat", "/kitchen/map", "https://blog.example/x", ">blog.example<"]) assert.ok(h.includes(x), x);
});
test("the owner adds and removes a link; a wrong one keeps what was typed and says why", () => {
  const D = new PublicDemo("kitchen", ["Rice"], 0, "owner", true), P = D.page, o = { t, esc, num: String, online: true, handle: "", step: "" };
  P.input("lname", "Shop talk"); P.input("laddress", "http://a.example"); D.act("link", true); assert.equal(P.d.links.length, 2); assert.match(P.html(o), /mkd_pl_bad_how/); assert.match(P.html(o), /value="http:\/\/a\.example"/);
  P.input("laddress", "a.example"); D.act("link", true); assert.equal(P.d.links[2]!.url, "https://a.example"); D.act(`unlink:${P.d.links[0]!.id}`, true); assert.equal(P.d.links.length, 2);
  assert.doesNotMatch(new PublicDemo("kitchen", [], 0, "cashier", true).page.html(o), /pb:link"/);
});

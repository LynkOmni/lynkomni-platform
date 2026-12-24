/** Continue with LynkOmni on the pages: the same address rules as the cloud, and a yes page that hides nothing and picks nothing for the person. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { EL_FACTS, elLink, elProblem, elRedirectOk } from "../src/elsewhere.js";
import { elAppsHtml, elYesHtml } from "../src/elsewhereview.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/elsewhere.v1.json", import.meta.url), "utf8")) as { redirects: { url: string; test: boolean; ok: boolean }[] };
const EN = JSON.parse(readFileSync(new URL("../../../web/waysin/strings.en.json", import.meta.url), "utf8")) as Record<string, string>;
const look = { t: (k: string, v: Record<string, string | number> = {}): string => { assert.ok(EN[k], k); return EN[k]!.replace(/\{(\w+)\}/g, (_, x: string) => String(v[x])); }, icon: () => "", btn: { primary: "primary", secondary: "secondary" } };
const setup = { redirects: ["https://app.example.com/back"], purpose: "So your books are there", facts: { name: "needs", email: "wants", adult: "off" } as const, server: true, signOut: "" };

test("an address is accepted here exactly when the cloud accepts it", () => { for (const c of V.redirects) assert.equal(elRedirectOk(c.url, c.test), c.ok, `${c.url} ${c.test}`); });
test("a setup says what is wrong, and the link asks only for what was chosen", () => {
  assert.equal(elProblem(setup), null); assert.equal(elProblem({ ...setup, redirects: [] }), "back"); assert.equal(elProblem({ ...setup, purpose: "Books" }), "why"); assert.equal(elProblem({ ...setup, signOut: "http://x" }), "out");
  const u = new URL(elLink("app1", setup)); assert.equal(u.searchParams.get("scope"), "openid name email"); assert.equal(u.searchParams.get("redirect_uri"), setup.redirects[0]); assert.ok(!(EL_FACTS as string[]).includes("openid"));
});
test("the yes page: every fact by name, nothing picked beforehand, No as easy as Yes, and other people's words are only text", () => {
  const h = elYesHtml(look, { app: "<b>X</b>", purpose: "<img src=x>", goesTo: "app.example.com", teamOnly: true, me: { name: "Grace", username: "grace.k" }, facts: [{ fact: "name", needed: true, value: "Grace" }, { fact: "email", needed: false, value: "g@example.com" }] }, new Set());
  const esc = (x: string): string => x.replace(/</g, "&lt;").replace(/>/g, "&gt;"); assert.ok(h.includes(esc("<b>X</b>")) && !h.includes("<b>X") && !h.includes("<img")); assert.ok(!h.includes(" checked>")); assert.equal((h.match(/type="checkbox"/g) ?? []).length, 1); assert.ok(h.includes('data-act="el:no"') && h.includes('data-act="el:yes"') && h.includes(EN["wy_el_never"]!) && h.includes(EN["wy_el_team"]!));
  assert.ok(elAppsHtml(look, [], "Stop").includes(EN["wy_el_none"]!)); assert.ok(elAppsHtml(look, [{ app: "a", name: "A", facts: ["name"], since: "1 Jan" }], "Stop").includes('data-act="el:stop:a"'));
});

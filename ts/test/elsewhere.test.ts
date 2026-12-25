/** Continue with LynkOmni on the pages: the same address rules as the cloud, and a yes page that hides nothing and picks nothing for the person. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { EL_FACTS, elLink, elProblem, elRedirectOk } from "../src/elsewhere.js";
import { elAppsHtml, elClosingHtml, elCodeHtml, elYesHtml } from "../src/elsewhereview.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/elsewhere.v1.json", import.meta.url), "utf8")) as { redirects: { url: string; test: boolean; ok: boolean }[] };
const EN = JSON.parse(readFileSync(new URL("../../../web/waysin/strings.en.json", import.meta.url), "utf8")) as Record<string, string>;
const look = { t: (k: string, v: Record<string, string | number> = {}): string => { assert.ok(EN[k], k); return EN[k]!.replace(/\{(\w+)\}/g, (_, x: string) => String(v[x])); }, icon: () => "", btn: { primary: "primary", secondary: "secondary" } };
const setup = { redirects: ["https://app.example.com/back"], purpose: "So your books are there", facts: { name: "needs", email: "wants", adult: "off" } as const, server: true, signOut: "", company: "X Books Ltd", work: "person" as const, stay: false };

test("an address is accepted here exactly when the cloud accepts it", () => { for (const c of V.redirects) assert.equal(elRedirectOk(c.url, c.test), c.ok, `${c.url} ${c.test}`); });
test("a setup says what is wrong, and the link asks only for what was chosen", () => {
  assert.equal(elProblem(setup), null); assert.equal(elProblem({ ...setup, redirects: [] }), "back"); assert.equal(elProblem({ ...setup, purpose: "Books" }), "why"); assert.equal(elProblem({ ...setup, signOut: "http://x" }), "out");
  const u = new URL(elLink("app1", setup)); assert.equal(u.searchParams.get("scope"), "openid name email"); assert.ok(elLink("app1", { ...setup, stay: true }).includes("offline_access")); assert.equal(u.searchParams.get("redirect_uri"), setup.redirects[0]); assert.ok(!(EL_FACTS as string[]).includes("openid"));
});
const page = { app: "<b>X</b>", company: "X Books Ltd", purpose: "<img src=x>", goesTo: "app.example.com", teamOnly: true, stays: true, again: false, me: { name: "Grace", username: "grace.k" }, workspaces: [], as: "", facts: [{ fact: "name", needed: true, value: "Grace" }, { fact: "email", needed: false, value: "g@example.com" }] };
const an = { app: "a", name: "A", company: "A Ltd", org: "", facts: ["name"], since: "1 Jan", last: "2 Jan", ends: "" };
test("the yes page: every fact by name, nothing picked beforehand, No as easy as Yes, and other people's words are only text", () => {
  const h = elYesHtml(look, page, new Set());
  assert.ok(h.includes("&lt;b&gt;X") && !h.includes("<b>X") && !h.includes("<img")); assert.ok(!h.includes(" checked>")); assert.equal((h.match(/type="checkbox"/g) ?? []).length, 1);
  for (const x of ['data-act="el:no"', 'data-act="el:yes"', EN["wy_el_never"]!, EN["wy_el_team"]!, EN["wy_el_stays"]!, "X Books Ltd"]) assert.ok(h.includes(x), x); assert.ok(!h.includes(EN["wy_el_looked"]!));
});
test("a second visit is one tap and still says what the app gets; a workspace is chosen only where the app is also for businesses", () => {
  const h = elYesHtml(look, { ...page, again: true }, new Set()); assert.ok(h.includes("Continue as Grace") && h.includes("g@example.com") && !h.includes('type="checkbox"') && !h.includes('id="elAs"'));
  assert.ok(elYesHtml(look, { ...page, workspaces: [{ id: "w1", name: "Corner Shop" }], as: "w1" }, new Set()).includes(EN["wy_el_org"]!));
});
test("the list: stop, sign out there and report for each app, keep only for one nobody used, and what stopped apps answered", () => {
  assert.ok(elAppsHtml(look, [], [], "Stop").includes(EN["wy_el_none"]!)); const h = elAppsHtml(look, [an], [{ name: "B", state: "no_answer" }], "Stop");
  for (const x of ["stop:a", "out:a", "report:a"]) assert.ok(h.includes(`data-act="el:${x}"`), x); assert.ok(!h.includes("el:keep") && h.includes(EN["wy_el_no_answer"]!)); assert.ok(elAppsHtml(look, [{ ...an, ends: "3 Jan" }], [], "Stop").includes('data-act="el:keep:a"'));
  assert.equal(elClosingHtml(look, []), ""); assert.ok(elClosingHtml(look, [an]).includes(">A<"));
});
test("another screen: the code first, then who asks and the numbers; the right number is never pointed out", () => {
  const ask = { app: "Film Night", screen: "<i>TV", purpose: "So your films carry on", numbers: ["27", "47", "83"], facts: [{ fact: "name", needed: true, value: "Grace" }] };
  const one = elCodeHtml(look, { typed: "K7M2", ask: null }), two = elCodeHtml(look, { typed: "K7M2-QX9D", ask });
  assert.ok(one.includes('data-in="el:code"') && one.includes("data-sensitive") && !one.includes("placeholder") && !one.includes("el:number")); assert.equal((two.match(/data-act="el:number:/g) ?? []).length, 3); assert.ok(!two.includes("<i>TV") && two.includes(EN["wy_el_mine"]!) && !one.includes("wy-sample"));
  assert.equal(new Set((two.match(/<button[^>]*el:number:[^>]*>/g) ?? []).map((b) => b.replace(/\d+/g, ""))).size, 1);
});
test("Hide my email is offered only when the app asks for the address, and its emails are stopped from the list", () => {
  assert.ok(!elYesHtml(look, page, new Set()).includes("el:hide")); assert.ok(elYesHtml(look, { ...page, hide: true }, new Set()).includes('data-act="el:hide" checked'));
  assert.ok(elAppsHtml(look, [{ ...an, mail: "on" }], [], "Stop").includes('data-act="el:mail:a"')); assert.ok(!elAppsHtml(look, [an], [], "Stop").includes("el:mail"));
});

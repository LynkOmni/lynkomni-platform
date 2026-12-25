/** Continue with LynkOmni on the pages: the same address rules as the cloud, and a yes page that hides nothing and picks nothing for the person. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { EL_FACTS, elLink, elProblem, elRedirectOk } from "../src/elsewhere.js";
import { elAppsHtml, elClosingHtml, elCodeHtml, elYesHtml } from "../src/elsewhereview.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/elsewhere.v1.json", import.meta.url), "utf8")) as { redirects: { url: string; test: boolean; ok: boolean }[] };
const EN = JSON.parse(readFileSync(new URL("../../../web/waysin/strings.en.json", import.meta.url), "utf8")) as Record<string, string>;
const look = { t: (k: string, v: Record<string, string | number> = {}): string => { assert.ok(EN[k], k); return EN[k]!.replace(/\{(\w+)\}/g, (_, x: string) => String(v[x])); }, icon: () => "", btn: { primary: "primary", secondary: "secondary" } };
const setup = { redirects: ["https://app.example.com/back"], purpose: "So your books are there", facts: { name: "needs", email: "wants", adult: "off" } as const, server: true, signOut: "", company: "X Books Ltd", stay: false };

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
test("another screen: the code first, then who asks and the numbers; the right number is never pointed out", () => {
  const ask = { app: "Film Night", screen: "<i>TV", purpose: "So your films carry on", numbers: ["27", "47", "83"], facts: [{ fact: "name", needed: true, value: "Grace" }] };
  const one = elCodeHtml(look, { typed: "K7M2", bad: false, ask: null }), two = elCodeHtml(look, { typed: "K7M2-QX9D", bad: false, ask });
  assert.ok(one.includes('data-in="el:code"') && one.includes("data-sensitive") && !one.includes("placeholder") && !one.includes("el:number")); assert.equal((two.match(/data-act="el:number:/g) ?? []).length, 3); assert.ok(!two.includes("<i>TV") && two.includes(EN["wy_el_mine"]!) && !one.includes("wy-sample"));
  assert.equal(new Set((two.match(/<button[^>]*el:number:[^>]*>/g) ?? []).map((b) => b.replace(/\d+/g, ""))).size, 1);
});
test("Hide my email is offered only when the app asks for the address, and the list offers what fits each app", () => {
  const base = { app: "A", purpose: "Because it is useful", goesTo: "a.example.com", teamOnly: false, me: { name: "Grace", username: "g" }, facts: [{ fact: "email", needed: false, value: "g@example.com" }] };
  assert.ok(!elYesHtml(look, base, new Set()).includes("el:hide")); assert.ok(elYesHtml(look, { ...base, hide: true }, new Set()).includes('data-act="el:hide" checked')); const w = elYesHtml(look, { ...base, work: [{ org: "o1", name: "Kigali Foods" }], workOf: "o1" }, new Set()); assert.ok(w.includes('aria-pressed="true" data-act="el:work:o1"'));
  const l = elAppsHtml(look, [{ app: "a", name: "A", facts: ["name"], since: "1 Jan", mail: "on", idle: true }, { app: "b", name: "B", facts: ["work"], since: "1 Jan", reported: true }], "Stop"); assert.ok(l.includes("el:mail:a") && l.includes("el:keep:a") && l.includes("el:report:a") && !l.includes("el:report:b") && !l.includes("el:mail:b"));
});
test("who runs it, a second visit in one tap, and what is shown before an account closes", () => {
  const page = { app: "A", company: "A Ltd", stays: true, purpose: "Because it is useful", goesTo: "a.example.com", teamOnly: false, me: { name: "Grace", username: "g" }, facts: [{ fact: "country", needed: false, value: "Rwanda" }] };
  const h = elYesHtml(look, page, new Set()), two = elYesHtml(look, { ...page, again: true }, new Set()); assert.ok(h.includes("Run by A Ltd") && h.includes(EN["wy_el_stays"]!) && h.includes(EN["wy_el_looked"]!)); assert.ok(two.includes("Continue as Grace") && two.includes("Rwanda") && !two.includes('type="checkbox"'));
  const a = { app: "a", name: "A", company: "A Ltd", facts: ["picture"], since: "1 Jan", last: "2 Jan" }, l = elAppsHtml(look, [a], "Stop", [{ name: "B", state: "no_answer" }]); assert.ok(l.includes("el:out:a") && l.includes("2 Jan") && l.includes(EN["wy_el_no_answer"]!)); assert.equal(elClosingHtml(look, []), ""); assert.ok(elClosingHtml(look, [a]).includes(">A<"));
  assert.ok(elLink("app1", { ...setup, stay: true }).includes("offline_access"));
});

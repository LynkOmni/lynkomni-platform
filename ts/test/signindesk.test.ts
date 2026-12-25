/** The review desk for Continue with LynkOmni (ts/src/signindesk.ts; the reference is identity/elsewhere_more.py desk, look and pause). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SignInDesk, newSiView, siMay, siSample, signInDeskAct, signInDeskHtml } from "../src/signindesk.js";
import { elYesHtml } from "../src/elsewhereview.js";

const read = (p: string): Record<string, string> => JSON.parse(readFileSync(new URL(`../../../${p}/strings.en.json`, import.meta.url).pathname, "utf8")) as Record<string, string>, EN = Object.assign({}, read("web/assist"), read("web/fields"), read("web/shell"), read("web/waysin"), read("web/emulators/control-center"));
const t = (k: string, v: Record<string, string | number> = {}): string => { assert.ok(EN[k], k); return EN[k]!.replace(/\{(\w+)\}/g, (_: string, x: string) => String(v[x])); };
const L = { t, esc: (s: string) => s.replace(/</g, "&lt;"), lang: "en", person: (x: string) => x }, desk = () => new SignInDesk(siSample("So your orders are ready", "It tricked people"));
test("one look, two for the email address, and never the same person twice", () => {
  const D = desk(); assert.deepEqual(D.waiting().map((a) => a.id), ["rota", "night-bus", "lynk-omni-pay"]); assert.equal(D.look("max", "rota", true, ""), ""); assert.equal(D.look("ola", "rota", true, ""), "gone");
  assert.equal(D.look("ivy", "night-bus", true, ""), "mine"); assert.equal(D.look("max", "night-bus", false, " "), "why"); assert.equal(D.look("max", "night-bus", true, ""), ""); assert.deepEqual(D.waiting().map((a) => a.id), ["lynk-omni-pay"]);
  assert.equal(D.look("max", "lynk-omni-pay", true, ""), "name"); assert.equal(D.look("max", "lynk-omni-pay", false, "It uses our name"), ""); assert.equal(D.waiting().length, 0);
});
test("the stop button needs a reason, and someone else lifts it", () => {
  const D = desk(); assert.deepEqual(D.reported().map((a) => [a.id, D.urgent(a)]), [["prize-club", true], ["garden", false]]); assert.equal(D.stop("max", "prize-club", true, ""), "why"); assert.equal(D.stop("max", "prize-club", true, "Four reports"), ""); assert.equal(D.stop("max", "prize-club", false, "ok"), "mine"); assert.equal(D.stop("ivy", "prize-club", false, "Fixed"), ""); assert.equal(D.reported().length, 1);
});
test("on screen: what was registered, no yes while something stands in the way, nothing offline", () => {
  const D = desk(), st = newSiView(), log: string[] = [], act = (a: string, on = true) => signInDeskAct(D, st, t, "max", on, a, (x, id) => log.push(`${x} ${id}`)); act("sid:open:wait/lynk-omni-pay"); let h = signInDeskHtml(D, L, st, "max"); assert.ok(!h.includes("sid:yes:") && h.includes(EN["si_b_owner"]!));
  act("sid:open:wait/rota"); h = signInDeskHtml(D, L, st, "max"); assert.ok(h.includes("sid:yes:rota") && h.includes("rota.example.com/back")); act("sid:yes:rota", false); assert.equal(st.msg!.level, "error"); assert.equal(log.length, 0); act("sid:yes:rota"); assert.deepEqual(log, ["dev.sign_in.looked rota"]); assert.ok(!siMay("feedback_lead") && siMay("signin_staff"));
  D.apps[1]!.name = "<b>x"; assert.ok(!signInDeskHtml(D, L, newSiView(), "max").includes("<b>x"));
});
test("a check nobody did says so to the person", () => {
  const h = elYesHtml({ t, icon: () => "", btn: { primary: "p", secondary: "s" } } as unknown as Parameters<typeof elYesHtml>[0], { app: "A", company: "A", purpose: "x", goesTo: "a.example.com", teamOnly: false, stays: false, me: { name: "Jo", username: "jo" }, facts: [{ fact: "identity_checked", needed: true, value: "", agreed: false }], workspaces: [], as: "", again: false, back: "a", site: "a" } as unknown as Parameters<typeof elYesHtml>[1], new Set()); assert.ok(h.includes(EN["wy_el_id"]!) && h.includes(EN["wy_el_unchecked"]!));
});

/** The desk for legal requests agrees with core/legal_desk.py on every step. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { LegalNames, LegalRequests } from "../src/legaldesk.js";
import { legalDeskAct, legalDeskHtml, legalDeskInput, newLdvView } from "../src/legaldeskview.js";
import type { LdvData, LdvLook } from "../src/legaldeskview.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/legal-desk.v1.json", import.meta.url), "utf8"));
type Any = Record<string, (...a: unknown[]) => unknown>;
test("every request and every name", () => {
  for (const r of V.requests) { const d = new LegalRequests(); for (const s of r.steps) assert.deepEqual((d as unknown as Any)[s.do]!(...s.with), s.out); assert.deepEqual(d.all, r.end); }
  for (const r of V.names) { const d = new LegalNames(); for (const s of r.steps) { assert.equal((d as unknown as Any)[s.do]!(...s.with), s.out); for (const [k, st] of Object.entries(s.states)) assert.equal(d.state(k, s.at), st); } assert.deepEqual(d.all, r.end); }
});

const T = (k: string, v?: Record<string, string | number>): string => (v && Object.keys(v).length ? `${k}(${Object.values(v).join(",")})` : k), E = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;"), AT = 29_900_000;
const L: LdvLook = { t: T, esc: E, lang: "en", country: (c) => c, countries: ["RW"], when: String, answer: () => ({ username: "grace.k", legal_name: "<i>Grace</i> Uwase" }), name: () => "Grace Uwase" };
test("the screen: two people, only what was ticked, and an answer only for them", () => {
  const d: LdvData = { requests: new LegalRequests(), names: new LegalNames() }, v = newLdvView(), log: [string, unknown][] = [], act = (person: string, a: string, on = true, role = "legal_reviewer"): boolean => legalDeskAct(d, v, T, { person, role }, on, AT, a, (x, p) => log.push([x, p]));
  const html = (who: string, role = "legal_reviewer"): string => legalDeskHtml(L, d, v, who, role, AT), set = (k: string, x: string): void => { assert.ok(legalDeskInput(v, `ldv:${k}`, x)); };
  assert.doesNotMatch(html("ada", "check_lead"), /ldv_new/); assert.equal(html("x", "cashier"), ""); act("lea", "ldv:add"); assert.equal(v.msg?.text, "ctv_err_body"); set("body", "The <b>court</b>"); set("paper", "LODOC-1"); act("lea", "ldv:add"); assert.equal(v.msg?.fix && "focus" in v.msg.fix && v.msg.fix.focus, "ldv_basis");
  set("basis", "court_order"); set("about", "LOID-1"); act("lea", "ldv:add"); assert.equal(v.msg?.text, "ldv_err_fields"); for (const f of ["username", "legal_name", "contact"]) legalDeskInput(v, `ldv:tick:new:${f}`, "on", true); act("lea", "ldv:add", false); assert.equal(v.msg?.text, "offline"); act("lea", "ldv:add");
  assert.match(html("lea"), /&lt;b>court/); assert.doesNotMatch(html("lea"), /ldv:propose/); act("lea", "ldv:confirm:legal-1:official_number"); act("lea", "ldv:propose:legal-1"); assert.equal(v.msg?.text, "ldv_err_reason");
  for (const f of ["username", "legal_name"]) legalDeskInput(v, `ldv:tick:legal-1:${f}`, "on", true); act("lea", "ldv:propose:legal-1"); assert.equal(v.msg?.text, "aw_need"); set("words-legal-1", "Article 12"); set("quiet-legal-1", "9999"); act("lea", "ldv:propose:legal-1"); assert.match(v.msg!.text, /ldv_err_days/); set("quiet-legal-1", "30"); act("lea", "ldv:propose:legal-1");
  assert.match(html("lea"), /ctv_waits/); assert.doesNotMatch(html("lea"), /ldv:yes/); act("ola", "ldv:yes:legal-1", true, "owner"); assert.match(html("lea"), /ldv_tell\(/); assert.doesNotMatch(html("max"), /ldv:answer/); assert.doesNotMatch(html("lea"), /Uwase/);
  act("lea", "ldv:answer:legal-1"); assert.match(html("lea"), /&lt;i>Grace/); assert.doesNotMatch(html("lea"), /ldv_f_contact<\/span><strong>/); act("lea", "ldv:answer:legal-1", false); assert.doesNotMatch(html("lea"), /Uwase/, "gone without internet");
  assert.deepEqual(log.map(([x]) => x), ["legal.opened", "legal.confirmed", "legal.proposed", "legal.decided", "legal.looked"]); assert.doesNotMatch(JSON.stringify(log), /court<|Article|Uwase|LOID/);
});
test("a legal name shows only after the person's yes", () => {
  const d: LdvData = { requests: new LegalRequests(), names: new LegalNames() }, v = newLdvView(), act = (person: string, a: string): boolean => legalDeskAct(d, v, T, { person, role: "check_lead" }, true, AT, a, () => {}), html = (): string => legalDeskHtml(L, d, v, "ada", "check_lead", AT);
  act("ada", "ldv:asks"); assert.equal(v.msg?.text, "ldv_err_case"); Object.assign(v.f, { case: "LOCASE-1", who: "LOID-1", why: "payout_name" }); act("ada", "ldv:asks"); assert.match(html(), /ldv_st_waiting/); act("ada", "ldv:see:name-1"); assert.doesNotMatch(html(), /Uwase/);
  d.names.says("name-1", "LOID-1", true, AT); act("max", "ldv:see:name-1"); assert.doesNotMatch(html(), /Uwase/); act("ada", "ldv:see:name-1"); assert.match(html(), /Uwase/);
});

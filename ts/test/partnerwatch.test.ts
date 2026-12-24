/** The Partner Hub's watch agrees with core/partner_watch.py on every case and step, and its three pages keep their rules. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { PartnerRoutes, pwLacking, pwPaperState, pwScore, pwWarn, PW_PAPERS } from "../src/partnerwatch.js";
import { hwAct, hwInput, hwPapersHtml, hwRoutesHtml, hwScoresHtml, newHwView } from "../src/partnerwatchview.js";
import type { HwData, HwLook } from "../src/partnerwatchview.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/partner-watch.v1.json", import.meta.url), "utf8"));
const same = (a: unknown): unknown => JSON.parse(JSON.stringify(a ?? null));
test("every paper, score and step is the same", () => {
  for (const c of V.cases) {
    assert.deepEqual(pwScore(c.figures, c.papers, c.day), c.score); assert.deepEqual(pwLacking(c.papers, c.day), c.lacking);
    for (const k of PW_PAPERS) { assert.equal(pwPaperState(c.papers[k], c.day), c.states[k]); assert.equal(pwWarn(c.papers[k], c.day, c.told), c.warn[k]); }
  }
  for (const run of V.runs) {
    const d = new PartnerRoutes(V.conns); d.facts = run.facts;
    for (const s of run.steps) assert.deepEqual(same((d as unknown as Record<string, (...a: unknown[]) => unknown>)[s.do]!(...s.with)), s.out, `${s.do} ${JSON.stringify(s.with)}`);
    assert.deepEqual(same({ on: d.on, asked: d.asked, state: d.state, requests: d.requests, waiting: d.waiting }), run.end);
  }
});

const DAY = 20_000, AT = DAY * 1440, P = "age|RW";
const t = (k: string, v: Record<string, string | number> = {}): string => `${k}${Object.keys(v).length ? `(${Object.values(v).join(",")})` : ""}`;
const L: HwLook = { t, esc: (s) => s, lang: "en", icon: () => "", service: (s) => s, country: (s) => s, person: (s) => s };
const paper = (ends = 0, signed = "lea") => ({ ends, by: "ana", signed, document: "LODOC-1" }), full = () => ({ licence: paper(DAY + 200), contract: paper(DAY + 200), data_terms: paper() });
const figures = { requests: 100, answered: 100, in_time: 100, money_rows: 0, money_right: 0, troubles: 0, promises: 0, promises_kept: 0, sudden_changes: 0 };
const data = (): HwData => ({ month: {}, routes: new PartnerRoutes({ a: P, b: P }), partners: ["a", "b"].map((id, n) => ({ id, n: n + 1, live: true, papers: full(), figures: { ...figures }, before: 90, decided: "" as const })) });
const ana = { staff: "ana", role: "partner_manager" }, ben = { staff: "ben", role: "security_reviewer" }, lea = { staff: "lea", role: "legal_reviewer" };

test("a paper counts only once the right second person checked it", () => {
  const d = data(), v = newHwView("a"), go = (me: typeof ana, act: string): string | undefined => { hwAct(d, v, t, me, AT, act, () => undefined); return v.msg?.text; };
  assert.equal(go(ana, "hw:file"), "hub_err_doc"); hwInput(v, "hw:doc", "LODOC-2"); hwInput(v, "hw:ends", "2020-01-01"); assert.equal(go(ana, "hw:file"), "hub_err_date");
  hwInput(v, "hw:ends", "2025-03-01"); assert.equal(go(lea, "hw:file"), "hub_err_not_yours"); assert.equal(go(ana, "hw:file"), "hub_done");
  assert.match(hwRoutesHtml(L, d, v, "partner_manager", DAY), /hub_err_papers_first/);                              // until then partner 1 gets nothing
  assert.doesNotMatch(hwPapersHtml(L, d, v, "partner_manager", DAY), /hub_pp_sign/); assert.match(hwPapersHtml(L, d, v, "legal_reviewer", DAY), /data-act="hw:sign:a:licence"/); assert.doesNotMatch(hwPapersHtml(L, d, v, "legal_reviewer", DAY), /hub_pp_file/);
  assert.equal(go(ben, "hw:sign:a:licence"), "hub_err_not_yours"); assert.equal(go(lea, "hw:sign:a:licence"), "hub_done"); assert.equal(d.partners[0]!.papers.licence!.signed, "lea");
  d.partners[0]!.papers.data_terms = paper(0, ""); assert.equal(go({ staff: "ana", role: "owner" }, "hw:sign:a:data_terms"), "hub_err_same_person");
});
test("a backup takes over only when two people approved it, and nothing is lost", () => {
  const d = data(), v = newHwView("a"), go = (me: typeof ana, act: string, answers: "ok" | "silent" = "ok"): string | undefined => { hwAct(d, v, t, me, AT, act, () => undefined, answers); return v.msg?.text; }, html = (): string => hwRoutesHtml(L, d, v, "owner", DAY);
  for (let n = 0; n < 5; n++) d.routes.answer("a", AT, "silent");
  assert.match(html(), /hub_rt_none\(age · RW\)/); go(ana, `hw:up:${P}:b`); assert.deepEqual(v.draft[P]!.order, ["b", "a"]);
  assert.equal(go(ana, `hw:ask:${P}`), "hub_done"); assert.equal(go(ana, `hw:yes:${P}`), "hub_err_same_person"); assert.equal(d.routes.pick(P, ["a", "b"]), null); go(ben, `hw:yes:${P}`); assert.equal(d.routes.pick(P, ["a", "b"]), "b");
  assert.equal(go(ana, "hw:pause:b"), "hub_err_not_yours"); go(ben, "hw:pause:b"); assert.equal(go(ana, "hw:back:a"), "hub_err_try_first");
  go(ana, "hw:try:a"); go(ana, "hw:try:a", "silent"); for (let n = 0; n < 3; n++) go(ana, "hw:try:a"); assert.equal(go(ana, "hw:back:a"), "hub_done"); assert.match(html(), /hub_rt_moved\(hub_w_sample\(2\),hub_w_sample\(1\)\)/);
});
test("the score suggests, a person decides with a reason", () => {
  const d = data(), v = newHwView("a"), html = (role = "owner"): string => hwScoresHtml(L, d, v, role, DAY);
  assert.match(html(), /hub_sc_of\(100\)/); assert.match(html(), /hub_sc_idea\(hub_sc_keep\)/); assert.doesNotMatch(html("legal_reviewer"), /hw:decide/);
  hwAct(d, v, t, ana, AT, "hw:decide:a:replace", () => undefined); assert.equal(v.msg?.text, "hub_err_why"); hwInput(v, "hw:why:a", "Two outages"); hwAct(d, v, t, ana, AT, "hw:decide:a:replace", () => undefined); assert.match(html(), /hub_sc_done\(hub_sc_replace\)/);
  d.partners[0]!.figures.requests = 5; assert.match(html(), /hub_sc_few/);
});

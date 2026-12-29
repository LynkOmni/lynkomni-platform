/** LynkStatus's staff desk (ts/src/statusdesk.ts; build section 12). Minutes are worked by hand beside each line. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LiveStatus } from "../src/statuslive.js";
import { STATUS } from "../src/status.generated.js";
import { StatusDesk, newSkView, skMissing, skTemplate, statusDeskAct, statusDeskHtml, statusDeskInput } from "../src/statusdesk.js";
import { cpParts } from "../src/controlview.js";

const read = (p: string): Record<string, string> => JSON.parse(readFileSync(new URL(`../../../${p}/strings.en.json`, import.meta.url).pathname, "utf8")) as Record<string, string>, EN = Object.assign({}, read("web/fields"), read("web/shell"), read("web/emulators/control-center"));
const t = (k: string, v: Record<string, string | number> = {}): string => { assert.ok(EN[k], k); return EN[k]!.replace(/\{(\w+)\}/g, (_: string, x: string) => String(v[x])); };
const L = { t, esc: (s: string) => s.replace(/</g, "&lt;"), lang: "en", service: (x: string) => x, person: (x: string) => x, when: (m: number) => `m${m}`, country: (c: string) => c, countries: ["RW", "KE"] }, T = 30_000_000;
const desk = (): StatusDesk => new StatusDesk(new LiveStatus({ yara: "status_lead", raj: "engineer_on_call", nia: "support_lead", probe: "signal" }, T - 10_000));

test("every kind has its prepared wording, and what is missing is named before anything is sent", () => {
  for (const k of STATUS.kinds) { const f = skTemplate(k); assert.ok(["slow", "partly_down", "down"].includes(f.state), k); assert.deepEqual(skMissing(f)[0], "services"); }
  assert.deepEqual(skMissing(skTemplate("partner_down")), ["services", "partner"]); assert.equal(skTemplate("partner_down").state, "down"); assert.equal(skTemplate("sign_in").state, "partly_down"); assert.equal(skTemplate("search").state, "slow");
  const D = desk(); assert.equal(D.report("raj", skTemplate("search"), T).why, "services"); assert.equal(D.report("raj", { ...skTemplate("payments_waiting"), services: ["pos"] }, T).why, "partner"); assert.equal(D.live.incidents.length, 0);
});
test("the next update is due 30 minutes after the last one when down, 60 when partly down, 120 when slow", () => {
  const D = desk(), id = D.report("raj", { ...skTemplate("sign_in"), state: "down", services: ["pos"] }, T).id!; assert.deepEqual(D.open(), []); assert.equal(D.waiting().length, 1); D.live.confirm("raj", id, T + 5);
  // down, last update at 5: due at 35, so 35 is on time and 36 is late
  assert.equal(D.nextUpdate(D.open()[0]!), T + 35); assert.equal(D.late(T + 35).length, 0); assert.equal(D.late(T + 36).length, 1);
  D.live.update("raj", id, "identified", T + 40, "slow"); assert.equal(D.nextUpdate(D.open()[0]!), T + 160); D.live.update("raj", id, "resolved", T + 50); assert.deepEqual(D.open(), []);
});
test("a staff note stays on the desk: never in the incident, never for someone without the right", () => {
  const D = desk(), id = D.report("raj", { ...skTemplate("search"), services: ["acc"] }, T).id!; assert.equal(D.note("nia", id, "x", T).why, "role"); assert.equal(D.note("raj", id, "  ", T).why, "note"); assert.ok(D.note("raj", id, "The partner calls back", T + 1).ok); assert.ok(!JSON.stringify(D.live.incidents).includes("calls back"));
});
test("on screen: fill in, see what people will read, confirm, update, and write what happened", () => {
  const D = desk(), st = newSkView(), log: string[] = []; let me = "raj"; const act = (a: string, at = T, on = true): boolean => statusDeskAct(D, st, L, me, on, at, a, (w) => log.push(w)), html = (at = T): string => statusDeskHtml(D, L, st, me, at), put = (k: string, v: string): string => statusDeskInput(st, `std:${k}`, v);
  act("std:new"); put("kind", "payments_waiting"); act("std:report"); assert.equal((st.msg!.fix as { focus?: string }).focus, "skService"); put("service", "pos"); put("service", "acc"); put("country", "RW"); act("std:report"); assert.equal((st.msg!.fix as { focus?: string }).focus, "skPartner"); put("partner", "payments"); act("std:off_service:acc");
  assert.ok(html().includes(EN["sk_k_payments"]!) && html().includes(EN["sk_p_payments"]!) && html().includes(EN["sk_w_cash"]!)); act("std:report", T, false); assert.equal(D.live.incidents.length, 0); act("std:report"); assert.deepEqual(D.live.incidents[0]!.services, ["pos"]); assert.equal(log.length, 0);
  act(`std:yes:${D.live.incidents[0]!.id}`, T + 1); assert.deepEqual(log, ["yes"]); act(`std:open:${D.live.incidents[0]!.id}`); put("now", "down"); act("std:update", T + 2); act(`std:open:${D.live.incidents[0]!.id}`); assert.ok(html(T + 33).includes(EN["sk_late_how"]!)); put("step", "resolved"); act("std:update", T + 62);
  // down from minute 2 to minute 62 is 60 minutes: What happened is owed, and only the lead writes it
  assert.ok(!html(T + 63).includes("std:open:")); me = "yara"; act(`std:open:${D.live.incidents[0]!.id}`); put("part_cause", "A certificate ran out"); act("std:review", T + 70); assert.equal((st.msg!.fix as { focus?: string }).focus, "sk_effect"); for (const k of ["effect", "done", "changes"]) put(`part_${k}`, "<b>x"); act("std:review", T + 70); assert.equal(D.live.reviewDue(T + 71).length, 0); assert.ok(!html().includes("<b>x"));
});
test("planned work: 48 hours ahead or a reason, then started and ended by a person", () => {
  const D = desk(), st = newSkView(), act = (a: string, at = T): boolean => statusDeskAct(D, st, L, "yara", true, at, a, () => {}), put = (k: string, v: string): string => statusDeskInput(st, `std:${k}`, v), local = (m: number): string => { const d = new Date(m * 60_000), z = (n: number): string => String(n).padStart(2, "0"); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}T${z(d.getHours())}:${z(d.getMinutes())}`; };
  act("std:plan"); act("std:plan_save"); assert.equal((st.msg!.fix as { focus?: string }).focus, "skService"); put("service", "files"); act("std:plan_save"); assert.equal((st.msg!.fix as { focus?: string }).focus, "skStart"); put("start", local(T + 60)); put("hours", "2"); act("std:plan_save"); assert.equal((st.msg!.fix as { focus?: string }).focus, "skWhy"); put("why", "A security repair"); act("std:plan_save");
  const p = D.live.planned[0]!; assert.deepEqual([p.from, p.to, p.urgent], [T + 60, T + 180, "A security repair"]); act(`std:begin:${p.id}`, T + 60); assert.equal(D.live.plannedState(p, T + 181), "running_late"); act(`std:finish:${p.id}`, T + 185); assert.equal(D.live.plannedState(p, T + 186), "done");
  assert.deepEqual(cpParts("engineer_on_call"), ["switches", "status"]); assert.ok(!statusDeskHtml(D, L, st, "ola", T + 186).includes('data-act="std:'));
});

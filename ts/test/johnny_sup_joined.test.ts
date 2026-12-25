/** Johnny's 48 LynkSupport tasks again, joined with the other services (blueprint 112: proven alone, and again joined). The three task files
 *  run unchanged while every ticket in them is also read by LynkFAQ, LynkStatus, LynkAssist's drafts, the promised-time messages, the
 *  rating question and LynkCheck. The tasks must give the same answers, and nothing that is joined may change a ticket by looking at it. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveSupport } from "../src/supportlive.js";
import { SupportAutomations } from "../src/supportauto.js";
import { LiveHelp } from "../src/helplive.js";
import { LiveStatus } from "../src/statuslive.js";
import { LiveCheckHelp } from "../src/checkhelp.js";

const help = new LiveHelp({ wren: "writer", eda: "editor" }, {}); help.write("wren", { id: "printer", kind: "how_to", service: "pos", audience: "everyone", title: "The printer does not print", summary: "Switch it off and on.", body: ["Switch the printer off and on, then print a test page."] }); help.submit("wren", "printer"); help.approve("eda", "printer"); help.publish("eda", "printer", "2020-01-01");
let dice = 0;
const status = new LiveStatus({}, 0), n = { tickets: 0, promises: 0, drafts: 0, answers: 0, ratings: 0, changed: [] as string[] };
interface Joined { A: SupportAutomations; C: LiveCheckHelp; told: Set<string>; drafts: number }
const all = new WeakMap<LiveSupport, Joined>(), raw = LiveSupport.prototype, base = { open: raw.open, person: raw.person, assign: raw.assign, resolve: raw.resolve };
const joined = (S: LiveSupport): Joined => { let j = all.get(S); if (!j) { j = { A: new SupportAutomations(S, help, status, (account) => ({ account, signedIn: true, businessStaff: false, partner: false, staff: false })), C: new LiveCheckHelp(S, [], () => 10 + (dice++ % 90)), told: new Set(), drafts: 0 }; all.set(S, j); } return j; };
/** What is joined looks at the ticket; the ticket is the same before and after. */
function look<T>(S: LiveSupport, id: string, run: () => T): T { const c = S.find(id)!, was = JSON.stringify([c.step, c.helper, c.desk, c.topic, c.level, c.promise, c.messages.length, c.audit.length]), out = run(), now = JSON.stringify([c.step, c.helper, c.desk, c.topic, c.level, c.promise, c.messages.length, c.audit.length]); if (was !== now) n.changed.push(`${id}: ${was} ${now}`); return out; }
raw.open = function (this: LiveSupport, x) { const r = base.open.call(this, x); if (r.ok) { n.tickets++; look(this, r.id!, () => { if (n.tickets % 50 === 1 && help.answer({ account: x.account, signedIn: true, businessStaff: false, partner: false, staff: false }, x.text, "2027-01-04", "en")) n.answers++; status.open(x.country, x.at); }); } return r; };
raw.person = function (this: LiveSupport, id, at) { const r = base.person.call(this, id, at), c = this.find(id); if (r.ok && c && n.tickets % 20 === 1) { const j = joined(this), p = look(this, id, () => j.A.promise(id, at)); if (p) { if (j.told.has(id)) n.changed.push(`${id}: told twice`); j.told.add(id); if (p.due !== c.promise) n.changed.push(`${id}: another time was told`); n.promises++; } } return r; };
raw.assign = function (this: LiveSupport, at) { const out = base.assign.call(this, at), j = joined(this); for (const g of out.slice(0, 3)) { const d = look(this, g.case, () => j.A.suggest(g.helper, g.case, at)); if (d) n.drafts++; if (look(this, g.case, () => j.A.suggest("somebody-else", g.case, at))) n.changed.push(`${g.case}: a draft for someone who does not have it`); } return out; };
raw.resolve = function (this: LiveSupport, who, id, at) { const r = base.resolve.call(this, who, id, at), c = this.find(id); if (r.ok && c) { const j = joined(this); j.A.optIn(c.account, true); const ask = look(this, id, () => j.A.rateAsk(id, at)); if (ask) { n.ratings++; if (c.fast) n.changed.push(`${id}: a rating was asked after an urgent ticket`); } } return r; };

await import("./johnny_sup.test.js"); await import("./johnny_sup_leaders.test.js"); await import("./johnny_sup_world.test.js");
test("joined with the other services, every ticket stays exactly as it was and each promised time is told once", () => {
  assert.deepEqual(n.changed.slice(0, 5), []); assert.ok(n.tickets > 10_000, String(n.tickets)); assert.ok(n.promises > 100 && n.drafts > 100 && n.ratings > 100, JSON.stringify(n));
});
test("joined on purpose: a help article, a known problem, a caller check and a colleague in one ticket", () => {
  const T0 = Date.UTC(2027, 0, 4, 9) / 60_000, S = new LiveSupport([{ id: "ana", desk: "technical", langs: ["en"], lead: false, online: true, last: 0 }]), j = joined(S);
  const ask = (account: string): string => S.open({ account, topic: "technical", side: "internal", asks: "business", service: "lynkpos", level: "help", lang: "en", country: "GH", text: "The printer does not print", at: T0 }).id!;
  const id = ask("ama"); assert.equal(j.A.firstLine(id, T0)!.answer?.id, "printer"); S.person(id, T0 + 1); S.assign(T0 + 1); assert.deepEqual(S.handover(id)!.tried, ["printer"]); assert.equal(j.A.suggest("ana", id, T0 + 2)!.answer, null);           // what did not help is not offered again
  S.invite("ama", id, "kofi", "colleague", T0 + 2); S.answerInvite("kofi", id, true, T0 + 2); S.say("ana", id, "Which light do you see?", T0 + 3); S.write(id, "Red", T0 + 4, "kofi");
  const q = j.C.askCaller("ana", id, T0 + 5); assert.equal(q.ok, true); assert.equal(j.C.answerCaller("kofi", q.id!, j.C.callers[0]!.number, T0 + 6).ok, false);      // a colleague never proves who the person is
  S.incident("i1", ["lynkpos"], [], true); assert.deepEqual(S.looksLike("i1"), [id]); S.resolve("ana", id, T0 + 9); assert.equal(S.find(id)!.step, "resolved");
});

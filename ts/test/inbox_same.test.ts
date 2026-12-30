/** The device's inbox (ts/src/inboxlive.ts) gives the same answers as the cloud's (core/inbox.py), step by step, over long random stories. */
import { rwKept } from "../src/chatreword.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dkNamed, dkPlain } from "../src/chatdesk.js";
import { CC_METRICS, LiveInbox } from "../src/inboxlive.js";

type Step = [string, any[], any];
const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/inbox.v1.json", import.meta.url), "utf8")) as { plain: [string, string][]; names: [string, string[]][]; people: [string, string][]; calendar: any; stories: Step[][] };
const OPS: Record<string, (b: any, a: any[]) => unknown> = {
  add_agent: (b, [id, name, role, groups, skills, langs, capacity]) => { b.addAgent({ id, name, role, groups, skills, langs, capacity: capacity ?? {} }); return { ok: true }; },
  add_queue: (b, [by, id, name, primary, channels, langs, tags, priorities, fallback, skills, optional, mode]) => b.addQueue(by, { id, name, primary, channels, langs, tags, priorities, fallback, skills, optional, mode }),
  add_custom: (b, a) => b.addCustomStatus(...a), add_saved: (b, [t, x, owner, state, tags, variants]) => b.addSaved(t, x, { owner, state, tags, variants }),
  open: (b, [ch, cu, o, l, s, at, priority, tags, group, calendar]) => b.open(ch, cu, o, l, s, at, { priority, tags, group, calendar }),
  from_customer: (b, [c, t, at, ch, ref, files]) => b.fromCustomer(c, t, at, ch ?? undefined, ref ?? undefined, files ?? []), write: (b, a) => b.write(...a.slice(0, 6), a[6] ?? undefined, undefined, a[7] ? { files: a[7].files, replyTo: a[7].reply_to ?? undefined, way: a[7].way } : undefined), join: (b, a) => b.join(...a), hide_part: (b, a) => b.hidePart(...a), add_list: (b, a) => b.addList(...a), drop_list: (b, a) => b.dropList(...a), set_saved: (b, a) => b.setSaved(...a.slice(0, 4), a[4] ?? undefined), add_state: (b, a) => b.addState(...a), drop_state: (b, a) => b.dropState(...a), use_state: (b, a) => b.useState(...a), set_hours: (b, a) => b.setHours(...a), start: (b, a) => b.start(...a), drop_saved: (b, a) => b.dropSaved(...a), use_saved: (b, a) => b.useSaved(...a.slice(0, 6), a[6] ?? undefined),
  set_status: (b, a) => b.setStatus(...a), set_state: (b, a) => b.setState(...a), to_people: (b, a) => b.toPeople(...a), tick: (b, a) => b.tick(...a), accept: (b, a) => b.accept(...a), decline: (b, a) => b.decline(...a),
  transfer: (b, a) => b.transfer(...a), to_lead: (b, a) => b.toLead(...a), assist: (b, a) => b.assist(...a), assign: (b, a) => b.assign(...a), leave: (b, a) => b.leave(...a), tag: (b, a) => b.tag(...a), give_to: (b, a) => b.giveTo(...a), set_priority: (b, a) => b.setPriority(...a), add_label: (b, a) => b.addLabel(...a), drop_label: (b, a) => b.dropLabel(...a), correct: (b, a) => b.correct(...a), take_back: (b, a) => b.takeBack(...a), remind: (b, a) => b.remind(...a),
  place: (b, a) => b.place(a[0], a[1]), work_hours: (b, a) => b.workHours(...a), work_shifts: (b, a) => b.workShifts(...a), here: (b, a) => b.here(...a), status_many: (b, a) => b.statusMany(...a.slice(0, 4), a[4]), told_read: (b, a) => b.toldRead(...a), set_label_words: (b, a) => b.setLabelWords(...a), not_label: (b, a) => b.notLabel(...a), proposed: (b, a) => b.proposed(...a),
  big: (b, a) => (({ atRisk, ...x }) => ({ ...x, at_risk: atRisk }))(b.big(a[0])),
  picture: (b: LiveInbox, [now]) => ({ convs: b.convs.map((c) => [c.id, c.state, c.assignee, c.offered?.to ?? null, c.waitingSince, c.priority, c.history.length]), waiting: b.waiting(now).map((c) => c.id), nobody: b.nobody(now), work: b.agents.map((a) => [a.id, a.status, a.on ?? null, !!a.ending, !!a.waitOn, a.told ?? null]),
    board: (({ queues, ...x }) => ({ ...x, queues: queues.map(({ atRisk, ...q }) => ({ ...q, at_risk: atRisk })) }))(b.board(now)), report: b.report(now), words: b.messages.map((m) => [m.id, m.text, m.answeredBy, m.edited ?? null, m.removed ?? null, m.conv, m.hidden ?? null, m.replyTo ?? null, m.files?.length ?? 0]).slice(-40),
    own: b.convs.map((c) => [c.id, c.own, c.calendar]), ways: b.convs.slice(-6).map((c) => [c.id, b.ways(c.id)]), sent_by: b.messages.slice(-10).map((m) => [m.id, m.channel]), named: b.named.map((x) => [x.to, x.conv, x.msg, x.by, x.at]), saved: b.saved.map((x) => [x.id, x.title, x.owner]),
    sla: b.convs.flatMap((c) => CC_METRICS.flatMap((m) => b.slaAll(c.id, m, now).map((t) => [c.id, m, t.elapsed, t.state, t.due]))) }),
};
test("bold marks are taken out and colleagues named the same way on both sides", () => {
  for (const [[was, now, how, lang, names], want] of V.rewords) assert.equal(rwKept(was, now, how, lang, names), want, now);
  for (const [x, want] of V.plain) assert.equal(dkPlain(x), want, x);
  for (const [x, want] of V.names) assert.deepEqual(dkNamed(x, V.people.map(([id, name]) => ({ id, name }))), want, x);
});
V.stories.forEach((s, n) => test(`contact centre story ${n + 1}: ${s.length} steps, the same on the device and in the cloud`, () => {
  const b = new LiveInbox(); b.calendars.push(V.calendar);
  s.forEach(([op, a, want], i) => assert.deepEqual(JSON.parse(JSON.stringify(OPS[op]!(b, a))), want, `step ${i} ${op} ${JSON.stringify(a)}`));
}));

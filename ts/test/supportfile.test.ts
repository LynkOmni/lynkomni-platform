/** Real files and a rating on LynkOmni's own support (every option the leaders have). */
import assert from "node:assert/strict";
import { test } from "node:test";
import { sfiJudge, sfiLine } from "../src/supportfile.js";
import { LiveSupport } from "../src/supportlive.js";

const T = (k: string, v: Record<string, string | number> = {}): string => `${k}${Object.values(v).join()}`, E = (s: string): string => s;
const MON = 29_985_660;                                                              // Monday 4 January 2027, 09:00 UTC, in minutes
function desk(): { H: LiveSupport; id: string } {
  const H = new LiveSupport([{ id: "ana", desk: "technical", langs: ["en"], lead: false, online: true, last: 0 }, { id: "lea", desk: "technical", langs: ["en"], lead: true, online: false, last: 0 }]);
  const id = H.open({ account: "ama", topic: "technical", side: "internal", asks: "person", service: "", level: "help", lang: "en", country: "RW", text: "It stopped", at: MON }).id!; H.person(id, MON); H.assign(MON); return { H, id };
}
test("a person's file is seen by the helper only after its check, once", () => {
  const { H, id } = desk(); assert.equal(H.find(id)!.helper, "ana"); assert.ok(H.attach("ama", id, { id: "f1", name: "a.jpg", size: 10 }, MON + 1).ok); assert.ok(H.attach("ama", id, { id: "f1", name: "a.jpg", size: 10 }, MON + 1).ok);
  const m = H.find(id)!.messages.filter((x) => x.file); assert.equal(m.length, 1); assert.equal(sfiLine(T, E, m[0]!, "ana", false).text, "ohv_f_waits"); const own = sfiLine(T, E, m[0]!, "ama", false); assert.equal(own.text, "ohv_f_waits"); assert.ok(own.noteHtml?.includes("a.jpg"));
  H.fileChecked(id, "f1", "safe", MON + 1); assert.equal(sfiLine(T, E, m[0]!, "ana", false).text, "a.jpg"); assert.equal(H.attach("kofi", id, { id: "f9", name: "x", size: 1 }, MON).ok, false);
});
test("a helper's file is an answer only when it can be seen; a held one waits for a lead", () => {
  const { H, id } = desk(); assert.ok(H.attach("ana", id, { id: "f2", name: "steps.pdf", size: 10 }, MON + 2).ok); assert.equal(H.find(id)!.answered, null); H.fileChecked(id, "f2", "held", MON + 2); assert.equal(H.find(id)!.answered, null);
  assert.equal(H.fileChecked(id, "f2", "safe", MON + 3, "ana").ok, false); assert.ok(H.fileChecked(id, "f2", "warned", MON + 3, "lea").ok); assert.equal(H.find(id)!.answered, MON + 3);
});
test("what can never go says why at once", async () => {
  const say = async (name: string, b: string, most?: number): Promise<string> => { const r = await sfiJudge(T, String, new File([b], name), "staff", "free", most); return "notice" in r ? r.notice.text : r.state; };
  assert.equal(await say("a.pdf", "%PDF-1.7 sample"), "safe"); assert.equal(await say("run.exe", "MZ\u0090\u0000xx"), "ohv_f_program"); assert.equal(await say("a.pdf", ""), "ohv_f_empty"); assert.equal(await say("a.pdf", "%PDF-1.7 sample", 0.000001), "ohv_f_big0.000001");
});
test("the person may say solved themself and rate; totals show only from five", () => {
  const { H, id } = desk(); assert.equal(H.thanks("ama", id, MON + 1).ok, false, "not before an answer"); H.say("ana", id, "Restart it", MON + 1); assert.equal(H.thanks("kofi", id, MON + 2).ok, false); assert.equal(H.rate("ama", id, 5, MON + 2).ok, false); assert.ok(H.thanks("ama", id, MON + 2).ok);
  assert.equal(H.rate("kofi", id, 1, MON + 3).ok, false); assert.equal(H.rate("ama", id, 6, MON + 3).ok, false); assert.ok(H.rate("ama", id, 4, MON + 3).ok); assert.ok(H.rate("ama", id, 5, MON + 4).ok); assert.equal(H.find(id)!.stars, 5); assert.equal(H.rated(), null);
});

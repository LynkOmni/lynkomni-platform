/** A support conversation as both sides see it (build section 6; CHAT IDENTITY, blueprint 119): the person's page and the team's desk
 *  read the same request through this one function, so names and lines never differ. A helper's messages carry their display name with
 *  LynkSupport (a lead says Supervisor), and each helper's arrival is a line, so nobody joins silently. Notes are never in it. */
import type { ChatMsg } from "./chatview.js";
import type { LiveSupport, SuCase } from "./supportlive.js";

export interface StTalk { msgs: ChatMsg[]; /** Who is on now, or "" when nobody has it. */ live: string; lead: (who: string) => boolean }
export function supportTalk(H: LiveSupport, c: SuCase, o: { /** Display name, never the legal name. */ name: (id: string) => string; now: number; /** The reader: their own messages stand on their side. */ me: string;
  /** How many of the last messages still wait on the device. */ queued?: number }): StTalk {
  const msgs: ChatMsg[] = [], said = c.messages.filter((m) => m.from !== "note"), waits = o.queued ?? 0; let on = "";
  const lead = (who: string): boolean => !!H.helpers.find((h) => h.id === who)?.lead;
  const join = (who: string, at: number, key: string): void => { on = who; msgs.push({ id: `${c.id}-j-${key}`, author: "system", out: false, text: "", at, state: "accepted", line: { kind: lead(who) ? "supervisor_joined" : "joined", values: { name: o.name(who) } } }); };
  said.forEach((m, i) => {
    if (m.from === "helper" && m.who !== on) join(m.who, m.at, String(i));
    msgs.push({ id: `${c.id}-${i}`, author: m.from === "assist" ? "assistant" : m.from === "person" ? "customer" : "support", out: m.who === o.me, text: m.text, at: m.at,
      state: i < said.length - waits ? "accepted" : "queued", times: { written: m.at }, ...(m.from === "helper" ? { from: { name: o.name(m.who), supervisor: lead(m.who) } } : {}) });
  });
  const live = (c.step === "assigned" || c.step === "waiting_for_person") && c.helper ? c.helper : "";
  if (live && live !== on) join(live, o.now, "now");
  return { msgs, live, lead };
}

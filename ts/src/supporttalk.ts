/** A support conversation as both sides see it (build section 6; CHAT IDENTITY, blueprint 119): the person's page and the team's desk
 *  read the same request through this one function, so names and lines never differ. A helper's messages carry their display name with
 *  LynkSupport (a lead says Supervisor), and each helper's arrival is a line, so nobody joins silently. Notes are never in it. */
import type { ChatMsg } from "./chatview.js";
import type { LiveSupport, SuCase, SuDeskId, SuMessage } from "./supportlive.js";

const ST_DESK: Readonly<Record<string, string>> = { general: "sud_d_general", account: "sud_d_account", billing: "sud_d_billing", payments: "sud_d_payments", technical: "sud_d_technical", storefront: "sud_d_storefront", ads_report: "sud_d_ads_report", advertisers: "sud_d_advertisers", organisations: "sud_d_organisations", health: "sud_d_health", developers: "sud_d_developers", complaints: "sud_d_complaints", safety: "sud_d_safety", security: "sud_d_security" };
const ST_PRODUCT: Readonly<Record<string, string>> = { motion: "LynkMotion", trace: "LynkTrace", guard: "LynkGuard", sentry: "LynkSentry" };
/** A team's name: its own word, or its product's name. */
export const supTeam = (t: (k: string) => string, d: SuDeskId): string => ST_PRODUCT[d] ?? t(ST_DESK[d]!);
export interface StTalk { msgs: ChatMsg[]; /** Who is on now, or "" when nobody has it. */ live: string; lead: (who: string) => boolean }
export function supportTalk(H: LiveSupport, c: SuCase, o: { /** Display name, never the legal name. */ name: (id: string) => string; now: number; /** The reader: their own messages stand on their side. */ me: string;
  /** A team's name in the reader's language, for "passed you to ... in ...". */ team?: (desk: SuDeskId) => string;
  /** How many of the last messages still wait on the device. */ queued?: number;
  /** At the desk: what stands in place of a covered message, and what is drawn under one. */ covered?: (n: number) => { text: string; noteHtml: string } | null;
  /** Escapes text for a name shown under a message of someone the person added. */ esc?: (s: string) => string;
  /** What stands for a file (ts/src/supportfile.ts sfiLine). */ file?: (m: SuMessage) => { text: string; noteHtml: string } }): StTalk {
  const msgs: ChatMsg[] = [], said = c.messages.filter((m) => m.from !== "note"), waits = o.queued ?? 0, lead = (who: string): boolean => !!H.helpers.find((h) => h.id === who)?.lead;
  const line = (key: string, at: number, kind: string, values: Record<string, string>): void => { msgs.push({ id: `${c.id}-${key}`, author: "system", out: false, text: "", at, state: "accepted", line: { kind, values } }); };
  /** Who is in the conversation: one helper at a time, and the leads who joined, who stay. */
  let helper = ""; const leads = new Set<string>();
  const here = (who: string): boolean => who === helper || leads.has(who);
  const join = (who: string, at: number, key: string, stays = false): void => { if (stays) leads.add(who); else helper = who; line(`j-${key}`, at, lead(who) ? "supervisor_joined" : "joined", { name: o.name(who) }); };
  let k = 0;
  const upTo = (at: number): void => {
    for (; k < c.lines.length && c.lines[k]!.at <= at; k++) {
      const l = c.lines[k]!;
      if (l.kind === "supervisor_joined") { join(l.who, l.at, `s${k}`, true); continue; }
      if (l.kind === "supervisor_left") { leads.delete(l.who); line(`l-${k}`, l.at, l.kind, { name: o.name(l.who), next: o.name(l.to) }); continue; }
      if (l.kind === "solved" || l.kind === "reopened") { line(`l-${k}`, l.at, l.kind, {}); continue; }
      if (!here(l.who)) join(l.who, l.at, `b${k}`);
      line(`l-${k}`, l.at, l.kind, l.kind === "passed" ? { from: o.name(l.who), to: o.name(l.to), team: o.team?.(l.desk) ?? "" } : { name: o.name(l.who), next: o.name(l.to) }); helper = l.to; leads.clear();
    }
  };
  said.forEach((m, i) => {
    upTo(m.from === "helper" ? m.at : m.at - 1);
    if (m.from === "helper" && !here(m.who)) join(m.who, m.at, String(i));
    const hid = m.file && o.file ? o.file(m) : m.covered ? o.covered?.(c.messages.indexOf(m)) : null, other = m.from === "person" && m.who !== c.account && m.who !== o.me && o.esc ? `<span class="ch-note" dir="auto">${o.esc(o.name(m.who))}</span>` : "";
    msgs.push({ id: `${c.id}-${i}`, author: m.from === "assist" ? "assistant" : m.from === "person" ? "customer" : "support", out: m.who === o.me, text: hid ? hid.text : m.text, at: m.at, ...(hid || other ? { noteHtml: hid ? hid.noteHtml + other : other } : {}),
      state: i < said.length - waits ? "accepted" : "queued", times: { written: m.at }, ...(m.from === "helper" ? { from: { name: o.name(m.who), supervisor: lead(m.who) } } : {}) });
  });
  upTo(Number.MAX_SAFE_INTEGER);
  const live = (c.step === "assigned" || c.step === "waiting_for_person") && c.helper && (c.on !== null || c.answered !== null) ? c.helper : "";      // still reading: not in the chat yet
  if (live && !here(live)) join(live, o.now, "now");
  return { msgs, live, lead };
}
/** An answer's words on screen: **bold** and lines that begin with a dash as a list; everything else exactly as typed. No link is ever made here. */
export function smSays(esc: (s: string) => string, text: string): string {
  if (!/\*\*[^*\n]+\*\*|^- \S/m.test(text)) return esc(text); const bold = (x: string): string => esc(x).replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>"); let out = "", list: string[] = [];
  const end = (): void => { if (list.length) out += `<ul class="sm-says" data-order="fixed" data-why="steps">${list.map((x) => `<li>${bold(x)}</li>`).join("")}</ul>`; list = []; };
  for (const line of text.split("\n")) if (/^- \S/.test(line)) list.push(line.slice(2)); else { const after = list.length > 0; end(); out += `${out && !after ? "\n" : ""}${bold(line)}`; } end(); return out;
}

/** LynkChat's page "Right person, first time" (part 3; catalog/chat-world.v1.json 34 and 35): for each open chat, what the customer sees while
 *  a person is looked for, who it goes to and why, and passing it on once with a note. It adds to ts/src/cwcall.ts and uses only
 *  ts/src/chatfirst.ts. The ring and its words are the shared chat part's (web/shell/chat.css, words ch_find_). */
import { CHAT } from "./chat.generated.js";
import { identityFinding } from "./chat.js";
import { fiChoose, fiGive, fiPass, fiState } from "./chatfirst.js";
import { CwCall } from "./cwcall.js";
import { cwEsc } from "./cwview.js";

const CW_FIRST_ACTS = ["figive", "fipass"], CW_FOUND: Readonly<Record<string, string>> = { same_helper: "cw_fi_same", country: "cw_fi_can", region: "cw_fi_can", any_country: "cw_fi_can", translation: "cw_fi_tr" };
const cwClock = (at: number): string => `${String(Math.floor(at / 60) % 24).padStart(2, "0")}:${String(at % 60).padStart(2, "0")}`;

export class CwFirst extends CwCall {
  private person = (id: string): string => this.c.person?.(id) ?? id;
  protected override more(page: string): string { return page === "cht_first" ? this.firstPage() : super.more(page); }
  /** The business's own header as its customer sees it: its picture, its name, the ring and the words. */
  private asSeen(conv: string): string {
    const s = fiState(this.c.inbox(), conv, this.c.now(), { person: this.person, group: (g) => this.t(`cc_group_${g}`) }); if (!s) return "";
    const f = identityFinding(CHAT, s.state, { ...s.values, ...(s.opens === undefined ? {} : { when: cwClock(s.opens) }) }); if (!f) return "";
    return `<div class="ch-head" data-who="business" data-state="${cwEsc(f.state)}" data-names="off"><span class="ch-ring ring-${f.ring}"><span class="ch-pic ch-logo cw-shop" aria-hidden="true">${this.c.icon("ui-home")}</span>${f.dot === "none" ? "" : `<span class="ch-dot dot-${f.dot}" aria-hidden="true"></span>`}</span><span class="ch-head-main"><span class="ch-head-name"><span>${cwEsc(this.c.business())}</span></span><span class="ch-head-sub" role="status">${cwEsc(this.t(f.words, f.vars))}</span></span></div>`;
  }
  private firstPage(): string {
    const X = this.c.inbox(), names = this.chats().filter(([id]) => X.conv(id)?.state !== "solved"), head = this.top("cht_first"); if (!names.length) return `${head}${this.section("cc_conversations", this.none())}`;
    const id = names.some(([x]) => x === this.f["ficonv"]) ? this.f["ficonv"]! : names[0]![0], c = X.conv(id)!, now = this.c.now();
    const pick = c.assignee ? null : fiChoose(X, id, now), why = c.assignee ? this.person(c.assignee) : pick!.helper ? this.t(CW_FOUND[pick!.step]!, { name: this.person(pick!.helper) }) : this.t("cw_fi_lead");
    const next = c.assignee ? `<div class="acl-form">${this.field("finote", "cc_f_transfer_note", this.t("cc_hint_transfer_note"))}</div><div class="acl-acts">${this.btn(`fipass:${id}`, "cw_fi_pass", "primary")}</div>` : `<div class="acl-acts">${this.btn(`figive:${id}`, "cc_transfer", "primary")}</div>`;
    return `${head}<div class="acl-form">${this.select("ficonv", "cc_console", names)}</div>${this.section("cw_fi_seen", this.asSeen(id))}${this.section("cw_fi_who", `<p><strong>${cwEsc(why)}</strong></p>${next}`)}`;
  }
  override act(a: string): boolean {
    const [, , k = "", v = ""] = a.split(":"); if (!a.startsWith("of:cw:") || !CW_FIRST_ACTS.includes(k)) return super.act(a); this.note = null;
    const X = this.c.inbox(), now = this.c.now(), tell = (ok: boolean, word: string, o?: Record<string, string>): boolean => { this.note = { ok, text: this.t(word, o) }; return true; };
    if (k === "figive") { const r = fiGive(X, v, now); return r.ok ? tell(true, r.step === "lead" ? "cw_fi_to_lead" : CW_FOUND[r.step]!, { name: this.person(r.helper!) }) : tell(false, r.why === "lead" ? "cw_fi_lead" : "sd_why_state"); }
    const by = X.conv(v)?.assignee ?? "", r = fiPass(X, v, by, this.f["finote"] ?? "", now);
    if (!r.ok) return r.why === "last" ? tell(false, "cw_fi_to_lead", { name: this.person(by) }) : tell(false, r.why === "note" ? "cc_why_note" : r.why === "lead" ? "cw_fi_lead" : "sd_why_state");
    this.f["finote"] = ""; return r.last ? tell(true, "cw_fi_to_lead", { name: this.person(r.helper!) }) : tell(true, "cw_fi_passed");
  }
}

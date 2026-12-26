/** LynkChat's page "Calls" (part 3; catalog/chat-world.v1.json 21, 22 and 37): a practice call from a chat that goes on after the line drops, a
 *  recording only with everyone's yes, a voice message and a call back. It adds to ts/src/cwkeep.ts and uses only ts/src/chatteam.ts CallDesk.
 *  No call leaves the page: real calls go through the licensed call partner (ledger svc_call_partner), and until one is signed the page says so. */
import { CallDesk } from "./chatteam.js";
import type { ChatCall } from "./chatteam.js";
import { CHAT_WORLD } from "./chatworld.generated.js";
import { CwKeep } from "./cwkeep.js";
import { cwEsc } from "./cwview.js";

const CW_US = "me", CW_CALLER = "customer", CW_CALL_ACTS = ["callnow", "calldrop", "callon", "callend", "callyes", "callrec", "callvm", "callback"], CW_BACK_IN = [30, 60, 180] as const;

export class CwCall extends CwKeep {
  calls = new CallDesk("max");
  private live(): ChatCall | undefined { return [...this.calls.calls.values()].find((c) => c.ended === null); }
  protected override more(page: string): string { return page === "cht_calls" ? this.callsPage() : super.more(page); }
  private callsPage(): string {
    const names = this.chats(), now = this.c.now(), head = `${this.top("cht_calls")}<p class="of-sample">${this.c.icon("ui-info")}<span>${cwEsc(this.t("cw_cl_soon"))}</span></p>`; if (!names.length) return `${head}${this.section("cc_conversations", this.none())}`;
    const c = this.live(), name = (id: string): string => names.find(([x]) => x === id)?.[1] ?? this.t("of_customer"), conv = names.some(([id]) => id === this.f["callconv"]) ? this.f["callconv"]! : names[0]![0];
    const back = CW_BACK_IN.map((n) => [String(n), this.t("sk_minutes", { n })] as [string, string]);
    const start = `<div class="acl-form">${this.select("callconv", "cc_console", names)}${this.select("callback", "cw_cl_back", back)}</div><div class="acl-acts">${this.btn(`callnow:${conv}`, "cw_cl_start", "primary")}${this.btn(`callvm:${conv}`, "cw_cl_vm")}${this.btn(`callback:${conv}`, "cw_cl_back")}</div>`;
    const kept = [...this.calls.voicemails.map((v) => ({ at: v.at, row: [cwEsc(name(v.conv)), `<strong>${cwEsc(this.t("cw_k_voice"))}</strong> <span dir="ltr">0:${String(v.seconds).padStart(2, "0")}</span><br><span class="note">${cwEsc(v.written ?? this.t("cw_cl_vm_wait"))}</span>`] })), ...this.calls.backs.filter((b) => !b.done).map((b) => ({ at: b.at, row: [cwEsc(name(b.conv)), cwEsc(this.t("cw_cl_backs", { n: Math.max(0, b.at - now) }))] })),
      ...[...this.calls.calls.values()].filter((x) => x.ended !== null).map((x) => ({ at: x.ended!, row: [cwEsc(name(x.conv)), `${cwEsc(this.t("ag_ch_voice"))}: ${cwEsc(this.t("sd_minutes", { n: this.calls.minutes(x.id, now) }))}`] }))];
    return `${head}${c ? this.onCall(c, name(c.conv), now) : this.section("cw_cl_start", start)}${this.section("of_page_cht_calls", kept.length ? this.table(["cc_console", "of_col_what"], kept.map((k) => k.row)) : this.none())}`;
  }
  private onCall(c: ChatCall, who: string, now: number): string {
    const dropped = c.brokeAt !== null, rec = c.recording.at(-1)?.to === null, left = dropped ? Math.max(0, CHAT_WORLD.team.call_break_minutes - (now - c.brokeAt!)) : 0, people: [string, string][] = [[CW_US, this.c.business()], [CW_CALLER, who]];
    const state = dropped ? this.t("cw_cl_dropped", { n: left }) : this.t("cw_cl_now", { n: this.calls.minutes(c.id, now) }), word = (k: string, name: string): string => `<button class="secondary" data-act="of:cw:callyes:${k}">${cwEsc(this.t("cw_cl_yes", { name }))}</button>`;
    const said = people.filter(([k]) => c.yes.has(k)).map(([, n]) => `<p>${this.c.icon("ui-check")} <span>${cwEsc(this.t("cw_cl_yes", { name: n }))}</span></p>`).join("");
    const acts = dropped ? this.btn("callon", "cw_cl_on", "primary") : `${rec ? this.btn("callrec:stop", "ag_stop", "primary") : people.filter(([k]) => !c.yes.has(k)).map(([k, n]) => word(k, n)).join("") + this.btn("callrec", "cw_cl_record", "primary")}${this.btn("calldrop", "cw_cl_drop")}`;
    return `<section class="of-form"><h2>${cwEsc(who)}</h2><p role="status"><strong>${cwEsc(state)}</strong></p>${rec ? `<p><strong>${cwEsc(this.t("cw_cl_rec"))}</strong></p>` : ""}${said}<div class="acl-acts">${acts}${this.btn("callend", "cw_cl_end")}</div></section>`;
  }
  override act(a: string): boolean {
    const [, , k = "", v = ""] = a.split(":"); if (!a.startsWith("of:cw:") || !CW_CALL_ACTS.includes(k)) return super.act(a); this.note = null;
    const D = this.calls, now = this.c.now(), c = this.live(), tell = (word: string): boolean => { this.note = { ok: false, text: this.t(word) }; return true; };
    if (k === "callnow") { if (c) return true; this.said(D.call(v, "call", [{ id: CW_US, device: "computer", lang: this.c.lang() }, { id: CW_CALLER, device: "phone", lang: this.c.inbox().conv(v)?.lang ?? "en" }], now), "fw_ok_saved"); this.note = null; return true; }
    if (k === "callvm") { this.said(D.voicemail(v, 24, now), "fw_ok_saved"); return true; }
    if (k === "callback") { const n = Number(this.f["callback"] ?? CW_BACK_IN[0]); this.said(D.callBack(v, now + (CW_BACK_IN.includes(n as 30) ? n : CW_BACK_IN[0]), now), "fw_ok_saved"); return true; }
    if (!c) return tell("sd_why_state");
    if (k === "calldrop") D.broke(c.id, CW_CALLER, now);
    else if (k === "callon") { if (!D.back(c.id, CW_CALLER, now).ok) return tell("cw_why_ended"); }
    else if (k === "callyes") D.sayYes(c.id, v === CW_US ? CW_US : CW_CALLER, true, now);
    else if (k === "callrec") { if (v === "stop") D.sayYes(c.id, CW_US, false, now); else if (!D.record(c.id, now).ok) return tell("cw_cl_need"); }
    else D.end(c.id, now);
    return true;
  }
}

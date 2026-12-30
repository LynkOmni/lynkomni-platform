/** The chat a visitor opens from a website, a printed code or a shop's page (shop.lynkomni.com/{shop}/chat), with no account
 *  (catalog/chat-world.v1.json reach.site; ts/src/chatreach.ts keeps the guests). It says whether the shop is open and when an answer
 *  comes. The name and the company may be left out; an email address or a phone number is asked only when nobody can answer now, with
 *  its reason, and the shop's team never sees it. Words: web/chat ch_g_. The host hands in the port and binds the acts. */
import { messageHtml, prepareSend } from "./chatview.js";
import type { ChatLook, ChatMsg } from "./chatview.js";
import type { ChatRegister } from "./chat.js";
import { emailCheck, emailFieldHtml } from "./emailfield.js";
import { EMAIL_DOMAINS } from "./phone.generated.js";
import { noticeHtml } from "./errorbox.js";
import type { GcSite } from "./chatreach.js";

export interface GcPort {
  look: () => ChatLook; reg: ChatRegister; shop: () => string; site: () => GcSite;
  /** Open now, when it opens next, and when an answer comes, in words; empty when it is not known. */ hours: () => { open: boolean; opens: string; answer: string };
  now: () => number; online: () => boolean;
  details: (d: { name: string; company: string; yes: boolean }) => { ok: boolean; why?: string };
  write: (text: string, ref: string) => { ok: boolean; why?: string }; msgs: () => ChatMsg[];
  /** Something still waits and nobody can answer now. */ waits: () => boolean;
  reach: (kind: "email" | "phone", value: string) => boolean;
  /** The phone field of the page (ts/src/fields.ts), where the page has it; the page calls typed("phone") with the whole number, or "" while it is not complete. */ phone?: (id: string, label: string) => string;
  /** The logo as the page shows it, when the shop has one. */ logo?: () => string;
}
const gcE = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** The sign on the button when there is no logo. */
export const GC_SIGN = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';

export class GuestChat {
  open = false; f: Record<string, string> = {}; yes = false; bad = ""; begun = false; via: "email" | "phone" = "email"; left = ""; later = false; private n = 0;
  constructor(private p: GcPort, private act: string) {}
  private t = (k: string, v?: Record<string, string | number>): string => this.p.look().t(k, v);
  private btn(a: string, word: string, cls = "secondary"): string { return `<button type="button" class="${cls}" data-act="${this.act}:${a}">${gcE(this.t(word))}</button>`; }
  private box(id: string, label: string, hint: string, why: string, auto: string): string { return `<label class="gc-field" for="gc_${id}"><span>${gcE(this.t(label))}</span><input id="gc_${id}" data-in="${this.act}:${id}" autocomplete="${auto}" value="${gcE(this.f[id] ?? "")}" placeholder="${gcE(hint)}" aria-describedby="gc_${id}_why"></label><p class="gc-note" id="gc_${id}_why">${gcE(this.t(why))}</p>`; }
  /** What is asked before the first word: nothing at all unless the shop chose it. */
  private asks(): boolean { const s = this.p.site(); return !this.begun && (s.askName || s.askCompany || s.askPrivacy); }
  html(): string {
    const { p, t } = this, s = p.site(), h = p.hours(), shop = p.shop(), logo = s.picture === "logo" ? p.logo?.() ?? "" : "";
    const state = h.open ? `${t("ch_g_open")}${h.answer ? ` ${t("ch_g_answer", { time: h.answer })}` : ""}` : h.opens ? t("ch_g_closed", { time: h.opens }) : t("ch_g_shut");
    const top = `<div class="gc-top"><span class="gc-pic">${logo || GC_SIGN}</span><div><strong dir="auto">${gcE(shop)}</strong><p class="gc-note" role="status">${gcE(state)}</p></div>${this.btn("close", "ch_g_close", "link")}</div>${h.open ? "" : `<p class="gc-say" dir="auto">${gcE(s.closed || t("ch_g_closed_say"))}</p>`}`;
    const bad = this.bad ? noticeHtml(t, { level: "error", text: t(this.bad), how: t("ch_g_fix") }) : "";
    if (this.asks()) return `<section class="gc" data-names="off">${top}${bad}${s.askName ? this.box("name", "ch_g_name", "Aline", "ch_g_name_why", "name") : ""}${s.askCompany ? this.box("company", "ch_g_company", "Contoso", "ch_g_company_why", "organization") : ""}${s.askPrivacy ? `<label class="gc-tick" for="gc_yes"><input type="checkbox" id="gc_yes" data-act="${this.act}:yes"${this.yes ? " checked" : ""}><span>${gcE(t("ch_g_privacy_yes", { shop }))}</span></label>` : ""}<div class="gc-acts">${this.btn("begin", "ch_g_start", "primary")}</div></section>`;
    const L = p.look(), msgs = p.msgs(), view = { id: "guest", kind: "customer_business", title: shop, side: "external" as const, msgs, online: p.online(), draft: "", draftHint: "", act: `${this.act}:m`, local: true };
    const list = msgs.length ? `<div class="ch-msgs" role="log" aria-label="${gcE(shop)}">${msgs.map((m) => messageHtml(p.reg, L, m, view)).join("")}</div>` : "";
    return `<section class="gc" data-names="off">${top}${bad}${list}${this.reachPart()}<label class="gc-field" for="gc_text"><span>${gcE(t("ch_g_message"))}</span><textarea id="gc_text" class="gc-text" rows="3" maxlength="2000" data-in="${this.act}:text" data-draft placeholder="${gcE(t("ch_g_message_eg"))}">${gcE(this.f["text"] ?? "")}</textarea></label><div class="gc-acts">${this.btn("send", "ch_send", "primary")}</div><p class="gc-note">${gcE(t("ch_g_never", { shop }))}</p></section>`;
  }
  /** Where the answer can reach them: only while something waits and nobody can answer now. */
  private reachPart(): string {
    const { t } = this; if (this.left) return `<p class="gc-note" role="status">${gcE(t("ch_g_left", { to: this.left }))}</p>`; if (this.later || !this.p.waits()) return "";
    const ways = this.p.phone ? `<div class="gc-acts" role="group" aria-label="${gcE(t("ch_g_contact"))}">${(["email", "phone"] as const).map((v) => `<button type="button" class="secondary" aria-pressed="${this.via === v}" data-act="${this.act}:via:${v}">${gcE(t(`ch_g_by_${v}`))}</button>`).join("")}</div>` : "";
    const field = this.via === "phone" && this.p.phone ? this.p.phone("gcPhone", t("ch_g_phone")) : emailFieldHtml({ t }, { id: "gc_email", label: t("ch_g_email"), text: this.f["email"] ?? "", dataIn: `${this.act}:email` });
    return `<div class="gc-reach"><p><strong>${gcE(t("ch_g_contact"))}</strong><br>${gcE(t("ch_g_contact_why"))}</p>${ways}${field}<div class="gc-acts">${this.btn("reach", "ch_g_leave", "primary")}${this.btn("later", "ch_g_later", "link")}</div></div>`;
  }
  typed(key: string, value: string): boolean { if (!["name", "company", "email", "phone", "text"].includes(key)) return false; this.f[key] = value; return true; }
  /** An act without this chat's own beginning. */
  doAct(a: string): void {
    const p = this.p; this.bad = "";
    if (a === "open") this.open = true; else if (a === "close") this.open = false; else if (a === "yes") this.yes = !this.yes; else if (a === "later") this.later = true; else if (a === "via:email" || a === "via:phone") this.via = a.slice(4) as "email" | "phone";
    else if (a === "begin") { const r = p.details({ name: (this.f["name"] ?? "").trim(), company: (this.f["company"] ?? "").trim(), yes: this.yes }); if (r.ok) this.begun = true; else this.bad = r.why === "privacy" ? "ch_g_why_privacy" : "ch_g_why_name"; }
    else if (a === "send") {
      const text = (this.f["text"] ?? "").trim(); if (!text) { this.bad = "ch_g_why_empty"; return; }
      const r = p.write(prepareSend(p.reg, this.t, text).text, String(++this.n)); if (r.ok) { this.f["text"] = ""; this.later = false; } else this.bad = r.why === "privacy" ? "ch_g_why_privacy" : "ch_g_why_slow";
    } else if (a === "reach") {
      const v = (this.f[this.via] ?? "").trim(); if (this.via === "email" ? emailCheck(EMAIL_DOMAINS, v).state !== "ok" : !v) { this.bad = this.via === "email" ? "ch_g_why_email" : "ch_g_why_phone"; return; }
      if (p.reach(this.via, v)) { this.left = v; this.f["email"] = this.f["phone"] = ""; }
    }
  }
}

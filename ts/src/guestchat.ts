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
import { uploadHtml } from "./placeholder.js";
import type { GcSite } from "./chatreach.js";
import { CVI, cvGreets, cvHost, cvNotice, cvOurs } from "./chatvisit.js";
import type { CvFound } from "./chatvisit.js";
import { chatBytes, chatFileHtml, readChatFile } from "./chatfiles.js";
import type { ChatFile, ChatFileIn, PictureAgain } from "./chatfiles.js";

export interface GcPort {
  look: () => ChatLook; reg: ChatRegister; shop: () => string; site: () => GcSite;
  /** Open now, when it opens next, and when an answer comes, in words; empty when it is not known. */ hours: () => { open: boolean; opens: string; answer: string };
  now: () => number; online: () => boolean;
  details: (d: { name: string; company: string; yes: boolean }) => { ok: boolean; why?: string };
  /** greeted: the first message answers the one the business showed. */ write: (text: string, ref: string, files: ChatFile[], greeted: boolean) => { ok: boolean; why?: string }; msgs: () => ChatMsg[];
  /** The page the button stands on and how many seconds it has been open; without it nothing is shown first. */ page?: () => { at: string; seconds: number };
  /** Today at the business, 2026-12-31. */ today: () => string; /** The page's language, for sizes. */ lang: () => string;
  /** The website the visitor came from, as the browser says it; "" when it does not. */ from?: () => string;
  /** The opening hours in words, one for each kind of day. */ days?: () => string[];
  /** Where they stand in line while nobody has the chat yet. */ line?: () => { place: number; minutes: number | null } | null;
  /** The approved answers that fit. */ find?: (text: string) => CvFound[];
  /** Their chats with this business, each about one matter. */ matters?: () => { id: string; subject: string; on: boolean }[];
  newMatter?: (subject: string) => { ok: boolean; why?: string }; goMatter?: (id: string) => void;
  /** Words from the link that wait in the box. */ first?: () => string;
  /** Something still waits and nobody can answer now. */ waits: () => boolean;
  reach: (kind: "email" | "phone", value: string) => boolean;
  /** The phone field of the page (ts/src/fields.ts), where the page has it; the page calls typed("phone") with the whole number, or "" while it is not complete. */ phone?: (id: string, label: string) => string;
  /** The logo as the page shows it, when the shop has one. */ logo?: () => string;
}
const gcE = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** The sign on the button when there is no logo. */
export const GC_SIGN = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';

export class GuestChat {
  files: ChatFile[] = []; making = false; greeted = false; private shut = false; private seen = ""; private no = 0;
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
    const pre = !msgs.length && this.f["text"] === undefined ? p.first?.() ?? "" : ""; if (pre) this.f["text"] = pre;
    const list = msgs.length ? `<div class="ch-msgs" role="log" aria-label="${gcE(shop)}">${msgs.map((m) => messageHtml(p.reg, L, m, view)).join("")}</div>` : "";
    return `<section class="gc" data-names="off">${top}${this.newsPart()}${bad}${this.aboutPart()}${this.findPart()}${this.matterPart()}${this.greetPart(msgs.length)}${list}${this.linePart()}${this.reachPart()}<label class="gc-field" for="gc_text"><span>${gcE(t("ch_g_message"))}</span><textarea id="gc_text" class="gc-text" rows="3" maxlength="2000" data-in="${this.act}:text" data-draft placeholder="${gcE(t("ch_g_message_eg"))}">${gcE(this.f["text"] ?? "")}</textarea></label>${this.filePart()}<div class="gc-acts">${this.btn("send", "ch_send", "primary")}</div><p class="gc-note">${gcE(t("ch_g_never", { shop }))}</p></section>`;
  }
  /** The one message the business shows first, beside the button: the same for everybody, closed with one press, never twice on an open page. */
  greet(): string {
    const { p, t } = this, x = p.page?.(), say = x && !this.open && !this.shut && !p.msgs().length ? cvGreets(p.site().greet, x.at, x.seconds, p.hours().open) : "";
    return say ? `<div class="gc-hi" role="status" data-names="off"><p dir="auto">${gcE(say)}</p><p class="gc-note">${gcE(t("ch_g_hi_all"))}</p><div class="gc-acts">${this.btn("hi", "ch_g_hi_answer", "primary")}${this.btn("nohi", "ch_g_hi_close", "link")}</div></div>` : "";
  }
  /** The same words above the empty chat, once somebody answers them. */
  private greetPart(msgs: number): string { const g = this.p.site().greet; return this.greeted && g && !msgs ? `<p class="gc-say" dir="auto">${gcE(g.text)}</p>` : ""; }
  /** What everybody reads today, and a word when they came from a website the business did not name. */
  private newsPart(): string {
    const { p, t } = this, s = p.site(), say = cvNotice(s.notice, p.today()), from = p.from?.() ?? "";
    return `${say ? `<p class="gc-say gc-news" dir="auto" role="note"><strong>${gcE(t("ch_g_notice"))}</strong><br>${gcE(say)}</p>` : ""}${cvOurs(s.hosts, from) ? "" : noticeHtml(t, { level: "warning", text: t("ch_g_elsewhere", { site: cvHost(from), shop: p.shop() }), how: t("ch_g_elsewhere_how") })}`;
  }
  /** What the business does, when it is open and where it is: its own words, once. */
  private aboutPart(): string {
    const { p, t } = this, s = p.site(), days = p.days?.() ?? [], row = (k: string, v: string): string => (v ? `<div><dt>${gcE(t(k))}</dt><dd dir="auto">${v}</dd></div>` : "");
    const all = row("ch_g_a_what", gcE(s.about)) + row("ch_g_a_open", days.map(gcE).join("<br>")) + row("ch_g_a_where", gcE(s.address));
    return all ? `<details class="gc-more"${this.f["about"] === "open" ? " open" : ""}><summary data-act="${this.act}:about">${gcE(t("ch_g_about", { shop: p.shop() }))}</summary><dl>${all}</dl></details>` : "";
  }
  /** The box is no search box of the shared kind on purpose: that one remembers recent searches, and this search is kept nowhere. What fits, drawn alone while somebody types, so the box keeps its cursor. */
  private hits(): string {
    const { p, t } = this, q = this.f["find"] ?? "", hits = q.trim() ? p.find?.(q) ?? [] : [];
    return !q.trim() ? "" : hits.length ? `<ul class="gc-hits" role="list" data-order="fixed" data-why="time_size">${hits.map((h) => `<li><details class="gc-more"${this.seen === h.id ? " open" : ""}><summary data-act="${this.act}:seen:${gcE(h.id)}">${gcE(h.title)}</summary><p dir="auto">${gcE(h.answer)}</p></details></li>`).join("")}</ul>` : `<p class="gc-note" role="status">${gcE(t("ch_g_find_none"))}</p>`;
  }
  private findPart(): string {
    const { p, t } = this; if (!p.site().find || !p.find) return "";
    return `<div class="gc-find" role="search"><label class="gc-field" for="gc_find"><span>${gcE(t("ch_g_find"))}</span><input id="gc_find" type="text" enterkeyhint="search" data-in="${this.act}:find" autocomplete="off" value="${gcE(this.f["find"] ?? "")}" placeholder="${gcE(t("ch_g_message_eg"))}"></label><div id="gc_hits" aria-live="polite">${this.hits()}</div></div>`;
  }
  /** Each matter is a chat of its own; the one they are in is marked. */
  private matterPart(): string {
    const { p, t } = this, l = p.matters?.() ?? []; if (!l.length || !p.newMatter) return "";
    const mine = l.length > 1 || !l.some((m) => m.on) ? `<div class="gc-acts" role="group" aria-label="${gcE(t("ch_g_mine"))}">${l.map((m, i) => `<button type="button" class="secondary" aria-pressed="${m.on}" data-act="${this.act}:go:${gcE(m.id)}"><span dir="auto">${gcE(m.subject || t("ch_g_matter", { n: i + 1 }))}</span></button>`).join("")}</div>` : "";
    const make = this.making ? `<div class="gc-reach"><label class="gc-field" for="gc_subject"><span>${gcE(t("ch_g_new_label"))}</span><input id="gc_subject" data-in="${this.act}:subject" autocomplete="off" maxlength="${CVI.matter_chars}" value="${gcE(this.f["subject"] ?? "")}" placeholder="${gcE(t("ch_g_new_eg"))}"></label><div class="gc-acts">${this.btn("make", "ch_g_start", "primary")}${this.btn("unmake", "ch_g_back", "link")}</div></div>` : l.some((m) => m.on) ? `<div class="gc-acts">${this.btn("new", "ch_g_new", "link")}</div>` : "";
    return mine + make;
  }
  private linePart(): string {
    const { t } = this, x = this.p.line?.(); if (!x) return "";
    return `<p class="gc-note" role="status">${gcE(x.minutes === null ? t("ch_g_line", { place: x.place }) : t("ch_line_waiting", { place: x.place, minutes: x.minutes }))} ${gcE(t("ch_g_line_free"))}</p>`;
  }
  /** Photos and files, only where the business takes them; it is said before anybody tries. */
  private filePart(): string {
    const { p, t } = this; if (!p.site().files) return `<p class="gc-note">${gcE(t("ch_g_no_files", { shop: p.shop() }))}</p>`;
    return `${this.files.map((f) => `<div class="gc-file">${chatFileHtml(f, { photo: t("ch_attach"), bytes: (n) => chatBytes(n, p.lang()), esc: gcE })}${uploadHtml(f.name, 0, "queued", t)}<button type="button" class="link" data-act="${this.act}:drop:${gcE(f.id)}">${gcE(t("ch_g_drop", { name: f.name }))}</button></div>`).join("")}<label class="secondary oc-pick"><span>${gcE(t("ch_attach"))}</span><input type="file" data-file="${this.act}:file"></label>`;
  }
  /** A file is looked at on the device first (ts/src/chatfiles.ts); a photo leaves without where it was taken. */
  async take(f: ChatFileIn, again?: PictureAgain): Promise<void> {
    this.bad = ""; if (!this.p.site().files) { this.bad = "ch_g_why_file"; return; } if (this.files.length >= 10) { this.bad = "ch_g_why_many"; return; }
    const r = await readChatFile(`gf${++this.no}`, f, "person", again); if ("why" in r) this.bad = r.why === "too_big" ? "ch_g_why_big" : "ch_g_why_file"; else this.files.push(r.file);
  }
  /** Where the answer can reach them: only while something waits and nobody can answer now. */
  private reachPart(): string {
    const { t } = this; if (this.left) return `<p class="gc-note" role="status">${gcE(t("ch_g_left", { to: this.left }))}</p>`; if (this.later || !this.p.waits()) return "";
    const ways = this.p.phone ? `<div class="gc-acts" role="group" aria-label="${gcE(t("ch_g_contact"))}">${(["email", "phone"] as const).map((v) => `<button type="button" class="secondary" aria-pressed="${this.via === v}" data-act="${this.act}:via:${v}">${gcE(t(`ch_g_by_${v}`))}</button>`).join("")}</div>` : "";
    const field = this.via === "phone" && this.p.phone ? this.p.phone("gcPhone", t("ch_g_phone")) : emailFieldHtml({ t }, { id: "gc_email", label: t("ch_g_email"), text: this.f["email"] ?? "", dataIn: `${this.act}:email` });
    return `<div class="gc-reach"><p><strong>${gcE(t("ch_g_contact"))}</strong><br>${gcE(t("ch_g_contact_why"))}</p>${ways}${field}<div class="gc-acts">${this.btn("reach", "ch_g_leave", "primary")}${this.btn("later", "ch_g_later", "link")}</div></div>`;
  }
  typed(key: string, value: string): boolean { if (!["name", "company", "email", "phone", "text", "subject", "find"].includes(key)) return false; this.f[key] = value; if (key === "find" && typeof document !== "undefined") { const el = document.getElementById("gc_hits"); if (el) el.innerHTML = this.hits(); } return true; }
  /** An act without this chat's own beginning. */
  doAct(a: string): void {
    const p = this.p; this.bad = "";
    if (a === "open") this.open = this.shut = true; else if (a === "hi") { this.open = this.greeted = this.shut = true; } else if (a === "nohi") this.shut = true; else if (a === "close") this.open = false; else if (a === "yes") this.yes = !this.yes; else if (a === "later") this.later = true; else if (a === "via:email" || a === "via:phone") this.via = a.slice(4) as "email" | "phone";
    else if (a === "begin") { const r = p.details({ name: (this.f["name"] ?? "").trim(), company: (this.f["company"] ?? "").trim(), yes: this.yes }); if (r.ok) this.begun = true; else this.bad = r.why === "privacy" ? "ch_g_why_privacy" : "ch_g_why_name"; }
    else if (a === "send") {
      const text = (this.f["text"] ?? "").trim(), files = this.files; if (!text && !files.length) { this.bad = "ch_g_why_empty"; return; }
      const r = p.write(prepareSend(p.reg, this.t, text).text, String(++this.n), files, this.greeted); if (r.ok) { this.f["text"] = ""; this.files = []; this.later = this.greeted = false; } else this.bad = r.why === "privacy" ? "ch_g_why_privacy" : "ch_g_why_slow";
    } else if (a === "about") this.f["about"] = this.f["about"] === "open" ? "" : "open";
    else if (a.startsWith("seen:")) this.seen = this.seen === a.slice(5) ? "" : a.slice(5);
    else if (a.startsWith("drop:")) this.files = this.files.filter((f) => f.id !== a.slice(5));
    else if (a === "new") this.making = true; else if (a === "unmake") this.making = false;
    else if (a.startsWith("go:")) { p.goMatter?.(a.slice(3)); this.making = false; this.files = []; }
    else if (a === "make") { const r = p.newMatter?.(this.f["subject"] ?? "") ?? { ok: false }; if (r.ok) { this.making = false; this.f["subject"] = ""; } else this.bad = r.why === "matters" ? "ch_g_why_matters" : "ch_g_why_subject"; }
    else if (a === "reach") {
      const v = (this.f[this.via] ?? "").trim(); if (this.via === "email" ? emailCheck(EMAIL_DOMAINS, v).state !== "ok" : !v) { this.bad = this.via === "email" ? "ch_g_why_email" : "ch_g_why_phone"; return; }
      if (p.reach(this.via, v)) { this.left = v; this.f["email"] = this.f["phone"] = ""; }
    }
  }
}

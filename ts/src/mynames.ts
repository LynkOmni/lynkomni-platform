/** Your names (REAL NAME UPDATE 103, build section 7; account.lynkomni.com/names): the name everyone else sees, the legal name kept
 *  private, and everywhere the legal name went. Rules: ts/src/waysin.ts; the cloud keeps the truth (identity/account.py). A legal name
 *  changes only as a typo within a week or on the licensed partner's answer, never by support or LynkAssist. Words: web/waysin (prefix
 *  wy_nm_); acts and typing carry the host's prefix; styles web/shell/rewards.css. */
import { noticeHtml } from "./errorbox.js";
import { rwDay, rwEsc } from "./myrewards.js";
import type { UserState } from "./pos.js";
import { WAYS_IN } from "./waysin.generated.js";
import { displayChangeAllowed, displayNameProblem, displayNameTidy, legalNameProblem, legalNameUse, wasCalled } from "./waysin.js";

export interface MnLook { t: (k: string, v?: Record<string, string | number>) => string; icon: (id: string) => string; lang: () => string; prefix: string; online: () => boolean; now: () => number; chip: (s: UserState) => string; /** The partner's answer, later. */ later: (fn: () => void) => void }
export interface MnData { history: [string, number][]; latin: string; username: string; legal: string; signedUp: number; checked: boolean; mark: boolean; went: { use: string; at: number }[]; asked: { name: string; state: UserState } | null; partner: boolean }
const MN_DAY = 86400, MN_TYPO_DAYS = WAYS_IN.sign_up.legal_name.change.typo_fix_days;

export class MyNames {
  private f: Record<string, string> = {}; private open: "" | "display" | "legal" = ""; private note: { at: string; ok: boolean; text: string; how?: string } | null = null;
  constructor(private readonly c: MnLook, public d: MnData) {}
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  private btn(act: string, word: string, cls = "secondary"): string { return `<button type="button" class="${cls}"${/^save/.test(act) ? " data-send" : ""} data-act="${rwEsc(this.c.prefix + act)}"><span>${rwEsc(this.t(word))}</span></button>`; }
  private told(at: string): string { const n = this.note; return !n || n.at !== at ? "" : n.ok ? noticeHtml(this.t, { level: "success", text: n.text }) : noticeHtml(this.t, { level: "error", text: n.text, how: n.how ?? "" }); }
  private field(key: string, word: string, auto: string): string { const id = `mn-${key}`; return `<label class="field" for="${id}"><span>${rwEsc(this.t(word))}</span><input id="${id}"${key === "latin" ? "" : " data-must"} autocomplete="${auto}" maxlength="110" data-in="${rwEsc(this.c.prefix + key)}" value="${rwEsc(this.f[key] ?? "")}" placeholder="${rwEsc(this.t("hint_name"))}"></label>`; }
  private day(at: number): string { return rwDay(this.c.lang(), new Date(at * 1000).toISOString().slice(0, 10)); }
  display(): string { return this.d.history[this.d.history.length - 1]![0]; }
  private typo(): boolean { return this.c.now() - this.d.signedUp <= MN_TYPO_DAYS * MN_DAY; }

  html(): string {
    const D = this.d, was = wasCalled(D.history, this.c.now()), may = displayChangeAllowed(D.history.slice(1).map((x) => x[1]), this.c.now());
    const seen = `<section class="card rw-card"><h2>${rwEsc(this.t("wy_nm_seen"))}</h2>${this.told("display")}<p class="mn-name" data-names="off"><b dir="auto">${rwEsc(this.display())}</b>${D.latin ? ` <span dir="ltr">${rwEsc(D.latin)}</span>` : ""}${D.mark && D.checked ? ` <span class="mn-mark">${this.c.icon("ui-check")}<span>${rwEsc(this.t("wy_nm_checked"))}</span></span>` : ""}</p><p class="note" dir="ltr">@${rwEsc(D.username)}</p>${was ? `<p class="note">${rwEsc(this.t("wy_nm_was", { name: was }).replace(/\.\.$/, "."))}</p>` : ""}
      ${this.open === "display" ? `<div data-form>${this.field("display", "wy_display_label", "nickname")}${this.field("latin", "wy_display_latin_label", "off")}<p class="note">${rwEsc(this.t("wy_display_note"))}</p><div class="actions">${this.btn("savedisplay", "wy_nm_save", "primary")}${this.btn("shut", "cancel")}</div></div>` : may ? `<div class="actions">${this.btn("display", "change")}</div>` : `<p class="note">${rwEsc(this.t("wy_nm_too_often"))}</p>`}
      <label class="kd-switch"><input type="checkbox" data-act="${rwEsc(`${this.c.prefix}mark`)}"${D.mark && D.checked ? " checked" : ""}${D.checked ? "" : ` disabled data-why="${rwEsc(this.t("wy_nm_mark_why"))}"`}><span>${rwEsc(this.t("wy_nm_mark"))}</span></label></section>`;
    const asked = D.asked, legal = `<section class="card rw-card"><h2>${rwEsc(this.t("wy_step_legal_name"))}</h2>${this.told("legal")}<p class="mn-name" data-names="off"><b dir="auto">${rwEsc(D.legal)}</b></p><p>${rwEsc(this.t("wy_nm_legal_why"))}</p>${asked ? `<p class="rw-line"><span dir="auto" data-names="off">${rwEsc(asked.name)}</span>${this.c.chip(asked.state)}</p>` : ""}
      ${this.open === "legal" ? `<div data-form>${this.field("legal", "wy_legal_label", "name")}<p class="note">${rwEsc(this.t(this.typo() ? "wy_nm_typo_why" : "wy_nm_check_why"))}</p><div class="actions">${this.btn("savelegal", this.typo() ? "wy_nm_save" : "wy_nm_ask", "primary")}${this.btn("shut", "cancel")}</div></div>` : asked?.state === "sent" ? "" : !this.typo() && !D.partner ? `<p class="note">${rwEsc(this.t("wy_nm_soon"))}</p>` : `<div class="actions">${this.btn("legal", this.typo() ? "wy_nm_typo" : "wy_nm_change")}</div>`}</section>`;
    const rows = [...D.went].sort((a, b) => b.at - a.at).flatMap((x) => { const u = legalNameUse(x.use); return u ? [`<li><strong>${rwEsc(this.t(`wy_nm_to_${u.receiver}`))}</strong><span class="note">${rwEsc(this.t(u.reason === "law" ? "wy_nm_law" : "wy_nm_partner"))} ${rwEsc(this.day(x.at))}</span></li>`] : []; }).join("");
    return `<div class="rw"><div class="rw-cards">${seen}${legal}<section class="card rw-card"><h2>${rwEsc(this.t("wy_nm_went"))}</h2><p>${rwEsc(this.t("wy_nm_went_why"))}</p>${rows ? `<ul class="rw-list" role="list" data-order="fixed" data-why="time_size">${rows}</ul>` : `<p>${rwEsc(this.t("wy_nm_went_none"))}</p>`}</section></div></div>`;
  }
  act(a: string): boolean {
    if (!a.startsWith(this.c.prefix)) return false; const k = a.slice(this.c.prefix.length), D = this.d, now = this.c.now(); this.note = null;
    if (["savedisplay", "savelegal", "mark"].includes(k) && !this.c.online()) { this.note = { at: k === "savelegal" ? "legal" : "display", ok: false, text: this.t("rw_why_offline"), how: this.t("fd_go_online") }; return true; }
    switch (k) {
      case "display": this.open = "display"; this.f["display"] = this.display(); this.f["latin"] = D.latin; break; case "legal": this.open = "legal"; this.f["legal"] = D.legal; break; case "shut": this.open = ""; break;
      case "mark": if (D.checked) D.mark = !D.mark; break;
      case "savedisplay": { const n = displayNameTidy(this.f["display"] ?? ""), l = displayNameTidy(this.f["latin"] ?? ""), why = displayNameProblem(n) ?? (l ? displayNameProblem(l) : null); if (why) { this.note = { at: "display", ok: false, text: this.t(`wy_display_${why}`), how: this.t("fd_type_again") }; break; } if (n !== this.display()) D.history.push([n, now]); D.latin = l; this.open = ""; this.note = { at: "display", ok: true, text: this.t("wy_nm_saved") }; break; }
      case "savelegal": { const n = (this.f["legal"] ?? "").trim(), why = legalNameProblem(n); if (why) { this.note = { at: "legal", ok: false, text: this.t(`wy_legal_${why}`), how: this.t("fd_type_again") }; break; } this.open = ""; if (n === D.legal) break;
        if (this.typo()) { D.legal = n; this.note = { at: "legal", ok: true, text: this.t("wy_nm_saved") }; break; }
        const q = { name: n, state: "sent" as UserState }; D.asked = q; D.went.push({ use: "identity_check", at: now }); this.note = { at: "legal", ok: true, text: this.t("wy_nm_sent") }; this.c.later(() => { if (q.state !== "sent") return; q.state = "confirmed"; D.legal = n; D.asked = null; D.checked = true; }); break; }
    }
    return true;
  }
  input(key: string, value: string): boolean { if (!key.startsWith(this.c.prefix)) return false; this.f[key.slice(this.c.prefix.length)] = value; return true; }
}

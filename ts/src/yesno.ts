/** LynkCheck's yes or no questions (CHECK UPDATE, blueprint 117.19 improvement 9; catalog/checks.v1.json yes_no; services/check_yes.py is the
 *  cloud side): a business asks one question with a code, and the person says yes on My checks from a check they passed. The business learns
 *  only a yes: never a no, a name, a paper or a date of birth. Both sides are drawn only here. Words live in web/check (prefix yn_). */
import { noticeHtml } from "./errorbox.js";
import { YES_NO } from "./yesno.generated.js";

type Tf = (k: string, v?: Record<string, string | number>) => string;
export const YN_QUESTIONS = Object.keys(YES_NO.questions);
export const YN_MINUTES = YES_NO.minutes as number;
const YN_Q = YES_NO.questions as Record<string, { step: string; by_country: boolean }>;
const YN_LEN = YES_NO.shape.groups * YES_NO.shape.length;
export const ynStep = (q: string): string => YN_Q[q]?.step ?? "";
/** The code a person typed or read out, in its one form; null when it cannot be one. */
export function ynTidy(text: string): string | null {
  const s = text.normalize("NFKC").toUpperCase().replace(/[\s\-_.·–—]/gu, ""), k = YES_NO.shape.length; if (s.length !== YN_LEN || [...s].some((c) => !YES_NO.alphabet.includes(c))) return null;
  return Array.from({ length: YES_NO.shape.groups }, (_, i) => s.slice(i * k, (i + 1) * k)).join("-");
}
const ynEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** A country's name in the reader's language, or its letters. */
const ynPlace = (code: string, lang: string): string => { try { return new Intl.DisplayNames([/^[a-z]{2,3}(-|$)/.test(lang) && !lang.startsWith("xx") ? lang : "en"], { type: "region" }).of(code) ?? code; } catch { return code; } };
const ynAsks = (t: Tf, q: string, country: string, lang: string): string => `${t(`yn_q_${q}`)}${YN_Q[q]?.by_country && country ? ` (${ynPlace(country, lang)})` : ""}`;

// ---- the business's side
export interface YnAsk { code: string; question: string; country: string; until: number; state: "waiting" | "yes" }
export interface YnLook { t: Tf; icon: (id: string) => string; now: () => number; lang: () => string; online: () => boolean; country?: () => string; redraw: () => void }
export class YesDesk {
  asks: YnAsk[] = []; sampleOn = false; private q = YN_QUESTIONS[0]!; private why = "";
  /** `issue`: the cloud's own code for a question (services/check_yes.py ask). */
  constructor(private readonly l: YnLook, private readonly issue: () => string) {}
  /** The cloud reports a yes; a late one or a second one changes nothing. */
  yes(code: string): void { const a = this.asks.find((x) => x.code === code); if (a && a.state === "waiting" && a.until > this.l.now()) a.state = "yes"; }
  act(role: string, a: string): string | null {
    this.why = ""; if (a !== "ask") return null;
    if (!["owner", "manager", "staff"].includes(role)) { this.why = "kd_err_role"; return null; }
    if (!this.l.online()) { this.why = "mc_online"; return null; }
    const code = this.issue(); this.asks.unshift({ code, question: this.q, country: this.l.country?.() ?? "", until: this.l.now() + YN_MINUTES * 60, state: "waiting" }); return code;
  }
  input(k: string, v: string): void { if (k === "q" && YN_QUESTIONS.includes(v)) this.q = v; }
  html(): string {
    const { t } = this.l, now = this.l.now(), told = this.why ? noticeHtml(t, { level: "error", text: t(this.why), how: t(this.why === "mc_online" ? "fd_go_online" : "fd_ask_manager") }) : "";
    const row = (a: YnAsk): string => { const s = a.state === "yes" ? "yes" : a.until > now ? "wait" : "gone"; return `<section class="of-form" data-item="yes_no"><h3>${ynEsc(ynAsks(t, a.question, a.country, this.l.lang()))}</h3>${s === "wait" ? `<p class="yn-code" dir="ltr">${ynEsc(a.code)}</p><p class="note">${ynEsc(t("yn_give", { n: Math.max(1, Math.ceil((a.until - now) / 60)) }))}</p>` : ""}<p class="mc-state" role="status">${this.l.icon(s === "yes" ? "ui-check" : s === "wait" ? "ui-sync" : "ui-info")}<strong>${ynEsc(t(s === "yes" ? "yn_yes" : s === "wait" ? "yn_wait" : "yn_gone"))}</strong></p></section>`; };
    return `${told}<p class="note">${ynEsc(t("yn_rule"))}</p><section class="of-form"><div class="acl-form"><label class="of-field" for="ynQ"><span>${ynEsc(t("yn_q"))}</span><select id="ynQ" data-in="of:kd:yn:q">${YN_QUESTIONS.map((q) => `<option value="${q}"${q === this.q ? " selected" : ""}>${ynEsc(t(`yn_q_${q}`))}</option>`).join("")}</select></label></div><div class="acl-acts"><button type="button" class="primary" data-act="of:kd:yn:ask">${ynEsc(t("yn_ask"))}</button></div></section>${this.asks.length ? this.asks.map(row).join("") : `<div class="of-empty"><p>${ynEsc(t("yn_none"))}</p></div>`}`;
  }
}

// ---- the person's side (My checks)
export interface YnSeen { name: string; handle: string; question: string; country: string; can: boolean }
export class YesAnswer {
  typed = ""; seen: YnSeen | null = null; told: "yn_bad" | "yn_sent" | "yn_left" | "mc_online" | "" = ""; private code = "";
  /** `look`: what the cloud says of a code, or null when it is wrong or over; `say`: the person's yes. */
  constructor(private readonly look: (code: string) => YnSeen | null, private readonly say: (code: string) => boolean, readonly samples: readonly string[] = []) {}
  act(what: string, online: boolean): void {
    this.told = ""; const m = /^ynlook(\d)$/.exec(what); if (m) { this.typed = this.samples[Number(m[1])] ?? ""; what = "ynlook"; } if (what === "ynno") { this.seen = null; this.typed = ""; this.told = "yn_left"; return; }
    if (!online) { this.told = "mc_online"; return; }
    if (what === "ynlook") { this.code = ynTidy(this.typed) ?? ""; this.seen = this.code ? this.look(this.code) : null; if (!this.seen) this.told = "yn_bad"; }
    if (what === "ynyes" && this.seen?.can) { this.told = this.say(this.code) ? "yn_sent" : "yn_bad"; this.seen = null; this.typed = ""; }
  }
}
export function yesAnswerHtml(Y: YesAnswer, l: { t: Tf; icon: (id: string) => string; prefix: string; lang: string }): string {
  const { t } = l, s = Y.seen, b = (a: string, w: string, cls = "secondary"): string => `<button type="button" class="${cls}" data-act="${ynEsc(l.prefix)}${a}:">${ynEsc(t(w))}</button>`;
  const told = !Y.told ? "" : Y.told === "yn_bad" || Y.told === "mc_online" ? noticeHtml(t, { level: "error", text: t(Y.told), how: t(Y.told === "yn_bad" ? "yn_bad_how" : "fd_go_online") }) : noticeHtml(t, { level: "success", text: t(Y.told) });
  const box = s ? `<div data-item="yes_no"><p>${ynEsc(t("yn_from", { name: s.name }))} <bdi class="muted" dir="ltr">@${ynEsc(s.handle)}</bdi></p><p><strong>${ynEsc(ynAsks(t, s.question, s.country, l.lang))}</strong></p><p>${ynEsc(t(s.can ? "yn_sees" : "yn_cannot"))}</p><div class="actions">${s.can ? b("ynyes", "yn_say", "primary") : ""}${b("ynno", "yn_no")}</div></div>`
    : `<label for="ynCode">${ynEsc(t("yn_code"))}</label><input id="ynCode" data-in="${ynEsc(l.prefix)}yncode" dir="ltr" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${ynEsc(Y.typed)}" placeholder="AB23-CD45-EF67"><div class="actions">${b("ynlook", "yn_look", "primary")}</div>${Y.samples.length ? `<p class="muted">${ynEsc(t("kc_sample"))}</p><div class="actions">${Y.samples.map((c, i) => `<button type="button" class="secondary" dir="ltr" data-act="${ynEsc(l.prefix)}ynlook${i}:">${ynEsc(c)}</button>`).join("")}</div>` : ""}`;
  return `<section class="card mc-yn" aria-labelledby="mc-yn"><h2 id="mc-yn">${ynEsc(t("yn_title"))}</h2>${told}${box}</section>`;
}
/** The code in the link behind a business's Check button (account.lynkomni.com/checks#CODE): it is only typed for the person, who still sees who asks and says yes. */
export const ynFromLink = (hash: string): string => ynTidy(hash.replace(/^#/, "")) ?? "";

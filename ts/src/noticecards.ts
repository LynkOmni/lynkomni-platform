/** NOTICE's own cards (owner 2026-12-25): notification health with a test, how much may reach the person, quiet times, discreet and simple
 *  mode, installing LynkOmni or LynkOmni Lite by the device, and the card for a yes to anything optional kept on the device. The rules
 *  are core/notice.py's (ts/src/noticeout.ts); the choices stay on the device (catalog/storage.v1.json notice_choices). No is as large as
 *  Yes everywhere; nothing here is an advert, counts down or comes back after two times Not now. Words: nx_ in web/notice. */
import { InstallHost, ncEsc, ncNow } from "./noticeinstall.js";
import { askOutside, browserHere, browserKind, firstFix, healthOf, inQuiet, matterOf, outsideHere, outsideLine, ringsNow, showOutside } from "./noticeout.js";
import type { Allowed, Check, CheckState, HowMuch } from "./noticeout.js";
import { NOTICE_OUT, NOTICE_PERSON } from "./notice.generated.js";
import { wordsLang } from "./sounds.js";
import type { T } from "./shell.js";

const ncMin = (v: string): number | null => { const m = /^(\d\d):(\d\d)$/.exec(v); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
export const ncTime = (m: number): string => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/** Everything one page keeps and decides about its own notifications and questions. */
export class NoticeHost extends InstallHost {
  quietOpen = false; draftQuiet = { why: "sleep", from: "22:00", to: "06:00" }; tested: "" | "sent" | "no" = ""; steps = false;
  /** mayAsk: LynkOmni's own permission card (AccessGate) for notifications; reg: the page's service worker, or null. */
  constructor(private o: { redraw: () => void; mayAsk?: () => Promise<boolean>; reg?: () => Promise<Parameters<typeof showOutside>[0]>; install?: () => Promise<void> }) { super(o); }
  health(sound: CheckState = "unsure"): [Check, CheckState][] { const h = outsideHere(); return healthOf(h.supported, h.allowed, h.needsInstall, sound, this.c.arrived, ncNow()); }
  async test(t: T, address: string): Promise<void> {
    const now = Date.now(), reg = (await this.o.reg?.()) ?? null, l = outsideLine("personal_reminder", "test"), w = { title: t("nx_h_test_title"), body: t("nx_h_test_body") };
    let ok = await showOutside(reg, l, w, { address, at: now });
    if (!ok) { const N = (globalThis as { Notification?: { new (title: string, o: object): unknown; permission: string } }).Notification; try { if (N?.permission === "granted") { new N(w.title, { body: w.body, tag: matterOf("personal_reminder", "test") }); ok = true; } } catch { /* only through a service worker on this device */ } }
    if (ok) { this.c.arrived = Math.floor(now / 1000); this.keep(); }
    this.tested = ok ? "sent" : "no"; this.o.redraw();
  }
  /** LynkOmni's own card first, the browser's question only after Continue. */
  async allow(): Promise<void> { if (this.o.mayAsk && !(await this.o.mayAsk())) return; await askOutside(); this.o.redraw(); }
  act(a: string, t: T, address = "/notifications"): boolean {
    if (!a.startsWith("nc:")) return false;
    const [, what = "", v = ""] = a.split(":");
    if (what === "much") { this.c.much = ((NOTICE_PERSON.how_much as readonly string[]).includes(v) ? v : "everything") as HowMuch; this.keep(); }
    else if (what === "discreet") { this.c.discreet = !this.c.discreet; this.keep(); }
    else if (what === "simple") { this.c.simple = !this.c.simple; this.keep(); }
    else if (what === "quiet") this.quietOpen = !this.quietOpen;
    else if (what === "quietadd") { const from = ncMin(this.draftQuiet.from), to = ncMin(this.draftQuiet.to); if (from !== null && to !== null && from !== to && this.c.quiet.length < NOTICE_PERSON.quiet_most) { this.c.quiet = [...this.c.quiet, { why: this.draftQuiet.why, days: [0, 1, 2, 3, 4, 5, 6], from, to }]; this.quietOpen = false; this.keep(); } }
    else if (what === "quietdel") { this.c.quiet = this.c.quiet.filter((_, i) => String(i) !== v); this.keep(); }
    else if (what === "test") { void this.test(t, address); return true; }
    else if (what === "allow") { void this.allow(); return true; }
    else if (what === "steps") this.steps = !this.steps;
    else return this.actInstall(what);
    this.o.redraw(); return true;
  }
  input(el: HTMLInputElement | HTMLSelectElement): boolean { const k = el.dataset["nc"]; if (k !== "why" && k !== "from" && k !== "to") return false; this.draftQuiet[k] = el.value; return true; }
  quietNow(d: Date = new Date()): number | null { return inQuiet(this.c.quiet, (d.getDay() + 6) % 7, d.getHours() * 60 + d.getMinutes()); }
}

/** Where to allow them again on this very browser; LynkOmni cannot ask twice after a no. */
export function allowSteps(kind: string, t: T): string {
  return kind.startsWith("ios_") ? t("nx_p_ios") : kind === "mac_safari" ? t("nx_p_mac") : kind.endsWith("firefox") ? t("nx_p_firefox") : kind === "android_chrome" || kind === "desktop_chrome" || kind === "desktop_edge" ? t("nx_p_chrome") : t("nx_p_other");
}
/** Do notifications reach this device? Each check in words, the first thing to fix with its way, and Send me a test. */
export function healthCardHtml(h: NoticeHost, t: T, o: { sound?: CheckState; allowed?: Allowed; kind?: string; lang?: string } = {}): string {
  const here = outsideHere(), allowed = o.allowed === undefined ? here.allowed : o.allowed, kind = o.kind ?? browserKind(browserHere()), checks = h.health(o.sound), fix = firstFix(checks);
  const words: Record<Check, string> = { can: t("nx_h_can"), installed: t("nx_h_installed"), allowed: t("nx_h_allowed"), sound: t("nx_h_sound"), arrives: t("nx_h_arrives", { n: new Intl.NumberFormat(wordsLang(o.lang)).format(NOTICE_OUT.health.quiet_after_days) }) };
  const state: Record<CheckState, string> = { ok: t("nx_h_ok"), fix: t("nx_h_fix"), unsure: t("nx_h_unsure") };
  const way = fix === "can" ? `<p>${ncEsc(t("nx_h_without"))}</p>` : fix === "installed" ? `<ol class="nx-steps"><li>${ncEsc(t("nx_i_share_1"))}</li><li>${ncEsc(t("nx_i_share_2"))}</li></ol>`
    : fix === "allowed" ? (allowed === "denied" ? `<p>${ncEsc(t("nx_h_blocked"))}</p><p>${ncEsc(allowSteps(kind, t))}</p>` : `<div class="nx-row"><button type="button" class="nx-btn primary" data-act="nc:allow">${ncEsc(t("nx_h_allow"))}</button></div>`) : "";
  return `<section class="nx-card" aria-label="${ncEsc(t("nx_h_title"))}"><h2>${ncEsc(t("nx_h_title"))}</h2><ul class="nx-checks">${checks.filter(([k]) => k !== "installed" || kind.startsWith("ios_")).map(([k, s]) => `<li><span>${ncEsc(words[k])}</span><strong>${ncEsc(state[s])}</strong></li>`).join("")}</ul>${fix ? way : checks.every(([, s]) => s === "ok") ? `<p>${ncEsc(t("nx_h_all"))}</p>` : ""}
    <div class="nx-row"><button type="button" class="nx-btn" data-act="nc:test">${ncEsc(t("nx_h_test"))}</button></div>${h.tested ? `<p role="status">${ncEsc(h.tested === "sent" ? t("nx_h_nothing") : t("nx_h_without"))}</p>` : ""}</section>`;
}
/** How much may reach the person, quiet times, discreet and simple mode. Danger and security are never lowered. */
export function muchCardHtml(h: NoticeHost, t: T, week: readonly { kind: string; at: number }[] = [], lang = "en"): string {
  const would = week.filter((l) => { const d = new Date(l.at); return ringsNow(l.kind, h.c.much, h.c.quiet, (d.getDay() + 6) % 7, d.getHours() * 60 + d.getMinutes()) === "ring"; }).length;   // tried on the last seven days before it matters
  const much: Record<HowMuch, string> = { everything: t("nx_m_all"), important: t("nx_m_important"), danger: t("nx_m_danger") };
  const why: Record<string, string> = { worship: t("nx_q_worship"), class: t("nx_q_class"), sleep: t("nx_q_sleep"), meeting: t("nx_q_meeting"), off_shift: t("nx_q_off_shift") };
  const pick = (id: string, on: boolean, label: string): string => `<button type="button" class="nx-btn" aria-pressed="${on}" data-act="${id}">${ncEsc(label)}</button>`;
  const list = h.c.quiet.map((q, i) => `<li><span>${ncEsc(why[q.why] ?? q.why)} · ${ncTime(q.from)}–${ncTime(q.to)}</span><button type="button" class="nx-btn" data-act="nc:quietdel:${i}">${ncEsc(t("nx_q_remove"))}</button></li>`).join("");
  const form = h.quietOpen ? `<div class="nx-row"><label class="nx-field"><span>${ncEsc(t("nx_q_title"))}</span><select data-nc="why" data-order="fixed" data-why="most_used">${NOTICE_PERSON.quiet_reasons.map((r) => `<option value="${r}"${h.draftQuiet.why === r ? " selected" : ""}>${ncEsc(why[r] ?? r)}</option>`).join("")}</select></label>
      <label class="nx-field"><span>${ncEsc(t("nx_q_from"))}</span><input type="time" placeholder="${ncTime(1320)}" data-nc="from" aria-label="${ncEsc(t("nx_q_from"))}" value="${h.draftQuiet.from}"></label><label class="nx-field"><span>${ncEsc(t("nx_q_to"))}</span><input type="time" placeholder="${ncTime(360)}" data-nc="to" aria-label="${ncEsc(t("nx_q_to"))}" value="${h.draftQuiet.to}"></label><button type="button" class="nx-btn primary" data-act="nc:quietadd">${ncEsc(t("nx_q_add"))}</button></div>` : `<div class="nx-row"><button type="button" class="nx-btn" data-act="nc:quiet">${ncEsc(t("nx_q_add"))}</button></div>`;
  return `<section class="nx-card" aria-label="${ncEsc(t("nx_m_title"))}"><h2>${ncEsc(t("nx_m_title"))}</h2><div class="nx-row" role="group">${NOTICE_PERSON.how_much.map((m) => pick(`nc:much:${m}`, h.c.much === m, much[m])).join("")}</div><p>${ncEsc(t("nx_m_always"))}</p>${week.length ? `<p role="status">${ncEsc(t("nx_f_last_week", { n: new Intl.NumberFormat(wordsLang(lang)).format(would) }))}</p>` : ""}
    <h3>${ncEsc(t("nx_q_title"))}</h3>${list ? `<ul class="nx-checks">${list}</ul>` : ""}${form}
    <div class="nx-row">${pick("nc:discreet", h.c.discreet, t("nx_f_discreet"))}${pick("nc:simple", h.c.simple, t("nx_f_simple"))}</div><p>${ncEsc(t("nx_f_discreet_note"))}</p><p>${ncEsc(t("nx_f_simple_note"))}</p></section>`;
}
/** A yes or no to something optional kept on the device (points 51 to 53). It stands ready: nothing optional is kept today, so nobody
 *  sees it. Global Privacy Control counts as No and the card then never comes. */
export const mustAskPrivacy = (optional: number, answered: boolean): boolean => optional > 0 && !answered && (typeof navigator === "undefined" || (navigator as { globalPrivacyControl?: boolean }).globalPrivacyControl !== true);
export function privacyCardHtml(items: readonly string[], t: T): string {
  return `<section class="nx-card" role="dialog" aria-label="${ncEsc(t("nx_c_title"))}"><h2>${ncEsc(t("nx_c_title"))}</h2><p>${ncEsc(t("nx_c_intro"))}</p><ul>${items.map((i) => `<li>${ncEsc(i)}</li>`).join("")}</ul>
    <div class="nx-row"><button type="button" class="nx-btn" data-act="nc:privacy:yes">${ncEsc(t("nx_c_yes"))}</button><button type="button" class="nx-btn" data-act="nc:privacy:no">${ncEsc(t("nx_c_no"))}</button></div><p>${ncEsc(t("nx_c_later"))}</p></section>`;
}

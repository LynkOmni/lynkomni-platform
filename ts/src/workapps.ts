/** Work apps (Continue with LynkOmni for organisations, build section 11; engine identity/elsewhere_more.py and identity/elsewhere_work.py): the owner's
 *  page for the apps the team signs in to with a work account, the rules for all of them, and what changed. Drawn only here; words pm_wa_ in
 *  web/permissions, styles web/shell/permissions.css. Clicks carry data-wa, boxes data-wa-in. */
import { ELSEWHERE } from "./elsewhere.generated.js";
import { devEndpointProblem } from "./devrules.js";
import { eyeFieldHtml, eyeWords } from "./eye.js";

export type WaT = (k: string, v?: Record<string, string | number>) => string;
export const WA_ROLES = ["manager", "accountant", "auditor", "staff"] as const;
export type WaRole = (typeof WA_ROLES)[number];
export interface WaRules { again_min: number | null; hours: number | null; known_device: boolean; countries: string[] }
export interface WaApp { id: string; name: string; company: string; facts: string[]; on: boolean; roles: WaRole[]; tells: boolean; using: number; joined: { told: number } | null }
export interface WaChange { what: "allowed" | "stopped" | "rules" | "people_on" | "people_off"; app: string; by: string; when: string }
export interface WaLook { t: WaT; country: (code: string) => string; countries: readonly string[]; owner: boolean; notice: (level: "success" | "error", text: string) => string; num: (n: number) => string }
/** The words chosen by state at run time, written out so every page that carries this part carries them. */
export const WA_WORDS = ["pm_wa_h_allowed", "pm_wa_h_stopped", "pm_wa_h_rules", "pm_wa_h_people_on", "pm_wa_h_people_off", "pm_role_manager", "pm_role_accountant", "pm_role_auditor", "pm_role_staff", "pm_wa_saved", "pm_wa_bad", "pm_wa_gone", "wy_el_name", "wy_el_email", "wy_el_language", "wy_el_picture"] as const;
const FACT: Record<string, string> = { name: "wy_el_name", email: "wy_el_email", language: "wy_el_language", picture: "wy_el_picture" };
const wEsc = (s: string): string => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

/** What waits for the step-up card: nothing on this page takes effect before the person proved it is them. */
export type WaWait = { what: "allow" | "stop" | "connect" | "disconnect"; app: string } | { what: "rules" };
export class WorkApps {
  rules: WaRules = { again_min: null, hours: null, known_device: false, countries: [] };
  draft: WaRules = { again_min: null, hours: null, known_device: false, countries: [] };
  changes: WaChange[] = [];
  who: { roles: WaRole[]; tells: boolean } = { roles: [], tells: false };
  open = ""; typed: Record<string, string> = {}; told: { level: "success" | "error"; text: string } | null = null; wait: WaWait | null = null;
  constructor(public apps: WaApp[], public team: number) {}
  app(id: string): WaApp | undefined { return this.apps.find((a) => a.id === id); }
  /** True when the page is drawn again; `wait` then says whether the step-up card is due. */
  act(k: string, t: WaT): boolean {
    const [what = "", id = "", role = ""] = k.split(":"), a = this.app(id); this.told = null;
    if (what === "rules") { this.wait = { what: "rules" }; return true; }
    if (what === "uncountry") { this.draft.countries = this.draft.countries.filter((c) => c !== id); return true; }
    if (!a) return false;
    if (what === "open") { this.open = this.open === id ? "" : id; this.who = { roles: [...a.roles], tells: a.tells }; }
    else if (what === "allow" || what === "stop" || what === "disconnect") this.wait = { what, app: id };
    else if (what === "connect") { if (devEndpointProblem((this.typed["address"] ?? "").trim()) !== null || (this.typed["secret"] ?? "").trim().length < 8) this.told = { level: "error", text: t("pm_wa_bad") }; else this.wait = { what: "connect", app: id }; }
    else if (what === "role") { const r = role as WaRole; this.who.roles = this.who.roles.includes(r) ? this.who.roles.filter((x) => x !== r) : [...this.who.roles, r]; }
    else if (what === "tells") this.who.tells = !this.who.tells;
    else return false;
    return true;
  }
  input(k: string, value: string, on: boolean): boolean {
    const n = value ? Number(value) : null;
    if (k === "again") { this.draft.again_min = n; return false; } if (k === "hours") { this.draft.hours = n; return false; }
    if (k === "known") { this.draft.known_device = on; return false; }
    if (k === "country") { if (value && !this.draft.countries.includes(value)) this.draft.countries = [...this.draft.countries, value].sort(); return true; }
    this.typed[k] = value; return false;
  }
  /** After the step-up card: the change is made, written in the history, and the address and secret leave the page. */
  proved(t: WaT, by: string, when: string): { event: string; app: string } | null {
    const w = this.wait; this.wait = null; if (!w) return null;
    const log = (what: WaChange["what"], app: string): { event: string; app: string } => { this.changes = [{ what, app, by, when }, ...this.changes]; this.told = { level: "success", text: t(what === "stopped" || what === "people_off" ? "pm_wa_gone" : "pm_wa_saved") }; return { event: `work_app.${what}`, app }; };
    if (w.what === "rules") { this.rules = { ...this.draft, countries: [...this.draft.countries] }; return log("rules", ""); }
    const a = this.app(w.app); if (!a) return null;
    if (w.what === "allow") { if (a.on) { a.roles = [...this.who.roles]; a.tells = this.who.tells; } else a.roles = [...WA_ROLES]; a.on = true; this.who = { roles: [...a.roles], tells: a.tells }; return log("allowed", a.name); }
    if (w.what === "stop") { a.on = false; a.using = 0; a.joined = null; return log("stopped", a.name); }
    if (w.what === "connect") { a.joined = { told: this.team }; this.typed = {}; return log("people_on", a.name); }
    a.joined = null; return log("people_off", a.name);
  }
}

export function workAppsHtml(w: WorkApps, look: WaLook): string {
  const t = look.t, dis = look.owner ? "" : " disabled", btn = (act: string, word: string, cls = "secondary"): string => `<button type="button" class="${cls}" data-wa="${wEsc(act)}"${dis}>${wEsc(t(word))}</button>`;
  const tick = (act: string, on: boolean, label: string): string => `<label class="pm-tick"><input type="checkbox" data-wa="${wEsc(act)}"${on ? " checked" : ""}${dis}><span>${wEsc(label)}</span></label>`;
  const row = (a: WaApp): string => {
    const more = w.open === a.id && a.on ? `<div class="pm-more"><fieldset class="pm-set"><legend>${wEsc(t("pm_wa_who"))}</legend>${WA_ROLES.map((r) => tick(`role:${a.id}:${r}`, w.who.roles.includes(r), t(`pm_role_${r}`))).join("")}</fieldset>${tick(`tells:${a.id}`, w.who.tells, t("pm_wa_tells"))}<div class="pm-row pm-start">${btn(`allow:${a.id}`, "pm_wa_keep")}</div>
      <h4>${wEsc(t("pm_wa_join"))}</h4>${a.joined ? `<p class="pm-note">${wEsc(t("pm_wa_told", { n: look.num(a.joined.told) }))}</p><div class="pm-row pm-start">${btn(`disconnect:${a.id}`, "pm_wa_disconnect")}</div>`
        : `<p class="pm-note">${wEsc(t("pm_wa_join_how"))}</p><div class="pm-fields"><label class="pm-field" for="waAddress"><span>${wEsc(t("pm_wa_address"))}</span><input id="waAddress" data-wa-in="address" dir="ltr" inputmode="url" autocomplete="off" placeholder="https://app.example.com/scim" value="${wEsc(w.typed["address"] ?? "")}"${dis}></label><div class="pm-field"><label for="waSecret">${wEsc(t("pm_wa_secret"))}</label>${eyeFieldHtml(t, { id: "waSecret", words: eyeWords(t, t("pm_wa_secret")), attrs: `data-wa-in="secret" dir="ltr" autocomplete="off" value="${wEsc(w.typed["secret"] ?? "")}"${dis}` })}</div></div><div class="pm-row pm-start">${btn(`connect:${a.id}`, "pm_wa_connect")}</div>`}</div>` : "";
    return `<li class="pm-item pm-wa"><div class="pm-what"><strong data-names="off">${wEsc(a.name)}</strong><span class="pm-for" data-names="off">${wEsc(t("wy_el_run", { name: a.company }))}</span><span class="pm-for">${wEsc(t("pm_wa_gets", { facts: a.facts.map((f) => t(FACT[f]!)).join(", ") }))}</span>${a.on ? `<span class="pm-for">${wEsc(t("pm_wa_using", { n: look.num(a.using) }))}</span>` : ""}</div>
      <div class="pm-row">${a.on ? `<button type="button" class="secondary" data-item="people" data-wa="open:${wEsc(a.id)}" aria-expanded="${w.open === a.id}">${wEsc(t("pm_right_admin"))}</button>${btn(`stop:${a.id}`, "pm_wa_stop")}` : btn(`allow:${a.id}`, "pm_wa_allow", "primary")}</div>${more}</li>`;
  };
  const pick = (id: string, key: string, word: string, now: number | null, choices: readonly number[], name: (n: number) => string): string => `<label class="pm-field" for="${id}"><span>${wEsc(t(word))}</span><select id="${id}" data-wa-in="${key}" data-order="fixed" data-why="time_size"${dis}><option value="">${wEsc(t("pm_wa_no_limit"))}</option>${choices.map((n) => `<option value="${n}"${n === now ? " selected" : ""}>${wEsc(name(n))}</option>`).join("")}</select></label>`;
  const R = ELSEWHERE.work_rules, long = (min: number): string => (min < 60 ? t("pm_wa_min", { n: look.num(min) }) : min < 2880 ? t("pm_wa_hours", { n: look.num(min / 60) }) : t("pm_wa_days", { n: look.num(min / 1440) }));
  const chosen = w.draft.countries.map((c) => `<li><span>${wEsc(look.country(c))}</span><button type="button" class="pm-link" data-wa="uncountry:${wEsc(c)}" aria-label="${wEsc(`${t("pm_wa_take_off")}: ${look.country(c)}`)}"${dis}>${wEsc(t("pm_wa_take_off"))}</button></li>`).join("");
  const rules = `<section class="pm-page pm-card" data-item="rules" aria-labelledby="waRules"><h3 id="waRules">${wEsc(t("pm_wa_rules"))}</h3><div class="pm-fields">${pick("waAgain", "again", "pm_wa_again", w.draft.again_min, R.again_min, long)}${pick("waHours", "hours", "pm_wa_lasts", w.draft.hours, R.hours, (n) => long(n * 60))}</div>
    <label class="pm-tick"><input type="checkbox" data-wa-in="known"${w.draft.known_device ? " checked" : ""}${dis}><span>${wEsc(t("pm_wa_known"))}</span></label>
    <div class="pm-fields"><label class="pm-field" for="waCountry"><span>${wEsc(t("pm_wa_from"))}</span><select id="waCountry" data-wa-in="country"${dis}><option value="">${wEsc(t("pm_wa_add_country"))}</option>${look.countries.filter((c) => !w.draft.countries.includes(c)).map((c) => `<option value="${wEsc(c)}">${wEsc(look.country(c))}</option>`).join("")}</select></label></div>${chosen ? `<ul class="pm-chosen">${chosen}</ul>` : `<p class="pm-note">${wEsc(t("pm_wa_anywhere"))}</p>`}
    <div class="pm-row pm-start">${btn("rules", "pm_wa_save", "primary")}</div></section>`;
  const past = `<section class="pm-page pm-card" data-item="history" aria-labelledby="waPast"><h3 id="waPast">${wEsc(t("pm_wa_history"))}</h3>${w.changes.length ? `<ul class="pm-list">${w.changes.map((c) => `<li class="pm-item"><span data-names="off">${wEsc(t(`pm_wa_h_${c.what}`, { name: c.by, app: c.app }))}</span><span class="pm-for">${wEsc(c.when)}</span></li>`).join("")}</ul>` : `<p class="pm-note">${wEsc(t("pm_wa_none"))}</p>`}</section>`;
  return `<section class="pm-page pm-work"><h2>${wEsc(t("pm_wa_title"))}</h2><p class="pm-intro">${wEsc(t("pm_wa_intro"))}</p>${look.owner ? "" : `<p class="pm-note"><strong>${wEsc(t("pm_wa_owner"))}</strong></p>`}${w.told ? look.notice(w.told.level, w.told.text) : ""}<ul class="pm-list" data-item="allow">${w.apps.map(row).join("")}</ul>${rules}${past}</section>`;
}
/** The apps of the sample: made up, as everything in an emulator. */
export const waSample = (): WaApp[] => [{ id: "rota", name: "Rota Board", company: "Rota Board Ltd", facts: ["name"], on: true, roles: ["manager", "staff"], tells: true, using: 2, joined: null }, { id: "learn", name: "Safe Kitchen", company: "Safe Kitchen Ltd", facts: ["name", "language"], on: false, roles: [], tells: false, using: 0, joined: null }];

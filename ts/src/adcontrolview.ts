/** Rules and team of LynkAds (build section 12): who may do what, a second person for big money, who changed what with Undo, and the business's
 *  own rules, on ts/src/adcontrol.ts. Drawn only here, inside Your adverts. In real use services/ad_control.py keeps and checks it all; on a page
 *  that is not in the cloud yet it is a sample. Words adp_c_. */
import { adMayDecide, adNeeds, adRuleWrong } from "./adcontrol.js";
import type { AdRule } from "./adcontrol.js";
import { flowMayApprove } from "./enterprise.js";
import type { Step } from "./enterprise.js";
import { adSiteHost } from "./adsiteview.js";
import { adBrandWords } from "./adworld.js";
import type { AdBrand } from "./adworld.js";

export interface AdcLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; locale: string; btn: { primary: string; secondary: string }; money: (cents: number) => string; day: (day: number) => string; country: (code: string) => string }
export interface AdcHost { /** the countries this business can choose from */ lands: () => readonly string[]; me: string; now: () => number; campaign: (id: string) => string; goal: (id: string) => number; caps: (day: number | null, month: number | null) => void; resize: (id: string, total: number) => string; paused: (id: string) => boolean; pause: (id: string, on: boolean) => void; cents: (v: string) => number; least: number; log: (type: string, payload: Record<string, unknown>) => void }
export interface AdcPerson { id: string; name: string; role: string; away?: boolean; /** the countries this person works in; without it every country */ lands?: string[] }
interface AdcPast { n: number; who: string; at: number; what: "budget" | "pause" | "areas" | "bid" | "count" | "lead" | "words" | "last"; campaign: string; was: number; now: number; undone: boolean }
interface AdcAsk { n: number; who: string; what: "budget" | "start" | "line"; campaign: string; name: string; was: number; now: number; run?: () => void; /** who said yes already, step by step */ yes?: { who: string }[] }
const ADC_ROLE: Readonly<Record<string, string>> = { owner: "adp_c_owner", manager: "adp_c_manager", maker: "adp_c_maker", reader: "adp_c_reader" };
const ADC_IF: Readonly<Record<string, string>> = { cost: "adp_c_cost", day: "adp_c_day", none: "adp_c_none" };
const ADC_THEN: Readonly<Record<string, string>> = { tell: "adp_c_tell", lower: "adp_c_lower", pause: "adp_pause" };

export class AdControlPage {
  team: AdcPerson[] = []; line: number | null = null; past: AdcPast[] = []; asks: AdcAsk[] = []; rules: (AdRule & { n: number })[] = []; private n = 0;
  /** Approval steps in their order, each with one person, who may step in, and the total it begins at (services/ad_control.py flow). */
  steps: Step[] = []; stepWho = ""; stepFrom = ""; stepIn = "";
  budget = ""; second = ""; over = ""; days = "3"; if = "cost"; then = "tell"; most: Record<"day" | "month", number | null> = { day: null, month: null }; mday = ""; mmonth = ""; brand: AdBrand = { must: [], never: [], sites: [], most: {} }; must = ""; never = ""; sites = ""; capC = ""; capN = ""; landP = ""; landC = "";
  constructor(private h: AdcHost) {}
  private who(id: string): string { return this.team.find((p) => p.id === id)?.name ?? id; }
  private role(id: string): string { return this.team.find((p) => p.id === id)?.role ?? "owner"; }
  private others(): boolean { return this.team.some((p) => adMayDecide(p.role, this.h.me, p.id)); }
  keep(who: string, what: AdcPast["what"], campaign: string, was: number, now: number, at = this.h.now(), tell = true): void { this.past.unshift({ n: ++this.n, who, at, what, campaign, was, now, undone: false }); if (tell) this.h.log("adcontrol.changed", { what, campaign }); }
  ask(who: string, what: AdcAsk["what"], campaign: string, name: string, was: number, now: number, run?: () => void, tell = true): void { this.asks.push({ n: ++this.n, who, what, campaign, name, was, now, ...(run ? { run } : {}) }); if (tell) this.h.log("adcontrol.asked", { what }); }
  /** Does starting with this much wait for a second person? */
  waits(total: number): boolean { return (adNeeds(this.role(this.h.me), total, this.line) || this.due(total).length > 0) && this.others(); }
  /** The steps a total of this size goes through; without any, one other person says yes. */
  private due(total: number): Step[] { return this.steps.filter((s) => total >= (s.from_minor ?? 0)); }
  private stepOf(a: AdcAsk): Step | undefined { return a.what === "line" ? undefined : this.due(a.now)[(a.yes ?? []).length]; }
  private may(a: AdcAsk): boolean {
    const s = this.stepOf(a); if (!s) return adMayDecide(this.role(this.h.me), a.who, this.h.me);
    return flowMayApprove(this.due(a.now), a.yes ?? [], a.who, this.h.me, this.h.me, s.role === a.who || Boolean(this.team.find((p) => p.id === s.role)?.away)).ok;
  }
  private stepsHtml(L: AdcLook): string {
    const { t, esc } = L, num = (n: number): string => new Intl.NumberFormat(L.locale).format(n), pick = (id: string, k: string, word: string, v: string, none: boolean): string => `<label class="sv-field" for="${id}"><span>${esc(t(word))}</span><select id="${id}" data-in="adp:o_c_${k}">${none ? `<option value="">${esc(t("adp_st_none"))}</option>` : ""}${this.team.filter((p) => p.role === "owner" || p.role === "manager").map((p) => `<option value="${esc(p.id)}"${p.id === v ? " selected" : ""}>${esc(p.name)}</option>`).join("")}</select></label>`;
    return `<h2>${esc(t("adp_st_title"))}</h2>${this.steps.length ? `<ol class="sv-rows">${this.steps.map((s, i) => `<li><span class="sv-main"><span class="sv-nm">${num(i + 1)}. <bdi data-names="off">${esc(this.who(s.role))}</bdi></span><span class="sv-sub">${esc(t("adp_st_from"))}: ${esc(L.money(s.from_minor ?? 0))}</span>${s.stand_in ? `<span class="sv-sub">${esc(t("adp_st_stand"))}: <bdi data-names="off">${esc(this.who(s.stand_in))}</bdi></span>` : ""}</span>${this.btn(L, `o_c_stepoff:${i}`, "adp_c_remove", this.who(s.role))}</li>`).join("")}</ol>` : ""}
      ${pick("adcStepWho", "stepwho", "adp_st_who", this.stepWho, false)}${this.field(L, "adcStepFrom", "adp_st_from", "stepfrom", this.stepFrom, "500.00", true)}${pick("adcStepIn", "stepin", "adp_st_stand", this.stepIn, true)}<p class="sv-btns">${this.btn(L, "o_c_step", "adp_st_add")}</p>`;
  }

  /** May this person start an ad in these countries? */
  covers(id: string, lands: readonly string[]): boolean { const mine = this.team.find((p) => p.id === id)?.lands; return !mine || lands.every((c) => mine.includes(c)); }
  // ---- drawing
  private btn(L: AdcLook, act: string, word: string, say = "", main = false): string { return `<button type="button" class="${main ? L.btn.primary : L.btn.secondary}" data-act="adp:${L.esc(act)}"${say ? ` aria-label="${L.esc(`${L.t(word)}: ${say}`)}"` : ""}>${L.esc(L.t(word))}</button>`; }
  private field(L: AdcLook, id: string, word: string, k: string, v: string, hint: string, money = false): string { return `<label class="sv-field" for="${id}"><span>${L.esc(L.t(word))}${money ? " ($)" : ""}</span><input class="text" id="${id}" data-in="adp:o_c_${k}" inputmode="${money ? "decimal" : "numeric"}" placeholder="${hint}" value="${L.esc(v)}" autocomplete="off"></label>`; }
  /** What waits for a second person, at the top of the list. */
  asksHtml(L: AdcLook): string {
    const { t, esc } = L; if (!this.asks.length) return "";
    return `<h2>${esc(t("adp_c_waits"))}</h2><ul class="sv-rows">${this.asks.map((a) => `<li><span class="sv-main"><span class="sv-nm" dir="auto" data-names="off">${esc(a.what === "line" ? t(a.name === "flow" ? "adp_st_title" : "adp_c_second") : a.name)}</span><span class="sv-sub">${a.what === "line" ? "" : `${esc(t("adp_all"))}: `}${esc(a.what === "line" && !a.now ? "–" : L.money(a.now))}${a.was ? ` · ${esc(t("adp_c_was", { n: L.money(a.was) }))}` : ""} · <bdi data-names="off">${esc(this.who(a.who))}</bdi></span></span>${this.may(a) ? `${this.btn(L, `o_c_yes:${a.n}`, "adp_c_yes", a.name)}${this.btn(L, `o_c_no:${a.n}`, "adp_c_no", a.name)}` : `<span class="sv-sub">${esc(this.stepOf(a) ? t("adp_st_waits", { name: this.who(this.stepOf(a)!.role) }) : t("adp_c_asked"))}</span>`}</li>`).join("")}</ul>`;
  }
  /** On a campaign's own page: a new budget, and who changed what. */
  campaignHtml(L: AdcLook, id: string, open: boolean): string {
    const { t, esc } = L, rows = this.past.filter((h) => h.campaign === id);
    return `${open ? `<div class="ad-budget">${this.field(L, "adcBudget", "adp_all", "budget", this.budget, (this.h.goal(id) / 100).toFixed(2), true)}<p class="sv-btns">${this.btn(L, `o_c_set:${id}`, "adp_save")}</p></div>` : ""}
      ${rows.length ? `<h3>${esc(t("adp_c_history"))}</h3><ul class="sv-rows">${rows.map((h) => `<li><span class="sv-main"><span class="sv-nm">${esc(h.what === "areas" ? t("adp_where") : h.what === "bid" ? t("adp_bd_title") : h.what === "count" ? t("adp_dt_counts") : h.what === "lead" ? t("adp_ld_title") : h.what === "words" ? t("adp_ch_one") : h.what === "last" ? `${t("adp_last")}: ${L.day(h.now)}` : h.what === "budget" ? `${t("adp_all")}: ${L.money(h.now)}` : t(h.now ? "adp_s_paused" : "adp_s_approved"))}</span><span class="sv-sub">${h.what === "budget" || h.what === "last" ? `${esc(t("adp_c_was", { n: h.what === "last" ? L.day(h.was) : L.money(h.was) }))} · ` : ""}<bdi data-names="off">${esc(this.who(h.who))}</bdi> · ${esc(L.day(Math.floor(h.at / 1440)))}</span></span>${open && !h.undone && h.what !== "areas" && h.what !== "bid" && h.what !== "count" && h.what !== "lead" && h.what !== "words" && h.what !== "last" && (h.what === "budget" ? this.h.goal(id) : Number(this.h.paused(id))) === h.now ? this.btn(L, `o_c_undo:${h.n}`, "adp_c_undo") : ""}</li>`).join("")}</ul>` : ""}`;
  }
  html(L: AdcLook): string {
    const { t, esc } = L, num = (n: number): string => new Intl.NumberFormat(L.locale).format(n), pick = (id: string, k: string, words: Readonly<Record<string, string>>, v: string, name = ""): string => `<select id="${id}" data-in="adp:o_c_${k}"${name ? ` aria-label="${esc(name)}"` : ""}>${Object.entries(words).map(([x, w]) => `<option value="${x}"${x === v ? " selected" : ""}>${esc(t(w))}</option>`).join("")}</select>`;
    return `<h2>${esc(t("adp_c_rules"))}</h2><p class="sv-note">${esc(t("adp_c_note"))}</p>${this.rules.length ? `<ul class="sv-rows">${this.rules.map((r) => `<li><span class="sv-main"><span class="sv-nm">${esc(t(ADC_IF[r.if]!))} ${esc(L.money(r.over))}</span><span class="sv-sub">${esc(t("adp_c_days"))}: ${num(r.days)} · ${esc(t(ADC_THEN[r.then]!))}</span></span>${this.btn(L, `o_c_drop:${r.n}`, "adp_c_remove")}</li>`).join("")}</ul>` : ""}
      <div class="ad-rule"><label class="sv-field" for="adcIf"><span>${esc(t("adp_c_add"))}</span>${pick("adcIf", "if", ADC_IF, this.if)}</label>${this.field(L, "adcOver", ADC_IF[this.if]!, "over", this.over, "5.00", true)}${this.field(L, "adcDays", "adp_c_days", "days", this.days, "3")}<label class="sv-field" for="adcThen"><span>${esc(t("adp_c_act"))}</span>${pick("adcThen", "then", ADC_THEN, this.then)}</label></div><p class="sv-btns">${this.btn(L, "o_c_add", "adp_c_add")}</p>
      <h2>${esc(t("adp_c_team"))}</h2><ul class="sv-rows">${this.team.map((p) => `<li><span class="sv-main"><span class="sv-nm" dir="auto" data-names="off">${esc(p.name)}</span>${this.steps.length ? `<label class="ad-tick" for="adcAway_${p.id}"><input type="checkbox" id="adcAway_${p.id}" data-act="adp:o_c_away:${p.id}"${p.away ? " checked" : ""}><span>${esc(t("adp_st_away"))}</span></label>` : ""}</span>${p.id === this.h.me ? `<span>${esc(t(ADC_ROLE[p.role]!))}</span>` : `<span class="ad-role">${pick(`adcR_${p.id}`, `role_${p.id}`, ADC_ROLE, p.role, p.name)}</span>`}</li>`).join("")}</ul>
      ${this.stepsHtml(L)}${this.field(L, "adcSecond", "adp_c_second", "second", this.second, "500.00", true)}<p class="sv-note">${esc(t("adp_c_second_h"))}</p><p class="sv-btns">${this.btn(L, "o_c_line", "adp_save")}</p>${this.field(L, "adcMday", "adp_pl_max_day", "mday", this.mday, "20.00", true)}${this.field(L, "adcMmonth", "adp_pl_max_month", "mmonth", this.mmonth, "300.00", true)}<p class="sv-note">${esc(t("adp_pl_max_h"))}</p><p class="sv-btns">${this.btn(L, "o_c_caps", "adp_save", t("adp_pl_max_day"))}</p><h2>${esc(t("adp_bl_title"))}</h2><p class="sv-note">${esc(t("adp_bl_h"))}</p>${([["adcMust", "adp_bl_must", "must", this.must], ["adcNever", "adp_bl_never", "never", this.never]] as const).map(([id, word, k, v]) => `<label class="sv-field" for="${id}"><span>${esc(t(word))}</span><textarea id="${id}" rows="2" data-in="adp:o_c_${k}" data-draft="adp:o_c_${k}" placeholder="${esc(t("adp_x_bread"))}">${esc(v)}</textarea></label>`).join("")}<p class="sv-btns">${this.btn(L, "o_c_lock", "adp_save", t("adp_bl_title"))}</p>${this.locksHtml(L)}`;
  }
  /** The websites an ad may open, the most that runs in one country, and who works in which country. */
  private locksHtml(L: AdcLook): string {
    const { t, esc } = L, all = [...this.h.lands()].map((c): [string, string] => [c, L.country(c)]).sort((x, y) => x[1].localeCompare(y[1], L.locale)), pick = (id: string, k: string, word: string, v: string, opts: readonly (readonly [string, string])[]): string => `<label class="sv-field" for="${id}"><span>${esc(t(word))}</span><select id="${id}" data-in="adp:o_c_${k}">${opts.map(([x, n]) => `<option value="${esc(x)}"${x === v ? " selected" : ""}>${esc(n)}</option>`).join("")}</select></label>`;
    this.capC ||= all[0]?.[0] ?? ""; this.landC ||= all[0]?.[0] ?? ""; const caps = Object.entries(this.brand.most), team = this.team.filter((p) => p.role !== "owner"), row = (main: string, sub: string, btn: string): string => `<li><span class="sv-main"><span class="sv-nm" dir="auto">${main}</span><span class="sv-sub">${sub}</span></span>${btn}</li>`;
    return `<h2>${esc(t("adp_lk_sites"))}</h2><p class="sv-note">${esc(t("adp_lk_sites_h"))}</p><label class="sv-field" for="adcSites"><span>${esc(t("adp_se_lines"))}</span><textarea id="adcSites" rows="2" dir="ltr" data-in="adp:o_c_sites" data-draft="adp:o_c_sites" placeholder="bakery.example">${esc(this.sites)}</textarea></label><p class="sv-btns">${this.btn(L, "o_c_sitesave", "adp_save", t("adp_lk_sites"))}</p>
      <h2>${esc(t("adp_lk_most"))}</h2><p class="sv-note">${esc(t("adp_lk_most_h"))}</p>${caps.length ? `<ul class="sv-rows">${caps.map(([c, n]) => row(esc(L.country(c)), esc(L.money(n)), this.btn(L, `o_c_capoff:${c}`, "adp_c_remove", L.country(c)))).join("")}</ul>` : ""}<div class="ad-rule">${pick("adcCapC", "capc", "adp_country", this.capC, all)}${this.field(L, "adcCapN", "adp_all", "capn", this.capN, "500.00", true)}</div><p class="sv-btns">${this.btn(L, "o_c_cap", "adp_lk_set")}</p>
      ${team.length ? `<h2>${esc(t("adp_lk_who"))}</h2><p class="sv-note">${esc(t("adp_lk_who_h"))}</p><ul class="sv-rows">${team.map((p) => row(`<bdi data-names="off">${esc(p.name)}</bdi>`, esc(p.lands ? p.lands.map(L.country).join(", ") : t("adp_lk_every")), p.lands ? this.btn(L, `o_c_landoff:${p.id}`, "adp_lk_every", p.name) : "")).join("")}</ul><div class="ad-rule">${pick("adcLandP", "landp", "adp_lk_person", this.landP || team[0]!.id, team.map((p) => [p.id, p.name] as const))}${pick("adcLandC", "landc", "adp_country", this.landC, all)}</div><p class="sv-btns">${this.btn(L, "o_c_land", "adp_wd_add")}</p>` : ""}`;
  }


  /** A new budget for one of many: "" done, "asked" when a second person or the steps come first, else why not. */
  budgetTo(id: string, total: number): "" | "asked" | "spent" {
    const was = this.h.goal(id); if (total === was) return ""; if ((adNeeds(this.role(this.h.me), total - was, this.line) || (total > was && this.due(total).length > 0)) && this.others()) { this.ask(this.h.me, "budget", id, this.h.campaign(id), was, total); return "asked"; }
    if (this.h.resize(id, total)) return "spent"; this.keep(this.h.me, "budget", id, was, total); return "";
  }
  // ---- pressing and typing
  input(w: string, v: string): "redraw" | "typed" {
    const k = w.slice(4); if (k === "stepwho") this.stepWho = v; else if (k === "stepfrom") this.stepFrom = v; else if (k === "stepin") this.stepIn = v; else if (k === "budget") this.budget = v; else if (k === "second") this.second = v; else if (k === "mday") this.mday = v; else if (k === "mmonth") this.mmonth = v; else if (k === "must") this.must = v; else if (k === "never") this.never = v; else if (k === "sites") this.sites = v; else if (k === "capc") this.capC = v; else if (k === "capn") this.capN = v; else if (k === "landp") this.landP = v; else if (k === "landc") this.landC = v; else if (k === "over") this.over = v; else if (k === "days") this.days = v; else if (k === "then") this.then = v;
    else if (k === "if") { this.if = v; return "redraw"; }
    else if (k.startsWith("role_")) { const p = this.team.find((x) => x.id === k.slice(5)); if (p && ADC_ROLE[v]) { p.role = v; this.h.log("adcontrol.changed", { what: "role" }); } return "redraw"; }
    return "typed";
  }
  /** "" done, a word to say, or [field, word, values] for something wrong; null when the act is not one of these. */
  act(w: string, v: string, money: (n: number) => string): "" | string | [string, string, Record<string, string>] | null {
    const n = Number(v);
    if (w === "o_c_set") {
      const total = this.h.cents(this.budget), was = this.h.goal(v); if (total < this.h.least) return ["adcBudget", "adp_e_least", { n: money(this.h.least) }]; if (total === was) { this.h.resize(v, total); return ""; }
      if (adNeeds(this.role(this.h.me), total - was, this.line) && this.others()) { this.ask(this.h.me, "budget", v, this.h.campaign(v), was, total); this.budget = ""; return "adp_c_asked"; }
      if (this.h.resize(v, total)) return ["adcBudget", "adp_c_spent", {}]; this.keep(this.h.me, "budget", v, was, total); this.budget = ""; return "adp_ok_kept";
    }
    if (w === "o_c_undo") {
      const h = this.past.find((x) => x.n === n); if (!h || h.undone) return "";
      if (h.what === "budget") { if (adNeeds(this.role(this.h.me), h.was - h.now, this.line) && this.others()) { this.ask(this.h.me, "budget", h.campaign, this.h.campaign(h.campaign), h.now, h.was); return "adp_c_asked"; } if (this.h.resize(h.campaign, h.was)) return "adp_c_spent"; } else this.h.pause(h.campaign, Boolean(h.was));
      h.undone = true; this.keep(this.h.me, h.what, h.campaign, h.now, h.was); return "adp_ok_kept";
    }
    if (w === "o_c_yes" || w === "o_c_no") {
      const a = this.asks.find((x) => x.n === n); if (!a || !this.may(a)) return ""; if (w === "o_c_yes" && this.stepOf(a)) { a.yes = [...(a.yes ?? []), { who: this.h.me }]; if (this.stepOf(a)) { this.h.log("adcontrol.stepped", { step: a.yes.length }); return "adp_ok_kept"; } }
      this.asks = this.asks.filter((x) => x !== a); this.h.log("adcontrol.decided", { yes: w === "o_c_yes" }); if (w === "o_c_no") return "";
      if (a.what !== "budget") a.run?.(); else if (this.h.goal(a.campaign) !== a.was || this.h.resize(a.campaign, a.now)) return "adp_c_spent"; else this.keep(a.who, "budget", a.campaign, a.was, a.now); return "adp_ok_kept";
    }
    if (w === "o_c_away") { const p = this.team.find((x) => x.id === v); if (p) { p.away = !p.away; this.h.log("adcontrol.changed", { what: "away" }); } return ""; }
    if (w === "o_c_stepoff" || w === "o_c_step") {
      let next = this.steps.filter((_, i) => String(i) !== v);
      if (w === "o_c_step") { const from = this.stepFrom.trim() ? this.h.cents(this.stepFrom) : 0, who = this.stepWho || (this.team.find((p) => p.role === "owner")?.id ?? ""); if (from < 0) return ["adcStepFrom", "adp_e_number", {}]; next = [...this.steps, { role: who, from_minor: from, stand_in: this.stepIn && this.stepIn !== who ? this.stepIn : null }]; }
      const set = (): void => { this.steps = next; this.h.log("adcontrol.changed", { what: "flow" }); }; this.stepFrom = this.stepIn = "";
      if (this.steps.length && this.others()) { this.ask(this.h.me, "line", "", "flow", 0, 0, set); return "adp_c_asked"; } set(); return "adp_ok_kept";                       // changing steps that stand needs a second person too
    }
    if (w === "o_c_add") {
      const r: AdRule = { if: this.if, over: this.h.cents(this.over), days: /^\d+$/.test(this.days.trim()) ? Number(this.days) : 0, then: this.then }, bad = adRuleWrong(r);
      if (bad.includes("over")) return ["adcOver", "adp_e_least", { n: money(1) }]; if (bad.includes("days")) return ["adcDays", "adp_e_number", {}];
      this.rules.push({ ...r, n: ++this.n }); this.over = ""; this.h.log("adcontrol.changed", { what: "rule" }); return "adp_ok_kept";
    }
    if (w === "o_c_lock") { this.brand = { ...this.brand, must: adBrandWords(this.must), never: adBrandWords(this.never) }; this.h.log("adworld.locked", { words: this.brand.must.length + this.brand.never.length }); return "adp_ok_kept"; }
    if (w === "o_c_sitesave") {
      const typed = this.sites.split("\n").map((x) => x.trim()).filter(Boolean), sites = [...new Set(typed.map(adSiteHost))]; if (sites.includes("")) return ["adcSites", "adp_rd_bad_site", {}];
      this.brand = { ...this.brand, sites }; this.sites = sites.join("\n"); this.h.log("adworld.locked", { sites: sites.length }); return "adp_ok_kept";
    }
    if (w === "o_c_cap" || w === "o_c_capoff") {
      const most = { ...this.brand.most }, c = w === "o_c_capoff" ? v : this.capC, n_ = this.h.cents(this.capN); if (w === "o_c_capoff") delete most[c]; else { if (n_ < this.h.least) return ["adcCapN", "adp_e_least", { n: money(this.h.least) }]; most[c] = n_; this.capN = ""; }
      this.brand = { ...this.brand, most }; this.h.log("adworld.locked", { countries: Object.keys(most).length }); return "adp_ok_kept";
    }
    if (w === "o_c_land" || w === "o_c_landoff") {
      const team = this.team.filter((p) => p.role !== "owner"), p = team.find((x) => x.id === (w === "o_c_landoff" ? v : this.landP || team[0]?.id)), c = this.landC; if (!p || (w === "o_c_land" && !c)) return "";
      if (w === "o_c_landoff") delete p.lands; else p.lands = [...new Set([...(p.lands ?? []), c])]; this.h.log("adcontrol.changed", { what: "countries" }); return "adp_ok_kept";
    }
    if (w === "o_c_caps") {
      const read = (s: string): number | null => (s.trim() ? this.h.cents(s) : null), d = read(this.mday), m = read(this.mmonth); if (d !== null && d < this.h.least) return ["adcMday", "adp_e_least", { n: money(this.h.least) }]; if (m !== null && m < this.h.least) return ["adcMmonth", "adp_e_least", { n: money(this.h.least) }];
      this.most = { day: d, month: m }; this.h.caps(d, m); this.h.log("adcontrol.changed", { what: "caps" }); return "adp_ok_kept";
    }
    if (w === "o_c_drop") { this.rules = this.rules.filter((r) => r.n !== n); return ""; }
    if (w === "o_c_line") { const c = this.second.trim() ? this.h.cents(this.second) : null; if (c !== null && c < 1) return ["adcSecond", "adp_e_least", { n: money(1) }]; if (this.line !== null && (c === null || c > this.line) && this.others()) { this.ask(this.h.me, "line", "", "", this.line, c ?? 0, () => { this.line = c; }); return "adp_c_asked"; }   // looser needs a second person too
      this.line = c; this.h.log("adcontrol.changed", { what: "line" }); return "adp_ok_kept"; }
    return null;
  }
}

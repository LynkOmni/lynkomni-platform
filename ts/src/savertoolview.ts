/** LynkSaver for a business's own customers on screen (SAVER everywhere, parts 4, 7, 8 and 11; app.lynkomni.com/business/saver): the
 *  discounts a business sets, their steps, what they do to its profit and LynkOmni's share before the yes, and a basket to try. Drawn
 *  only here from ts/src/savertool.ts. Words live in web/saver (prefix sx_). A later part of the page. The host binds data-act
 *  (sx:...) and data-in (sx:...). */
import { SAVER_AREAS } from "./savertool.generated.js";
import { SAVER_REGISTER } from "./saver.generated.js";
import { LiveSaver, saverPrint, stStart, stTurn, type StEffect, type StKept, type StLine, type StRule } from "./savertool.js";
import type { SvTier } from "./saver.js";
import { noticeHtml } from "./errorbox.js";
import { sampleRate } from "./samplefx.js";
import { glDecimals } from "./glcore.js";

export interface SxThing { id: string; name: string; price: number; cost: number; /** The group it belongs to, and that group's name. */ group?: string; groupName?: string }
export interface SxLook { t: (k: string, v?: Record<string, string | number>) => string; money: (minor: number) => string; locale: string; today: string; may: boolean; label: (family: string) => string; esc: (s: string) => string; per: number; btn?: string; ghost?: string }
type SxField = "name" | "from" | "to" | "least" | "margin" | "ceilDay" | "ceilMonth";
interface SxDraft { id: string; area: string; by: "item" | "group"; guard: boolean; which: "all" | "only" | "not"; picked: string[]; branches: string[]; steps: [string, string][]; text: Record<SxField, string>; bad: string[] }
/** Each thing that can be wrong, and the words that say how to put it right. */
const SX_WRONG: Readonly<Record<string, string>> = { no_steps: "sx_p_steps", steps_must_rise: "sx_p_steps", too_many_steps: "sx_p_steps", least_share_out_of_range: "sx_p_least", step_and_least_share_above_one: "sx_p_sum", no_name: "sx_p_name", plan_rules: "sx_p_plan", dates_turned: "sx_p_dates", not_whole: "sx_p_whole", ceilings_turned: "sx_p_ceil", not_allowed: "sx_owner" };

/** Three discounts to start from; each is changed and its effect seen like any other. */
const SX_READY: readonly { word: string; steps: readonly (readonly [number, number])[] }[] = [{ word: "sx_rd_full", steps: [[3, 500], [5, 1000], [8, 1500]] }, { word: "sx_rd_pair", steps: [[2, 500]] }, { word: "sx_name_hint", steps: [[3, 800]] }];

/** The ceiling of LynkOmni's share in the business's own money; null where no rate is known, and then no share is taken at all. */
function sxCeiling(cur: string): number | null { const c = SAVER_REGISTER.cut.ceiling_usd_cents; if (cur === "USD") return c; const q = sampleRate("USD", cur, (x) => glDecimals(x) ?? 2); return q ? Number((BigInt(c) * BigInt(q[0])) / BigInt(q[1])) : null; }

export class SaverTool {
  E: LiveSaver; edit: SxDraft | null = null; effect: { id: string; x: StEffect } | null = null; basket: string[] = []; saved = false; /** Shops asked to one offer: asked, or yes once that shop itself said so. */ joint: Record<string, "asked" | "yes"> = {}; shops: readonly { id: string; name: string }[] = []; /** The business's own branches, and what the list shows. */ branches: readonly { id: string; name: string }[] = []; find = ""; show: "" | "on" | "off" = ""; with: Record<string, string> = {}; days = "14"; bad = ""; private demo = false;
  constructor(readonly things: readonly SxThing[], readonly areas: readonly string[], readonly tier: SvTier, private samples: readonly (readonly string[])[], readonly currency: string, country = "") { this.E = new LiveSaver({ country, tier, practice: true, role: () => "owner", ceiling: sxCeiling(currency) }); this.basket = things.slice(0, 3).map((x) => x.id); }
  private lines(ids: readonly string[]): StLine[] { return ids.map((id) => this.things.find((x) => x.id === id)).filter((x): x is SxThing => !!x).map((x) => ({ id: x.id, price: x.price, cost: x.cost, ...(x.group ? { group: x.group } : {}) })); }
  private pct(L: SxLook, bps: number): string { return new Intl.NumberFormat(L.locale, { style: "percent", maximumFractionDigits: 2 }).format(bps / 10_000); }
  private date(L: SxLook, d: string): string { return new Intl.DateTimeFormat(L.locale, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`)); }
  private draft(r: StRule, per: number): SxDraft { const n = (x: number, by = 100): string => (x ? String(x / by) : ""); return { id: r.id, area: r.area, by: r.by, guard: r.guard, which: r.only.length ? "only" : r.not.length ? "not" : "all", picked: [...(r.only.length ? r.only : r.not)], branches: [...r.branches], steps: r.steps.map(([a, b]) => [String(a), n(b)]), bad: [], text: { name: r.name, from: r.from, to: r.to, least: n(r.least), margin: n(r.margin), ceilDay: n(r.ceilDay, per), ceilMonth: n(r.ceilMonth, per) } }; }
  /** What was typed, as whole numbers; anything else is said, never guessed. */
  private rule(d: SxDraft, per: number): StRule {
    const n = (s: string, by: number): number => { const x = s.trim(); return !x ? 0 : /^\d{1,9}([.,]\d{1,2})?$/.test(x) ? Math.round(Number(x.replace(",", ".")) * by) : NaN; }, T = d.text;
    return { id: d.id, name: T.name.trim(), area: d.area, by: d.by, steps: d.steps.map(([a, b]) => [n(a, 1), n(b, 100)] as const), least: n(T.least, 100), guard: d.guard, margin: n(T.margin, 100), only: d.which === "only" ? d.picked : [], not: d.which === "not" ? d.picked : [], from: T.from, to: T.to, branches: d.branches, ceilDay: n(T.ceilDay, per), ceilMonth: n(T.ceilMonth, per) };
  }
  /** Typing keeps its place: the value is kept and nothing is drawn again. True when the host should draw. */
  input(k: string, v: string): boolean {
    const d = this.edit, [, what = "", i = "", j = ""] = k.split(":"); if (what === "find") { this.find = v; return true; } if (what === "show") { this.show = v === "on" || v === "off" ? v : ""; return true; } if (what === "with") { this.with[i] = v; return false; } if (what === "days") { this.days = v; return false; } if (!d) return false;
    if (what === "which") { d.which = v === "only" || v === "not" ? v : "all"; return true; } if (what === "pick" || what === "branch") { const l = what === "pick" ? d.picked : d.branches, at = l.indexOf(i); if (v === "true" && at < 0) l.push(i); else if (v !== "true" && at >= 0) l.splice(at, 1); return false; } if (what === "by") { const by = v === "group" ? "group" : "item"; if (by !== d.by) d.picked = []; d.by = by; return true; }
    if (what === "step") { const s = d.steps[Number(i)]; if (s) s[j === "1" ? 1 : 0] = v; } else if (what === "area" && this.areas.includes(v)) d.area = v; else if (what === "guard") d.guard = v === "true"; else if (what in d.text) d.text[what as SxField] = v; else return false;
    return false;
  }
  act(a: string, L: SxLook): boolean {
    const [k, what = "", id = ""] = a.split(":"); if (k !== "sx") return false; const E = this.E, r = E.rules.find((x) => x.id === id), who = "me";
    if (what === "thing") { this.basket = this.basket.includes(id) ? this.basket.filter((x) => x !== id) : [...this.basket, id]; return true; }
    if (!L.may) return true; this.saved = false; this.bad = "";
    if (what === "new") { const area = this.areas[0]!; this.effect = null; this.edit = this.draft({ ...stStart(area, E.newId(), "") }, L.per); }
    else if (what === "ready") { const x = SX_READY[Number(id)]; if (x) { this.effect = null; this.edit = this.draft({ ...stStart(this.areas[0]!, E.newId(), L.t(x.word)), steps: x.steps }, L.per); } }
    else if (what === "again" && r) { const bad = E.copy(L.today, who, id, `${r.name} 2`.slice(0, 60)); if (bad.length) this.bad = SX_WRONG[bad[0]!] ?? "sx_p_whole"; else this.edit = this.draft(E.rules[E.rules.length - 1]!, L.per); }
    else if (what === "compare" && r) { if (E.compare(L.today, who, id, this.with[id] ?? this.others(r)[0]?.id ?? "", Number(this.days))) this.bad = "sx_cmp_plan"; }
    else if (what === "cmpend") E.endCompare(L.today, who);
    else if (what === "change" && r) { this.effect = null; this.edit = this.draft(r, L.per); }
    else if (what === "more" && this.edit) this.edit.steps.push(["", ""]); else if (what === "less" && this.edit) this.edit.steps.pop();
    else if (what === "cancel") { this.edit = null; this.effect = null; }
    else if (what === "save" && this.edit) { const rule = this.rule(this.edit, L.per); this.edit.bad = rule.steps.some(([x, y]) => !Number.isSafeInteger(x) || !Number.isSafeInteger(y)) || !Number.isSafeInteger(rule.least) ? ["not_whole"] : E.keep(L.today, who, rule); if (!this.edit.bad.length) { this.edit = null; this.saved = true; } }
    else if (what === "effect" && r) { const x = E.effect(L.today, who, id, this.samples.map((s) => this.lines(s))); this.effect = x ? { id, x } : null; }
    else if (what === "ask" && this.shops.some((x) => x.id === id)) this.joint[id] = "asked"; else if (what === "apart") delete this.joint[id];
    else if (what === "yes" && r) { if (!E.switchOn(L.today, who, id, E.fullRate(r.area))) this.effect = null; }
    else if (what === "off") E.switchOff(L.today, who, id); else if (what === "remove") { E.remove(L.today, who, id); if (this.effect?.id === id) this.effect = null; }
    return true;
  }
  private b(L: SxLook, act: string, word: string, main = false): string { return `<button type="button" class="${main ? L.btn ?? "btn" : L.ghost ?? "btn ghost"}" data-act="sx:${L.esc(act)}">${L.esc(L.t(word))}</button>`; }
  private steps(L: SxLook, r: StRule): string { return `<ul class="sx-steps" data-order="fixed" data-why="time_size">${r.steps.map(([n, bps]) => `<li>${L.esc(L.t("sx_step", { n: new Intl.NumberFormat(L.locale).format(n), pct: this.pct(L, bps) }))}</li>`).join("")}</ul>`; }
  private field(L: SxLook, k: SxField, word: string, o: { hint?: string; type?: string } = {}): string { return `<label class="sx-field"><span>${L.esc(L.t(word))}</span><input type="${o.type ?? "text"}"${o.type ? "" : ` inputmode="${k === "name" ? "text" : "decimal"}"`} data-in="sx:${k}" aria-label="${L.esc(L.t(word))}" value="${L.esc(this.edit!.text[k])}"${o.hint ? ` placeholder="${L.esc(o.hint)}"` : ""}${k === "name" ? ' maxlength="60"' : ""}></label>`; }
  private form(L: SxLook): string {
    const d = this.edit!, e = L.esc, t = L.t, num = (s: string): string => new Intl.NumberFormat(L.locale).format(Number(s)), T = SAVER_REGISTER.tool.tiers[this.tier];
    const bad = [...new Set(d.bad.map((x) => SX_WRONG[x] ?? "sx_p_whole"))].map((w) => noticeHtml(t, { level: "error", text: t(w, { n: num(String(T.rules ?? 0)) }), how: t("sx_p_how") })).join("");
    return `<div class="pl-ask sx-form" data-item="form">${bad}<div class="sx-grid">${this.field(L, "name", "sx_name", { hint: t("sx_name_hint") })}
      <label class="sx-field"><span>${e(t("sx_area"))}</span><select data-in="sx:area">${this.areas.map((a) => `<option value="${e(a)}"${a === d.area ? " selected" : ""}>${e(L.label(a.split(".")[0]!))}</option>`).join("")}</select></label>
      <label class="sx-field"><span>${e(t("sx_counts"))}</span><select data-in="sx:by"><option value="item"${d.by === "item" ? " selected" : ""}>${e(t("sx_by_item"))}</option><option value="group"${d.by === "group" ? " selected" : ""}>${e(t("sx_by_group"))}</option></select></label></div>
      ${this.partHtml(L, d)}<table class="pl-bill sx-in"><thead><tr><th scope="col">${e(t("sx_from_n"))}</th><th scope="col">${e(t("sx_off_up"))}</th></tr></thead><tbody>${d.steps.map(([a, b], i) => `<tr><td><input inputmode="numeric" data-in="sx:step:${i}:0" value="${e(a)}" placeholder="${num("3")}" aria-label="${e(t("sx_from_n"))}"></td><td><input inputmode="decimal" data-in="sx:step:${i}:1" value="${e(b)}" placeholder="${num("5")}" aria-label="${e(t("sx_off_up"))}"></td></tr>`).join("")}</tbody></table>
      <p class="pl-acts">${d.steps.length < SAVER_REGISTER.tool.most_steps ? this.b(L, "more", "sx_add_step") : ""}${d.steps.length > 1 ? this.b(L, "less", "sx_less_step") : ""}</p>
      <label class="sx-check"><input type="checkbox" data-in="sx:guard"${d.guard ? " checked" : ""}><span>${e(t("sx_guard"))}</span></label>
      <details class="pl-why"${d.bad.length ? " open" : ""}><summary>${e(t("sx_more"))}</summary><div class="sx-grid">${this.field(L, "least", "sx_least", { hint: num("25") })}${this.field(L, "margin", "sx_margin", { hint: num("10") })}${this.field(L, "from", "sx_first_day", { type: "date" })}${this.field(L, "to", "sx_last_day", { type: "date" })}${this.field(L, "ceilDay", "sx_ceil_day", { hint: num("50") })}${this.field(L, "ceilMonth", "sx_ceil_month", { hint: num("500") })}</div>${this.branchHtml(L, d)}</details>
      <p class="pl-acts">${this.b(L, "save", "sx_save", true)}${this.b(L, "cancel", "sb_not_now")}</p></div>`;
  }
  private ticks(L: SxLook, what: string, l: readonly { id: string; name: string }[], on: readonly string[]): string { return `<div class="sx-ticks" role="group">${[...l].sort((a, b) => a.name.localeCompare(b.name, L.locale)).map((x) => `<label class="sx-check"><input type="checkbox" data-in="sx:${what}:${L.esc(x.id)}"${on.includes(x.id) ? " checked" : ""}><span dir="auto">${L.esc(x.name)}</span></label>`).join("")}</div>`; }
  /** Which goods, or groups of goods, take part. */
  private partHtml(L: SxLook, d: SxDraft): string {
    const t = L.t, e = L.esc, groups = [...new Map(this.things.filter((x) => x.group).map((x) => [x.group!, { id: x.group!, name: x.groupName ?? x.group! }])).values()], l = d.by === "group" ? groups : this.things; if (!l.length) return "";
    return `<label class="sx-field"><span>${e(t("sx_which"))}</span><select data-in="sx:which">${([["all", "ho_pays_all"], ["only", "sx_only"], ["not", "sx_not"]] as const).map(([v, w]) => `<option value="${v}"${d.which === v ? " selected" : ""}>${e(t(w))}</option>`).join("")}</select></label>${d.which === "all" ? "" : this.ticks(L, "pick", l, d.picked)}`;
  }
  private branchHtml(L: SxLook, d: SxDraft): string { if (this.branches.length < 2) return ""; const t = L.t, e = L.esc, able = SAVER_REGISTER.tool.tiers[this.tier].branches; return `<p><strong>${e(t("of_page_cht_branches"))}</strong></p><p class="pl-small">${e(t(able ? "sx_everywhere" : "sx_branch_plan"))}</p>${able ? this.ticks(L, "branch", this.branches, d.branches) : ""}`; }
  private others(r: StKept): StKept[] { return this.E.rules.filter((x) => x.id !== r.id && x.on && x.area === r.area); }
  /** How a discount did in the last 30 days, what is told when it brings nothing, and comparing it with another one. */
  private doneHtml(L: SxLook, r: StKept): string {
    const t = L.t, e = L.esc, E = this.E, n = (v: number): string => new Intl.NumberFormat(L.locale).format(v), back = new Date(Date.parse(`${L.today}T00:00:00Z`) - 29 * 86_400_000).toISOString().slice(0, 10), s = E.stat(r.id, back, L.today), w = E.nudge(r.id, L.today), o = this.others(r), T = E.trial, row = (k: string, v: string): string => `<div><dt>${e(t(k))}</dt><dd>${e(v)}</dd></div>`;
    const cmp = !r.on || !L.may || !o.length || T ? "" : !E.mayTry() ? `<p class="pl-small">${e(t("sx_cmp_plan"))}</p>` : `<details class="pl-why"><summary>${e(t("ln_compare"))}</summary><p>${e(t("sx_cmp_lead"))}</p><div class="sx-grid"><label class="sx-field"><span>${e(t("sx_cmp_with"))}</span><select data-in="sx:with:${e(r.id)}">${o.map((x) => `<option value="${e(x.id)}"${this.with[r.id] === x.id ? " selected" : ""}>${e(x.name)}</option>`).join("")}</select></label><label class="sx-field"><span>${e(t("dq_long"))}</span><select data-in="sx:days" data-order="fixed" data-why="time_size">${SAVER_REGISTER.tool.trial_lengths.map((d) => `<option value="${d}"${this.days === String(d) ? " selected" : ""}>${e(t("so_days", { n: n(d) }))}</option>`).join("")}</select></label></div><p class="pl-acts">${this.b(L, `compare:${r.id}`, "acl_w_start", true)}</p></details>`;
    return `${w ? noticeHtml(t, { level: "warning", text: t("sx_worth", { n: n(w.days), amount: L.money(w.given) }), how: t("sx_worth_how") }) : ""}<details class="pl-why"><summary>${e(t("ppl_results"))} · ${e(t("hf_month"))}</summary>${s.orders ? `<dl class="pl-sum">${row("c3_orders", n(s.orders))}${row("sx_pays", L.money(s.paid))}${row("sx_given", L.money(s.given))}${row("sx_cut", L.money(s.cut))}${s.profit === null ? "" : row("of_profit", L.money(s.profit))}</dl>` : `<p>${e(t("sx_res_none"))}</p>`}</details>${cmp}`;
  }
  /** The comparison that runs or has ended. Nothing is chosen by itself. */
  private trialHtml(L: SxLook): string {
    const E = this.E, T = E.trial, x = E.compared(L.today); if (!T || !x) return ""; const t = L.t, e = L.esc, name = (id: string): string => E.rules.find((r) => r.id === id)?.name ?? "", turn = stTurn(T, L.today), n = (v: number): string => new Intl.NumberFormat(L.locale).format(v), last = new Date(Date.parse(`${T.from}T00:00:00Z`) + (T.days - 1) * 86_400_000).toISOString().slice(0, 10), W = x.better, p = (k: "a" | "b"): string => L.money(x[k].profit ?? 0);
    return `<div class="pl-ask" data-item="compare"><h3>${e(t("ln_compare"))}</h3><p>${e(t("sx_cmp_lead"))}</p><table class="pl-bill"><thead><tr><th scope="col">${e(t("sx_name"))}</th><th scope="col">${e(t("c3_orders"))}</th><th scope="col">${e(t("of_profit"))}</th></tr></thead><tbody>${(["a", "b"] as const).map((k) => `<tr><td dir="auto">${e(name(T[k]))}</td><td>${n(x[k].orders)}</td><td>${e(x[k].profit === null ? "–" : p(k))}</td></tr>`).join("")}</tbody></table>
      <p><strong>${e(W === "few" ? t("sx_cmp_few") : W === "same" ? t("sx_cmp_even") : t("sx_cmp_better", { name: name(T[W]), a: p(W), b: p(W === "a" ? "b" : "a") }))}</strong></p><p class="pl-small">${turn ? `${e(t("sx_cmp_today", { name: name(T[turn]) }))} · ` : ""}${e(t("pp_s_until", { date: this.date(L, last) }))}</p>${L.may ? `<p class="pl-acts">${this.b(L, "cmpend", "khp_stop")}</p>` : ""}</div>`;
  }
  /** What it does to the profit and what LynkOmni takes, before the yes. */
  private effectHtml(L: SxLook, r: StKept): string {
    if (this.effect?.id !== r.id || r.seen !== saverPrint(r)) return ""; const x = this.effect.x, t = L.t, e = L.esc, n = (v: number): string => new Intl.NumberFormat(L.locale).format(v);
    const row = (w: string, v: number, strong = false): string => `<div><dt>${e(t(w))}</dt><dd>${strong ? "<strong>" : ""}${e(L.money(v))}${strong ? "</strong>" : ""}</dd></div>`;
    return `<div class="pl-ask" data-item="effect"><h3>${e(t("sx_effect_title"))}</h3><p>${e(t("sx_sales", { n: n(x.sales), m: n(x.touched) }))}</p><dl class="pl-sum">${row("sx_given", x.given)}${row("sx_cut", x.cut)}${x.costKnown ? `${row("sx_before", x.profitBefore)}${row("sx_after", x.profitAfter, true)}` : ""}</dl><p>${e(t("sx_cut_says", { pct: this.pct(L, this.E.fullRate(r.area)) }))}</p><p class="pl-small">${e(t("sx_free_days", { n: n(SAVER_REGISTER.cut.free_days) }))} ${e(t("sx_examples"))}</p><p class="pl-acts">${this.b(L, `yes:${r.id}`, "sx_yes", true)}${this.b(L, "cancel", "sb_not_now")}</p></div>`;
  }
  private whereHtml(L: SxLook, r: StKept): string { const name = (id: string): string => this.things.find((x) => x.id === id)?.name ?? this.things.find((x) => x.group === id)?.groupName ?? id, l = (r.only.length ? r.only : r.not).map(name).join(", "), b = r.branches.map((x) => this.branches.find((y) => y.id === x)?.name ?? x).join(", "); return `${l ? `<p class="pl-small">${L.esc(L.t(r.only.length ? "sx_only" : "sx_not"))}: <span dir="auto">${L.esc(l)}</span></p>` : ""}${b ? `<p class="pl-small">${L.esc(L.t("of_page_cht_branches"))}: <span dir="auto">${L.esc(b)}</span></p>` : ""}`; }
  private ruleHtml(L: SxLook, r: StKept): string {
    const e = L.esc;
    return `<li class="pl-row" data-item="${e(r.id)}"><div class="sx-top"><span class="pl-name"><strong>${e(r.name)}</strong><small>${e(L.label(r.area.split(".")[0]!))}</small></span><span class="sx-state${r.on ? " on" : ""}">${e(r.on ? L.t("sx_on", { date: this.date(L, r.since) }) : L.t("sx_off"))}</span></div>${this.steps(L, r)}
      ${L.may ? `<p class="pl-acts">${r.on ? this.b(L, `off:${r.id}`, "sx_switch_off") : this.b(L, `effect:${r.id}`, "sx_effect", true)}${this.b(L, `change:${r.id}`, "sx_change")}${this.b(L, `again:${r.id}`, "sx_again")}${this.b(L, `remove:${r.id}`, "sx_remove")}</p>` : ""}${this.whereHtml(L, r)}${this.edit?.id === r.id ? "" : this.doneHtml(L, r)}${this.edit?.id === r.id ? this.form(L) : this.effectHtml(L, r)}</li>`;
  }
  /** A basket to try with the discounts that are on; nothing is sold. The newest discount is tried when none is on yet. */
  private tryHtml(L: SxLook): string {
    const t = L.t, e = L.esc, on = this.E.rules.some((r) => r.on), last = this.E.rules[this.E.rules.length - 1]; if (!last) return "";
    const X = new LiveSaver({ ...this.E.o }); X.rules = (on ? this.E.rules : [last]).map((r) => ({ ...r, on: on ? r.on : true })); X.first = this.E.first; const q = X.quote(L.today, "", this.lines(this.basket)), row = (w: string, v: number, big = false): string => `<div><dt>${e(t(w))}</dt><dd>${big ? "<strong>" : ""}${e(L.money(v))}${big ? "</strong>" : ""}</dd></div>`;
    return `<h2 data-item="try">${e(t("sx_try"))}</h2><p>${e(t("sx_try_lead"))}</p><div class="sx-things" role="group" aria-label="${e(t("sx_try"))}">${this.things.map((x) => `<button type="button" data-act="sx:thing:${e(x.id)}" aria-pressed="${this.basket.includes(x.id)}"><b>${e(x.name)}</b><small>${e(L.money(x.price))}</small></button>`).join("")}</div>
      <dl class="pl-sum" aria-live="polite">${row("sb_normal", q.normal)}${row("sx_they_save", q.saved)}${row("sx_pays", q.pay, true)}${row("sx_cut", q.cut)}${row("sx_you_get", q.pay - q.cut)}</dl>${q.next && this.basket.length ? `<p class="pl-small">${e(t("sx_next", { n: new Intl.NumberFormat(L.locale).format(q.next.more), pct: this.pct(L, q.next.up_to_bps) }))}</p>` : ""}`;
  }
  /** Offers with other shops (services/saver_joint.py): each says its own yes and gives the discount on its own part only. */
  private jointHtml(L: SxLook): string {
    const t = L.t, e = L.esc; if (!L.may || !this.shops.length) return ""; const able = SAVER_REGISTER.tool.tiers[this.tier].joint;
    const row = (s: { id: string; name: string }): string => { const at = this.joint[s.id]; return `<li class="pl-row" data-item="joint-${e(s.id)}"><div class="sx-top"><span class="pl-name"><strong dir="auto">${e(s.name)}</strong></span>${at ? `<span class="sx-state${at === "yes" ? " on" : ""}">${e(t(at === "yes" ? "sx_joint_on" : "sx_joint_wait"))}</span>` : ""}</div><p class="pl-acts">${at ? this.b(L, `apart:${s.id}`, "sx_joint_leave") : this.b(L, `ask:${s.id}`, "sx_joint_ask")}</p></li>`; };
    return `<h2>${e(t("sx_joint"))}</h2><p class="pl-small">${e(t("sx_joint_lead"))}</p>${able ? `<ul class="pl-list" data-order="fixed" data-why="most_used">${this.shops.map(row).join("")}</ul>` : `<p class="pl-small">${e(t("sx_joint_plan"))}</p>`}`;
  }
  page(L: SxLook): string {
    this.seed(L.today); const t = L.t, e = L.esc, all = this.E.rules, fresh = this.edit && !all.some((r) => r.id === this.edit!.id), f = this.find.trim().toLocaleLowerCase(L.locale), list = all.filter((r) => (!f || r.name.toLocaleLowerCase(L.locale).includes(f)) && (!this.show || r.on === (this.show === "on"))), look = all.length > 1 ? `<div class="sx-grid sx-look"><label class="sx-field" for="sxFind"><span>${e(t("fd_find"))}</span><input type="search" id="sxFind" data-in="sx:find" data-recents="off" value="${e(this.find)}" placeholder="${e(t("sx_name_hint"))}"></label><label class="sx-field"><span>${e(t("cc_col_status"))}</span><select data-in="sx:show">${([["", "cat_all"], ["on", "ppl_on"], ["off", "ppl_off"]] as const).map(([v, w]) => `<option value="${v}"${this.show === v ? " selected" : ""}>${e(t(w))}</option>`).join("")}</select></label></div>` : "";
    return `<section class="ob-plans sx-page">${noticeHtml(t, { level: "info", text: t("sx_soon") })}<p>${e(t("sx_lead"))}</p>${this.saved ? noticeHtml(t, { level: "success", text: t("sx_saved") }) : ""}${L.may ? "" : noticeHtml(t, { level: "info", text: t("sx_owner") })}
      <div class="pl-two"><div class="pl-main" data-item="discounts"><h2>${e(t("sx_yours"))}</h2>${this.bad ? noticeHtml(t, { level: "error", text: t(this.bad, { n: String(SAVER_REGISTER.tool.tiers[this.tier].rules ?? 0) }), how: t("sx_p_how") }) : ""}${this.trialHtml(L)}${look}${list.length ? `<ul class="pl-list" data-order="fixed" data-why="steps">${list.map((r) => this.ruleHtml(L, r)).join("")}</ul>` : fresh ? "" : `<p>${e(t(all.length ? "of_no_match" : "sx_none"))}</p>`}${fresh ? this.form(L) : L.may && !this.edit ? `<p class="pl-acts">${this.b(L, "new", "sx_new", !all.length)}</p><p class="pl-small">${e(t("sb_ready"))}</p><p class="pl-acts">${SX_READY.map((r, i) => this.b(L, `ready:${i}`, r.word)).join("")}</p>` : ""}${this.jointHtml(L)}</div><div class="pl-side">${this.tryHtml(L)}</div></div></section>`;
  }
  /** Two discounts of the sample business, switched on, so the page shows its real use at once. */
  sample(day: string, name: string, second = ""): this {
    const put = (n: string, more: Partial<StRule>): void => { const id = this.E.newId(); this.E.keep(day, "me", { ...stStart(this.areas[0]!, id, n), steps: SAVER_AREAS[this.areas[0]!]!.steps, ...more }); this.E.effect(day, "me", id, []); this.E.switchOn(day, "me", id, this.E.fullRate(this.areas[0]!)); };
    put(name, {}); if (second) { put(second, { steps: [[2, 500]], only: this.things.slice(-2).map((x) => x.id) }); this.demo = true; } return this;
  }
  /** Sample sales of the last weeks, for the results; they are made once, on the page's first day. */
  private seed(today: string): void {
    if (!this.demo) return; this.demo = false; const on = this.E.rules[0]!.since, plus = (d: string, n: number): string => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10), two = this.things.slice(-2).map((x) => x.id), first = this.things.slice(0, 3).map((x) => x.id);
    for (let i = 1; i <= 12; i++) this.E.sell(`old${i}`, plus(on, -i), "", this.lines(two), { cash: true });
    for (let i = 0; i < 24; i++) { const d = plus(today, -i); if (d >= on) this.E.sell(`new${i}`, d, "", this.lines(i % 4 ? first.slice(0, 2 + (i % 2)) : two), { cash: i % 3 > 0 }); }
  }
}

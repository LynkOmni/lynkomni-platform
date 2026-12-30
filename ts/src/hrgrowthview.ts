/** LynkHR's Reviews and Pay pages (EVERY OPTION, piece 2): feedback without names, goals, words beside a rating and thanks from
 *  ts/src/hrgrowthlive.ts; pay rounds, one-time payments, advances, pay bands, overtime as pay or time off and everything a year adds
 *  up to from ts/src/payroundlive.ts and ts/src/paylive.ts. Words live in web/work (prefix lr_). The host binds wk:lg:... */
import { LiveHrGrowth } from "./hrgrowthlive.js";
import type { FeedbackKind } from "./hrgrowthlive.js";
import { LivePayRounds } from "./payroundlive.js";
import type { PayRound } from "./payroundlive.js";
import { WORKFORCE } from "./workforce.generated.js";
import { HR } from "./hr.generated.js";
import { mulDiv } from "./books.js";
import { moneyIn } from "./payview.js";
import { parseAmount } from "./enterprise.js";
import { hrEsc, HrPage } from "./hrpage.js";

export const HR_GROWTH_PAGES = ["hr_reviews", "hr_pay"] as const;
const HGV = WORKFORCE.growth, HGV_KIND: Readonly<Record<FeedbackKind, string>> = { peer: "wk_review_peer", upward: "wk_review_upward" };
const HGV_STATE: Readonly<Record<string, string>> = { open: "wf_pos_open", sent: "wf_lv_asked", waiting: "wf_lv_asked", approved: "wf_lv_approved", refused: "wf_cs_refused" };
const HGV_MIN = (HR as unknown as { reviews: { min_answers: number } }).reviews.min_answers;

export class HrGrowthView extends HrPage {
  protected readonly ns = "lg"; private G: LiveHrGrowth | null = null; private R: LivePayRounds | null = null; private sampled = false; private asked = new Set<string>();
  get growth(): LiveHrGrowth { if (!this.G) this.G = new LiveHrGrowth(this.E); if (this.c.wf.sampleOn && !this.sampled) { this.sampled = true; this.loadSample(); } return this.G; }
  get rounds(): LivePayRounds { return (this.R ??= new LivePayRounds(this.E, this.c.pay())); }
  private get boss(): boolean { return (this.E.user(this.who)?.role ?? "staff") !== "staff"; }
  private get cur(): string { return this.c.wf.currency(); }
  private m(n: number, cur = ""): string { return hrEsc(moneyIn(this.c.money, n, cur, this.cur)); }
  private amount(key: string): number { return parseAmount((this.f[key] ?? "").trim(), 2) ?? -1; }
  private people(): [string, string][] { return this.E.scope(this.who, this.c.today).map((p) => [p.id, p.name] as [string, string]); }
  private others(): [string, string][] { return this.people().filter(([p]) => p !== this.who); }
  private wipe(...k: string[]): void { for (const x of k) this.f[x] = ""; }
  private reason(act: string, word: string): string { return this.section(word, `${this.field("lgWhy", "why", "wf_f_reason", "wf_hint_reason")}${this.bar([this.btn(act, word, "primary"), this.btn("close", "crl_cancel")])}`); }

  draw(page: string): string {
    const top = this.top(page, page === "hr_pay" ? "lr_rule_pay" : "wk_reviews_rule");
    if (!this.E.units.length) return `${top}<div class="of-empty"><p>${hrEsc(this.t("wf_empty"))}</p><p class="note">${hrEsc(this.t("wf_first"))}</p><div class="acl-acts"><button class="primary" data-act="wk:wf:sample">${hrEsc(this.t("wf_load_sample"))}</button></div></div>`;
    void this.growth; return top + (page === "hr_pay" ? this.payPage() : this.reviewsPage());
  }

  // ---- reviews -----------------------------------------------------------------------------------------------------------------
  private reviewsPage(): string {
    const G = this.growth, E = this.E, onStaff = !!E.placed(this.who), abouts: [string, string][] = onStaff || !this.boss ? this.people() : this.others(), about = this.val("about", abouts), kinds = HGV.feedback_kinds.map((k) => [k, this.t(HGV_KIND[k])] as [string, string]), kind = this.val("kind", kinds) as FeedbackKind;
    const wait = G.toAnswer(this.who).map((f) => `<div class="of-form"><p><strong>${hrEsc(this.name(f.about))}</strong> · ${hrEsc(f.question)}</p>${this.field(`lgA${hrEsc(f.id)}`, `a_${f.id}`, "cm_col_answer", "lr_thanks_hint", { quiet: true })}<p class="note">${hrEsc(this.t("lr_fb_quiet"))}</p>${this.bar([this.btn(`answer:${f.id}`, "wf_send_request", "primary")])}</div>`).join("");
    const got = G.read(this.who).slice().reverse().map((f) => [hrEsc(this.name(f.about)), `${hrEsc(f.question)}<br><span class="note">${hrEsc(this.t(HGV_KIND[f.kind]))}</span>`, f.answers ? `<ul class="lr-said">${f.answers.map((a) => `<li>${hrEsc(a)}</li>`).join("")}</ul>` : `<span class="of-why">${hrEsc(this.t("wk_hidden_below", { n: HGV_MIN }))}</span>`]);
    const may = about ? G.mayAsk(about, kind).filter((p) => p !== this.who).slice(0, 60) : [];
    const ask = abouts.length ? this.section("lr_fb_ask", `<div class="acl-form">${this.select("lgAbout", "about", "cw_about", abouts)}${this.select("lgKind", "kind", "lr_fb_who", kinds)}${this.field("lgQ", "q", "pl_col_question", "lr_fb_hint")}</div>${may.length ? `<div class="pk-chips" role="group" aria-label="${hrEsc(this.t("lr_fb_who"))}">${may.map((p) => `<button class="pk-chip" data-act="wk:lg:pick:${hrEsc(p)}" aria-pressed="${this.asked.has(p)}">${hrEsc(this.name(p))}</button>`).join("")}</div>` : this.none()}${this.bar([this.btn("ask", "wf_send_request", "primary")])}`) : "";
    const goals = G.goalsFor(this.who).slice().reverse().map((g) => [`${hrEsc(g.text)}<br><span class="note">${hrEsc(this.name(g.person))}</span>`, this.day(g.until), hrEsc(g.end === "dropped" ? this.t("ag_state_stopped") : g.end === "done" ? this.t("of_done") : `${g.at}%`) + (g.why ? `<br><span class="note">${hrEsc(g.why)}</span>` : ""),
      this.acts(g.end ? [] : [...(g.person === this.who ? HGV.goal_steps.filter((s) => s > g.at).map((s) => `<button class="link" data-act="wk:lg:goal:${hrEsc(g.id)}:${s}">${s}%</button>`) : []), this.btn(`why:drop:${g.id}`, "ag_stop", "link")])]);
    const goalFor = onStaff || !this.boss ? this.people() : this.others();
    const goal = `${goals.length ? this.table(["cs_f_goal", "wf_f_to", "wf_col_state", "of_col_action"], goals) : this.none()}${this.open.startsWith("why:drop:") ? this.reason(`drop:${this.open.slice(9)}`, "ag_stop") : ""}<div class="acl-form">${this.select("lgGoalWho", "gwho", "wf_f_name", goalFor)}${this.field("lgGoal", "goal", "cs_f_goal", "lr_goal_hint")}${this.field("lgGoalTo", "gto", "wf_f_to", "of_hint_date", { type: "date" })}</div>${this.bar([this.btn("addgoal", "acl_save", "primary")])}`;
    return `${wait ? this.section("lr_waiting", wait) : ""}${this.section("lr_fb", got.length ? this.table(["cw_about", "pl_col_question", "wk_col_answers"], got) : this.none())}${ask}${this.section("lr_goals", goal, "lr_goal_rule")}${this.wordsHtml()}${this.thanksHtml()}`;
  }
  private wordsHtml(): string {
    const G = this.growth, E = this.E, rows: string[][] = [], write: [string, string][] = [];
    for (const c of E.cycles) for (const p of c.people) {
      const w = G.wordsFor(c.id, p, this.who); if (w.self || w.manager) rows.push([`${hrEsc(this.name(p))}<br><span class="note">${hrEsc(c.name)}</span>`, hrEsc(w.self || "—"), hrEsc(w.manager || "—")]);
      if ((c.phase === "self" && p === this.who) || (c.phase === "manager" && E.placed(p)?.manager === this.who)) write.push([`${c.id}~${p}`, `${this.name(p)} · ${c.name}`]);
    }
    return this.section("fb_comments", `${rows.length ? this.table(["wf_f_name", "wk_review_self", "wk_review_manager"], rows) : this.none()}${write.length ? `<div class="acl-form">${this.select("lgWWho", "wwho", "wf_f_name", write)}${this.area("lgWords", "words", "fb_comments", "lr_thanks_hint")}</div>${this.bar([this.btn("words", "acl_save", "primary")])}` : ""}`, "lr_words_rule");
  }
  private thanksHtml(): string {
    const G = this.growth, on = !!this.E.placed(this.who), to = [...this.E.placedOn(this.c.today).values()].filter((p) => p.id !== this.who).map((p) => [p.id, p.name] as [string, string]);
    const rows = G.thanksFor(this.who).slice(0, 40).map((x) => [hrEsc(this.name(x.to)), `${hrEsc(x.words)}<br><span class="note">${hrEsc(this.name(x.from))}</span>`, this.day(x.day), x.to === this.who ? this.btn(`show:${x.id}:${x.shown ? "no" : "yes"}`, x.shown ? "lr_hide" : "lr_show", "link") : ""]);
    return this.section("lr_thanks", `${rows.length ? this.table(["wf_f_name", "lr_thanks", "wf_f_day", "of_col_action"], rows) : this.none()}${on ? `<div class="acl-form">${this.select("lgTo", "to", "wf_f_name", to)}${this.field("lgThx", "thx", "lr_thanks", "lr_thanks_hint")}</div>${this.bar([this.btn("thank", "lr_thank", "primary")])}` : ""}`, "lr_thanks_rule");
  }

  // ---- pay ---------------------------------------------------------------------------------------------------------------------
  private payPage(): string { return `${this.boss ? this.roundsHtml() + this.onceHtml() + this.bandsHtml() : ""}${this.overtimeHtml()}${this.totalHtml()}`; }
  private roundsHtml(): string {
    const R = this.rounds, rows = R.rounds.slice().reverse().map((r) => [`<strong>${hrEsc(r.name)}</strong>`, this.day(r.from), this.used(r), hrEsc(this.t(HGV_STATE[r.state]!)) + (r.reason ? `<br><span class="note">${hrEsc(r.reason)}</span>` : ""), this.btn(`rnd:${r.id}`, this.open === `rnd:${r.id}` ? "wf_hide" : "acl_open_item", "link")]);
    const r = R.rounds.find((x) => this.open === `rnd:${x.id}` || this.open === `why:rno:${x.id}`), pick = this.others().filter(([p]) => this.c.pay().payOn(p, r?.from ?? this.c.today));
    const lines = r?.lines.map((l) => { const at = R.against(l.person, l.next, r.currency); return [`${hrEsc(this.name(l.person))}<br><span class="note">${hrEsc(l.reason)}</span>`, this.m(l.was, r.currency), this.m(l.next, r.currency) + (at ? `<br>${this.why("lr_outside")}` : ""), r.state === "open" ? this.btn(`rdel:${r.id}:${l.person}`, "bd_remove", "link") : ""]; }) ?? [];
    const own = !!r && (r.by === this.who || r.first === this.who || r.lines.some((l) => l.person === this.who));
    const detail = !r ? "" : `<div class="of-form"><h3>${hrEsc(r.name)}</h3><p>${this.used(r)}</p>${lines.length ? this.table(["wf_f_name", "fc_col_now", "lr_col_new", "of_col_action"], lines) : this.none()}
      ${r.state === "open" ? `<div class="acl-form">${this.select("lgRWho", "rwho", "wf_f_name", pick)}${this.field("lgRNew", "rnew", "wf_f_yearly_pay", "of_hint_price", { mode: "decimal" })}${this.field("lgRWhy", "rwhy", "wf_f_reason", "wf_hint_reason")}</div>${this.bar([this.btn(`rline:${r.id}`, "pl_add_person"), this.btn(`rsend:${r.id}`, "wf_send_request", "primary")])}` : ""}
      ${r.state === "sent" ? (own ? this.why("wf_why_own") : this.bar([this.btn(`ryes:${r.id}`, "wf_approve", "primary"), this.btn(`why:rno:${r.id}`, "wf_refuse", "link")])) : ""}${this.open.startsWith("why:rno:") ? this.reason(`rno:${r.id}`, "wf_refuse") : ""}</div>`;
    return this.section("wk_pay_review", `${rows.length ? this.table(["wf_f_name", "wf_f_day", "wf_f_budget", "wf_col_state", "of_col_action"], rows) : this.none()}${detail}<h3>${hrEsc(this.t("lr_new_round"))}</h3><div class="acl-form">${this.field("lgRName", "rname", "wf_f_name", "wf_hint_cycle")}${this.field("lgRFrom", "rfrom", "wf_f_day", "of_hint_date", { type: "date" })}${this.field("lgRBud", "rbud", "wf_f_budget", "of_hint_price", { mode: "decimal" })}</div>${this.bar([this.btn("ropen", "acl_save", "primary")])}`, "lr_rounds_rule");
  }
  private used(r: PayRound): string { const c = this.rounds.cost(r); return hrEsc(this.t("lr_used", { a: moneyIn(this.c.money, c, r.currency, this.cur), b: moneyIn(this.c.money, r.budget, r.currency, this.cur) })) + (c > r.budget ? `<br>${this.why("lr_over_budget")}` : ""); }
  private onceHtml(): string {
    const P = this.c.pay(), see = new Set(this.people().map(([p]) => p)), all = [...P.bonuses.map((b) => ({ ...b, adv: false })), ...P.advances.map((b) => ({ ...b, adv: true }))].filter((b) => see.has(b.person)), cur = (b: { person: string }): string => P.currencyOn(b.person, this.c.today);
    const rows = all.map((b) => [`${hrEsc(this.name(b.person))}<br><span class="note">${hrEsc(b.reason)}</span>`, hrEsc(this.t(b.adv ? "py_k_advance" : "py_k_bonus")), hrEsc(b.period), this.m(b.amount, cur(b)), hrEsc(this.t(HGV_STATE[b.state]!)) + (b.adv && P.advanceLeft(b.id) > 0 ? `<br><span class="note">${hrEsc(this.t("lr_adv_left", { x: moneyIn(this.c.money, P.advanceLeft(b.id), cur(b), this.cur) }))}</span>` : ""),
      this.acts(b.state !== "waiting" ? [] : b.by === this.who || b.person === this.who ? [this.why("wf_why_own")] : [this.btn(`onceyes:${b.id}`, "wf_approve", "primary"), this.btn(`onceno:${b.id}`, "wf_refuse", "link")])]);
    const kinds: [string, string][] = [["bonus", this.t("py_k_bonus")], ["advance", this.t("py_k_advance")]], adv = this.val("okind", kinds) === "advance";
    return this.section("lr_once", `${rows.length ? this.table(["wf_f_name", "wf_f_kind", "py_f_period", "py_col_amount", "wf_col_state", "of_col_action"], rows) : this.none()}<div class="acl-form">${this.select("lgOKind", "okind", "wf_f_kind", kinds)}${this.select("lgOWho", "owho", "wf_f_name", this.others())}${this.field("lgOPer", "oper", "py_f_period", "py_hint_period")}${this.field("lgOAmt", "oamt", "py_col_amount", "of_hint_price", { mode: "decimal" })}${adv ? this.field("lgOMon", "omon", "lr_back_months", "wf_hint_months", { mode: "numeric" }) : ""}${this.field("lgOWhy", "owhy", "wf_f_reason", "wf_hint_reason")}</div>${this.bar([this.btn("once", "wf_send_request", "primary")])}`, "lr_once_rule");
  }
  private bandsHtml(): string {
    const R = this.rounds, E = this.E, P = this.c.pay(), rows = R.bands.map((b) => [`<strong>${hrEsc(b.name)}</strong><br><span class="note">${hrEsc(E.positions.filter((p) => R.gradeOf[p.id] === b.id).map((p) => p.title).filter((x, i, l) => l.indexOf(x) === i).join(", ") || "—")}</span>`, this.m(b.low, b.currency), this.m(b.high, b.currency),
      hrEsc(this.people().filter(([p]) => { const r = P.payOn(p, this.c.today); return r && R.bandOf(E.placed(p)?.position ?? "")?.id === b.id && R.against(p, r.yearly, r.currency); }).map(([, n]) => n).join(", ") || "—")]);
    const pos = E.positions.map((p) => [p.id, `${p.id} · ${p.title}`] as [string, string]), bands: [string, string][] = [["", "—"], ...R.bands.map((b) => [b.id, b.name] as [string, string])];
    return this.section("lr_bands", `${rows.length ? this.table(["wf_f_name", "mk_f_min", "mk_f_max", "lr_outside"], rows) : this.none()}<div class="acl-form">${this.field("lgBName", "bname", "wf_f_name", "wf_hint_title")}${this.field("lgBLow", "blow", "mk_f_min", "of_hint_price", { mode: "decimal" })}${this.field("lgBHigh", "bhigh", "mk_f_max", "of_hint_price", { mode: "decimal" })}</div>${this.bar([this.btn("band", "acl_save", "primary")])}
      ${R.bands.length && pos.length ? `<div class="acl-form">${this.select("lgBPos", "bpos", "wf_f_position", pos)}${this.select("lgBOf", "bof", "lr_bands", bands)}</div>${this.bar([this.btn("grade", "acl_save")])}` : ""}`, "lr_bands_rule");
  }
  private overtimeHtml(): string {
    const P = this.c.pay(), me = this.who; if (!this.E.placed(me)) return ""; const months = [...new Set(P.sheets.filter((s) => s.person === me && s.state === "approved").map((s) => s.week.slice(0, 7)))].sort().reverse().slice(0, 6);
    const rows = months.flatMap((p) => { const o = P.overtimeOf(me, p); if (!o.minutes) return []; const run = P.runFor(me, p), shut = !!run && run.state !== "draft" && run.state !== "calculated"; return [[hrEsc(p), hrEsc(`${Math.floor(o.minutes / 60)}:${String(o.minutes % 60).padStart(2, "0")}`), hrEsc(o.off ? this.t("wk_half_days", { n: o.half }) : this.t("py_st_paid")), shut || !o.half ? "" : this.btn(`ot:${p}:${o.off ? "pay" : "off"}`, o.off ? "lr_ot_pay" : "lr_ot_off", "link")]]; });
    return this.section("py_k_overtime", rows.length ? this.table(["py_f_period", "py_f_hours", "wf_col_state", "of_col_action"], rows) : this.none(), "lr_ot_rule");
  }
  private totalHtml(): string {
    const P = this.c.pay(), day = this.c.today, opts = this.boss ? this.people() : this.people().filter(([p]) => p === this.who); if (!opts.length) return "";
    const id = this.val("tot", opts), at = this.E.placed(id), pay = P.payOn(id, day), cur = P.currencyOn(id, day), y = day.slice(0, 4), out: [string, number][] = [];
    if (pay && at) out.push([this.t("py_k_salary"), mulDiv(pay.yearly, at.fte, 10000)]); for (const x of P.extras.filter((e) => e.person === id && e.from <= day && (!e.to || e.to >= day))) out.push([x.name, x.monthly * 12]); for (const b of P.bonuses.filter((q) => q.person === id && q.state === "approved" && q.period.startsWith(y))) out.push([`${this.t("py_k_bonus")} · ${b.period}`, b.amount]);
    const leave = this.E.policyFor(id)?.kinds["annual"]?.perYear, sum = out.reduce((a, [, n]) => a + n, 0), rows = [...out.map(([k, n]) => [hrEsc(k), this.m(n, cur)]), [`<strong>${hrEsc(this.t("of_total"))}</strong>`, `<strong>${this.m(sum, cur)}</strong>`], ...(leave ? [[hrEsc(this.t("lr_total_leave")), hrEsc(this.t("wk_half_days", { n: leave }))]] : [])];
    return this.section("lr_total", `${opts.length > 1 ? `<div class="acl-form">${this.select("lgTot", "tot", "wf_f_name", opts)}</div>` : ""}${this.table(["py_col_line", "py_col_amount"], rows)}`);
  }

  private loadSample(): void {
    const G = this.G!, id = (r: string): string => this.E.person(r)?.id ?? "", jo = id("E-DE-M1"), mia = id("E-DE-S1"), le = id("E-DE-LEAD"), ci = id("E-IE-M1"), ni = id("E-IE-S1"); if (!jo || !mia || !le || !ci || !ni) return;
    const f = G.ask({ about: mia, kind: "peer", question: this.t("lr_fb_hint"), asked: [le, ci, ni] }, mia); if (f.id) { G.answer(f.id, this.t("lr_thanks_hint"), ci); G.answer(f.id, this.t("lr_goal_hint"), ni); }
    G.addGoal({ person: mia, text: this.t("lr_goal_hint"), until: `${+this.c.today.slice(0, 4) + 1}-03-31` }, jo); G.move(G.goals[0]!.id, 25, mia); const x = G.thank(mia, this.t("lr_thanks_hint"), ni); if (x.id) G.show(x.id, true, mia);
  }

  // ---- buttons and typing -------------------------------------------------------------------------------------------------------
  act(a: string): boolean {
    if (!a.startsWith("wk:lg:")) return false;
    const [, , k = "", v = "", x = ""] = a.split(":"), G = this.growth, R = this.rounds, P = this.c.pay(), f = this.f, who = this.who, day = this.c.today; this.note = null;
    if (k === "close") this.open = this.open.startsWith("why:rno:") ? `rnd:${this.open.slice(8)}` : "";
    else if (k === "why") { this.open = `why:${v}:${x}`; this.wipe("why"); }
    else if (k === "pick") { if (!this.asked.delete(v)) this.asked.add(v); }
    else if (k === "ask") { const list = this.people(), on = !!this.E.placed(who); if (this.said(G.ask({ about: this.val("about", on || !this.boss ? list : this.others()), kind: (f["kind"] || "peer") as FeedbackKind, question: f["q"] ?? "", asked: [...this.asked] }, who))) { this.asked.clear(); this.wipe("q"); } }
    else if (k === "answer") { if (this.said(G.answer(v, f[`a_${v}`] ?? "", who), "lr_fb_quiet")) delete f[`a_${v}`]; }
    else if (k === "addgoal") { if (this.said(G.addGoal({ person: this.val("gwho", this.E.placed(who) || !this.boss ? this.people() : this.others()), text: f["goal"] ?? "", until: f["gto"] ?? "" }, who))) this.wipe("goal", "gto"); }
    else if (k === "goal") this.said(G.move(v, +x, who));
    else if (k === "drop") { if (this.said(G.drop(v, f["why"] ?? "", who))) this.open = ""; }
    else if (k === "words") { const first = hgFirst(G, who), [c = "", p = ""] = (f["wwho"] || first).split("~"); if (this.said(G.write(c, p, f["words"] ?? "", who))) this.wipe("words"); }
    else if (k === "thank") { const to = [...this.E.placedOn(day).values()].find((p) => p.id !== who)?.id ?? ""; if (this.said(G.thank(f["to"] || to, f["thx"] ?? "", who))) this.wipe("thx"); }
    else if (k === "show") this.said(G.show(v, x === "yes", who));
    else if (k === "rnd") this.open = this.open === `rnd:${v}` ? "" : `rnd:${v}`;
    else if (k === "ropen") { const r = R.open({ name: f["rname"] ?? "", from: f["rfrom"] ?? "", budget: this.amount("rbud"), currency: P.mainCurrency() || this.cur }, who); if (this.said(r)) { this.open = `rnd:${r.id}`; this.wipe("rname", "rfrom", "rbud"); } }
    else if (k === "rline") { const pick = this.others().filter(([p]) => P.payOn(p, R.round(v)?.from ?? day)); if (this.said(R.setLine(v, { person: this.val("rwho", pick), next: this.amount("rnew"), reason: f["rwhy"] ?? "" }, who))) this.wipe("rnew", "rwhy"); }
    else if (k === "rdel") this.said(R.dropLine(v, x, who));
    else if (k === "rsend") this.said(R.send(v, who), "wf_ok_requisition");
    else if (k === "ryes") { const r = R.approve(v, who); this.said(r, r.value === 1 ? "lr_ok_second" : "wf_ok_saved"); }
    else if (k === "rno") { if (this.said(R.refuse(v, who, f["why"] ?? ""))) this.open = `rnd:${v}`; }
    else if (k === "once") { const o = { person: this.val("owho", this.others()), period: (f["oper"] ?? "").trim(), amount: this.amount("oamt"), reason: f["owhy"] ?? "" }; if (this.said(f["okind"] === "advance" ? P.askAdvance({ ...o, months: /^\d{1,2}$/.test((f["omon"] ?? "").trim()) ? +f["omon"]! : 0 }, who) : P.askBonus(o, who), "wf_ok_requisition")) this.wipe("oamt", "owhy", "omon"); }
    else if (k === "onceyes" || k === "onceno") this.said(P.answerOnce(v, k === "onceyes", who));
    else if (k === "band") { if (this.said(R.setBand({ name: f["bname"] ?? "", low: this.amount("blow"), high: this.amount("bhigh"), currency: P.mainCurrency() || this.cur }, who))) this.wipe("bname", "blow", "bhigh"); }
    else if (k === "grade") this.said(R.grade(f["bpos"] || this.E.positions[0]?.id || "", f["bof"] ?? "", who));
    else if (k === "ot") this.said(P.chooseOvertime(who, v, x === "off", who));
    return true;
  }
  input(key: string, value: string): boolean { if (!key.startsWith("wk:lg:f:")) return false; const k = key.slice(8); if ((k === "about" || k === "kind") && this.f[k] !== value) this.asked.clear(); this.f[k] = value; return true; }
}
/** The first person whose rating the one working writes words beside, when nothing was chosen in the list. */
function hgFirst(G: LiveHrGrowth, who: string): string { for (const c of G.w.cycles) for (const p of c.people) if ((c.phase === "self" && p === who) || (c.phase === "manager" && G.w.placed(p)?.manager === who)) return `${c.id}~${p}`; return ""; }

/** LynkHR's desk on screen (EVERY OPTION, piece 3; rules in catalog/workforce.v1.json desk): Waiting for me (every request of every page
 *  in one list, and a colleague who answers while a manager is away), News and questions to HR, Letters, Equipment and Joiners and
 *  leavers in numbers; and the parts it adds to other pages: the welcome (Joining and leaving), days at home (Leave) and the name
 *  people use (Staff record). Drawn only here from ts/src/hrdesklive.ts, for the person working. Words live in web/work (prefix lr_).
 *  The host binds data-act (wk:lh:...) and data-in (wk:lh:...). */
import { hdCalendar, LiveHrDesk } from "./hrdesklive.js";
import type { HdExitDoor, HdLetter, HdRow, LetterKind } from "./hrdesklive.js";
import type { HrPeopleView } from "./hrpeopleview.js";
import type { HrGrowthView } from "./hrgrowthview.js";
import type { WfRes } from "./workforcelive.js";
import { WORKFORCE } from "./workforce.generated.js";
import { moneyIn } from "./payview.js";
import { hrClock, hrEsc, HrPage, hrTimes } from "./hrpage.js";
import type { HrPageCtx } from "./hrpage.js";
import type { LiveSign } from "./signlive.js";
import { deliverOutput, OUTPUT_KINDS, outputsHtml, saveFile } from "./outputs.js";
import type { OutputKind } from "./outputs.js";

export const HR_DESK_PAGES = ["hr_waiting", "hr_news", "hr_letters", "hr_things", "hr_numbers"] as const;
const HDV = WORKFORCE.desk, HDV_KINDS = Object.keys(HDV.letters) as LetterKind[];
const HDV_LETTER: Readonly<Record<LetterKind, string>> = { work: "lr_letter_work", salary: "lr_letter_salary", service: "wk_step_certificate_of_service", contract: "wk_doc_contract" };
const HDV_MODEL: Readonly<Record<LetterKind, string>> = { work: "lr_lt_work", salary: "lr_lt_salary", service: "lr_lt_service", contract: "lr_lt_contract" };
const HDV_HOME: Readonly<Record<string, string>> = { asked: "wf_lv_asked", approved: "wf_lv_approved", declined: "wf_lv_declined", cancelled: "wf_lv_cancelled" };
const HDV_RULE: Readonly<Record<string, string>> = { hr_waiting: "lr_rule_waiting", hr_news: "lr_rule_news", hr_letters: "lr_rule_letters", hr_things: "lr_rule_things", hr_numbers: "lr_rule_numbers" };
/** One request that waits: with an answer here where nothing more has to be read first, else the page that shows it. */
interface HdvItem { id: string; what: string; who: string; detail: string; day: string; page: string; yes?: () => WfRes; no?: (why: string) => WfRes; quick?: boolean }
export interface HrDeskCtx extends HrPageCtx { people: () => HrPeopleView; grow: () => HrGrowthView; handbook: (who: string) => { title: string; from: string } | null; lang: () => { lang: string; dir: "ltr" | "rtl" }; sign: () => LiveSign; exit: () => HdExitDoor | null; paid: { done: (p: string) => readonly string[]; exit: (p: string) => void } }

export class HrDeskView extends HrPage {
  protected readonly ns = "lh"; private D: LiveHrDesk | null = null; private sampled = false; private vaultOf = new Map<string, string>(); private n = 0;
  constructor(private h: HrDeskCtx) { super(h); }
  get desk(): LiveHrDesk {
    if (!this.D) {
      this.D = new LiveHrDesk(this.c.wf.E, { put: (v) => { const r = `VLT-N${++this.n}`; this.vaultOf.set(r, v); return r; }, get: (r) => this.vaultOf.get(r) ?? "", drop: (r) => { this.vaultOf.delete(r); } },
        (person) => { const p = this.c.pay().payOn(person, this.c.today); return p ? moneyIn(this.c.money, p.yearly, p.currency, this.c.wf.currency()) : ""; });
      this.h.people().P.legalName = (p, name, by) => { this.D!.setLegal(p, name, by); };
    }
    if (this.c.wf.sampleOn && !this.sampled) { this.sampled = true; this.loadSample(this.D); }
    return this.D;
  }
  private get boss(): boolean { return (this.E.user(this.who)?.role ?? "staff") !== "staff"; }
  private get staff(): boolean { return !!this.E.placed(this.who); }
  private wipe(...k: string[]): void { for (const x of k) this.f[x] = ""; }
  private led(): [string, string][] { return this.E.scope(this.who, this.c.today).filter((p) => p.id !== this.who).map((p) => [p.id, p.name] as [string, string]); }
  private everybody(): [string, string][] { return this.h.people().P.directory(this.who).filter((p) => p.id !== this.who).map((p) => [p.id, p.name] as [string, string]); }
  /** Who signs a letter: a person by name, HR as HR. */
  private signs(id: string): string { return this.E.user(id)?.role === "hr" && !this.E.person(id) ? this.t("wk_viewer_hr") : this.name(id); }
  private kinds = { kind: (k: string): string => this.t(`wk_worker_${k}`) };
  private noBox(act: string, word: string): string { return this.section(word, `${this.field("lhWhy", "why", "wf_f_reason", "wf_hint_reason")}${this.bar([this.btn(act, word, "primary"), this.btn("close", "crl_cancel")])}`); }
  private when(from: string, to: string): string { return `<span dir="ltr">${hrEsc(from === to ? from : `${from} → ${to}`)}</span>`; }

  draw(page: string): string {
    const top = this.top(page, HDV_RULE[page]!);
    if (!this.E.units.length) return `${top}<div class="of-empty"><p>${hrEsc(this.t("wf_empty"))}</p><p class="note">${hrEsc(this.t("wf_first"))}</p><div class="acl-acts"><button class="primary" data-act="wk:wf:sample">${hrEsc(this.t("wf_load_sample"))}</button></div></div>`;
    void this.desk;
    switch (page) { case "hr_waiting": return top + this.waitingPage(); case "hr_news": return top + this.newsPage(); case "hr_letters": return top + this.lettersPage(); case "hr_things": return top + this.thingsPage(); default: return top + this.numbersPage(); }
  }
  /** What this view adds at the end of another page. */
  part(page: string): string { if (!this.E.units.length) return ""; void this.desk; this.fresh(page); return page === "hr_joining" ? this.welcomePart() : page === "hr_leave" ? this.homePart() : page === "hr_record" ? this.namePart() : ""; }

  // ---- waiting for me ----------------------------------------------------------------------------------------------------------
  waiting(): HdvItem[] {
    const D = this.desk, E = this.E, P = this.h.people().P, G = this.h.grow().growth, R = this.h.grow().rounds, pay = this.c.pay(), me = this.who, boss = this.boss, today = this.c.today, out: HdvItem[] = [];
    const add = (id: string, what: string, who: string, detail: string, day: string, page: string, x: Partial<HdvItem> = {}): void => { out.push({ id, what, who, detail, day, page, ...x }); };
    const cares = (p: string): boolean => boss && p !== me && E.covers(me, (E.placed(p) ?? E.lastPlace(p))?.country ?? ""), whole = boss && (E.user(me)?.role === "owner" || !E.user(me)?.countries?.length);
    for (const q of E.leave) if (q.state === "asked" && E.mayDecideLeave(q.id, me)) add(`lv~${q.id}`, `wk_leave_${q.kind}`, q.person, q.minutes ? `${q.from} · ${hrTimes(q)}` : q.from === q.to ? q.from : `${q.from} → ${q.to}`, q.from, "hr_leave", { yes: () => E.decideLeave(q.id, true, me), no: (w) => E.decideLeave(q.id, false, me, w) });
    for (const h of D.home) if (h.state === "asked" && D.mayHome(h.id, me)) add(`hm~${h.id}`, "lr_home", h.person, h.from === h.to ? h.from : `${h.from} → ${h.to}`, h.from, "hr_leave", { yes: () => D.answerHome(h.id, true, me), no: (w) => D.answerHome(h.id, false, me, w) });
    for (const s of pay.sheets) if (s.state === "submitted" && s.person !== me && pay.mayAnswer(me, s.person, s.lines.map((l) => l.day).sort().pop()!)) { const m = s.lines.reduce((a, l) => a + l.minutes, 0); add(`ts~${s.id}`, "py_timesheets", s.person, `${s.week} · ${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`, s.week, "hr_time", { yes: () => pay.decideTimesheet(s.id, true, me), no: (w) => pay.decideTimesheet(s.id, false, me, w) }); }
    for (const o of pay.openShifts) if (o.state === "claimed" && o.claimant && o.claimant !== me && pay.mayAnswer(me, o.claimant, o.day)) add(`cl~${o.id}`, "py_open_shifts", o.claimant, o.day, o.day, "hr_time", { yes: () => pay.decideClaim(o.id, true, me), no: () => pay.decideClaim(o.id, false, me), quick: true });
    for (const x of pay.swaps) { const s = pay.shifts.find((y) => y.id === x.shift); if (!s) continue; if (x.state === "asked" && x.to === me) add(`sw~${x.id}`, "py_swaps", x.from, s.day, s.day, "hr_time", { yes: () => pay.answerSwap(x.id, true, me), no: () => pay.answerSwap(x.id, false, me), quick: true });
      else if (x.state === "accepted" && me !== x.from && me !== x.to && pay.mayAnswer(me, x.from, s.day) && pay.mayAnswer(me, x.to, s.day)) add(`sw~${x.id}`, "py_swaps", x.from, `${s.day} · ${this.name(x.to)}`, s.day, "hr_time", { yes: () => pay.approveSwap(x.id, true, me), no: (w) => pay.approveSwap(x.id, false, me, w) }); }
    if (boss) {
      for (const c of E.changes) if (c.state === "waiting" && c.by !== me && c.person !== me && E.covers(me, c.data.country ?? (E.placed(c.person, c.day) ?? E.lastPlace(c.person))?.country ?? "")) add(`ch~${c.id}`, `wf_ch_${c.kind}`, c.person, "", c.day, "hr_changes");
      for (const r of E.reqs) if (r.state === "asked" && r.by !== me) add(`rq~${r.id}`, "wf_ask_requisition", r.by, E.position(r.position)?.title ?? "", "", "hr_hiring");
      for (const o of E.offers) if (o.state === "made" && o.by !== me) add(`of~${o.app}`, "wf_col_offer", o.by, E.app(o.app)?.name ?? "", o.start, "hr_hiring");
      for (const r of pay.records) if (r.state === "waiting" && r.by !== me && cares(r.person)) add(`py~${r.id}`, "wk_page_hr_comp", r.person, "", r.from, "hr_comp");
      for (const x of [...pay.bonuses, ...pay.advances]) if (x.state === "waiting" && x.by !== me && cares(x.person)) add(`on~${x.id}`, "lr_once", x.person, x.period, `${x.period}-01`, "hr_pay");
      for (const r of R.rounds) if (r.state === "sent" && r.by !== me && r.first !== me && r.lines.every((l) => l.person !== me && cares(l.person))) add(`rn~${r.id}`, "wk_pay_review", r.by, r.name, r.from, "hr_pay");
      if (whole) for (const r of pay.runs) if (r.state === "calculated" && r.by !== me) add(`rs~${r.id}`, "wk_page_hr_payroll", r.by, r.period, `${r.period}-28`, "hr_payroll");
      for (const l of D.letters) if (l.state === "asked" && D.cares(me, l.person)) add(`lt~${l.id}`, HDV_LETTER[l.kind], l.person, "", l.day, "hr_letters");
      for (const q of D.toAnswer(me)) add(`qu~${q.id}`, "pl_col_question", q.by, q.words, q.day, "hr_news");
      for (const d of P.docsFor(me)) if (d.stage !== null && cares(d.person)) add(`dc~${d.id}`, `wk_doc_${d.kind}`, d.person, this.t("wk_page_hr_expiry"), d.until, "hr_expiry");
    }
    if (E.user(me)?.role === "owner") for (const b of P.bankWaiting(me)) if (b.person !== me) add(`bk~${b.id}`, "lr_bank_new", b.person, "", b.day, "hr_record");
    for (const x of P.fixesFor(me)) if (x.state === "asked" && x.person !== me) add(`fx~${x.id}`, "lr_fixes", x.person, x.words, x.day, "hr_record");
    for (const x of P.trialsFor(me)) if (P.trialSoon(x.left)) add(`tr~${x.person}`, "lr_trials", x.person, "", x.end, "hr_joining");
    for (const which of ["joining", "leaving"] as const) for (const m of P.moving(me, which)) for (const s of m.steps) if (!s.done && s.due <= today && P.mayTick(m.person, s, me)) add(`st~${which}~${m.person}~${s.id}`, s.own ? "pl_f_step" : `wk_step_${s.id}`, m.person, s.own ? s.text : this.t(which === "joining" ? "wf_joining" : "wf_ch_end"), s.due, "hr_joining", { yes: () => P.tick(m.person, which, s.id, me) });
    for (const c of P.casesFor(me)) if (c.step !== "closed") add(`cs~${c.id}`, `wk_case_${c.kind}`, c.about, this.t(`wk_case_step_${c.step}`), c.due, "hr_cases");
    for (const l of D.letters) if (D.signsAs(l, me, this.h.sign())) add(`sg~${l.id}`, "wk_doc_contract", l.person === me ? l.sender ?? "" : l.person, this.t("lr_sign"), l.day, "hr_letters");
    if (this.exitOpen()) add("ex~1", "lr_exit", "", "", E.leftOn(me) ?? "", "hr_joining");
    for (const x of G.toAnswer(me)) add(`fb~${x.id}`, "lr_fb", x.about, x.question, x.until, "hr_reviews");
    for (const x of D.things) if (x.person === me && !x.end && !x.got) add(`th~${x.id}`, "po_r_equipment", x.by, x.name + (x.number ? ` · ${x.number}` : ""), x.given, "hr_things", { yes: () => D.gotThing(x.id, me) });
    const hb = this.staff ? this.h.handbook(me) : null; if (hb) add("hb~1", "wk_page_hr_handbook", "", hb.title, hb.from, "hr_handbook");
    return out.sort((a, b) => ((a.day || "9") < (b.day || "9") ? -1 : (a.day || "9") > (b.day || "9") ? 1 : 0));
  }
  private waitingPage(): string {
    const list = this.waiting(), today = this.c.today, most = 60;
    const rows = list.slice(0, most).map((x) => [`<strong>${hrEsc(this.t(x.what))}</strong>${x.detail ? `<br><span class="note"><bdi>${hrEsc(x.detail)}</bdi></span>` : ""}`, hrEsc(x.who ? this.name(x.who) : "—"), x.day ? this.day(x.day) + (x.day < today ? `<br>${this.why("of_state_overdue")}` : "") : "—",
      this.acts([...(x.yes ? [this.btn(`yes:${x.id}`, x.id.startsWith("th~") ? "lr_have_it" : x.id.startsWith("st~") ? "wk_mark_done" : "wf_approve", "primary")] : []), ...(x.no ? [this.btn(`${x.quick ? "no" : "ask"}:${x.id}`, "wf_decline", "link")] : []), this.btn(`go:${x.page}:${x.who}`, "acl_open_item", "link")])]);
    const no = list.find((x) => this.open === `ask:${x.id}` && x.no);
    return `${rows.length ? this.table(["of_col_what", "acl_col_who", "po_col_day", "of_col_action"], rows) : this.none("iv_none_waiting")}${no ? this.noBox(`no:${no.id}`, "wf_decline") : ""}${this.standHtml()}`;
  }
  private standHtml(): string {
    const E = this.E, today = this.c.today, mine = E.standIns.filter((s) => !s.stopped && s.end >= today && (s.from === this.who || s.to === this.who || this.boss)), leads = this.staff && E.scope(this.who).some((p) => E.above(this.who, p.id));
    if (!mine.length && !leads) return "";
    const rows = mine.map((s) => [hrEsc(this.name(s.from)), hrEsc(this.name(s.to)), this.when(s.start, s.end), this.btn(`unstand:${s.id}`, "ag_stop", "link")]);
    return this.section("lr_stand", `${rows.length ? this.table(["lr_stand_for", "cw_colleague", "wf_col_dates", "of_col_action"], rows) : ""}${leads ? `<div class="acl-form">${this.select("lhStWho", "stwho", "cw_colleague", this.everybody())}${this.field("lhStFrom", "stfrom", "wf_f_from", "of_hint_date", { type: "date" })}${this.field("lhStTo", "stto", "wf_f_to", "of_hint_date", { type: "date" })}</div>${this.bar([this.btn("stand", "acl_save", "primary")])}` : ""}`, "lr_stand_rule");
  }

  // ---- news and questions ------------------------------------------------------------------------------------------------------
  private newsPage(): string {
    const D = this.desk, me = this.who, news = D.newsFor(me).map((n) => `<li><div><strong>${hrEsc(n.title)}</strong><p>${hrEsc(n.words)}</p><span class="note">${this.day(n.from)}</span></div>${n.read ? `<span class="note">${hrEsc(this.t("tl_col_acked"))}</span>` : this.btn(`read:${n.id}`, "sch_m_seen", "link")}</li>`).join("");
    const sent = D.newsSent(me).map((n) => [`<strong>${hrEsc(n.title)}</strong><br><span class="note">${hrEsc(n.unit ? this.E.unit(n.unit)?.name ?? "" : this.t("lr_all_units"))}</span>`, this.when(n.from, n.until), hrEsc(n.readBy === null ? this.t("of_hidden") : `${n.readBy} / ${n.reaches}`), this.btn(`unnews:${n.id}`, "bd_remove", "link")]), units: [string, string][] = [["", this.t("lr_all_units")], ...this.E.units.map((u) => [u.id, u.name] as [string, string])];
    const write = this.boss ? this.section("lr_write_news", `${sent.length ? this.table(["wf_f_title", "wf_col_dates", "tl_col_acked", "of_col_action"], sent) : ""}<div class="acl-form">${this.field("lhNwT", "nwt", "wf_f_title", "lr_hint_news")}${this.select("lhNwU", "nwu", "wf_f_unit", units)}${this.field("lhNwF", "nwf", "wf_f_from", "of_hint_date", { type: "date" })}${this.field("lhNwL", "nwl", "wf_f_to", "of_hint_date", { type: "date" })}${this.area("lhNwW", "nww", "sd_f_kb_text", "lr_hint_news_words")}</div>${this.bar([this.btn("news", "wf_send_request", "primary")])}`, "lr_news_rule") : "";
    const typed = this.f["qw"] ?? "", fit = this.open === "ask-hr" ? D.fitting(typed) : [], help = (h: { id: string; title: string; words: string }, drop: boolean): string => `<li><div><strong>${hrEsc(h.title)}</strong><p>${hrEsc(h.words)}</p></div>${drop ? this.btn(`unhelp:${h.id}`, "bd_remove", "link") : ""}</li>`;
    const ask = this.staff ? this.section("lr_ask_hr", `${this.area("lhQ", "qw", "pl_col_question", "lr_hint_question", true)}${this.open === "ask-hr" ? `${fit.length ? `<h3>${hrEsc(this.t("lr_maybe_this"))}</h3><ul class="rows lr-rows">${fit.map((h) => help(h, false)).join("")}</ul>` : this.none("lr_no_answer_yet")}${this.bar([this.btn("askhr", "wf_send_request", "primary"), this.btn("close", "crl_cancel")])}` : this.bar([this.btn("look", "lr_look_answer", "primary")])}`, "lr_ask_rule") : "";
    const mine = D.mine(me).map((q) => [hrEsc(q.words), q.answer ? `${hrEsc(q.answer)}<br><span class="note">${hrEsc(this.name(q.answeredBy))}</span>` : hrEsc(this.t("sd_col_waiting")), this.day(q.day), this.btn(`unask:${q.id}`, "gl_delete_record", "link")]);
    const wait = D.toAnswer(me).map((q) => `<div class="of-form"><p><strong>${hrEsc(this.name(q.by))}</strong> · ${this.day(q.day)}</p><p>${hrEsc(q.words)}</p>${this.area(`lhA${hrEsc(q.id)}`, `a_${q.id}`, "cm_col_answer", "lr_hint_answer", true)}${this.bar([this.btn(`answer:${q.id}`, "wf_send_request", "primary")])}</div>`).join("");
    const helps = D.helps.slice().sort((a, b) => a.title.localeCompare(b.title)), good = helps.length || this.boss ? this.section("lr_answers", `${helps.length ? `<ul class="rows lr-rows">${helps.map((h) => help(h, this.boss)).join("")}</ul>` : this.none()}${this.boss ? `<div class="acl-form">${this.field("lhHpT", "hpt", "pl_col_question", "lr_hint_question")}${this.area("lhHpW", "hpw", "cm_col_answer", "lr_hint_answer")}</div>${this.bar([this.btn("help", "acl_save", "primary")])}` : ""}`, "lr_answers_rule") : "";
    return `${this.staff ? this.section("pt_pkind_news", news ? `<ul class="rows lr-rows">${news}</ul>` : this.none("lr_no_news")) : ""}${wait ? this.section("lr_waiting", wait) : ""}${ask}${mine.length ? this.section("pl_col_questions", this.table(["pl_col_question", "cm_col_answer", "po_col_day", "of_col_action"], mine)) : ""}${good}${write}`;
  }

  // ---- letters -----------------------------------------------------------------------------------------------------------------
  private lettersPage(): string {
    const D = this.desk, me = this.who, cared: [string, string][] = this.boss ? this.led() : [], all = HDV_KINDS.map((k) => [k, this.t(HDV_LETTER[k])] as [string, string]), asks = all.filter(([k]) => (HDV.letter_ask as readonly string[]).includes(k)), names: Record<string, string> = { asked: "wf_lv_asked", made: "of_done", refused: "wf_lv_declined" };
    const list = D.lettersFor(me), rows = list.slice(0, 40).map((l) => [`<strong>${hrEsc(this.t(HDV_LETTER[l.kind]))}</strong><br><span class="note">${hrEsc(this.name(l.person))}</span>`, this.day(l.day), hrEsc(this.t(l.sign ? this.signState(l) : names[l.state]!)) + (l.reason ? `<br><span class="note">${hrEsc(l.reason)}</span>` : ""), this.acts(l.state === "made" ? [this.btn(`letter:${l.id}`, this.open === `letter:${l.id}` ? "wf_hide" : "acl_open_item", "link")] : l.state === "asked" && l.person !== me ? [this.btn(`make:${l.kind}:${l.person}`, "lr_make_letter", "primary"), this.btn(`ask:lt~${l.id}`, "wf_decline", "link")] : [])]);
    const l = list.find((x) => this.open === `letter:${x.id}` && x.state === "made"), no = list.find((x) => this.open === `ask:lt~${x.id}`);
    const paper = l ? this.section(HDV_LETTER[l.kind], `<div class="lr-letter">${l.text.split("\n").map((x) => `<p>${hrEsc(x)}</p>`).join("")}<p>${hrEsc(this.signs(l.by))} · ${this.day(l.day)}</p></div>${l.kind === "contract" ? `<p class="of-why">${hrEsc(this.t("lr_contract_check"))}</p>` : ""}${this.signHtml(l)}${outputsHtml((k) => this.t(k), (s) => hrEsc(s), `wk:lh:out:${l.id}`)}`) : "";
    const ask = this.E.person(me) ? this.section("lr_ask_letter", `<div class="acl-form">${this.select("lhLtAsk", "ltask", "lr_letter", asks)}</div>${this.bar([this.btn("askletter", "wf_send_request", "primary")])}`) : "";
    const kind = this.val("ltkind", all) as LetterKind, make = this.boss && cared.length ? this.section("lr_make_letter", `<div class="acl-form">${this.select("lhLtKind", "ltkind", "lr_letter", all)}${this.select("lhLtWho", "ltwho", "wf_f_name", this.leavers(cared))}</div>${this.bar([this.btn("makeletter", "lr_make_letter", "primary")])}`) : "";
    if (this.boss && this.f["ltof"] !== kind) { this.f["ltof"] = kind; this.f["lttext"] = D.models[kind] ?? this.t(HDV_MODEL[kind]); }
    const model = this.boss ? this.section("lr_model", `${this.area("lhLtText", "lttext", HDV_LETTER[kind], HDV_MODEL[kind], true)}<p class="note" dir="ltr">${HDV.letter_words.map((w) => `{${w}}`).join(" ")}</p>${this.bar([this.btn(`model:${kind}`, "acl_save", "primary"), ...(D.models[kind] ? [this.btn(`unmodel:${kind}`, "lr_model_back", "link")] : [])])}`, "lr_model_rule") : "";
    return `${this.section("wk_page_hr_letters", rows.length ? this.table(["lr_letter", "po_col_day", "wf_col_state", "of_col_action"], rows) : this.none())}${no ? this.noBox(`noletter:${no.id}`, "wf_decline") : ""}${paper}${ask}${make}${model}`;
  }
  private signState(l: HdLetter): string { const r = this.h.sign().req(l.sign!); return r ? `sg_s_${this.h.sign().state(r)}` : "of_done"; }
  private signHtml(l: HdLetter): string {
    if (l.kind !== "contract") return ""; const S = this.h.sign(), r = l.sign ? S.req(l.sign) : undefined, st = r ? S.state(r) : "", again = !r || (!S.open(r) && st !== "completed");
    const list = r ? this.table(["wk_col_signer", "wf_col_state"], r.signers.map((x, i) => [hrEsc(i === 0 && this.desk.legalName(this.who, l.person) ? x : i === 0 ? this.name(l.person) : x), hrEsc(this.t(r.signed.includes(x) ? "sg_s_completed" : "ct_waits_sign"))])) : "";
    return `${list}${this.bar([...(again && this.desk.cares(this.who, l.person) ? [this.btn(`tosign:${l.id}`, "sg_send")] : []), ...(this.desk.signsAs(l, this.who, S) ? [this.btn(`sign:${l.id}`, "lr_sign", "primary")] : [])])}`;
  }
  /** People on staff, and those who left (their certificate). */
  private leavers(cared: [string, string][]): [string, string][] { return [...cared, ...this.E.staff.filter((e) => !this.E.placed(e.id) && (this.E.leftOn(e.id) || this.h.people().P.coming(e.id)) && this.desk.cares(this.who, e.id)).map((e) => [e.id, e.name] as [string, string])]; }

  // ---- equipment ---------------------------------------------------------------------------------------------------------------
  private thingsPage(): string {
    const D = this.desk, me = this.who, led = this.led(), can = new Set(led.map(([a]) => a)), list = D.thingsFor(me).filter((x) => !this.val("tw", [["", ""], ...led]) || x.person === this.f["tw"]);
    const rows = list.slice(0, 80).map((x) => [`<strong>${hrEsc(x.name)}</strong>${x.number ? `<br><bdi class="note" dir="ltr">${hrEsc(x.number)}</bdi>` : ""}`, hrEsc(this.name(x.person)), this.day(x.given), x.end ? `${hrEsc(this.t(x.end === "back" ? "prp_given_back" : "of_state_written_off"))} · ${this.day(x.ended)}${x.note ? `<br><span class="note">${hrEsc(x.note)}</span>` : ""}` : hrEsc(this.t(x.got ? "so_o_confirmed" : "sd_col_waiting")),
      this.acts(x.end ? [] : [...(x.person === me && !x.got ? [this.btn(`got:${x.id}`, "lr_have_it", "primary")] : []), ...(can.has(x.person) || D.cares(me, x.person) ? [this.btn(`back:${x.id}`, "prp_given_back", "link"), this.btn(`ask:lost~${x.id}`, "of_state_written_off", "link")] : [])])]);
    const lost = this.open.startsWith("ask:lost~") ? this.open.slice(9) : "";
    return `${led.length ? `<div class="acl-form">${this.select("lhTw", "tw", "wf_f_name", [["", this.t("ppl_tc_everybody")], ...led])}</div>` : ""}${rows.length ? this.table(["po_r_equipment", "wf_f_name", "po_col_day", "wf_col_state", "of_col_action"], rows) : this.none()}${lost ? this.noBox(`lost:${lost}`, "of_state_written_off") : ""}
      ${led.length ? this.section("po_r_equipment", `<div class="acl-form">${this.field("lhThN", "thn", "po_r_equipment", "so_sample_item_1")}${this.field("lhThNo", "thno", "wh_f_serial", "wh_hint_serial")}${this.select("lhThW", "thw", "wf_f_name", led)}${this.field("lhThD", "thd", "po_col_day", "of_hint_date", { type: "date" })}</div>${this.bar([this.btn("give", "acl_save", "primary")])}`) : ""}`;
  }

  // ---- numbers -----------------------------------------------------------------------------------------------------------------
  private numbersPage(): string {
    const y = this.c.today.slice(0, 4), from = this.f["nf"] || `${y}-01-01`, to = this.f["nt"] || this.c.today, by = this.val("nb", [["unit", ""], ["country", ""]]) as "unit" | "country"; this.f["nf"] ??= from; this.f["nt"] ??= to;
    const r = this.desk.numbers(this.who, from, to, by), form = `<div class="acl-form">${this.field("lhNf", "nf", "wf_f_from", "of_hint_date", { type: "date" })}${this.field("lhNt", "nt", "wf_f_to", "of_hint_date", { type: "date" })}${this.select("lhNb", "nb", "of_group", [["unit", this.t("wf_f_unit")], ["country", this.t("wf_f_country")]])}</div>${this.bar([this.btn("numbers", "sc_show", "primary")])}`;
    if (!("rows" in r)) return `${form}<p class="of-why">${hrEsc(this.t(r.why!))}</p>`;
    const n = (v: number | null): string => v === null ? "—" : hrEsc(String(v)), p = (v: number | null): string => v === null ? "—" : `<span dir="ltr">${hrEsc((v / 100).toFixed(1))}%</span>`;
    const row = (x: HdRow, name: string): string[] => [`<strong>${hrEsc(name)}</strong>`, n(x.start), n(x.joined), n(x.left), n(x.moved), n(x.end), p(x.turnover), p(x.holiday), p(x.other)];
    const shown = r.rows.filter((x) => x.joined !== null), small = r.rows.filter((x) => x.joined === null), all = r.all?.joined === null ? null : r.all;
    return `${form}${all ? `<div class="lr-numbers">${this.table([by === "unit" ? "wf_f_unit" : "wf_f_country", "lr_at_start", "fc_col_joined", "ppl_at_vstate_left", "lr_moved", "acl_nci_closing", "lr_turnover", "wf_col_holidays", "lr_other_absence"], [...shown.map((x) => row(x, x.name)), row(all, this.t("acl_col_total"))])}</div>` : ""}${small.length ? `<p class="note">${hrEsc(`${this.t("of_hidden")}: ${small.map((x) => x.name).join(", ")}`)}</p>` : all ? "" : this.none()}`;
  }

  // ---- parts of other pages ----------------------------------------------------------------------------------------------------
  private welcomePart(): string {
    const D = this.desk, E = this.E, me = this.who, since = new Date(Date.parse(`${this.c.today}T00:00:00Z`) - WORKFORCE.people.shown_after_days * 86400000).toISOString().slice(0, 10), self = E.person(me), fresh = [...this.led().filter(([p]) => (E.person(p)?.joined ?? "") >= since), ...E.staff.filter((e) => this.h.people().P.coming(e.id) && D.cares(me, e.id)).map((e) => [e.id, e.name] as [string, string])];
    const lines = (p: string, drop: boolean): string => { const l = D.planOf(p, me); return l.length ? this.table(["po_col_day", "of_col_what", ...(drop ? ["of_col_action"] : [])], l.map((x) => [this.day(x.day), hrEsc(x.words), ...(drop ? [this.btn(`unplan:${x.id}`, "bd_remove", "link")] : [])])) : this.none(); };
    const mine = self && self.joined >= since && (E.placed(me) || this.h.people().P.coming(me)) ? this.section("fb_key_intro", `${D.welcome ? `<p>${hrEsc(D.welcome)}</p>` : ""}${D.buddy(me) ? `<p>${hrEsc(`${this.t("lr_buddy")}: ${this.name(D.buddy(me))}`)}</p>` : ""}${lines(me, false)}`) : "";
    const id = this.val("wp", fresh), for1 = fresh.length ? this.section("wk_step_first_week_plan", `<div class="acl-form">${this.select("lhWp", "wp", "wf_f_name", fresh)}</div>${D.buddy(id) ? `<p>${hrEsc(`${this.t("lr_buddy")}: ${this.name(D.buddy(id))}`)}</p>` : ""}<div class="acl-form">${this.select("lhWb", "wb", "lr_buddy", [["", this.t("wf_nobody")], ...this.everybody().filter(([p]) => p !== id)])}</div>${this.bar([this.btn(`buddy:${id}`, "acl_save")])}${lines(id, true)}<div class="acl-form">${this.field("lhWd", "wd", "po_col_day", "of_hint_date", { type: "date" })}${this.field("lhWw", "ww", "of_col_what", "lr_hint_step")}</div>${this.bar([this.btn(`plan:${id}`, "fw_add_step", "primary")])}`) : "";
    if (this.boss) this.f["wt"] ??= D.welcome;
    const text = this.boss ? this.section("fb_key_intro", `${this.area("lhWt", "wt", "sd_f_kb_text", "lr_hint_welcome")}${this.bar([this.btn("welcome", "acl_save", "primary")])}`) : "";
    return this.noticeHtml() + this.exitHtml() + mine + for1 + text;
  }
  private noticeHtml(): string {
    if (!this.staff) return ""; const E = this.E, me = this.who, end = E.leftOn(me), wait = E.noticeOf(me);
    return this.section("ct_give_notice", wait ? `<p>${hrEsc(this.t("wf_f_to"))}: ${this.day(wait.day)} · ${hrEsc(this.t("wf_lv_asked"))}</p>${wait.by === me ? this.bar([this.btn("unnotice", "py_withdraw", "link")]) : ""}` : end && end >= this.c.today ? `<p>${hrEsc(this.t("wf_f_to"))}: ${this.day(end)}</p>` : `<div class="acl-form">${this.field("lhNoD", "nod", "wf_f_to", "of_hint_date", { type: "date" })}</div>${this.bar([this.btn("notice", "wf_send_request", "primary")])}`, "lr_notice_rule");
  }
  private exitOpen(): boolean { const D = this.desk, door = this.h.exit(); return !!door && !!D.exit && D.mayExit(this.who, this.h.paid.done(this.who)) && !!door.questions(D.exit.survey, this.h.lang().lang); }
  private exitHtml(): string {
    const D = this.desk, door = this.h.exit(); if (!door) return ""; let out = "";
    if (this.exitOpen()) { const q = door.questions(D.exit!.survey, this.h.lang().lang)!, scale = Array.from({ length: q.max - q.min + 1 }, (_, i) => String(q.min + i)), pick = this.f["exs"] ?? "";
      out += this.section("lr_exit", `${q.intro ? `<p>${hrEsc(q.intro)}</p>` : ""}<p><strong>${hrEsc(q.score)}</strong></p><div class="pk-chips" role="group" aria-label="${hrEsc(q.score)}">${scale.map((n) => `<button class="pk-chip" data-act="wk:lh:exs:${n}" aria-pressed="${n === pick}">${n}</button>`).join("")}</div>${this.areaOf("lhExC", "exc", q.comment, "lr_thanks_hint", true)}${this.bar([this.btn("exit", "wf_send_request", "primary")])}`, "lr_exit_rule"); }
    if (this.boss) { const list = door.surveys(), now = D.exit; this.f["exq"] ??= now?.survey ?? ""; this.f["exp"] ??= now?.place ?? "";
      out += this.section("lr_exit_choose", list.length ? `<div class="acl-form">${this.select("lhExQ", "exq", "fb_f_survey", list)}${this.select("lhExP", "exp", "fb_kind_branch", door.places())}</div>${now ? `<p class="note">${hrEsc(this.t("of_done"))}: ${hrEsc(list.find(([a]) => a === now.survey)?.[1] ?? "—")}</p>` : ""}${this.bar([this.btn("setexit", "acl_save", "primary")])}` : this.none("lr_exit_none"), "lr_exit_rule"); }
    return out;
  }
  private hoursHtml(): string {
    if (!this.staff) return ""; const E = this.E, pol = E.policyFor(this.who), kinds = Object.entries(pol?.kinds ?? {}).filter(([, r]) => r.perYear !== null).map(([k]) => [k, this.t(`wk_leave_${k}`)] as [string, string]); if (!kinds.length) return "";
    const y = +this.c.today.slice(0, 4), sum = E.hoursOff(this.who, this.val("hok", kinds), y), mine = this.desk.dates(this.who, "", "").length;
    return `${this.section("lr_hours_off", `<div class="acl-form">${this.select("lhHoK", "hok", "wf_f_leave_kind", kinds)}${this.field("lhHoD", "hod", "po_col_day", "of_hint_date", { type: "date" })}${this.field("lhHoS", "hos", "py_f_start", "py_hint_start", { mode: "numeric" })}${this.field("lhHoE", "hoe", "py_f_end", "py_hint_end", { mode: "numeric" })}</div>${sum ? `<p class="note">${hrEsc(this.t("wf_col_taken"))}: <span dir="ltr">${hrClock(sum)}</span></p>` : ""}${this.bar([this.btn("hours", "wf_send_request", "primary")])}`, "lr_hours_rule")}
      ${mine ? this.section("lr_calendar", this.bar([this.btn("cal", "lr_calendar")]), "lr_calendar_rule") : ""}`;
  }
  private homePart(): string {
    const D = this.desk, me = this.who, list = D.homeFor(me), rows = list.map((h) => [hrEsc(this.name(h.person)), this.when(h.from, h.to), hrEsc(this.t(HDV_HOME[h.state]!)) + (h.reason ? `<br><span class="note">${hrEsc(h.reason)}</span>` : ""), this.acts(h.state === "asked" && D.mayHome(h.id, me) ? [this.btn(`homeyes:${h.id}`, "wf_approve", "primary"), this.btn(`ask:home~${h.id}`, "wf_decline", "link")] : h.person === me && (h.state === "asked" || h.state === "approved") ? [this.btn(`unhome:${h.id}`, "crl_cancel", "link")] : [])]), no = this.open.startsWith("ask:home~") ? this.open.slice(9) : "";
    return this.section("lr_home", `${rows.length ? this.table(["wf_f_name", "wf_col_dates", "wf_col_state", "of_col_action"], rows) : this.none()}${no ? this.noBox(`homeno:${no}`, "wf_decline") : ""}${this.staff ? `<div class="acl-form">${this.field("lhHf", "hf", "wf_f_from", "of_hint_date", { type: "date" })}${this.field("lhHt", "ht", "wf_f_to", "of_hint_date", { type: "date" })}</div>${this.bar([this.btn("home", "wf_send_request", "primary")])}` : ""}`, "lr_home_rule") + this.hoursHtml();
  }
  private namePart(): string { const e = this.E.person(this.who); if (!e || !this.staff || this.h.people().shownPerson() !== this.who) return ""; return this.section("dp_si_name", `<div class="acl-form">${this.field("lhSn", "sn", "dp_si_name", "wf_hint_name")}</div>${this.bar([this.btn("shown", "acl_save", "primary")])}`, "lr_shown_name_rule"); }

  // ---- sample ------------------------------------------------------------------------------------------------------------------
  private loadSample(D: LiveHrDesk): void {
    const id = (ref: string): string => this.E.person(ref)?.id ?? "", mia = id("E-DE-S1"), jonas = id("E-DE-M1"), sean = id("E-IE-S2"); if (!mia || !jonas || !sean) return;
    const today = this.c.today, plus = (n: number): string => new Date(Date.parse(`${today}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
    D.addHelp(this.t("lr_hint_question"), this.t("lr_hint_answer"), "hr"); D.tell({ title: this.t("lr_hint_news"), words: this.t("lr_hint_news_words"), from: today, until: plus(14), unit: "" }, "owner"); D.setWelcome(this.t("lr_hint_welcome"), "hr");
    D.give({ name: this.t("so_sample_item_1"), number: "SN-1042", person: mia, day: today }, jonas); D.askLetter("work", sean); D.askHome(plus(3), plus(4), mia); D.setBuddy(mia, jonas, jonas);
  }

  // ---- buttons and typing ------------------------------------------------------------------------------------------------------
  private jump = "";
  takeJump(): string { const j = this.jump; this.jump = ""; return j; }
  act(a: string): boolean {
    if (!a.startsWith("wk:lh:")) return false;
    const [, , k = "", v = "", x = ""] = a.split(":"), D = this.desk, f = this.f, who = this.who, E = this.E; this.note = null;
    if (k === "close") this.open = "";
    else if (k === "ask") { this.open = `ask:${v}`; this.wipe("why"); }
    else if (k === "go") { this.jump = v; if (v === "hr_record" && x) this.h.people().person = x; }
    else if (k === "yes" || k === "no") { const it = this.waiting().find((q) => q.id === v), r = !it ? { ok: false, why: "wf_why_state" } : k === "yes" ? it.yes?.() ?? { ok: false, why: "wf_why_state" } : it.no?.(f["why"] ?? "") ?? { ok: false, why: "wf_why_state" }; if (this.said(r)) { this.open = ""; this.wipe("why"); } }
    else if (k === "stand") { if (this.said(E.nameStandIn({ from: who, to: this.val("stwho", this.everybody()), start: (f["stfrom"] ?? "").trim(), end: (f["stto"] ?? "").trim() }, who))) this.wipe("stfrom", "stto"); }
    else if (k === "unstand") this.said(E.stopStandIn(v, who));
    else if (k === "read") this.said(D.read(v, who));
    else if (k === "news") { if (this.said(D.tell({ title: f["nwt"] ?? "", words: f["nww"] ?? "", from: (f["nwf"] ?? "").trim() || this.c.today, until: (f["nwl"] ?? "").trim(), unit: f["nwu"] ?? "" }, who))) this.wipe("nwt", "nww", "nwf", "nwl"); }
    else if (k === "unnews") this.said(D.stopNews(v, who));
    else if (k === "look") { if ((f["qw"] ?? "").trim()) this.open = "ask-hr"; else this.said({ ok: false, why: "lr_why_empty" }); }
    else if (k === "askhr") { if (this.said(D.ask(f["qw"] ?? "", who), "lr_ok_case")) { this.open = ""; this.wipe("qw"); } }
    else if (k === "unask") this.said(D.dropQuestion(v, who));
    else if (k === "answer") { if (this.said(D.answer(v, f[`a_${v}`] ?? "", who))) delete f[`a_${v}`]; }
    else if (k === "help") { if (this.said(D.addHelp(f["hpt"] ?? "", f["hpw"] ?? "", who))) this.wipe("hpt", "hpw"); }
    else if (k === "unhelp") this.said(D.dropHelp(v, who));
    else if (k === "askletter") this.said(D.askLetter(this.val("ltask", HDV.letter_ask.map((q) => [q, ""] as [string, string])) as LetterKind, who), "lr_ok_case");
    else if (k === "makeletter" || k === "make") { const kind = (k === "make" ? v : this.val("ltkind", HDV_KINDS.map((q) => [q, ""] as [string, string]))) as LetterKind, person = k === "make" ? x : this.val("ltwho", this.leavers(this.led())), r = D.makeLetter({ kind, person, model: this.t(HDV_MODEL[kind]) }, who, this.kinds); if (this.said(r)) this.open = `letter:${r.id}`; }
    else if (k === "letter") this.open = this.open === `letter:${v}` ? "" : `letter:${v}`;
    else if (k === "noletter") { if (this.said(D.refuseLetter(v, who, f["why"] ?? ""))) { this.open = ""; this.wipe("why"); } }
    else if (k === "model") this.said(D.setModel(v as LetterKind, f["lttext"] ?? "", who));
    else if (k === "unmodel") { this.said(D.setModel(v as LetterKind, "", who)); f["ltof"] = ""; }
    else if (k === "out") { const l = D.lettersFor(who).find((q) => q.id === v && q.state === "made"); if (l && (OUTPUT_KINDS as readonly string[]).includes(x)) { const g = this.h.lang(), title = this.t(HDV_LETTER[l.kind]); deliverOutput({ title, about: [this.E.units.find((u) => !u.parent)?.name ?? "", l.day], sections: [{ heading: this.name(l.person), lines: [...l.text.split("\n"), "", this.signs(l.by), ...(l.kind === "contract" ? [this.t("lr_contract_check")] : [])] }], lang: g.lang, dir: g.dir, file: title }, x as OutputKind); } }
    else if (k === "tosign") this.said(D.sendToSign(v, who, this.signs(who), this.h.sign()));
    else if (k === "sign") this.said(D.signLetter(v, who, this.h.sign()));
    else if (k === "give") { if (this.said(D.give({ name: f["thn"] ?? "", number: f["thno"] ?? "", person: this.val("thw", this.led()), day: (f["thd"] ?? "").trim() || this.c.today }, who))) this.wipe("thn", "thno", "thd"); }
    else if (k === "got") this.said(D.gotThing(v, who));
    else if (k === "back") this.said(D.endThing(v, "back", who));
    else if (k === "lost") { if (this.said(D.endThing(v, "lost", who, f["why"] ?? ""))) { this.open = ""; this.wipe("why"); } }
    else if (k === "numbers") { /* drawn from what is typed */ }
    else {
      if (k === "buddy") this.said(D.setBuddy(v, f["wb"] ?? "", who));
      else if (k === "plan") { if (this.said(D.addPlan({ person: v, day: (f["wd"] ?? "").trim() || this.c.today, words: f["ww"] ?? "" }, who))) this.wipe("wd", "ww"); }
      else if (k === "unplan") this.said(D.dropPlan(v, who));
      else if (k === "welcome") this.said(D.setWelcome(f["wt"] ?? "", who));
      else if (k === "home") { const from = (f["hf"] ?? "").trim(); if (this.said(D.askHome(from, (f["ht"] ?? "").trim() || from, who))) this.wipe("hf", "ht"); }
      else if (k === "hours") { const at = (q: string): number => { const m = /^(\d{1,2})[:.](\d{2})$/.exec((f[q] ?? "").trim()); return m && +m[2]! < 60 ? +m[1]! * 60 + +m[2]! : -1; }, kinds = Object.entries(E.policyFor(who)?.kinds ?? {}).filter(([, r]) => r.perYear !== null).map(([q]) => [q, ""] as [string, string]); if (this.said(E.requestHours({ person: who, kind: this.val("hok", kinds), day: (f["hod"] ?? "").trim(), start: at("hos"), end: at("hoe") }, who))) this.wipe("hod", "hos", "hoe"); }
      else if (k === "cal") saveFile("leave.ics", new Blob([hdCalendar(D.dates(who, this.t("wk_page_hr_leave"), this.t("lr_home")), Math.floor(Date.now() / 1000))], { type: "text/calendar;charset=utf-8" }));
      else if (k === "notice") { if (this.said(E.giveNotice((f["nod"] ?? "").trim(), who), "lr_ok_case")) this.wipe("nod"); }
      else if (k === "unnotice") this.said(E.dropNotice(who));
      else if (k === "setexit") { const door = this.h.exit(); if (door) this.said(D.setExit(this.val("exq", door.surveys()), this.val("exp", door.places()), who)); }
      else if (k === "exs") f["exs"] = v;
      else if (k === "exit") { const door = this.h.exit(); if (!f["exs"]) this.said({ ok: false, why: "lr_why_empty" }); else if (door && this.said(D.answerExit({ lang: this.h.lang().lang, score: +f["exs"]!, comment: f["exc"] ?? "" }, who, door, this.h.paid.done(who), this.h.paid.exit), "lr_exit_ok")) this.wipe("exs", "exc"); }
      else if (k === "unhome") this.said(D.cancelHome(v, who), "wf_ok_cancelled");
      else if (k === "homeyes") this.said(D.answerHome(v, true, who));
      else if (k === "homeno") { if (this.said(D.answerHome(v, false, who, f["why"] ?? ""))) { this.open = ""; this.wipe("why"); } }
      else if (k === "shown") { if (this.said(D.useName(f["sn"] ?? "", who))) this.wipe("sn"); }
      this.h.people().take(this.note); this.note = null;
    }
    return true;
  }
  input(key: string, value: string): boolean { if (!key.startsWith("wk:lh:f:")) return false; this.f[key.slice(8)] = value; return true; }
}

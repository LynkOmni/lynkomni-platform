/** LynkProperty in the browser and the Business app (build section 9B; catalog/property.v1.json): the day, places, agreements, rent,
 *  deposits, owners, repairs, upkeep and people who apply. Drawn only here and in ts/src/propertymore.ts, from LynkProperty's engines,
 *  which work on their own with no other LynkOmni product. Nothing here decides about a person, serves a notice or holds money.
 *  Words live in web/office (prefix prp_). The host binds data-act and data-in (of:prp:...). */
import { PROPERTY } from "./property.generated.js";
import { letAdd, letMonths, LiveProperty } from "./propertylive.js";
import type { LetLease, LetRes, LetRole, LetStaff, LetTerms } from "./propertylive.js";
import { LiveUpkeep } from "./propertycare.js";
import { LiveSpace } from "./propertyspace.js";
import { LiveAhead } from "./propertyahead.js";
import { PropertyChange } from "./propertychange.js";
import { PropertyKeys } from "./propertykeys.js";
import { PropertyRest } from "./propertyrest.js";
import { HomeLook } from "./homelook.js";
import type { HsRewards } from "./homestart.js";
import { HomeStartView } from "./homestartview.js";
import { HomeDeskView } from "./homedeskview.js";
import { PropertyExtra } from "./propertyextra.js";
import { PropertyTrail } from "./propertywork.js";
import { PropertyManyView } from "./propertymanyview.js";
import { PropertyTell } from "./propertytell.js";
import type { PdLock } from "./propertydoors.js";
import { paAnswer, paMay, paToday } from "./propertyassist.js";
import type { PaAsk, PaRow, PaWait } from "./propertyassist.js";
import { PQ_PAGES, PropertyMore } from "./propertymore.js";
import { PropertyJoin } from "./propertyjoin.js";
import type { LkInvoicer } from "./propertylinks.js";
import { PropertyWide } from "./propertywide.js";
import { alertNoteHtml } from "./alertcard.js";
import { noticeHtml } from "./errorbox.js";
import { DataGrid } from "./datagrid.js";
import type { GridCol } from "./datagrid.js";

type Tf = (k: string, v?: Record<string, string | number>) => string;
export interface PqCtx { t: Tf; icon: (id: string) => string; today: string; money: (n: number, cur: string) => string; minor: (x: string, cur: string) => number | null; currency: () => string; country: () => string; share: (bp: number) => string; time: (t: number) => string; offset: () => number; invoicer?: () => LkInvoicer; /** LynkRewards of the same business, for points for rent. */ points?: () => HsRewards; /** Whether the video partner is signed here. */ video?: () => boolean; /** The business's own username, for the pages it gives to others. */ handle?: () => string; /** The place's own locks, by LynkDriver; without them no lock can be reached. */ lock?: PdLock; /** A person's legal name from their account's own gate, after their yes. */ legal?: (person: string) => string | null; /** A secret decision's certified totals from LynkVote (services/vote_bridge.py), or null while there are none. */ secret?: (motion: string) => { yes: number; no: number; here: number } | null }
export const PRP_PAGES = ["prp_today", "prp_places", "prp_leases", "prp_rent", "prp_deposits", "prp_owners", "prp_repairs", "prp_keys", ...PQ_PAGES, "prp_all"] as const;
export const pqEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export const pqInt = (s: string | undefined): number => (/^\d{1,9}$/.test((s ?? "").trim()) ? Number((s ?? "").trim()) : NaN);
/** The sample's staff; a real business's own come from LynkHR or its own list. */
const PQ_STAFF: readonly LetStaff[] = [{ id: "mia", name: "Mia", role: "manager" }, { id: "olu", name: "Olu", role: "owner" }, { id: "bea", name: "Bea", role: "accountant" }, { id: "leo", name: "Leo", role: "letting" }, { id: "sam", name: "Sam", role: "caretaker" }];
const PQ_ROLE: Record<LetRole, string> = { owner: "of_role_owner", manager: "of_role_manager", accountant: "of_role_accountant", letting: "prp_letting", caretaker: "prp_caretaker" };
const PQ_UNITS: Record<string, string> = { home: "prp_home", room: "prp_room", bed: "prp_bed", shop: "of_dept_shop", stall: "prp_market_stall", office: "of_dept_office", storage: "prp_storage", parking: "dv_c_parking", land: "prp_land" };
const PQ_KINDS: Record<string, string> = { building: "prp_block_homes", house: "prp_house", estate: "prp_estate", hostel: "prp_hostel", market: "prp_market", mall: "prp_shopping_centre", office: "of_dept_office", warehouse: "wh_f_warehouse", land: "prp_land" };
const PQ_STATUS: Record<string, string> = { let: "prp_let_tenant", partly: "prp_partly_let", empty: "prp_empty", off: "prp_out_use" };
const PQ_STATES: Record<string, string> = { draft: "of_claim_submitted", agreed: "prp_waiting_begin", running: "so_promo_on", ended: "ct_st_terminated" };
const PQ_WAIT: Record<PaWait, string> = { agreements: "of_page_prp_leases", costs: "fa_col_costs", payouts: "prp_money_owners", deductions: "of_page_prp_deposits", prices: "pt_col_offers" };
const PQ_ASK: Record<PaAsk, string> = { rent_late: "prp_q_late", rent_soon: "prp_q_soon", rent_in: "prp_q_in", homes_empty: "prp_q_empty", ending_soon: "prp_q_ending", deposits_back: "prp_q_deposits", repairs_open: "prp_q_repairs", papers_ending: "prp_q_papers" };
const PQ_FROM: Record<string, string> = { rent: "of_page_prp_rent", agreements: "of_page_prp_leases", deposits: "of_page_prp_deposits", repairs: "of_page_prp_repairs", papers: "of_page_prp_repairs", places: "of_page_prp_places" };
const PQ_BILLS: Record<string, string> = { rent: "bu_hint_prefix", service: "prp_running_costs", utility: "prp_water_power", parking: "dv_c_parking", other: "acl_bk_other", late: "prp_late_fee", turnover: "prp_rent_on_sales", rebill: "prp_charged_on" };
export const PQ_WHY: Record<string, string> = { lynkvote: "prp_vote_wait", file_kind: "prp_dk_file_bad", file_big: "prp_dk_file_bad", room_shut: "prp_vd_shut", start_company: "prp_st_why", start_way: "prp_check_what_you_typed", no_points: "prp_pt_none", points_currency: "prp_pt_currency",
  soon: "dp_x_coming_soon", not_joined: "cs_why_no_billing", a_name: "prp_check_what_you_typed", gap: "prp_t_gap", more_than_late: "prp_more_than_there", no_cover: "prp_cover_rule",
  contact: "prp_q_rule", not_allowed: "sch_why_not_allowed", own_work: "acl_why_own", days: "cm_why_day", amount: "sch_why_amount", name: "crl_why_name", same_name: "prp_name_already_used_here", taken: "prp_those_days_are_already", let: "prp_those_days_are_already",
  owners: "prp_shares_do_not_add", not_100: "prp_shares_do_not_add", tenants: "crl_why_name", not_signed: "ct_waits_sign", nothing_waiting: "iv_none_waiting", already_billed: "cs_why_twice", already: "cs_why_twice",
  not_in_agreement: "prp_agreement_does_not_allow", too_soon: "prp_too_soon", told_too_late: "prp_tenant_would_hear_about", too_late: "prp_closed", source: "prp_say_where_number", notice_days: "prp_agreement_asks_more_days", reason: "so_why_reason", bill: "prp_check_what_you_typed",
  where: "prp_check_what_you_typed", not_ended: "prp_has_not_ended_yet", more_than_deposit: "prp_more_than_there", not_there: "prp_more_than_there", what: "prp_check_what_you_typed", place: "prp_check_what_you_typed", unit: "prp_check_what_you_typed", worker: "prp_check_what_you_typed", insurance_ended: "prp_their_papers_have_ended", licence_ended: "prp_their_papers_have_ended",
  not_their_work: "prp_they_do_not_do", no_yes_to_enter: "prp_tenant_has_not_said", quote_waiting: "prp_price_waiting_yes", may_not_ask: "prp_check_what_you_typed", asks_not_met: "prp_something_asked_missing", let_to_another: "sd_h_reassigned", partner_waiting: "prp_check_has_not_come", lower_than_last: "prp_lower_than_last_reading",
  missing: "sch_why_amount", nothing_owed: "acl_nobody_owes", parts: "prp_check_what_you_typed", vote_open: "prp_has_not_ended_yet", not_carried: "prp_vote_did_not_carry", closed: "prp_closed", reading: "prp_there_are_no_two", limit: "prp_more_than_allowed", too_long: "prp_more_than_allowed", changed: "prp_something_changed_since_look", over_100: "prp_shares_do_not_add",
};

export class PropertyView {
  who = "mia"; note: { ok: boolean; text: string; how?: string } | null = null; sampleOn = false; open = ""; f: Record<string, string> = {};
  H: LiveProperty; K: LiveUpkeep; S: LiveSpace; A: LiveAhead; more: PropertyMore; wide: PropertyWide; join: PropertyJoin; keys: PropertyKeys; change = new PropertyChange(this); rest: PropertyRest; tell = new PropertyTell(this); many = new PropertyManyView(this); extra = new PropertyExtra(this); start = new HomeStartView(this); desk = new HomeDeskView(this); trail!: PropertyTrail; look: HomeLook; private n = 0;
  constructor(readonly c: PqCtx) { this.H = this.make(); this.K = this.trail.watch(new LiveUpkeep(this.H, () => this.now())); this.S = new LiveSpace(this.H); this.A = new LiveAhead(this.H, () => this.now(), () => this.c.video?.() ?? false); this.more = new PropertyMore(this); this.wide = new PropertyWide(this); this.join = new PropertyJoin(this); this.keys = new PropertyKeys(this, c.lock); this.rest = new PropertyRest(this); this.look = new HomeLook(this); }
  private make(): LiveProperty {
    const H = new LiveProperty([...PQ_STAFF], () => this.day); this.trail = new PropertyTrail(() => this.now(), () => H.staff, (id) => { const l = H.lease(id); return l ? `${H.unit(l.unit)!.name} · ${l.tenants.join(", ")}` : H.unit(id)?.name ?? H.place(id)?.name ?? ""; }); return this.trail.watch(H);
  }
  /** The day the engines work on; the sample walks through a year with it. */
  day = "";
  now(): number { return Math.floor(Date.parse(`${this.day}T09:00:00Z`) / 1000) - this.c.offset() + ++this.n; }
  reset(): void { this.note = null; this.open = ""; }
  t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);

  // ---- parts ----
  btn(act: string, word: string, cls = "secondary", v?: Record<string, string | number>): string { return `<button class="${cls}" data-act="of:prp:${pqEsc(act)}"><span>${pqEsc(this.t(word, v))}</span></button>`; }
  field(key: string, label: string, eg: string, mode = "text"): string { return `<label class="of-field" for="prp_${key}"><span>${pqEsc(this.t(label))}</span><input id="prp_${key}" data-in="of:prp:f:${key}" inputmode="${mode}" autocomplete="off" value="${pqEsc(this.f[key] ?? "")}" placeholder="${pqEsc(this.t("of_grid_eg", { x: eg }))}"></label>`; }
  select(key: string, label: string, opts: readonly (readonly [string, string])[]): string {
    if (!opts.some(([a]) => a === this.f[key])) this.f[key] = opts[0]?.[0] ?? "";
    return `<label class="of-field" for="prp_${key}"><span>${pqEsc(this.t(label))}</span><select id="prp_${key}" data-in="of:prp:f:${key}">${opts.map(([a, b]) => `<option value="${pqEsc(a)}"${a === this.f[key] ? " selected" : ""}>${pqEsc(b)}</option>`).join("")}</select></label>`;
  }
  table(head: string[], rows: string[][], num: number[] = []): string {
    if (!rows.length) return `<p class="note">${pqEsc(this.t("so_none"))}</p>`; const h = head.map((x) => this.t(x));
    return `<div class="dg-wrap${h.length > 4 ? " acl-wide" : ""}"><table class="of-table of-stack"><thead><tr>${h.map((x, i) => `<th${num.includes(i) ? ' class="of-num"' : ""}>${pqEsc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${num.includes(i) ? ' class="of-num"' : ""} data-label="${pqEsc(h[i])}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }
  two(a: string, b: string): string { return `<strong>${pqEsc(a)}</strong>${b ? `<br><span class="note">${pqEsc(b)}</span>` : ""}`; }
  section(title: string, body: string): string { return `<section class="of-form"><h2>${pqEsc(title)}</h2>${body}</section>`; }
  form(fields: string, acts: string): string { return `<div class="acl-form">${fields}</div><div class="acl-acts">${acts}</div>`; }
  facts(rows: readonly (readonly [string, string])[]): string { return `<ul class="rows">${rows.map(([a, b]) => `<li><span>${pqEsc(this.t(a))}</span><span>${pqEsc(b)}</span></li>`).join("")}</ul>`; }
  top(page: string, scoped = true): string {
    const n = !this.note ? "" : noticeHtml(this.t, this.note.ok ? { level: "success", text: this.note.text } : { level: "error", text: this.note.text, how: this.note.how ?? this.t("wf_fix") });
    const who = `<label class="of-field acl-who" for="prpWho"><span>${pqEsc(this.t("acl_working_as"))}</span><select id="prpWho" data-in="of:prp:who">${this.H.staff.map((s) => `<option value="${s.id}"${s.id === this.who ? " selected" : ""}>${pqEsc(`${s.name} · ${this.t(PQ_ROLE[s.role])}`)}</option>`).join("")}</select></label>`;
    return `<h1>${pqEsc(this.t(`of_page_${page}`))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${pqEsc(this.t("prp_sample_building_shopping_street"))}</span></p>` : ""}<div class="acl-form">${who}${scoped && this.H.places.length ? this.select("place", "sc_col_place", this.H.places.map((p) => [p.id, p.name])) : ""}</div>${n}<p class="note">${pqEsc(this.t(`prp_rule_${page.slice(4)}`))}</p>`;
  }
  said(r: LetRes, word = "acl_ok_kept", v?: Record<string, string | number>): boolean { this.note = r.ok ? { ok: true, text: this.t(word, v) } : { ok: false, text: this.t(PQ_WHY[r.why ?? ""] ?? "prp_check_what_you_typed"), ...(r.why === "not_allowed" || r.why === "own_work" ? { how: this.t("fd_ask_manager") } : {}) }; return r.ok; }
  get P() { return this.H.place(this.f["place"] ?? "") ?? this.H.places[0]!; }
  m(n: number): string { return this.c.money(n, this.P.currency); }
  amount(key: string): number { return this.c.minor(this.f[key] ?? "", this.P.currency) ?? 0; }
  clear(...k: string[]): void { for (const x of k) this.f[x] = ""; }
  unitWord(k: string): string { return this.t(PQ_UNITS[k] ?? "acl_bk_other"); }
  billWord(b: { kind: string; name: string }): string { return b.kind === "utility" && b.name in { power: 1, water: 1, gas: 1, heat: 1 } ? this.more.meterWord(b.name) : b.name && b.kind !== "late" && b.kind !== "turnover" ? b.name : this.t(PQ_BILLS[b.kind]!); }
  leases(): LetLease[] { return this.H.leases.filter((l) => this.H.unit(l.unit)!.place === this.P.id); }
  leaseName(l: LetLease): string { return `${this.H.unit(l.unit)!.name} · ${l.tenants.join(", ")}`; }
  pickLease(key: string, list = this.leases()): string { return this.select(key, "sc_col_agreement", list.map((l) => [l.id, this.leaseName(l)])); }

  // ---- pages ----
  draw(page: string): string {
    this.day ||= this.c.today;
    if (!this.H.places.length && page !== "prp_places") return `${this.top(page, false)}<div class="of-empty"><p>${pqEsc(this.t("sd_none"))}</p><p class="note">${pqEsc(this.t("prp_add_place_first_look"))}</p><div class="acl-acts">${this.btn("sample", "so_load_sample", "primary")}</div></div>`;
    if ((PQ_PAGES as readonly string[]).includes(page)) return this.more.draw(page);
    return page === "prp_today" ? this.todayPage() : page === "prp_places" ? this.placesPage() : page === "prp_leases" ? this.leasesPage() : page === "prp_rent" ? this.rentPage() : page === "prp_deposits" ? this.depositsPage() : page === "prp_owners" ? this.ownersPage() : page === "prp_repairs" ? this.more.repairsPage() : page === "prp_keys" ? this.keys.page() : page === "prp_all" ? this.wide.allPage() : "";
  }
  private todayPage(): string {
    const H = this.H, d = H.today(), rows = H.places.map((p) => { const r = H.roll(p.id, d), n = (s: string): number => r.filter((x) => x.status === s).length, a = H.aged({ place: p.id }, d), late = a.late.reduce((x, y) => x + y, 0); return [this.two(p.name, this.t(PQ_KINDS[p.kind]!)), String(n("let")), String(n("empty")), String(n("off")), pqEsc(this.c.money(late, p.currency))]; });
    const urgent = this.K.late().filter((x) => x.haste === "urgent").map((x) => { const j = this.K.jobs.find((y) => y.id === x.id)!; return alertNoteHtml(this.t, { word: "urgent", text: `${this.more.kindWord(j.kind)} · ${j.unit ? H.unit(j.unit)!.name : H.place(j.place)!.name}`, how: j.what }); }).join("");
    const soon = H.places.flatMap((p) => this.S.dates(p.id).filter((x) => x.left <= 180).map((x) => [this.two(this.more.dateWord(x.what), `${H.unit(H.lease(x.lease)!.unit)!.name} · ${p.name}`), pqEsc(x.day), pqEsc(this.t("prp_in_days", { n: x.left }))]));
    const waits = paToday(H, this.K, this.who).map((x): [string, number] => [PQ_WAIT[x.what], x.n]);
    return `${this.top("prp_today", false)}${urgent}${this.table(["sc_col_place", "prp_let_tenant", "prp_empty", "prp_out_use", "prp_late_rent"], rows, [1, 2, 3, 4])}${waits.length ? this.section(this.t("of_claim_submitted"), this.facts(waits.map(([k, n]) => [k, String(n)]))) : ""}${this.section(this.t("prp_days_remember"), this.table(["of_col_what", "sc_f_day", "sk_left"], soon))}${this.askBox()}${this.extra.trailBox()}`;
  }
  /** LynkAssist's plain questions, answered from the records of this moment and only for those who may ask. */
  private asked: PaAsk | "" = "";
  private askWord(q: PaAsk): string { return this.t(PQ_ASK[q], { n: q === "ending_soon" ? PROPERTY.asking.ends_days : PROPERTY.asking.soon_days }); }
  private askBox(): string {
    const may = paMay(this.H, this.who); if (!may.length) return ""; if (this.asked && !may.includes(this.asked)) this.asked = "";
    return this.section(this.t("prp_ask"), `<p class="note">${pqEsc(this.t("prp_ask_rule"))}</p>${this.form(this.select("ask", "fb_col_question", may.map((q) => [q, this.askWord(q)])), this.btn("ask", "sch_d_answer", "primary"))}${this.asked ? this.answerBox(this.asked) : ""}`);
  }
  private answerBox(q: PaAsk): string {
    const H = this.H, a = paAnswer(H, this.K, this.who, q); if (!a) return "";
    const n = (r: PaRow): string => (a.unit === "money" ? this.c.money(r.n, r.currency!) : a.unit === "bp" ? this.c.share(r.n) : r.n < 0 ? (q === "papers_ending" ? this.t("prp_papers_past", { n: -r.n }) : this.t("prp_never_let")) : q === "ending_soon" || q === "papers_ending" ? this.t("prp_in_days", { n: r.n }) : String(r.n));
    const more = q === "repairs_open" ? (r: PaRow): string => this.more.kindWord(r.more as "other") : (r: PaRow): string => r.more, first = q === "rent_soon" ? "sc_f_day" : "sc_col_place", last = a.unit === "money" ? "of_col_amount" : q === "rent_in" ? "prp_share_in" : q === "homes_empty" ? "prp_days_empty" : q === "repairs_open" ? "prp_days_open" : "sk_left", mid = q === "rent_late" ? "prp_late_since" : q === "homes_empty" ? "prp_empty_since" : q === "repairs_open" || q === "papers_ending" ? "of_col_what" : "sc_f_day", has = q !== "rent_soon" && q !== "rent_in";
    const place = (r: PaRow): string => (r.unit ? this.two(H.unit(r.unit)!.name, H.place(r.place)!.name) : pqEsc(H.place(r.place)!.name)), rows = a.rows.map((r) => (q === "rent_soon" ? [this.two(r.more, H.place(r.place)!.name), pqEsc(n(r))] : [place(r), ...(has ? [pqEsc(more(r))] : []), pqEsc(n(r))]));
    const totals = a.totals.map((x) => `<p><strong>${pqEsc(x.of === null ? this.c.money(x.n, x.currency) : this.t("prp_in_of", { n: this.c.money(x.n, x.currency), all: this.c.money(x.of, x.currency) }))}</strong></p>`).join("");
    return `<div role="status"><h3>${pqEsc(this.askWord(q))}</h3>${totals}${this.table([first, ...(has ? [mid] : []), last], rows, [has ? 2 : 1])}<p class="note">${pqEsc(this.t("sch_d_source", { from: this.t(PQ_FROM[a.source]!), day: a.day }))}</p></div>`;
  }

  private ug = new DataGrid("prp", [], 0); private ugWhy: (string | null)[] = [];
  private grid(): DataGrid {
    const cols: GridCol[] = [{ key: "name", label: "crl_f_name", kind: "text", eg: "A1" }, { key: "kind", label: "acl_col_journal_kind", kind: "choice", options: PROPERTY.places.unit_kinds.map((k) => [k, this.unitWord(k)]) }, { key: "area", label: "co_unit_square_metres", kind: "text", eg: "50" }], blank = (): Record<string, string> => ({ name: "", kind: "home", area: "" });
    const g = new DataGrid("prp", cols, 0, { kind: "home" }); g.rows = this.ug.rows.length ? this.ug.rows : [blank(), blank()]; (g as unknown as { pasted: string }).pasted = (this.ug as unknown as { pasted: string }).pasted ?? ""; this.ug = g; return g;
  }
  private saveUnits(): void {
    const g = this.grid(), rows = g.filled(), keep: Record<string, string>[] = [], why: string[] = []; let good = 0;
    for (const r of rows) { const a = (r["area"] ?? "").trim().replace(",", "."), area = !a ? 0 : /^\d{1,6}(\.\d{1,2})?$/.test(a) ? Math.round(Number(a) * 100) : NaN, x = this.H.addUnit(this.who, { place: this.P.id, name: r["name"] ?? "", kind: (r["kind"] || "home") as "home", area }); if (x.ok) good++; else { keep.push(r); why.push(PQ_WHY[x.why ?? ""] ?? "prp_check_what_you_typed"); } }
    g.rows = keep; if (!keep.length) g.reset(2); this.ugWhy = why; this.note = !rows.length ? { ok: false, text: this.t("crl_why_name") } : why.length ? { ok: false, text: `${good ? `${this.t("acl_rows_saved", { n: good })} ` : ""}${this.t("crl_rows_to_fix", { n: why.length })}` } : { ok: true, text: this.t("acl_rows_saved", { n: good }) };
  }
  private placesPage(): string {
    const H = this.H, d = H.today(), add = this.section(this.t("prp_add_place"), this.form(this.field("pname", "crl_f_name", "River House") + this.select("pkind", "acl_col_journal_kind", PROPERTY.places.kinds.map((k) => [k, this.t(PQ_KINDS[k]!)])) + this.field("powners", "prp_owners_their_shares", "Ann 60, Ben 40") + this.field("pfee", "prp_managers_fee_percent_rent", "8", "decimal"), this.btn("place", "acl_save", H.places.length ? "secondary" : "primary") + (H.places.length ? "" : this.btn("sample", "so_load_sample"))));
    if (!H.places.length) return `${this.top("prp_places", false)}${add}`;
    const rows = H.units.filter((u) => u.place === this.P.id).map((u) => { const l = H.holding(u.id, d, d).find((x) => x.unit === u.id && H.signedAll(x)), st = H.status(u.id, d); return [this.two(u.name, `${this.unitWord(u.kind)}${u.area ? ` · ${u.area / 100} m²` : ""}`), pqEsc(this.t(PQ_STATUS[st]!)), pqEsc(l ? l.tenants.join(", ") : "–"), pqEsc(l ? this.m(H.rentOn(l, d)) : "–"), st === "empty" ? this.btn(`off:${u.id}`, "prp_take_out_use", "link") : st === "off" ? this.btn(`on:${u.id}`, "prp_use_again", "link") : ""]; });
    const own = H.sharesOn(this.P, d);
    return `${this.top("prp_places")}${this.table(["prp_home_unit", "of_col_state", "prp_tenant", "bu_hint_prefix", "of_col_action"], rows, [3])}${this.section(this.t("prp_add_units"), `${this.grid().html(this.c.t, pqEsc, "of:prp:grid", this.ugWhy)}<div class="acl-acts">${this.btn("units", "acl_save", "primary")}</div>`)}
      ${this.section(this.t("of_page_prp_owners"), `${this.table(["of_role_owner", "sc_col_share"], own.map((s) => [pqEsc(s.owner), pqEsc(this.c.share(s.bp))]), [1])}${this.form(this.field("nowners", "prp_owners_their_shares", "Ann 50, Ben 50") + this.field("nfrom", "acl_f_from", letMonths(`${d.slice(0, 7)}-01`, 1), "numeric"), this.btn("shares", "prp_change_shares"))}`)}${this.tell.noticeBox()}${this.extra.eventBox()}${this.start.startBox()}${this.desk.wishBox()}${this.desk.paperBox()}${add}${this.join.mapBox()}`;
  }
  /** "Ann 60, Ben 40" read as owners and basis points. */
  private readOwners(s: string): { owner: string; bp: number }[] { return s.split(/[,;،、，\n]/).map((x) => x.trim()).filter(Boolean).map((x) => { const m = /^(.*?)\s+(\d{1,3}(?:[.,]\d{1,2})?)\s*%?$/.exec(x); return m ? { owner: m[1]!.trim(), bp: Math.round(Number(m[2]!.replace(",", ".")) * 100) } : { owner: x, bp: 0 }; }); }

  private leasesPage(): string {
    const H = this.H, all = this.leases(), l = H.lease(this.open);
    const rows = all.map((x) => [this.two(H.unit(x.unit)!.name, x.tenants.join(", ")), pqEsc(this.t(PQ_STATES[H.state(x)]!)), pqEsc(`${x.from} – ${H.ends(x) ?? ""}`), pqEsc(this.m(H.rentOn(x, H.today() < x.from ? x.from : H.today()))), this.btn(`open:${x.id}`, "sc_show", "link")]);
    let one = "";
    if (l && this.H.unit(l.unit)!.place === this.P.id) {
      const wait = l.tenants.filter((x) => !l.signed[x]), signed = H.signedAll(l);
      one = this.section(this.leaseName(l), `${this.facts([["bu_hint_prefix", this.m(l.rent)], ["prp_rent_deposit", this.m(l.deposit)], ["ct_f_notice", String(l.notice_days)], ["iv_col_prepared", H.staff.find((s) => s.id === l.by)?.name ?? l.by], ...(l.ok ? [["gl_col_approved_by", H.staff.find((s) => s.id === l.ok)?.name ?? l.ok] as const] : [])])}
        ${!l.ok ? `<div class="acl-acts">${this.btn(`agree:${l.id}`, "of_do_approve", "primary")}${this.btn(`drop:${l.id}`, "prp_withdraw")}</div>` : wait.length ? `<p class="note">${pqEsc(this.t("prp_each_tenant_signs_on"))}</p><div class="acl-acts">${wait.map((x) => `<button class="secondary" data-act="of:prp:sign:${l.id}:${pqEsc(x)}">${pqEsc(this.t("prp_signed_on_paper", { name: x }))}</button>`).join("")}</div>` : ""}
        ${l.rises.length ? `<h3>${pqEsc(this.t("prp_rent_rises"))}</h3>${this.table(["acl_f_from", "bu_hint_prefix", "of_col_state"], l.rises.map((r) => [pqEsc(r.from), pqEsc(this.m(r.rent)), r.ok ? pqEsc(this.t("prp_told_on", { day: r.told ?? "" })) : `${this.btn(`rise:${l.id}:${r.id}`, "prp_agree_tell_tenant", "link")}${this.btn(`risedrop:${l.id}:${r.id}`, "prp_withdraw", "link")}`]), [1])}` : ""}
        ${signed && H.state(l) !== "ended" ? `${l.rise ? `<h3>${pqEsc(this.t("prp_raise_rent"))}</h3>${this.form(this.field("rfrom", "acl_f_from", letMonths(H.today(), 3), "numeric") + this.field("rbp", "prp_rise_percent", "3", "decimal"), this.btn(`riseadd:${l.id}`, "acl_save"))}` : ""}<h3>${pqEsc(this.t("ct_h_notice"))}</h3>${l.notice ? `<p>${pqEsc(this.t("prp_last_day", { day: l.notice.last }))}</p>` : this.form(this.select("nside", "of_col_who", [["tenant", this.t("prp_tenant")], ["landlord", this.t("prp_landlord")]]) + this.field("nlast", "so_f_promo_to", letAdd(H.today(), l.notice_days), "numeric"), this.btn(`notice:${l.id}`, "acl_save"))}` : ""}${signed ? this.change.box(l) : ""}${this.join.signBox(l)}${this.rest.leaseBox(l)}`);
    }
    const free = H.units.filter((u) => u.place === this.P.id).map((u) => [u.id, u.name] as [string, string]);
    const add = free.length ? this.section(this.t("prp_write_agreement"), this.form(this.select("lunit", "prp_home_unit", free) + this.field("lten", "prp_tenants", "Nadia, Tom") + this.field("lfrom", "acl_f_from", H.today(), "numeric") + this.field("lto", "prp_last_day_leave_empty", letAdd(letMonths(H.today(), 12), -1), "numeric") + this.field("lrent", "prp_rent_each_month", "1000.00", "decimal") + this.field("ldep", "prp_rent_deposit", "1000.00", "decimal") + this.field("lnote", "ct_f_notice", "30", "numeric") + this.field("lcap", "prp_highest_rise_in_year", "5", "decimal") + this.many.pickText(), this.btn("lease", "acl_save", "primary"))) : "";
    return `${this.top("prp_leases")}${this.table(["prp_home_unit", "of_col_state", "acl_f_from", "bu_hint_prefix", "of_col_action"], rows, [3])}${one}${free.length ? this.wide.readBox(free) : ""}${this.rest.firstBox()}${add}${this.many.yearBox()}${this.many.textBox()}${this.join.codeBox()}`;
  }
  private rentPage(): string {
    const H = this.H, d = H.today(), on = this.leases().filter((l) => H.signedAll(l)), l = on.find((x) => x.id === this.open);
    const rows = on.map((x) => { const a = H.aged({ lease: x.id }, d); return [this.two(H.unit(x.unit)!.name, x.tenants.join(", ")), pqEsc(this.m(a.soon)), pqEsc(this.m(a.late.reduce((n, y) => n + y, 0))), pqEsc(this.m(H.credit(x.id))), this.btn(`open:${x.id}`, "sc_show", "link")]; });
    const one = !l ? "" : this.section(this.leaseName(l), `${this.table(["of_col_what", "iv_col_due", "of_col_amount", "acl_col_open"], H.bills.filter((b) => b.lease === l.id).slice(-12).map((b) => [this.two(this.billWord(b), b.from === b.to ? "" : `${b.from} – ${b.to}`), pqEsc(b.due), pqEsc(this.m(b.amount - b.off)), `${pqEsc(this.m(H.open(b)))}${b.kind === "late" && H.open(b) > 0 ? ` ${this.btn(`${H.letGo.some((g) => g.bill === b.id) ? "letgo" : "askgo"}:${b.id}`, H.letGo.some((g) => g.bill === b.id) ? "of_do_approve" : "prp_ask_let_go", "link")}` : ""}`]), [2, 3])}
      ${H.bills.some((b) => b.lease === l.id && b.kind === "late" && H.open(b) > 0) ? `<div class="acl-form">${this.field("gwhy", "prp_why_let_late_fee", this.t("prp_bank_was_closed"))}</div>` : ""}${H.pays.some((p) => p.lease === l.id && p.state === "sent") ? `<p class="note">${pqEsc(this.t("iv_waiting_provider"))}</p>` : ""}${H.planOk(l.id, d) ? `<p>${pqEsc(this.t("prp_plan_being_kept"))}</p>` : ""}
      <h3>${pqEsc(this.t("prp_take_rent"))}</h3>${this.form(this.field("yamount", "of_col_amount", "1000.00", "decimal") + this.select("yway", "pa_col_channel", [["cash", this.t("prp_cash_in_hand")], ["link", this.t("sch_by_link")]]), this.btn(`pay:${l.id}`, "acl_save", "primary"))}
      ${H.owed(l.id) > 0 && !H.planOk(l.id, d) ? `<h3>${pqEsc(this.t("prp_pay_old_rent_in"))}</h3>${this.form(this.field("nparts", "prp_number_of_parts", "3", "numeric") + this.field("nfirst", "so_f_promo_from", letMonths(d, 1), "numeric"), this.btn(`plan:${l.id}`, "acl_save"))}` : ""}${this.join.coverBox(l)}`);
    return `${this.top("prp_rent")}${this.table(["prp_home_unit", "of_bucket_current", "of_case_late", "prp_paid_ahead", "of_col_action"], rows, [1, 2, 3])}<div class="acl-acts">${this.btn("bill", "prp_bill_what_has_begun", "primary")}${this.btn("latefees", "prp_add_late_fees")}</div>${one}${this.start.pointsBox()}${this.tell.receiptBox()}${this.join.invBox()}`;
  }
  private depositsPage(): string {
    const H = this.H, on = this.leases().filter((l) => H.signedAll(l) && l.deposit > 0), l = on.find((x) => x.id === this.open), d = l && H.deposits.find((x) => x.lease === l.id), held: Record<string, string> = { scheme: "prp_licensed_scheme", landlord_account: "prp_landlords_own_separate_account", guarantee: "prp_guarantee" }, why: Record<string, string> = { damage: "sch_ik_property", cleaning: "prp_cleaning", missing: "acl_acq_missing", rent_owed: "prp_rent_owed", bills_owed: "prp_bills_owed" };
    const rows = on.map((x) => { const y = H.deposits.find((z) => z.lease === x.id); return [this.two(H.unit(x.unit)!.name, x.tenants.join(", ")), pqEsc(this.m(x.deposit)), pqEsc(y ? this.t(held[y.held]!) : this.t("prp_not_written_down_yet")), y && H.state(x) === "ended" ? pqEsc(this.m(H.toGiveBack(x.id))) : "–", this.btn(`open:${x.id}`, "sc_show", "link")]; });
    const one = !l ? "" : this.section(this.leaseName(l), !d ? this.form(this.select("dheld", "prp_held_at", PROPERTY.deposit.held.map((x) => [x, this.t(held[x]!)])) + this.field("dref", "acl_f_ref", "S-1024"), this.btn(`dep:${l.id}`, "acl_save", "primary"))
      : `${this.facts([["prp_rent_deposit", this.m(d.amount)], ["prp_held_at", this.t(held[d.held]!)], ["acl_f_ref", d.ref], ["prp_given_back", this.m(d.back.reduce((n, x) => n + x.amount, 0))]])}${H.state(l) !== "ended" ? `<p class="note">${pqEsc(this.t("prp_nothing_kept_back_before"))}</p>` : `${this.table(["cs_col_reasons", "prp_before_after", "of_col_amount", "of_col_state"], d.less.map((x, i) => [pqEsc(this.t(why[x.reason]!)), pqEsc(`${x.was} → ${x.is}`), pqEsc(this.m(x.amount)), !x.ok && !x.settled ? `${this.btn(`dok:${l.id}:${i}`, "of_do_approve", "link")}${this.btn(`dno:${l.id}:${i}`, "prp_no_keep", "link")}` : pqEsc(this.t(x.settled ? "prp_settled_full" : x.says === "disagree" ? "prp_tenant_disagrees" : "prp_waiting_tenant"))]), [2])}
        ${this.form(this.select("kwhy", "cs_col_reasons", PROPERTY.deposit.reasons.map((x) => [x, this.t(why[x]!)])) + this.field("kwas", "prp_when_moving_in", this.t("prp_door_whole")) + this.field("kis", "prp_when_moving_out", this.t("prp_door_broken")) + this.field("kamount", "of_col_amount", "75.00", "decimal"), this.btn(`keep:${l.id}`, "prp_ask_keep_this_back"))}${H.toGiveBack(l.id) > 0 ? `<div class="acl-acts">${this.btn(`back:${l.id}`, "prp_was_given_back", "primary", { amount: this.m(H.toGiveBack(l.id)) })}</div>` : ""}`}`);
    return `${this.top("prp_deposits")}${this.table(["prp_home_unit", "prp_rent_deposit", "prp_held_at", "prp_give_back", "of_col_action"], rows, [1, 3])}${one}`;
  }
  private ownersPage(): string {
    const H = this.H, P = this.P, d = H.today(), from = (this.f["ofrom"] ||= `${d.slice(0, 7)}-01`), to = (this.f["oto"] ||= letAdd(letMonths(`${d.slice(0, 7)}-01`, 1), -1)), st = H.statement(P.id, from, to), kinds: Record<string, string> = { repair: "fa_mk_repair", upkeep: "fa_maintenance", insurance: "of_acct_6120", tax: "prp_property_tax", utility: "prp_water_power", other: "acl_bk_other" };
    const costs = H.costs.filter((x) => x.place === P.id).slice(-10).map((x) => [this.two(x.what, `${this.t(kinds[x.kind]!)} · ${x.day}`), pqEsc(this.m(x.amount)), x.ok ? pqEsc(this.t("of_agreed")) : this.btn(`cok:${x.id}`, "of_do_approve", "link")]);
    const outs = H.payouts.filter((x) => x.place === P.id).map((x) => [pqEsc(x.owner), pqEsc(this.m(x.amount)), x.state === "prepared" ? this.btn(`ook:${x.id}`, "prp_approve_send", "link") : pqEsc(this.t(x.state === "sent" ? "iv_waiting_provider" : x.state === "confirmed" ? "prp_payment_confirmed" : "bu_p_failed"))]);
    return `${this.top("prp_owners")}<div class="acl-form">${this.field("ofrom", "acl_f_from", "2026-11-01", "numeric")}${this.field("oto", "acl_f_to", "2026-11-30", "numeric")}</div>${this.table(["of_role_owner", "cs_col_before", "acl_col_received", "ts_col_fees", "fa_col_costs", "prp_paid_out", "acl_nci_closing", "of_col_action"], st.map((r) => [pqEsc(r.owner), ...[r.opening, r.income, r.fee, r.costs, r.paid, r.closing].map((x) => pqEsc(this.m(x))), H.free(P.id, r.owner) > 0 ? this.btn(`out:${r.owner}`, "prp_prepare", "link", { amount: this.m(H.free(P.id, r.owner)) }) : ""]), [1, 2, 3, 4, 5, 6])}
      ${H.proof(P.id).whole ? `<p class="note">${pqEsc(this.t("prp_everything_came_in_accounted"))}</p>` : ""}${this.section(this.t("prp_money_owners"), this.table(["of_role_owner", "of_col_amount", "of_col_state"], outs, [1]))}${this.desk.putBox()}
      ${this.section(this.t("fa_col_costs"), `${this.table(["of_col_what", "of_col_amount", "of_col_state"], costs, [1])}${this.form(this.select("ckind", "acl_col_journal_kind", PROPERTY.owners.costs.map((x) => [x, this.t(kinds[x]!)])) + this.field("cwhat", "of_col_what", this.t("prp_new_lock")) + this.field("camount", "of_col_amount", "120.00", "decimal") + this.field("cday", "sc_f_day", d, "numeric"), this.btn("cost", "acl_save"))}${this.change.rebillBox()}`)}`;
  }

  /** A labelled sample: a building with homes, a shop, late rent, a rise, a deposit in question, repairs and owners. */
  sample(): void {
    this.sampleOn = true; this.note = null; this.open = ""; this.f = {}; this.day = this.c.today; this.H = this.make(); this.K = this.trail.watch(new LiveUpkeep(this.H, () => this.now())); this.S = new LiveSpace(this.H); this.A = new LiveAhead(this.H, () => this.now(), () => this.c.video?.() ?? false); this.more = new PropertyMore(this); this.wide.reset();
    const H = this.H, end = this.c.today, start = letMonths(`${end.slice(0, 7)}-01`, -6), cur = this.c.currency(), unit = this.c.minor("1", cur) ?? 1, place = H.addPlace("mia", { name: "River House", kind: "building", currency: cur, country: this.c.country() || "XX", owners: [{ owner: "Ann", bp: 6000 }, { owner: "Ben", bp: 4000 }], from: start, fee_bp: 800, keep: 200 * unit, cost_limit: 150 * unit }).id!;
    const u = (name: string, kind: "home" | "shop", area: number): string => H.addUnit("mia", { place, name, kind, area }).id!, us = [u("A1", "home", 5200), u("A2", "home", 6100), u("A3", "home", 5200), u("A4", "home", 7000), u("S1", "shop", 9000)];
    const terms = (over: Partial<LetTerms>): LetTerms => ({ unit: us[0]!, tenants: ["Nadia"], kind: "home", from: start, to: null, rent: 900 * unit, every: "month", align: "calendar", due_in: 4, extras: [], steps: [], free: [], deposit: 900 * unit, notice_days: 30, rise: { kinds: ["percent", "index"], told_days: 60, months_between: 6, cap_bp: 500 }, late: null, words: "Sample", ...over });
    const write = (o: Partial<LetTerms>): string => { const id = H.write("leo", terms(o)).id!; H.agree(id, "mia"); for (const x of H.lease(id)!.tenants) H.sign(id, x, H.hash(H.lease(id)!)); return id; };
    this.day = start; const a = write({}), b = write({ unit: us[1]!, tenants: ["Tom", "Iris"], rent: 1100 * unit, deposit: 1100 * unit }), gone = write({ unit: us[2]!, tenants: ["Karl"], to: letAdd(letMonths(`${end.slice(0, 7)}-01`, 0), -1) }), shop = write({ unit: us[4]!, tenants: ["Zed Books"], kind: "business", to: letAdd(letMonths(start, 24), -1), rent: 1500 * unit, deposit: 0 });
    for (const [l, ref] of [[a, "S-1021"], [b, "S-1022"], [gone, "S-1023"]] as const) H.takeDeposit("bea", l, H.lease(l)!.deposit, "scheme", ref);
    for (let m = 0; m <= 6; m++) { const f = letMonths(start, m); if (f > end) break; this.day = f; H.billAll("bea"); for (const l of [a, b, gone, shop]) { const o = H.bills.filter((x) => x.lease === l).reduce((n, x) => n + H.open(x), 0); if (o > 0 && !(l === b && m >= 5)) H.pay("bea", l, o, "cash"); } }
    this.day = end; H.pay("Tom", b, 400 * unit, "link"); H.prepareRise("leo", a, { from: letMonths(`${end.slice(0, 7)}-01`, 3), kind: "percent", bp: 300 }); H.keepBack("bea", gone, { reason: "damage", amount: 75 * unit, was: this.t("prp_door_whole"), is: this.t("prp_door_broken") });
    H.cost("bea", { place, kind: "insurance", what: this.t("prp_building_insurance"), amount: 480 * unit, day: end }); H.cost("bea", { place, kind: "upkeep", what: this.t("prp_garden"), amount: 60 * unit, day: end }); H.write("leo", terms({ unit: us[2]!, tenants: ["Rosa"], from: letAdd(end, 10) }));
    this.more.sample({ place, us, a, b, shop, unit }); this.keys.sample(place, us); this.rest.sample(place, us); this.tell.sample(place, us[0]!, "Nadia"); this.many.sample(); this.S.value("olu", place, end, 600_000 * unit, this.t("fa_hint_valuer"));
    const cur2 = cur === "EUR" ? "USD" : "EUR", two = H.addPlace("mia", { name: "Mill Lane 3", kind: "building", currency: cur2, country: this.c.country() || "XX", owners: [{ owner: "Ann", bp: 10000 }], from: end }).id!, m1 = H.addUnit("mia", { place: two, name: "1", kind: "home", area: 6400 }).id!; H.addUnit("mia", { place: two, name: "2", kind: "home", area: 5800 });
    const ml = H.write("leo", terms({ unit: m1, tenants: ["Lena"], from: end, to: letAdd(end, 60), rent: 80_000, deposit: 0, rise: null })).id!; H.agree(ml, "mia"); H.sign(ml, "Lena", H.hash(H.lease(ml)!)); this.join.reset();
    const L = this.join.L; L.setSpot("mia", place, { lat: -1_286_400, lon: 36_817_200 }); L.setSpot("mia", two, { lat: -1_262_300, lon: 36_803_900 }); L.setHood("mia", place, this.t("prp_hood_eg"));
    L.advert("leo", { unit: us[3]!, rent: 1200 * unit, from: letAdd(end, 14), words: this.t("prp_garden"), deposit: 1200 * unit }); this.look.reset(); this.extra.sample(place, "Nadia", a); this.start.sample(place); this.desk.sample(place, "Nadia", a);
  }

  fileIn(key: string, bytes: Uint8Array, name = ""): boolean { return this.desk.fileIn(key, bytes, name) || this.wide.fileIn(key, bytes, name); }
  act(a: string): boolean {
    if (!a.startsWith("of:prp:")) return false; const rest = a.slice(7), [k = "", v = "", x = ""] = rest.split(":"), H = this.H, f = this.f, w = this.who;
    this.day ||= this.c.today; const on = this.join.chart.act(a, w); if (on) { this.note = null; if (this.join.chart.chosen) { f["place"] = this.join.chart.chosen; this.open = ""; } return true; }
    if (this.H.places.length) { if (this.tell.act(rest) || this.extra.act(rest) || this.start.act(rest) || this.desk.act(rest) || this.many.act(rest) || this.look.act(rest) || this.wide.act(rest) || this.join.act(rest)) return true; if (this.rest.act(rest) || this.more.act(rest) || this.keys.act(rest) || this.change.act(rest)) return true; }
    if (k === "ask") { this.note = null; this.asked = (f["ask"] ?? "") as PaAsk; return true; }
    if (k === "grid") { const n = this.grid().act(rest.slice(5)); if (n > 0) this.note = { ok: true, text: this.t("of_grid_added", { n }) }; return true; }
    this.note = null; const bp = (key: string): number => { const s = (f[key] ?? "").trim().replace(",", "."); return /^\d{1,3}(\.\d{1,2})?$/.test(s) ? Math.round(Number(s) * 100) : s ? NaN : 0; };
    if (k === "sample") this.sample();
    else if (k === "open") { this.open = this.open === v ? "" : v; const j = this.K.jobs.find((y) => y.id === v); if (j) f["jhaste"] = j.haste; }
    else if (k === "place") { const r = H.addPlace(w, { name: f["pname"] ?? "", kind: (f["pkind"] || "building") as "building", currency: this.c.currency(), country: this.c.country() || "XX", owners: this.readOwners(f["powners"] ?? ""), from: this.day, fee_bp: bp("pfee") }); if (this.said(r)) { f["place"] = r.id!; this.clear("pname", "powners", "pfee"); } }
    else if (k === "shares") { if (this.said(H.setShares(w, this.P.id, (f["nfrom"] ?? "").trim(), this.readOwners(f["nowners"] ?? "")))) this.clear("nowners", "nfrom"); }
    else if (k === "units") this.saveUnits();
    else if (k === "off") this.said(H.offUse(w, v, "repair", this.day)); else if (k === "on") this.said(H.backInUse(w, v, this.day));
    else if (k === "lease") {
      const cap = bp("lcap"), r = H.write(w, { unit: f["lunit"] ?? "", tenants: (f["lten"] ?? "").split(/[,;،、，]/).map((y) => y.trim()).filter(Boolean), kind: "home", from: (f["lfrom"] ?? "").trim(), to: (f["lto"] ?? "").trim() || null, rent: this.c.minor(f["lrent"] ?? "", this.P.currency) ?? NaN, every: "month", align: "calendar", due_in: 4, extras: [], steps: [], free: [], deposit: (f["ldep"] ?? "").trim() ? (this.c.minor(f["ldep"]!, this.P.currency) ?? NaN) : 0, notice_days: (f["lnote"] ?? "").trim() ? pqInt(f["lnote"]) : 30, rise: cap > 0 ? { kinds: ["percent", "index"], told_days: 60, months_between: 12, cap_bp: cap } : null, late: null, words: this.many.words({ unit: f["lunit"] ?? "", tenants: (f["lten"] ?? "").split(/[,;،、，]/).map((y) => y.trim()).filter(Boolean), from: (f["lfrom"] ?? "").trim(), rent: this.c.minor(f["lrent"] ?? "", this.P.currency) ?? NaN, notice_days: (f["lnote"] ?? "").trim() ? pqInt(f["lnote"]) : 30 }) });
      if (this.said(r)) { this.open = r.id!; this.clear("lten", "lfrom", "lto", "lrent", "ldep"); }
    }
    else if (k === "agree") this.said(H.agree(v, w)); else if (k === "drop") { if (this.said(H.drop(v, w))) this.open = ""; }
    else if (k === "sign") { const l = H.lease(v), name = rest.split(":").slice(2).join(":"); this.said(H.can(w, PROPERTY.lease.set) && l ? H.sign(v, name, H.hash(l)) : { ok: false, why: "not_allowed" }); }
    else if (k === "riseadd") { if (this.said(H.prepareRise(w, v, { from: (f["rfrom"] ?? "").trim(), kind: "percent", bp: bp("rbp") }))) this.clear("rfrom", "rbp"); }
    else if (k === "rise") this.said(H.approveRise(v, x, w));
    else if (k === "notice") { if (this.said(H.notice(v, f["nside"] === "landlord" ? "landlord" : "tenant", w, this.day, (f["nlast"] ?? "").trim()))) this.clear("nlast"); }
    else if (k === "bill") { const r = H.billAll(w); this.said(r, "bu_ok_made", { n: r.made.length }); }
    else if (k === "latefees") { const r = H.lateFees(w); if (r.ok && r.skipped.some((s) => s.why === "country_not_confirmed")) this.note = { ok: false, text: this.t("prp_late_fees_wait_until"), how: this.t("fd_ask_manager") }; else this.said(r, "bu_ok_made", { n: r.made.length }); }
    else if (k === "pay") { const way = f["yway"] === "link" ? "link" as const : "cash" as const; if (this.said(H.pay(w, v, this.amount("yamount"), way), way === "link" ? "iv_waiting_provider" : "acl_ok_kept")) this.clear("yamount"); }
    else if (k === "plan") { if (this.said(H.plan(w, v, pqInt(f["nparts"]), (f["nfirst"] ?? "").trim()))) this.clear("nparts", "nfirst"); }
    else if (k === "askgo") this.said(H.askLetGo(w, v, f["gwhy"] ?? "")); else if (k === "letgo") this.said(H.letItGo(v, w));
    else if (k === "dep") { if (this.said(H.takeDeposit(w, v, H.lease(v)!.deposit, (f["dheld"] || "scheme") as "scheme", f["dref"] ?? ""))) this.clear("dref"); }
    else if (k === "keep") { if (this.said(H.keepBack(w, v, { reason: (f["kwhy"] || "damage") as "damage", amount: this.amount("kamount"), was: f["kwas"] ?? "", is: f["kis"] ?? "" }))) this.clear("kwas", "kis", "kamount"); }
    else if (k === "dok") this.said(H.okKeep(v, Number(x), w)); else if (k === "back") this.said(H.giveBack(w, v));
    else if (k === "cost") { if (this.said(H.cost(w, { place: this.P.id, kind: (f["ckind"] || "other") as "other", what: f["cwhat"] ?? "", amount: this.amount("camount"), day: (f["cday"] ?? "").trim() || this.day }))) this.clear("cwhat", "camount", "cday"); }
    else if (k === "cok") this.said(H.okCost(v, w)); else if (k === "out") { const o = rest.slice(4); this.said(H.preparePayout(w, this.P.id, o, H.free(this.P.id, o))); }
    else if (k === "ook") this.said(H.approvePayout(v, w), "iv_waiting_provider");
    return true;
  }
  input(key: string, value: string): boolean {
    if (!key.startsWith("of:prp:")) return false; const rest = key.slice(7);
    if (rest === "who") { this.who = value; this.note = null; } else if (rest.startsWith("grid:")) this.grid().input(rest.slice(5), value);
    else if (rest.startsWith("f:")) { this.f[rest.slice(2)] = value; if (rest === "f:place") this.open = ""; } return true;
  }
}

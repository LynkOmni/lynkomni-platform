/** LynkBooking in the browser and the Business app (section 8; catalog/bookings.v1.json): the front desk with the ticket check, the
 *  calendar, what waits for an answer, prices and rules, passes and gifts, reviews and questions, and the setup. Pages are drawn only
 *  here, from LynkBooking's engines (ts/src/booklive.ts and ts/src/bookplus.ts), which work on their own with no other LynkOmni
 *  product. Words live in web/office (prefix bo_). The host binds data-act (of:bo:...) and data-in (of:bo:...). */
import type { CoRoads } from "./cabroads.js";
import { BOOKFIND } from "./bookfind.generated.js";
import { BOOKINGS } from "./bookings.generated.js";
import type { DeskCloud, DkCall } from "./deskcloud.js";
import { DeskRecords } from "./deskrecords.js";
import type { DrHost } from "./deskrecords.js";
import type { CabDesk } from "./cabcloud.js";
import type { CarDesk } from "./carcloud.js";
import type { ShowDesk } from "./showcloud.js";
import type { LcTold, LineDesk } from "./linecloud.js";
import { LiveBooking, bkAt, bkDate, bkDay, bkMinute, bkShare, bkWeekday } from "./booklive.js";
import type { Bk, BkAsk, BkKind, BkRes, BkRule, BkService, BkUnit, BkWay } from "./booklive.js";
import { LiveBookingPlus } from "./bookplus.js";
import { BookTalk, btDraft } from "./booktalk.js";
import type { BtAsk } from "./booktalk.js";
import { whoDeskHtml } from "./whodesk.js";
import type { BpReview } from "./bookplus.js";
import { noticeHtml } from "./errorbox.js";
import { DataGrid } from "./datagrid.js";
import type { GridCol } from "./datagrid.js";
import { HO_PAGES, HotelPages } from "./hotelview.js";
import { LiveHotel } from "./hotellive.js";
import { HM_PAGES, HomePages } from "./homeview.js";
import { LiveHomes } from "./homelive.js";
import { CB_PAGES, CabPages } from "./cabview.js";
import { SHOWDESK_PAGES, ShowPages } from "./showview.js";
import { DeskExtra } from "./visitextra.js";
import { PL_KINDS, plKind } from "./placekinds.js";
import { LayoutUse } from "./layoutuse.js";
import { LiveLayouts } from "./layoutlive.js";
import type { LcCall } from "./layoutcloud.js";
import { WorkPages } from "./bookwork.js";
import type { WkCall } from "./bookwork.js";
import { PlanView } from "./planview.js";
import type { PvSale } from "./planview.js";
import { VISITDESK_PAGES, VisitPages } from "./visitview.js";
import { HIRE_PAGES, HirePages } from "./hireview.js";
import { PAGE_PAGES, PageEdit } from "./pageedit.js";
import { StayAskView } from "./stayaskview.js";
import { PhotoEdit } from "./photoedit.js";
import { WishView, WS_EG } from "./wishview.js";
import { CV_PAGES, CarPages } from "./carview.js";
import { LN_PAGES, LinePages } from "./lineview.js";
import { LiveLine } from "./linelive.js";
import { LineOps } from "./lineops.js";
import { LiveBoat } from "./boatlive.js";
import type { LiveRail } from "./raillive.js";
import { HOMES } from "./homes.generated.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";

type Bf = (k: string, v?: Record<string, string | number>) => string;
/** A real business: its live bookings (ts/src/deskcloud.ts) and who is signed in here. */
export interface BoDesk { cloud: DeskCloud; who: string; name: string; people: readonly { id: string; role: string }[]; now: () => number; /** Buses, trains and boats of a real business (ts/src/linecloud.ts). */ line?: LineDesk; /** Rented vehicles of a real business (ts/src/carcloud.ts). */ cars?: CarDesk; /** Taxis and transfers of a real business (ts/src/cabcloud.ts). */ cabs?: CabDesk; /** Events and cinema of a real organiser (ts/src/showcloud.ts). */ shows?: ShowDesk; /** The records of a hotel or a host beside its bookings (services/desk_records.py). */ records?: DkCall; /** Keeps on this device what has not reached the cloud. */ box?: (app: string) => Pick<DrHost, "keep" | "kept">; /** What could not stand, and why. */ refused?: (c: string, why: string) => void }
export interface BoCtx { /** LynkMap's roads between the business's own places (ts/src/cabroads.ts); null while they are still coming. */ roads?: () => CoRoads | null; /** Booking for work of a real business (services/booking_work.py). */ work?: WkCall; /** What was brought to a place and paid, for the till of this device. */ sold?: (sale: PvSale) => void; desk?: BoDesk; /** One of the five states, with its word (ts/src/officeview.ts). */ chip?: (state: "queued") => string; t: Bf; icon: (id: string) => string; today: string; /** The reader's language. */ locale: () => string; /** The time zone of the business's own country. */ zone: () => string; /** False while there is no internet. */ online?: () => boolean; /** The door to the cloud for the layouts of a real business (ts/src/layoutcloud.ts). */ layouts?: { call: LcCall; who: string }; /** The whole page once more, after the cloud answered. */ redraw?: () => void; currency: () => string; money: (minor: number, currency: string) => string; minor: (typed: string, currency: string) => number | null; /** The smaller parts of one unit of a currency. */ unit: (currency: string) => number }
export const BO_PAGES = ["bk_day", "bk_calendar", "bk_waiting", ...HO_PAGES, ...HM_PAGES, ...LN_PAGES, ...CV_PAGES, ...CB_PAGES, ...SHOWDESK_PAGES, ...VISITDESK_PAGES, ...HIRE_PAGES, ...PAGE_PAGES, "bk_plan", "bk_prices", "bk_passes", "bk_work", "bk_reviews", "bk_setup"] as const;
const boEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const BO_STAFF = [{ id: "grace", role: "owner", word: "of_sample_staff_1", role_word: "of_role_owner" }, { id: "eric", role: "manager", word: "of_sample_staff_2", role_word: "of_role_manager" }] as const;
const BO_WHY: Record<string, string> = { link: "bo_vd_bad", group_rooms: "bo_why_group_rooms", group_people: "bo_why_group_people",  number: "bo_why_number", rooms: "bo_ho_bad", rates: "bo_ho_bad", he_units: "bo_ho_units", too_much: "bo_why_number", parts: "bo_why_number", changed: "sd_why_state", other: "bo_why_other", left: "ln_why_left", full: "bo_why_full", past: "bo_why_past", guests: "bo_why_guests", not_whole: "bo_why_number", rules: "bo_why_number", share: "bo_why_number", times: "bo_why_number", limit: "bo_why_number", fits: "bo_why_number", name: "bo_why_name", customer: "bo_why_name", units: "bo_why_units", no_service: "bo_why_service", time: "bo_why_time", nights: "bo_why_time", hours: "bo_why_hours", season: "bo_why_time",
  someone_else: "bo_why_someone_else", work_rules: "bo_w_why_rules", offline: "bo_w_lost", too_early: "bo_why_too_early", pay_first: "bo_why_pay_first", hold_over: "bo_why_hold_over", stay_too_short: "bo_why_nights", stay_too_long: "bo_why_nights", no_arrival: "bo_why_arrival", too_soon: "bo_why_notice", too_far: "bo_why_ahead", too_many_at_once: "bo_why_at_once", no_session: "bo_why_time", per_person: "bo_why_per_person", file: "bo_why_file", no_uses: "bo_why_uses", over: "bo_why_over", no_gift: "bo_why_gift", no_pass: "bo_why_uses", used: "bo_why_gift", currency: "bo_why_currency", form: "bo_why_name", already: "bo_why_already", free_now: "bo_why_free_now", seats: "bo_why_number", seat_taken: "bo_why_full", choose_seats: "bo_why_seats", nothing_owed: "bo_why_nothing" };
const boInt = (s: string | undefined): number => (/^\d{1,9}$/.test((s ?? "").trim()) ? Number((s ?? "").trim()) : NaN);
const boDate = (s: string | undefined): string | null => { const d = (s ?? "").trim(), t = Date.parse(`${d}T00:00:00Z`); return /^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === d ? d : null; };
const boClock = (s: string | undefined): number | null => { const m = /^(\d{1,2}):(\d\d)$/.exec((s ?? "").trim()); return !m || Number(m[1]) > 24 || Number(m[2]) > 59 || Number(m[1]) * 60 + Number(m[2]) > 1440 ? null : Number(m[1]) * 60 + Number(m[2]); };
const boHm = (m: number): string => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const BO_KINDS: readonly [BkKind, BkWay, BkUnit["kind"]][] = [["appointment", "time", "person"], ["stay", "nights", "room"], ["table", "table", "table"], ["class", "class", "room"], ["tour", "tickets", "person"], ["event", "tickets", "space"], ["rental", "thing", "thing"], ["space", "thing", "space"], ["transfer", "thing", "vehicle"]];

export class BookView {
  who = "grace"; note: { ok: boolean; text: string; how?: string } | null = null; sampleOn = false; open = "";
  f: Record<string, string> = {}; day: string; now: number;
  private people: { id: string; role: string }[] = BO_STAFF.map((p) => ({ id: p.id, role: p.role }));
  private B!: LiveBooking; private lu!: LayoutUse; private X!: LiveBookingPlus; private H!: LiveHotel; private hp!: HotelPages; private L!: LiveHomes; private mp!: HomePages; private N!: LiveLine; private NO!: LineOps; private lp!: LinePages; private cv!: CarPages; private cb!: CabPages; private sv!: ShowPages; private vt!: VisitPages; private vm!: DeskExtra; private pp!: PlanView; private ly!: LiveLayouts; private codes = new Map<string, string>(); private fresh = ""; private outText = "";
  constructor(private c: BoCtx) { this.day = c.today; this.now = Date.parse(`${c.today}T08:00:00Z`) / 1000; this.real(); this.make(); }
  /** On a real business the clock and the person are never a choice of the page. */
  private real(): void { const d = this.c.desk; if (!d) return; this.now = d.now(); this.who = d.who; this.people = [...d.people]; d.cloud.book.by = d.who; d.line?.who(d.who); d.cars?.who(d.who); d.cabs?.who(d.who); d.shows?.who(d.who); }
  wk!: WorkPages;
  private make(): void {
    this.wk = new WorkPages({ t: (k, v) => this.t(k, v), e: boEsc, f: () => this.f, who: () => this.who, money: (n, c) => this.c.money(n, c), minor: (s) => this.c.minor(s, this.cur()), cur: () => this.cur(), day: (t) => this.when(t), today: () => this.c.today, month: (m) => new Intl.DateTimeFormat(this.c.locale(), { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${m}-15T00:00:00Z`)),
    btn: (a, w, c) => this.btn(a, w, c), acts: (...b) => this.acts(...b), field: (k, l, x) => this.field(k, l, x), select: (k, l, o) => this.select(k, l, o), sel: (k, o) => this.sel(k, o), table: (h, r, n) => this.table(h, r, n), section: (t, b, r) => this.section(t, b, r), said: (r, w) => this.said(r, w), role: (w) => this.people.find((p) => p.id === w)?.role ?? (w === "ada" ? "staff" : ""),
    ...(this.c.work ? { call: this.c.work } : {}), draw: () => this.c.redraw?.() });
    const dg = (x: string): string => shaHex(sha256(shaUtf8(x.trim().toUpperCase())));
    this.B = this.c.desk?.cloud.book ?? new LiveBooking(this.people, () => this.now, { code: () => this.code(8), digest: dg });
    this.X = this.c.desk?.cloud.plus ?? new LiveBookingPlus(this.B, dg); this.H = new LiveHotel(this.B); this.hp = new HotelPages(this);
    this.L = new LiveHomes(this.B, this.H, { digest: dg, commission: (b, n) => bkShare(n, ["lynkbooking", "partner"].includes(b.source) ? HOMES.commission.stay_bps : HOMES.commission.own_customers_bps) }); this.mp = new HomePages(this);
    const ln = this.c.desk?.line; this.N = ln?.L ?? new LiveLine(this.people, () => this.now, { code: () => this.code(8), digest: dg }); this.NO = ln?.O ?? new LineOps(this.N); this.boats = new LiveBoat(this.N.people, this.N.now); this.lp = new LinePages(this); this.cv = new CarPages(this); this.cb = new CabPages(this); this.sv = new ShowPages(this); this.vt = new VisitPages(this); this.beside(); this.vm = new DeskExtra(this);
    this.ly = new LiveLayouts(this.people, () => this.now);
    this.pp = new PlanView({ t: this.t, esc: boEsc, num: (n) => new Intl.NumberFormat(this.c.locale()).format(n), lang: () => this.c.locale(), money: (n) => this.c.money(n, this.cur()), minor: (x) => this.minor(x), by: () => this.t(BO_STAFF.find((p) => p.id === this.who)!.word), now: () => this.now, act: "of:bo:pp", kinds: PL_KINDS.filter((k) => !plKind(k).staff), sample: () => (this.sampleOn && !this.c.layouts ? this.c.unit(this.cur()) : null), price: (x) => this.sy.price(x), places: () => this.B.places.map((p) => p.name), online: () => this.c.online?.() ?? true, ...(this.c.sold ? { sold: this.c.sold } : {}), currency: () => this.cur(), ...(this.c.layouts ? { cloud: this.c.layouts, ...(this.c.redraw ? { draw: this.c.redraw } : {}) } : {}) });
    this.lu = new LayoutUse({ t: this.t, e: boEsc, n: (n) => this.digits(n), f: () => this.f, now: () => this.now, who: () => this.who, people: () => this.people.map((p) => [p.id, this.t(BO_STAFF.find((q) => q.id === p.id)?.word ?? "")] as const).filter(([, w]) => w), manages: () => this.manages(), btn: (a, w, c) => this.btn(a, w, c), field: (k, l, e, m) => this.field(k, l, e, m), select: (k, l, o) => this.select(k, l, o), sel: (k, o) => this.sel(k, o), when: (x) => this.when(x), stamp: (x) => this.stamp(x), day: () => this.day, tell: (ok, text) => { this.note = { ok, text }; } }, this.ly, this.pp);
  }
  t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  /** What this business hires out. */
  readonly sy = new HirePages(this); /** What customers read about each offer. */ readonly pg = new PageEdit(this); /** What guests of a house wait for. */ readonly sk = new StayAskView(this); /** Who wants a price or a look first. */ readonly wi = new WishView(this); /** The business's own photos. */ readonly ph = new PhotoEdit(this); get deskCloud(): DeskCloud | null { return this.c.desk?.cloud ?? null; } redraw(): void { this.c.redraw?.(); } get day0(): string { return this.c.today; }
  get booking(): LiveBooking { return this.B; }
  get more(): LiveBookingPlus { return this.X; }
  get hotel(): LiveHotel { return this.H; }
  get homes(): LiveHomes { return this.L; }
  get rent(): CarPages { return this.cv; }
  get cabs(): CabPages { return this.cb; }
  get showDesk(): ShowPages { return this.sv; } get visitDesk(): VisitPages { return this.vt; } get extra(): DeskExtra { return this.vm; } get planner(): PlanView { return this.pp; } get layouts(): LiveLayouts { return this.ly; }
  locale(): string { return this.c.locale(); }
  digits(n: number): string { return new Intl.NumberFormat(this.c.locale()).format(n); }
  get line(): LiveLine { return this.N; }
  get lineOps(): LineOps { return this.NO; }
  unit(): number { return this.c.unit(this.cur()); }
  /** Where homes, rooms and staff of this business belong: made the first time something is added. */
  placeId(): string { return this.B.places[0]?.id ?? this.B.addPlace(this.t("of_sample_business"), this.c.zone(), this.who).id!; }
  fileIn(key: string, bytes: Uint8Array): boolean { return this.ph.fileIn(key, bytes) || this.mp.fileIn(key, bytes); }
  money(n: number, currency: string): string { return this.c.money(n, currency); }
  minor(typed: string): number | null { return this.c.minor(typed, this.cur()); }
  /** On a real business: its bookings are the live ones and every desk has the same. */ get onLive(): boolean { return !!this.c.desk; }
  /** Who works at the desk: more than looking, less than setting things up. */ deskMay(): boolean { return this.people.some((p) => p.id === this.who && ["owner", "manager", "desk"].includes(p.role)); }
  get live(): LiveBooking { return this.B; }
  manages(): boolean { return this.people.some((p) => p.id === this.who && ["owner", "manager"].includes(p.role)); }
  reset(): void { this.note = null; this.open = ""; this.fresh = ""; }

  // ---- parts -------------------------------------------------------------------------------------------------------------------
  zone(): string { return this.B.places[0]?.zone ?? this.c.zone(); }
  hm(t: number): string { return boHm(bkMinute(t, this.zone())); }
  when(t: number): string { return `${bkDate(t, this.zone())} ${this.hm(t)}`; }
  span(b: { from: number; to: number }): string { return bkDate(b.from, this.zone()) === bkDate(b.to, this.zone()) ? `${this.hm(b.from)} – ${this.hm(b.to)}` : `${this.when(b.from)} – ${this.when(b.to)}`; }
  cur(): string { return this.c.currency(); }
  btn(act: string, word: string, cls = "secondary"): string { if (this.c.desk && act === "sample") return ""; return `<button class="${cls}" data-act="of:bo:${boEsc(act)}">${boEsc(this.t(word))}</button>`; }
  acts(...b: string[]): string { return `<div class="acl-acts">${b.join("")}</div>`; }
  field(key: string, label: string, eg: string, more = ""): string {
    return `<label class="of-field" for="bo_${key}"><span>${boEsc(this.t(label))}</span><input id="bo_${key}" data-in="of:bo:f:${key}" autocomplete="off" value="${boEsc(this.f[key] ?? "")}" placeholder="${boEsc(this.t("of_grid_eg", { x: eg }))}"${more}></label>`;
  }
  num(key: string, label: string, eg: string): string { return this.field(key, label, eg, ' inputmode="numeric"'); }
  select(key: string, label: string, opts: readonly [string, string][]): string {
    const v = this.sel(key, opts.map((o) => o[0]));
    return `<label class="of-field" for="bo_${key}"><span>${boEsc(this.t(label))}</span><select id="bo_${key}" data-in="of:bo:f:${key}">${opts.map(([a, b]) => `<option value="${boEsc(a)}"${a === v ? " selected" : ""}>${boEsc(b)}</option>`).join("")}</select></label>`;
  }
  sel(key: string, opts: readonly string[]): string { return opts.includes(this.f[key] ?? "") ? this.f[key]! : opts[0] ?? ""; }
  table(head: string[], rows: string[][], num: number[] = []): string {
    const h = head.map((x) => (x.startsWith("=") ? x.slice(1) : this.t(x)));
    return `<div class="dg-wrap${h.length >= 3 ? " acl-wrap acl-wide" : ""}"><table class="of-table${h.length >= 3 ? " of-stack" : ""}"><thead><tr>${h.map((x, i) => `<th${num.includes(i) ? ' class="of-num"' : ""}>${boEsc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${num.includes(i) ? ' class="of-num"' : ""} data-label="${boEsc(h[i] ?? "")}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }
  none(): string { return `<p class="note">${boEsc(this.t("sd_none"))}</p>`; }
  section(title: string, body: string, rule = ""): string { return `<section class="of-form"><h2>${boEsc(title)}</h2>${rule ? `<p class="note">${boEsc(this.t(rule))}</p>` : ""}${body}</section>`; }
  top(page: string): string {
    const n = !this.note ? "" : this.note.ok ? noticeHtml(this.t, { level: "success", text: this.note.text }) : noticeHtml(this.t, { level: "error", text: this.note.text, how: this.note.how ?? this.t("wf_fix") });
    this.real(); const who = this.c.desk ? `<p class="note">${boEsc(this.t("acl_working_as"))}: <strong data-names="off">${boEsc(this.c.desk.name)}</strong>${this.besideWaits ? ` ${this.c.chip?.("queued") ?? ""}` : ""}</p>` : `<label class="of-field acl-who" for="boWho"><span>${boEsc(this.t("acl_working_as"))}</span><select id="boWho" data-in="of:bo:who">${BO_STAFF.map((p) => `<option value="${p.id}"${p.id === this.who ? " selected" : ""}>${boEsc(`${this.t(p.word)} · ${this.t(p.role_word)}`)}</option>`).join("")}</select></label>`;
    const clock = this.sampleOn ? `<p class="note">${boEsc(this.when(this.now))}</p>${this.acts(this.btn("tick:3600", "sd_hour_later"), this.btn("tick:86400", "sd_day_later"))}` : "";
    return `<h1>${boEsc(this.t(`of_page_${page}`))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${boEsc(this.t("bo_sample_on"))}</span></p>` : ""}<div class="acl-form">${who}</div>${clock}${n}<p class="note">${boEsc(this.t(`bo_rule_${page.slice(3)}`))}</p>`;
  }
  said(r: BkRes, word = "acl_ok_kept"): boolean {
    this.note = r.ok ? { ok: true, text: this.t(word) } : r.why === "not_allowed" ? { ok: false, text: this.t("sd_why_state"), how: this.t("fd_ask_manager") } : { ok: false, text: this.t(BO_WHY[r.why ?? ""] ?? "sd_why_state") };
    return r.ok;
  }
  private sName(id: string): string { return this.B.service(id)?.name ?? ""; }
  uName(ids: readonly string[]): string { return ids.map((u) => this.B.unit(u)?.name ?? "").join(", "); }
  private due(b: Bk): number { return Math.max(0, b.quote.total - this.B.paidIn(b)); }
  st(b: Bk): string { return this.t(`bo_s_${b.state}`); }
  /** Whether the cloud still has to hear of something about this booking. */
  private yet(b: Bk): string { return this.c.desk?.cloud.waiting(b.id) ? ` ${this.c.chip?.("queued") ?? ""}` : ""; }
  svcs(ways?: readonly BkWay[]): [string, string][] { return this.B.services.filter((s) => !ways || ways.includes(s.way)).map((s) => [s.id, s.name]); }

  /** The pages this business needs, by what people can book there: a guest house on one small phone does not look through film weeks and car hire (HTL-13). Null while nothing is set up: then all are shown. */
  needs(): readonly string[] | null {
    const k = new Set<string>(this.B.services.map((s) => s.kind)), on = (l: readonly string[], ...w: boolean[]): readonly string[] => (w.some(Boolean) ? l : []), has = (...x: string[]): boolean => x.some((y) => k.has(y));
    const l = [...on(HO_PAGES, has("stay")), ...on(HM_PAGES, has("stay")), ...on(LN_PAGES, has("transport"), this.N.trips.size > 0), ...on(CV_PAGES, has("rental"), this.cv.C.cars.size > 0), ...on(CB_PAGES, has("transfer"), this.cb.C.drivers.size > 0), ...on(SHOWDESK_PAGES, has("event", "cinema"), this.sv.E.events.size > 0), ...on(["bk_tours"], has("tour")), ...on(["bk_tables", "bk_visits"], has("table")), ...on(["bk_visits"], has("appointment")), ...on(["bk_classes"], has("class")), ...on(["bk_spaces", ...HIRE_PAGES, "bk_plan"], has("space", "thing", "event", "cinema"))];
    return l.length ? [...new Set(["bk_day", "bk_calendar", "bk_waiting", ...l, "bk_close", "bk_prices", "bk_page", "bk_passes", "bk_reviews", "bk_setup"])] : null;
  }

  // ---- pages -------------------------------------------------------------------------------------------------------------------
  draw(page: string): string {
    if (!this.B.services.length && page !== "bk_setup" && page !== "bk_plan" && page !== "bk_hire" && page !== "bk_work" && page !== "bk_homes" && !(page === "bk_page" && this.cv.C.cars.size) && !([...LN_PAGES, ...CV_PAGES, ...CB_PAGES, ...SHOWDESK_PAGES, ...VISITDESK_PAGES] as readonly string[]).includes(page)) return `${this.top(page)}<div class="of-empty"><p>${boEsc(this.t("sd_none"))}</p><p class="note">${boEsc(this.t("bo_first"))}</p>${this.acts(this.btn("sample", "so_load_sample", "primary"))}</div>`;
    if (page === "bk_work") return `${this.top(page)}${this.wk.html()}`;
    if (page === "bk_hire") return this.sy.draw(); if (page === "bk_page") return this.pg.draw();
    return page === "bk_day" ? this.dayPage() : page === "bk_calendar" ? this.calendarPage() : page === "bk_waiting" ? this.waitingPage() : page === "bk_prices" ? this.pricesPage() : page === "bk_passes" ? this.passesPage() : page === "bk_reviews" ? this.reviewsPage() : page === "bk_setup" ? this.setupPage() : page === "bk_plan" ? this.top(page) + (this.sampleOn || this.pp.P.parts.length ? "" : this.acts(this.btn("sample", "so_load_sample"))) + this.pp.html() + this.lu.html() : (HO_PAGES as readonly string[]).includes(page) ? this.hp.draw(page) : (HM_PAGES as readonly string[]).includes(page) ? this.mp.draw(page) : (LN_PAGES as readonly string[]).includes(page) ? this.lp.draw(page) : (CV_PAGES as readonly string[]).includes(page) ? this.cv.draw(page) : (CB_PAGES as readonly string[]).includes(page) ? this.cb.draw(page) + this.vm.html(page) : (SHOWDESK_PAGES as readonly string[]).includes(page) ? this.sv.draw(page) + this.vm.html(page) : (VISITDESK_PAGES as readonly string[]).includes(page) ? this.vt.draw(page) + this.vm.html(page) : "";
  }
  private dayBar(step: number): string {
    return `<div class="acl-form">${this.field("day", "of_col_date", this.day)}</div>${this.acts(this.btn("go", "bo_show", "primary"), this.btn(`move:${-step}`, "bo_before"), this.btn("move:0", "bo_today"), this.btn(`move:${step}`, "bo_after"))}`;
  }
  price(b: Bk): string {
    const q = b.quote, m = (n: number): string => boEsc(this.c.money(n, q.currency));
    const line = q.lines.map((l) => `<li><span>${boEsc(l.what === "night" ? l.tag : l.what === "offer" ? this.t("bo_last_minute") : l.what === "code" || l.what === "tax" ? l.tag : l.n > 1 && l.what === "guest" ? `${this.t("bo_guests")} × ${l.n}` : this.sName(b.service))}</span><span>${m(l.amount)}</span></li>`).join("");
    const more: [string, number][] = [["bo_total", q.total], ["bo_paid", this.B.paidIn(b)], ["bo_to_pay", this.due(b)], ...(b.owed_back ? [["ex_cl_owed_back", b.owed_back] as [string, number]] : [])];
    return `<ul class="rows">${line}${more.map(([w, n]) => `<li><span><strong>${boEsc(this.t(w))}</strong></span><span><strong>${m(n)}</strong></span></li>`).join("")}</ul>`;
  }
  private one(id: string): string {
    const b = this.B.get(id);
    if (!b) return "";
    const live = b.state === "confirmed", due = this.due(b), miss = this.X.missing(id), form = this.X.forms.get(b.service) ?? [];
    const free = b.state !== "confirmed" ? "" : `<p class="note">${boEsc(b.quote.free_until === null ? this.t("bo_never_free") : this.t("bo_free_until", { time: this.when(b.quote.free_until) }))} ${boEsc(this.t("bo_fees", { late: this.c.money(b.quote.late_fee, b.quote.currency), absent: this.c.money(b.quote.no_show_fee, b.quote.currency) }))}</p>`;
    const asks = miss.length ? `<p class="note">${boEsc(this.t("bo_form_missing", { list: miss.map((i) => form[i]!.q).join(", ") }))}</p>` : "";
    const cash = b.paid.length > 0 && b.paid.every((p) => p.ref.startsWith("cash:"));
    const back = !b.owed_back ? "" : cash ? this.btn(`back:${id}`, "bo_give_back") : "";
    const wait = b.owed_back && !cash ? `<p class="note">${boEsc(this.t("bo_back_provider"))}</p>` : "";
    const move = live && b.session === null && this.B.service(b.service)!.way !== "nights" ? `<div class="acl-form">${this.field("mv", "bo_new_time", this.when(b.from + 3600))}</div>` : "";
    return this.section(`${b.customer} · ${this.sName(b.service)}`, `<p>${boEsc(this.span(b))} · ${boEsc(this.st(b))}${this.yet(b)}${b.units.length ? ` · ${boEsc(this.uName(b.units))}` : ""}</p>${this.price(b)}${free}${asks}${wait}${move}${this.acts(live && due ? this.btn(`cash:${id}`, "bo_got_cash", "primary") : "", back, move ? this.btn(`change:${id}`, "bo_change_time") : "", live && this.now >= b.from ? this.btn(`absent:${id}`, "bo_did_not_come") : "", b.state === "checked_in" && b.units.some((u) => this.X.locks.has(u)) ? this.btn(`${this.X.stops.has(id) ? "keyon" : "keystop"}:${id}`, this.X.stops.has(id) ? "bo_key_on" : "bo_key_stop") : "", live ? this.btn(`cancel:${id}`, "bo_cancel_booking") : "", this.btn("close", "gr_close", "link"))}`);
  }
  // ---- messages with a guest (ts/src/booktalk.ts)
  private tk = new BookTalk({ t: (k, v) => this.t(k, v), e: boEsc, icon: (i) => this.c.icon(i), chip: (s) => this.c.chip?.(s) ?? "", clock: (t) => this.when(t), online: () => this.c.online?.() ?? true, money: (n, c) => this.c.money(n, c), when: (b) => (b.from === b.to ? this.when(b.from) : this.span(b)), name: (s) => this.sName(s), now: () => this.now, btn: (a, w, k) => this.btn(a, w, k) });
  private talkPart(id: string): string { const b = this.B.get(id)!, x = this.X.talks.get(id) ?? { list: [], new: 0 }, open = this.X.talkOpen(id) && this.deskMay(); if (!open && !x.list.length) return ""; this.tk.draft = this.f["tk"] ?? ""; return this.section(this.t("of_messages"), this.tk.html(id, x, b.customer, open)); }
  /** Who it is for, for those at the desk. */
  private whoPart(id: string): string { const x = this.X.whos.get(id); return x && this.deskMay() ? this.section(this.t("bc_who_title"), whoDeskHtml(x, { t: (k, v) => this.t(k, v), e: boEsc, num: (n) => this.digits(n), locale: this.c.locale() })) : ""; }
  /** Bookings whose guest wrote something nobody here has read. */
  private newTalks(): string { const l = [...this.X.talks].filter(([i, x]) => x.new && i !== this.open && this.B.get(i)); return l.length ? this.section(this.t("of_messages"), this.table(["of_customer", "of_messages", "of_col_action"], l.map(([i, x]) => [`<strong>${boEsc(this.B.get(i)!.customer)}</strong>`, boEsc(this.t("bo_t_new", { n: this.digits(x.new) })), this.btn(`open:${i}`, "bo_open", "link")]))) : ""; }
  private dayPage(): string {
    const list = this.B.places.flatMap((p) => this.B.day(p.id, this.day, this.who) ?? []).filter((x) => x.state !== "cancelled");
    const rows = list.map((x) => { const b = this.B.get(x.booking)!; return [boEsc(this.span(x)), `<strong>${boEsc(b.customer)}</strong><br><span class="note">${boEsc(`${this.sName(x.service)}${x.units.length ? ` · ${this.uName(x.units)}` : ""} · ${this.t("bo_guests_n", { n: x.guests })}`)}</span>`, `${boEsc(this.st(b))}${x.clash ? `<br><strong>${boEsc(this.t("bo_clash"))}</strong>` : ""}`, boEsc(x.to_pay ? this.c.money(x.to_pay, b.quote.currency) : "–"), this.btn(`open:${x.booking}`, "bo_open", "link")]; });
    const eg = this.sampleOn ? [...this.codes].find(([id]) => this.B.get(id)?.state === "confirmed" && bkDate(this.B.get(id)!.from, this.zone()) === bkDate(this.now, this.zone()))?.[1] : "";
    const check = this.section(this.t("bo_check_ticket"), `<div class="acl-form">${this.field("code", "bo_ticket_code", eg || "K7M4P2XQ")}</div>${eg ? `<p class="note">${boEsc(this.t("tc_sample_code", { code: eg }))}</p>` : ""}${this.acts(this.btn("door", "bo_check_ticket", "primary"))}`);
    const code = this.fresh ? this.section(this.t("bo_ticket_code"), `<p><code data-names="off" style="overflow-wrap:anywhere">${boEsc(this.fresh)}</code></p>`, "bo_code_once") : "";
    return `${this.top("bk_day")}${code}${this.open ? this.one(this.open) + (this.B.get(this.open) ? this.whoPart(this.open) + this.talkPart(this.open) : "") : ""}${this.sk.html()}${this.wi.html()}${this.newTalks()}${check}${this.dayBar(1)}<h2>${boEsc(this.day)}</h2>${rows.length ? this.table(["dr_f_time", "of_customer", "of_col_state", "bo_to_pay", "of_col_action"], rows, [3]) : this.none()}${this.newPart()}`;
  }
  /** What a new booking needs: only the times that are really free are offered. */
  private newPart(): string {
    const id = this.sel("ns", this.svcs().map((x) => x[0])), s = this.B.service(id)!, g = boInt(this.f["ng"]) || 1;
    let pick = "";
    if (s.way === "nights") pick = this.num("nn", "bo_nights", "2");
    else if (["class", "tickets", "seats"].includes(s.way)) { const on = this.B.sessions.filter((x) => x.service === id && x.from > this.now && bkDate(x.from, this.zone()) >= this.day); pick = on.length ? this.select("nx", "dr_f_time", on.slice(0, 30).map((x) => [x.id, `${this.when(x.from)} · ${this.t("bo_left_n", { n: this.B.left(x.id).room })}`])) : ""; }
    else { const l = this.B.free(id, this.day, g); pick = l.length ? this.select("nt", "bo_free_times", l.map((x) => [String(x), this.hm(x)])) : ""; }
    return this.section(`${this.t("bo_new")} · ${this.day}`, `<div class="acl-form">${this.select("ns", "bo_what", this.svcs())}${this.field("nc", "of_customer", this.t("of_sample_customer_1"))}${this.num("ng", "bo_guests", "2")}${pick}</div>${pick ? this.acts(this.btn("new", "bo_book", "primary"), this.btn("wait", "bo_put_waiting")) : `<p class="note">${boEsc(this.t("bo_nothing_free"))}</p>`}`, "bo_new_rule");
  }
  private ask(): { service: string; ask: BkAsk } {
    const id = this.sel("ns", this.svcs().map((x) => x[0])), s = this.B.service(id)!, guests = this.f["ng"]?.trim() ? boInt(this.f["ng"]) : 1;
    if (s.way === "nights") return { service: id, ask: { date: this.day, nights: this.f["nn"]?.trim() ? boInt(this.f["nn"]) : 1, guests } };
    if (["class", "tickets", "seats"].includes(s.way)) { const on = this.B.sessions.filter((x) => x.service === id && x.from > this.now && bkDate(x.from, this.zone()) >= this.day).map((x) => x.id), ss = this.sel("nx", on); return { service: id, ask: { session: ss, guests, ...(this.B.session(ss)?.seats ? { seats: this.B.left(ss).seats.slice(0, guests || 0) } : {}) } }; }
    return { service: id, ask: { start: Number(this.sel("nt", this.B.free(id, this.day, guests || 1).map(String))) || 0, guests } };
  }

  private calendarPage(): string {
    const start = bkDay(this.day, -bkWeekday(this.day)), days = [0, 1, 2, 3, 4, 5, 6].map((i) => bkDay(start, i)), zone = this.zone();
    const taken = (d: string): string => {
      const a = bkAt(d, 0, zone), z = bkAt(bkDay(d, 1), 0, zone), hit = (x: { from: number; to: number }): boolean => x.from < z && x.to > a;
      const l = [...this.B.bookings.filter((b) => hit(b) && ["confirmed", "checked_in", "asked"].includes(b.state) && !b.clash).map((b) => [b.from, b.to, this.uName(b.units) || this.sName(b.service), b.customer] as const), ...this.B.busy.filter(hit).map((b) => [b.from, b.to, this.uName([b.unit]), this.t(b.outside ? "bo_other_site" : "bo_not_free")] as const)].sort((x, y) => x[0] - y[0]);
      return l.map(([f, t, u, w]) => `<span>${boEsc(f <= a && t >= z ? this.t("bo_all_day") : `${f < a ? "00:00" : this.hm(f)}–${t >= z ? "24:00" : this.hm(t)}`)} · <strong>${boEsc(u)}</strong> · ${boEsc(w)}</span>`).join("<br>") || "–";
    };
    const byDay = this.table(["of_col_date", "bo_taken"], days.map((d) => [`<strong>${boEsc(d)}</strong>`, taken(d)]));
    const units = this.B.units.map((u) => [u.id, u.name] as [string, string]);
    const block = this.section(this.t("bo_block"), `<div class="acl-form">${this.select("bu", "bo_unit", units)}${this.field("bd", "sc_f_day", this.day)}${this.field("ba", "wh_f_from", "12:00")}${this.field("bz", "wh_f_to", "13:00")}</div>${this.acts(this.btn("block", "bo_block", "primary"))}`, "bo_block_rule");
    const other = this.section(this.t("bo_calendars"), `<div class="acl-form">${this.select("cu", "bo_unit", units)}${this.field("cs", "bo_other_site_name", "Roomsite")}</div><label class="of-field" for="bo_ct"><span>${boEsc(this.t("bo_calendar_text"))}</span><textarea id="bo_ct" class="of-note" rows="4" data-in="of:bo:f:ct" data-draft="bo_ct" placeholder="${boEsc(this.t("of_grid_eg", { x: "BEGIN:VCALENDAR" }))}">${boEsc(this.f["ct"] ?? "")}</textarea></label>${this.acts(this.btn("read", "bo_read_calendar", "primary"), this.btn("write", "bo_make_calendar"))}${this.outText ? `<div class="of-field"><span id="bo_out_l">${boEsc(this.t("bo_calendar_out"))}</span><pre class="of-note" tabindex="0" aria-labelledby="bo_out_l" dir="ltr" style="white-space:pre-wrap">${boEsc(this.outText)}</pre></div>` : ""}`, "bo_calendars_rule");
    return `${this.top("bk_calendar")}${this.dayBar(7)}${byDay}${block}${other}`;
  }

  private waitingPage(): string {
    const B = this.B, li = (b: Bk, text: string, ...btns: string[]): string => `<li><span><strong>${boEsc(b.customer)}</strong> · ${boEsc(`${this.sName(b.service)} · ${this.when(b.from)}`)}<br><span class="note">${boEsc(text)}</span></span><span class="acl-acts">${btns.join("")}</span></li>`;
    const asked = B.bookings.filter((b) => b.state === "asked"), clash = B.bookings.filter((b) => b.clash && !["cancelled", "released"].includes(b.state)), disp = B.bookings.filter((b) => b.dispute && !b.dispute.settled), owed = B.bookings.filter((b) => b.owed_back > 0);
    const part = (title: string, l: string[], rule = ""): string => this.section(this.t(title), l.length ? `<ul class="rows">${l.join("")}</ul>` : this.none(), rule);
    const wait = B.waits.filter((w) => !w.ended).map((w) => { const q = B.quote(w.service, w.ask); return `<li><span><strong>${boEsc(w.customer)}</strong> · ${boEsc(`${this.sName(w.service)} · ${typeof q === "string" ? "–" : this.when(q.start)}`)}<br><span class="note">${boEsc(w.offer ? this.t("bo_offered_until", { time: this.when(w.offer.until) }) : this.t("bo_waits"))}</span></span><span class="acl-acts">${w.offer ? this.btn(`take:${w.offer.booking}`, "bo_book") : ""}${this.btn(`unwait:${w.id}`, "bo_remove", "link")}</span></li>`; });
    return `${this.top("bk_waiting")}${part("bo_requests", asked.map((b) => li(b, this.t("bo_guests_n", { n: b.guests }), this.btn(`yes:${b.id}`, "cm_accept", "primary"), this.btn(`no:${b.id}`, "wh_n_refuse"))))}${part("bo_waiting_list", wait, "bo_waiting_rule")}
      ${clash.length ? part("bo_clashes", clash.map((b) => li(b, this.t("bo_clash_rule"), this.btn(`unclash:${b.id}`, "bo_cancel_booking")))) : ""}${disp.length ? part("bo_disputes", disp.map((b) => li(b, this.t("bo_fee_kept", { fee: this.c.money(b.fee, b.quote.currency) }), this.btn(`keep:${b.id}`, "bo_keep_fee"), this.btn(`give:${b.id}`, "bo_drop_fee"))), "bo_disputes_rule") : ""}
      ${owed.length ? part("ex_cl_owed_back", owed.map((b) => li(b, `${this.c.money(b.owed_back, b.quote.currency)}${b.paid.every((p) => p.ref.startsWith("cash:")) ? "" : ` · ${this.t("bo_back_provider")}`}`, b.paid.every((p) => p.ref.startsWith("cash:")) ? this.btn(`back:${b.id}`, "bo_give_back") : ""))) : ""}`;
  }

  private pricesPage(): string {
    const id = this.sel("ps", this.svcs().map((x) => x[0])), s = this.B.service(id)!, r = this.X.rules.get(id), o = this.X.last.get(id), nights = s.way === "nights", m = (n: number): string => this.c.money(n, s.currency), share = (bp: number): string => `${bp / 100}%`;
    const now: [string, string][] = [["of_price", `${m(s.price)} · ${this.t(`bo_per_${s.per}`)}`], ["bo_cancelling", this.t(`bo_c_${s.rule}`)], ["bo_deposit", share(s.deposit_bp)], ["bo_late_fee", s.rule === "fixed" ? "100%" : share(s.late_bp)], ["bo_absent_fee", s.rule === "fixed" ? "100%" : share(s.no_show_bp)],
      ...(r?.min_nights ? [["bo_min_nights", String(r.min_nights)] as [string, string]] : []), ...(r?.max_nights ? [["bo_max_nights", String(r.max_nights)] as [string, string]] : []), ...(r?.notice_s ? [["bo_notice", String(r.notice_s / 3600)] as [string, string]] : []), ...(r?.ahead_days ? [["bo_ahead", String(r.ahead_days)] as [string, string]] : []), ...(r?.arrive_max ? [["bo_arrive_max", String(r.arrive_max)] as [string, string]] : []), ...(o ? [["bo_last_minute", `${share(o.bp)} · ${o.within_s / 3600} h`] as [string, string]] : [])];
    const cal = nights ? this.X.prices(id, this.day, 14, r?.min_nights ?? 1, 1) : null;
    const calHtml = cal ? this.section(this.t("bo_price_calendar"), this.table(["bo_first_night", "bo_total", "of_col_state"], cal.days.map((d) => [boEsc(d.date), boEsc(d.total === null ? "–" : m(d.total)), boEsc(d.total === null ? this.t("bo_cannot_book") : d.total === cal.cheapest ? this.t("bo_cheapest") : "")]), [1]), "bo_price_calendar_rule") : "";
    const set = this.section(this.t("bo_limits"), `<div class="acl-form">${nights ? this.num("rmin", "bo_min_nights", "2") + this.num("rmax", "bo_max_nights", "14") : ""}${this.num("rnot", "bo_notice", "2")}${this.num("rahe", "bo_ahead", "180")}${s.way === "table" ? this.num("rarr", "bo_arrive_max", "12") : ""}</div>${this.acts(this.btn("rules", "acl_save", "primary"))}`, "bo_limits_rule");
    const keep = nights && this.manages() ? this.section(this.t("bo_k_set"), `${this.X.keepFree.get(id) ? `<p class="acl-big">${boEsc(m(this.X.keepFree.get(id)!))}</p>` : ""}<div class="acl-form">${this.field("kfa", "of_col_amount", "100")}</div>${this.acts(this.btn("keepfree", "acl_save", "primary"))}`, "bo_k_rule") : "";
    const last = this.section(this.t("bo_last_minute"), `<div class="acl-form">${this.num("lh", "bo_hours_before", "24")}${this.num("lp", "bo_percent_off", "20")}</div>${this.acts(this.btn("last", "acl_save", "primary"))}`, "bo_last_rule");
    const again = ["time", "table", "thing"].includes(s.way) ? this.section(this.t("bo_repeat"), `<div class="acl-form">${this.field("ec", "of_customer", this.t("of_sample_customer_2"))}${this.field("ed", "bo_new_time", this.when(this.now + 86400))}${this.select("ee", "bo_every", BOOKINGS.plus.repeat.every_days.map((d) => [String(d), String(d)]))}${this.num("en", "bo_times", "6")}</div>${this.acts(this.btn("repeat", "bo_book", "primary"))}`, "bo_repeat_rule") : "";
    return `${this.top("bk_prices")}<div class="acl-form">${this.select("ps", "bo_what", this.svcs())}</div><ul class="rows">${now.map(([a, b]) => `<li><span>${boEsc(this.t(a))}</span><span><strong>${boEsc(b)}</strong></span></li>`).join("")}</ul>${calHtml}${set}${keep}${last}${again}`;
  }

  private passesPage(): string {
    const X = this.X, z = this.zone();
    const rows = X.passes.map((p) => [`<strong>${boEsc(p.name)}</strong><br><span class="note">${boEsc(p.customer)}</span>`, boEsc(`${X.usesLeft(p.id)}/${p.uses}`), boEsc(p.paid ? bkDate(p.paid.t + p.days * 86400, z) : "–"), p.paid ? boEsc(this.t("bo_paid")) : this.btn(`passcash:${p.id}`, "bo_got_cash")]);
    const gifts = X.gifts.map((g) => [boEsc(this.c.money(g.amount, g.currency)), boEsc(bkDate(g.until, z)), g.used ? boEsc(this.t("bo_used")) : g.paid ? boEsc(this.t("bo_ready")) : this.btn(`giftcash:${g.id}`, "bo_got_cash")]);
    const sell = this.section(this.t("bo_sell_pass"), `<div class="acl-form">${this.field("pc", "of_customer", this.t("of_sample_customer_2"))}${this.select("pv", "bo_what", this.svcs())}${this.num("pu", "bo_uses", "10")}${this.num("pd", "bo_valid_days", "90")}${this.field("pp", "of_price", "90")}</div>${this.acts(this.btn("sellpass", "bo_sell_pass", "primary"))}`, "bo_pass_rule");
    const online = this.manages() ? this.section(this.t("bo_pass_online"), `${X.kinds.length ? this.table(["bo_pass", "of_price", "of_col_action"], X.kinds.map((q) => [`<strong>${boEsc(q.name)}</strong><br><span class="note">${boEsc(`${this.t("bo_valid_days")}: ${q.days}`)}</span>`, boEsc(this.c.money(q.price, q.currency)), this.btn(`kindoff:${q.id}`, "bo_shelf_off")]), [1]) : ""}<div class="acl-form">${this.select("kv", "bo_what", this.svcs())}${this.num("ku", "bo_uses", "10")}${this.num("kd", "bo_valid_days", "90")}${this.field("kp", "of_price", "90")}</div>${this.acts(this.btn("kind", "bo_pass_offer", "primary"))}`, "bo_pass_online_rule") : "";
    const held = this.B.bookings.filter((b) => b.state === "held" && b.until! > this.now), opts = [...X.passes.filter((p) => p.paid).map((p) => [p.id, `${p.name} · ${p.customer}`] as [string, string])];
    const use = held.length ? this.section(this.t("bo_pay_with"), `<div class="acl-form">${this.select("ub", "bo_booking", held.map((b) => [b.id, `${b.customer} · ${this.sName(b.service)}`]))}${opts.length ? this.select("up", "bo_pass", opts) : ""}${this.field("uc", "bo_gift_code", "K7M4P2XQ")}</div>${this.acts(opts.length ? this.btn("usepass", "bo_use_pass", "primary") : "", this.btn("usegift", "bo_use_gift"))}`) : "";
    const gift = this.section(this.t("bo_make_gift"), `<div class="acl-form">${this.field("ga", "of_col_amount", "50")}${this.num("gd", "bo_valid_days", "365")}</div>${this.acts(this.btn("gift", "bo_make_gift", "primary"))}`, "bo_gift_rule");
    const code = this.fresh ? this.section(this.t("bo_gift_code"), `<p><code data-names="off" style="overflow-wrap:anywhere">${boEsc(this.fresh)}</code></p>`, "bo_code_once") : "";
    return `${this.top("bk_passes")}${code}<h2>${boEsc(this.t("bo_passes"))}</h2>${rows.length ? this.table(["bo_pass", "bo_uses_left", "bo_valid_until", "of_col_state"], rows) : this.none()}<h2>${boEsc(this.t("bo_gifts"))}</h2>${gifts.length ? this.table(["of_col_amount", "bo_valid_until", "of_col_state"], gifts, [0]) : this.none()}${use}${sell}${online}${gift}`;
  }

  private reviewsPage(): string {
    const X = this.X, avg = this.B.services.flatMap((s) => { const a = X.stars(s.id); return a.n ? [[boEsc(s.name), boEsc(`${a.tenths! / 10} / ${BOOKINGS.plus.review.stars}`), boEsc(a.n)]] : []; });
    const list = X.reviews.map((r) => { const b = this.B.get(r.booking) ?? (r as BpReview & { service: string; customer: string }); return `<li><span><strong>${boEsc(b.customer)}</strong> · ${boEsc(this.sName(b.service))} · ${boEsc(this.t("bo_stars_n", { n: r.stars }))}${r.words ? `<br>${boEsc(r.words)}` : ""}${r.reply ? `<br><span class="note">${boEsc(this.t("bo_your_answer", { text: r.reply }))}</span>` : ""}</span></li>${r.reply ? "" : `<li class="acl-form">${this.field(`rp_${r.booking}`, "pt_reply", this.t("bo_eg_reply"))}<span class="acl-acts">${this.btn(`reply:${r.booking}`, "acl_save")}</span></li>`}`; }).join("");
    const id = this.sel("qs", this.svcs().map((x) => x[0])), form = X.forms.get(id) ?? [];
    const qs = this.section(this.t("bo_questions"), `<div class="acl-form">${this.select("qs", "bo_what", this.svcs())}${this.field("qq", "pl_col_question", this.t("bo_eg_question"))}</div>${form.length ? `<ul class="rows">${form.map((f, i) => `<li><span>${boEsc(f.q)}</span>${this.btn(`unask:${i}`, "bo_remove", "link")}</li>`).join("")}</ul>` : ""}${this.acts(this.btn("askq", "bo_add_question", "primary"))}`, "bo_questions_rule");
    return `${this.top("bk_reviews")}${avg.length ? this.table(["bo_what", "bo_stars", "bo_reviews"], avg, [1, 2]) : ""}${list ? `<ul class="rows">${list}</ul>` : this.none()}${qs}`;
  }

  private ug = new DataGrid("bo", [], 0); private ugWhy: (string | null)[] = [];
  private grid(): DataGrid {
    const cols: GridCol[] = [{ key: "name", label: "crl_f_name", kind: "text", example: this.t("bo_eg_unit") }, { key: "kind", label: "bo_kind", kind: "choice", options: BOOKINGS.unit_kinds.map((k) => [k, this.t(`bo_u_${k}`)] as [string, string]) }, { key: "fits", label: "bo_fits", kind: "text", example: "2" }];
    const g = new DataGrid("bo", cols, 0), blank = Object.fromEntries(cols.map((x) => [x.key, ""]));
    g.rows = this.ug.rows.length ? this.ug.rows : [{ ...blank }, { ...blank }];
    (g as unknown as { pasted: string }).pasted = (this.ug as unknown as { pasted: string }).pasted ?? "";
    this.ug = g; return g;
  }
  private saveUnits(): void {
    const g = this.grid(), rows = g.filled(), keep: Record<string, string>[] = [], why: string[] = []; let good = 0;
    const pl = this.B.places[0] ?? (this.B.addPlace(this.f["pn"]?.trim() || this.t("fcm_col_place"), this.c.zone(), this.who), this.B.places[0]);
    for (const r of rows) {
      const n = (r["fits"] ?? "").trim() ? boInt(r["fits"]) : 1, kind = (r["kind"] || "person") as BkUnit["kind"], shut = ["person", "table", "space"].includes(kind);
      const res = !pl ? { ok: false, why: "not_allowed" } : this.B.addUnit({ place: pl.id, name: r["name"] ?? "", kind, fits: n, hours: shut ? this.hours() : null, by: this.who });
      if (res.ok) good++; else { keep.push(r); why.push(res.why === "not_allowed" ? "sd_why_state" : BO_WHY[res.why ?? ""] ?? "sd_why_state"); }
    }
    g.rows = keep; if (!keep.length) g.reset(2); this.ugWhy = why;
    this.note = !rows.length ? { ok: false, text: this.t("bo_why_name") } : why.length ? { ok: false, text: `${good ? `${this.t("acl_rows_saved", { n: good })} ` : ""}${this.t("crl_rows_to_fix", { n: why.length })}` } : { ok: true, text: this.t("acl_rows_saved", { n: good }) };
  }
  private hours(): BkUnit["hours"] {
    const a = this.f["ha"]?.trim() ? boClock(this.f["ha"]) : 540, z = this.f["hz"]?.trim() ? boClock(this.f["hz"]) : 1080, off = this.sel("ho", ["none", "sun", "week"]);
    return [0, 1, 2, 3, 4, 5, 6].map((d) => ((off === "sun" && d === 6) || (off === "week" && d > 4) ? [] : [[a ?? 1, z ?? 0] as const]));
  }
  private setupPage(): string {
    const B = this.B, kind = this.sel("sk", BO_KINDS.map((k) => k[0])), way = BO_KINDS.find((k) => k[0] === kind)![1], timed = !["nights"].includes(way);
    const place = `<div class="acl-form">${B.places.length ? "" : this.field("pn", "fcm_col_place", this.t("of_sample_business"))}${this.field("ha", "bo_opens", "09:00")}${this.field("hz", "bo_closes", "18:00")}${this.select("ho", "bo_closed_on", [["none", this.t("bo_open_all")], ["sun", this.t("bo_closed_sun")], ["week", this.t("bo_closed_weekend")]])}</div>`;
    const units = this.section(this.t("bo_units"), `${B.units.length ? this.table(["crl_f_name", "bo_kind", "bo_fits"], B.units.map((u) => [`<strong>${boEsc(u.name)}</strong>`, boEsc(this.t(`bo_u_${u.kind}`)), String(u.fits)]), [2]) : ""}${place}${this.grid().html(this.c.t, boEsc, "of:bo:grid", this.ugWhy)}${this.acts(this.btn("units", "acl_save", "primary"), B.services.length ? "" : this.btn("sample", "so_load_sample"))}`, "bo_units_rule") + (B.units.some((u) => u.kind === "room") && this.manages() ? ((rooms, id) => this.section(this.t("bo_way_in"), `<div class="acl-form">${this.select("wu", "bo_unit", rooms.map((u) => [u.id, u.name]))}</div>${this.X.ways.get(id) ? `<p>${boEsc(this.X.ways.get(id)!)}</p>` : ""}<label class="of-field" for="bo_ww"><span>${boEsc(this.t("bo_way_in"))}</span><textarea id="bo_ww" class="of-note" rows="3" maxlength="400" data-in="of:bo:f:ww" data-draft="bo_ww" placeholder="${boEsc(this.t("bo_way_eg"))}">${boEsc(this.f["ww"] ?? "")}</textarea></label>${this.acts(this.btn("wayin", "acl_save", "primary"))}<div class="acl-form">${this.field("wl", "bo_lock", this.X.locks.get(id) ?? "201")}</div>${this.X.locks.get(id) ? `<p><strong>${boEsc(this.X.locks.get(id)!)}</strong></p>` : ""}<p class="note">${boEsc(this.t("bo_lock_rule"))}</p>${this.acts(this.btn("lockin", "acl_save", "primary"), this.X.locks.get(id) ? this.btn("lockoff", "bo_lock_off") : "")}`, "bo_way_rule"))(B.units.filter((u) => u.kind === "room"), this.sel("wu", B.units.filter((u) => u.kind === "room").map((u) => u.id))) : "");
    const svc = B.services.length ? this.table(["crl_f_name", "bo_kind", "of_price", "bo_cancelling"], B.services.map((s) => [`<strong>${boEsc(s.name)}</strong>`, boEsc(this.t(`bo_k_${s.kind}`)), boEsc(`${this.c.money(s.price, s.currency)} · ${this.t(`bo_per_${s.per}`)}`), boEsc(this.t(`bo_c_${s.rule}`))]), [2]) : "";
    const add = this.section(this.t("bo_services"), `${svc}<div class="acl-form">${this.select("sk", "bo_kind", BO_KINDS.map((k) => [k[0], this.t(`bo_k_${k[0]}`)]))}${this.field("sn", "crl_f_name", this.t(`bo_k_${kind}`))}${this.field("sp", "of_price", "25")}${kind === "space" ? this.select("spp", "bo_pg_per", [["hour", this.t("bo_per_hour")], ["booking", this.t("bo_per_booking")]]) : ""}${timed ? this.num("sm", "sn_f_minutes", "60") : ""}${this.select("sr", "bo_cancelling", (["flexible", "standard", "fixed"] as const).map((x) => [x, this.t(`bo_c_${x}`)]))}${this.num("sd", "bo_deposit_pct", "20")}${this.num("sl", "bo_late_pct", "50")}${this.select("sa", "bo_who_confirms", [["no", this.t("bo_at_once")], ["yes", this.t("bo_you_answer")]])}</div>${this.acts(this.btn("service", "acl_save", "primary"))}`, "bo_services_rule");
    const run = this.svcs(["class", "tickets", "seats"]), ses = run.length ? this.section(this.t("bo_sessions"), `${B.sessions.filter((x) => x.from > this.now).length ? this.table(["bo_what", "dr_f_time", "bo_left"], B.sessions.filter((x) => x.from > this.now).slice(0, 20).map((x) => [boEsc(this.sName(x.service)), boEsc(this.when(x.from)), `${B.left(x.id).room}/${x.room}`]), [2]) : ""}<div class="acl-form">${this.select("xs", "bo_what", run)}${this.field("xt", "dr_f_time", this.when(this.now + 86400))}${this.num("xr", "cs_f_seats", "12")}</div>${this.acts(this.btn("session", "acl_save", "primary"))}`) : "";
    return `${this.top("bk_setup")}${units}${B.units.length ? add : ""}${ses}${B.services.length ? this.shelf() : ""}`;
  }

  /** What customers find on LynkBooking, and under which kind. */
  private shelf(): string {
    const id = this.sel("fs", this.svcs().map((x) => x[0])), s = this.B.service(id)!, kinds = BOOKFIND.services.filter((x) => x.way === s.way && x.id !== "flight"), on = this.B.services.filter((x) => x.listed), w = (k: string): string => this.t(`bo_f_${k}`);
    const list = on.length ? this.table(["crl_f_name", "bo_shelf_as", "of_col_action"], on.map((x) => [`<strong>${boEsc(x.name)}</strong>`, boEsc([w(x.listed!.svc), ...x.listed!.needs.map((n) => this.t(`bo_n_${n}`))].join(" · ")), this.btn(`unshelf:${x.id}`, "bo_shelf_off")])) : "";
    const needs = BOOKFIND.needs.map((n) => `<label class="of-check"><input type="checkbox" data-act="of:bo:need:${n}"${this.f[`n_${n}`] ? " checked" : ""}><span>${boEsc(this.t(`bo_n_${n}`))}</span></label>`).join("");
    return this.section(this.t("bo_shelf"), `${list}${on.some((x) => x.price > 0) && this.c.desk && !this.c.desk.cloud.checked ? noticeHtml(this.c.t, { level: "info", text: this.t("bo_shelf_check") }) : ""}<div class="acl-form">${this.select("fs", "bo_what", this.svcs())}${this.select("fk", "bo_shelf_as", kinds.map((x) => [x.id, w(x.id)]))}</div><p class="acl-lbl">${boEsc(this.t("bo_shelf_needs"))}</p><div class="bo-needs">${needs}</div>${this.acts(this.btn("shelf", "bo_shelf_put", "primary"))}`, "bo_shelf_rule");
  }

  // ---- the sample --------------------------------------------------------------------------------------------------------------
  private loadSample(): void {
    this.make(); this.sampleOn = true; this.pp.sampleOf(["Ama Osei", "Leo Park", "Nia Costa", "Kofi Osei", "Mia Park", "Sam Costa", "Ada Osei", "Jin Park", "Eva Costa", "Tom Reed", "Zoe Reed", "Ben Cole"], ["pp_g_side1", "pp_g_side2"].map((k) => this.t(k)) as [string, string]); this.codes.clear(); this.sampleOn = true; this.open = ""; this.fresh = "";
    const z = this.c.zone(), d = this.c.today, cur = this.cur(), u1 = this.c.unit(cur), B = this.B, X = this.X, by = "grace"; this.now = bkAt(bkDay(d, -2), 480, z); this.day = d;
    this.wk.sample([{ booking: "w1", who: "ada", name: "Ada Osei", from: bkAt(bkDay(d, 6), 540, z), total: 180 * u1, currency: cur, why: this.t("bo_eg_trip"), what: this.t("bo_k_stay") }, { booking: "w2", who: "grace", name: this.t("of_sample_staff_1"), from: bkAt(bkDay(d, 9), 600, z), total: 240 * u1, currency: cur, why: this.t("bo_eg_trip"), what: this.t("bo_k_transfer") }, { booking: "w3", who: "ada", name: "Ada Osei", from: bkAt(d, 480, z), total: 65 * u1, currency: cur, why: "", what: this.t("bo_k_transfer") }], { free_to: 100 * u1, most: 400 * u1, currency: cur }, by);
    const pl = B.addPlace(this.t("of_sample_business"), z, by).id!, open = [0, 1, 2, 3, 4, 5, 6].map(() => [[540, 1320] as const]);
    const unit = (kind: BkUnit["kind"], n: number, fits: number, h: BkUnit["hours"] = null): string => B.addUnit({ place: pl, name: `${this.t(`bo_u_${kind}`)} ${n}`, kind, fits, hours: h, by }).id!;
    const a = B.addUnit({ place: pl, name: this.t("of_sample_staff_1"), kind: "person", hours: open, by }).id!, r1 = unit("room", 1, 2), r2 = unit("room", 2, 4), t1 = unit("table", 1, 2, open), t2 = unit("table", 2, 4, open);
    const svc = (kind: BkKind, way: BkWay, price: number, x: Partial<BkService>): string => B.addService({ place: pl, name: this.t(`bo_k_${kind}`), way, kind, price: price * u1, currency: cur, by, ...x }).id!;
    const app = svc("appointment", "time", 30, { minutes: 60, step: 30, needs: [[a]], late_bp: 5000, no_show_bp: 5000 }), stay = svc("stay", "nights", 80, { needs: [[r1, r2]], rule: "standard", late_bp: 5000, no_show_bp: 10000, deposit_bp: 2000 }), dine = svc("table", "table", 0, { minutes: 90, step: 30, needs: [[t1, t2]] }), tour = svc("tour", "tickets", 15, { minutes: 120, rule: "flexible", approve: true }); svc("space", "thing", 45, { per: "hour", minutes: 60, step: 30, needs: [[B.addUnit({ place: pl, name: this.t("bo_k_space"), kind: "space", fits: 60, by }).id!]], rule: "standard", late_bp: 5000, no_show_bp: 10000 });
    X.setRules(stay, { max_nights: 14 }, by); X.setForm(app, [{ q: this.t("bo_eg_question"), must: true }], by);
    const s1 = B.addSession({ service: tour, from: bkAt(d, 900, z), room: 2, by }).id!; B.addSession({ service: tour, from: bkAt(bkDay(d, 1), 900, z), room: 12, by });
    const at = (day: number, m: number): number => bkAt(bkDay(d, day), m, z), c = (n: 1 | 2 | 3): string => this.t(`of_sample_customer_${n}`);
    const make = (s: string, ask: BkAsk, who: string, pay: "cash" | "all" | "none"): string => { const id = B.hold(s, ask, { customer: who, source: "own_link" }).id; if (!id) return ""; const total = B.get(id)!.quote.total, r = pay === "all" && total ? B.paid(id, total, `sample:${id}`) : pay === "none" ? { ok: true } : B.book(id); if ("code" in r && r.code) this.codes.set(id, r.code); return id; };
    // two days ago somebody came and wrote a review
    const past = make(app, { start: at(-1, 600), guests: 1 }, c(3), "cash"); this.now = at(-1, 600); if (past) { B.door(this.codes.get(past)!, pl, by); X.review(past, 5, this.t("bo_eg_review"), c(3)); } this.now = bkAt(d, 480, z);
    make(app, { start: at(0, 570), guests: 1 }, c(1), "cash"); make(app, { start: at(0, 660), guests: 1 }, c(2), "all"); make(dine, { start: at(0, 1140), guests: 2 }, c(3), "cash"); { const id = make(stay, { date: d, nights: 2, guests: 2 }, c(1), "all"), [given = "", ...rest] = c(1).split(" "); if (id) X.whos.set(id, { svc: "hotel", n: 2, people: [{ given, family: rest.join(" "), paper: null }], names: "", names_later: false, land: "", tel: "", mail: "guest@example.com", arrive: "18-20", note: this.t("bc_who_note_eg") }); } make(app, { start: at(1, 600), guests: 1 }, c(3), "cash");
    make(tour, { session: s1, guests: 2 }, c(2), "cash"); B.wait(tour, { session: s1, guests: 1 }, c(3));
    X.setLast(app, 86400, 2000, by); B.block({ unit: a, from: at(0, 780), to: at(0, 840), why: "break", by });
    const p = X.sellPass({ name: `10 × ${this.t("bo_k_appointment")}`, services: [app], uses: 10, days: 90, price: 240 * u1, currency: cur, customer: c(2), by }).id!; X.passPaid(p, 240 * u1, "sample:pass"); const g = X.gift({ amount: 50 * u1, currency: cur, days: 365, code: this.code(10) }).id!; X.giftPaid(g, 50 * u1, "sample:gift");
    make(app, { start: at(0, 540), guests: 1 }, c(3), "cash"); this.sy.sample(); this.X.asks.push({ id: "eg1", service: this.B.services.find((s) => s.kind === "appointment")?.id ?? "", q: this.t("bo_eg_question"), a: null, t: this.now });
    // the hotel side: six more rooms, a tax, a guest since yesterday, a small group and an agent's rooms
    const H = this.H, more = [3, 4, 5, 6, 7, 8].map((n) => unit("room", n, 2)); H.setTaxes(pl, [{ name: this.t("ho_eg_tax"), how: "guest_night", amount: 2 * u1, from: bkDay(d, -30), to: null, free_under: 12, most_nights: 7, counts: "night" }], by); H.setEarly(pl, 5000, by); this.now = at(-1, 480);
    const room = svc("stay", "nights", 60, { name: `${this.t("bo_k_stay")} 2`, needs: [more], rule: "flexible" }), guest = make(room, { date: bkDay(d, -1), nights: 3, guests: 2 }, c(2), "cash"); this.now = at(-1, 960); B.selfIn(guest, c(2)); H.open(guest, by); H.add({ key: "s1", booking: guest, kind: "food", name: this.t("ho_eg_item"), n: 2, each: 9 * u1, by }); this.now = bkAt(d, 480, z);
    H.group({ name: c(3), company: "Acme Ltd", rooms: [{ service: room, ask: { date: bkDay(d, 7), nights: 2, guests: 1 }, count: 3 }], route: { room: "company", tax: "company", food: "company" }, source: "front_desk", by }); H.agent({ agent: "Sun Travel", service: room, rooms: 2, from: bkDay(d, 30), to: bkDay(d, 90), release_days: 14, by }); H.setLimits(room, 50 * u1, 90 * u1, by); for (const u of [more[0]!, more[1]!, r2]) H.room(u, "dirty", by); H.room(more[2]!, "clean", "eric");
    X.houses.set(pl, { kind: "hotel", stars: 3, city: "", area: "", about: "", has: [], rules: { children: true, pets: false, smoking: false, parties: true, quiet: null, cards: true }, near: [], rooms: [{ id: "r1", name: this.t("bo_k_stay"), beds: [{ kind: "double", n: 1 }], m2: 20, fits: 2, young: 0, view: "", has: [] }], rates: [{ room: "r1", service: room, board: "none", meal: 0 }] });
    X.wrongs.push({ order: "eg-w", kind: "loud", t: this.now - 900, state: "sent", word: "", go: false, rooms: [B.unit(more[0]!)!.name] }); X.groups.push({ id: "eg-g", place: pl, date: bkDay(d, 60), nights: 2, rooms: 10, people: 18, kind: "wedding", meals: true, hall: false, each: 0, until: 0, due: "", t: this.now, state: "asked", total: 0, paid: 0, back: 0, owed: 0, ask: 0, currency: cur, cost: null, list: [], customer: c(2), free: [{ service: room, n: 12 }] }); { const h = B.services.find((x) => x.way === "thing" && x.per === "hour"), w = { minutes: 240, guests: 40, t: this.now, total: 0, until: 0, state: "asked" as const, word: "", order: "", free: true }; if (h) X.wishes.push({ id: "eg-p", service: h.id, kind: "price", start: at(20, 1080), words: this.t(WS_EG), customer: c(3), ...w }, { id: "eg-v", service: h.id, kind: "visit", start: at(6, 660), words: "", customer: c(1), ...w, minutes: 30 }); } this.mp.sample(pl, d, z, by, u1); this.lp.sample(d, z, by); this.cv.sample(d, z, by); this.cb.sample(d, z, by); this.sv.sample(d, z); this.vt.sample(d, z); this.vm.sample();
  }

  // ---- actions -----------------------------------------------------------------------------------------------------------------
  private recs: DeskRecords[] = [];
  /** On a real business the bills, rooms, taxes and homes are kept together with the other desks. */
  private beside(): void {
    const d = this.c.desk, call = d?.records; if (!d) return; const no = (c: string, why: string): void => { this.said({ ok: false, why: why === "changed" ? "other" : why }); d.refused?.(c, why); }, one = (app: string, e: object): DeskRecords => new DeskRecords(app, e, d.cloud.book, { refused: no, ...d.box?.(app) });
    this.recs = call ? [one("hotel", this.H), one("homes", this.L), one("boats", this.boats), one("visits", this.vt), one("schoolbus", this.cb)] : []; const own = [d.line, d.cars, d.cabs, d.shows].filter((x) => !!x); for (const x of own) x.heard = no; d.cloud.beside = [...this.recs.map((r) => ({ send: () => r.send(call!) })), ...own.map((x) => ({ send: () => x.flush() }))];
  }
  /** Whether a bill, a room or a home changed here and the cloud does not have it yet. */
  get besideWaits(): number { return this.recs.reduce((n, r) => n + r.waits, (this.c.desk?.line?.waits ?? 0) + (this.c.desk?.cars?.waits ?? 0) + (this.c.desk?.cabs?.waits ?? 0) + (this.c.desk?.shows?.waits ?? 0)); }
  get houseDesk(): ShowDesk | null { return this.c.desk?.shows ?? null; }
  /** On a real desk the places come with the desk's own data. */ get cabRoads(): CoRoads | null { const r = this.c.roads?.() ?? null, d = this.cabDesk; return r && d ? { ...r, spots: () => d.spots } : r; }
  get cabDesk(): CabDesk | null { return this.c.desk?.cabs ?? null; }
  get carDesk(): CarDesk | null { return this.c.desk?.cars ?? null; }
  get lineDesk(): LineDesk | null { return this.c.desk?.line ?? null; }
  get lineRail(): LiveRail | null { return this.c.desk?.line?.R ?? null; }
  /** Sailings with their limits, kept with the other desks of a real business. */ boats!: LiveBoat;
  /** Who still has to choose after a change of a trip, as the cloud knows it for every desk. */
  get lineTold(): Record<string, LcTold> | null { return this.c.desk?.line?.told ?? null; }
  private stamp(s: string | undefined): number { const m = /^(\d{4}-\d\d-\d\d)[ T](\d{1,2}:\d\d)$/.exec((s ?? "").trim()), d = m && boDate(m[1]), h = m && boClock(m[2]); return d && h !== null ? bkAt(d, h as number, this.zone()) : NaN; }
  act(x: string): boolean {
    const r = this.acted(x); if (r && this.recs.length) { for (const y of this.recs) y.note(); if (this.besideWaits) void this.c.desk!.cloud.flush(); } return r;
  }
  private acted(x: string): boolean {
    if (!x.startsWith("of:bo:")) return false;
    const p = x.split(":"), k = p[2] ?? "", v = p[3] ?? "", f = this.f, B = this.B, X = this.X, clear = (...ks: string[]): void => { for (const y of ks) f[y] = ""; };
    this.real(); if (this.c.desk && ["sample", "tick"].includes(k)) return true;
    this.note = null; if (!["open", "go", "move"].includes(k)) this.fresh = "";
    const got = (id: string, code: string | undefined): void => { if (code) { this.fresh = code; this.codes.set(id, code); } };
    if (k === "sample") this.loadSample();
    else if (k === "lu") { const [w = "", ...r] = p.slice(3).join(":").split(":"); this.lu.act(w, r.join(":")); }
    else if (k === "pp") { if (this.manages() || /^(tab|see|zoom|tall|tip|pick|look|hide|none|find|drawn|day|come|help|shift|out|gone|floor|about)$/.test(v)) this.pp.act(p.slice(3).join(":")); else this.said({ ok: false, why: "not_allowed" }); }
    else if (k === "tick") { this.now += Number(v); B.tick(); if (this.day < bkDate(this.now, this.zone())) this.day = bkDate(this.now, this.zone()); }
    else if (k === "grid") { const n = this.grid().act(p.slice(3).join(":")); if (n > 0) this.note = { ok: true, text: this.t("of_grid_added", { n }) }; }
    else if (k === "go") { const d = boDate(f["day"]); if (d) { this.day = d; clear("day"); } else this.said({ ok: false, why: "time" }); }
    else if (k === "move") { this.day = v === "0" ? bkDate(this.now, this.zone()) : bkDay(this.day, Number(v)); clear("day"); }
    else if (k === "tk") { this.tk.draft = f["tk"] ?? ""; if (v === "send" || v === "sendmasked") { const w = this.tk.send(v); if (w && this.said(X.say(this.open, w, `d${[...crypto.getRandomValues(new Uint8Array(9))].map((y) => y.toString(16).padStart(2, "0")).join("")}`, this.who, this.c.locale().slice(0, 2)))) { delete f["tk"]; this.note = null; } } else this.tk.act(v.split(":")[0]!, v.split(":").slice(1).join(":")); }
    else if (k === "talkask") { const [i = "", ask = ""] = v.split("~"), b = B.get(i); if (b) f["tk"] = `${(f["tk"] ?? "").trim()} ${btDraft({ t: this.t, money: (n, c) => this.c.money(n, c), when: (y) => (y.from === y.to ? this.when(y.from) : this.span(y)), name: (s) => this.sName(s), now: () => this.now }, B, b, ask as BtAsk)}`.trim(); }
    else if (k === "open") { this.open = this.open === v ? "" : v; delete f["tk"]; if (this.open && X.talks.get(this.open)?.new) X.heard(this.open, this.who); }
    else if (k === "close") this.open = "";
    else if (k === "door") {
      const r = B.places.map((q) => B.door(f["code"] ?? "", q.id, this.who)).sort((a, b) => Number(b.answer !== "elsewhere") - Number(a.answer !== "elsewhere"))[0]!, b = r.booking ? B.get(r.booking) : undefined;
      this.note = r.answer === "ok" ? { ok: true, text: `${this.t("bo_d_ok", { name: b!.customer, n: r.guests ?? 1 })}${r.to_pay ? ` ${this.t("bo_d_to_pay", { amount: this.c.money(r.to_pay, b!.quote.currency) })}` : ""}` } : { ok: false, text: this.t(`bo_d_${r.answer}`), how: this.t("bo_d_how") };
      if (r.answer === "ok") clear("code");
    }
    else if (k === "new") {
      const a = this.ask(), h = B.hold(a.service, a.ask, { customer: (f["nc"] ?? "").trim(), source: "front_desk" });
      if (!h.ok) this.said(h);
      else { const r = B.book(h.id!); if (r.ok) { this.said(r, r.waits === "business" ? "bo_ok_asked" : "bo_ok_booked"); got(h.id!, r.code); clear("nc", "ng", "nn", "nt"); } else if (r.waits === "deposit" || r.why === "pay_first") { this.open = h.id!; this.note = { ok: false, text: this.t("bo_why_pay_first"), how: this.t("bo_pay_how", { amount: this.c.money(h.quote!.deposit || h.quote!.total, h.quote!.currency) }) }; } else this.said(r); }
    }
    else if (k === "wait") { const a = this.ask(); if (this.said(B.wait(a.service, a.ask, (f["nc"] ?? "").trim() || this.t("of_customer")), "bo_ok_waiting")) clear("nc"); }
    else if (k === "cash") { const b = B.get(v); if (b) { const r = B.paid(v, this.due(b), `cash:${v}:${b.paid.length}`); if (this.said(r, "bo_ok_paid")) got(v, r.code); } }
    else if (k === "back") { const b = B.get(v); if (b) this.said(B.refunded(v, b.owed_back, `cash:${v}:back${b.back.length}`), "bo_ok_back"); }
    else if (k === "change") { const t = this.stamp(f["mv"]), r = Number.isNaN(t) ? { ok: false, why: "time" } : B.change(v, { start: t }, this.who); if (this.said(r, "bo_ok_moved")) { got(v, (r as { code?: string }).code); clear("mv"); } }
    else if (k === "absent") this.said(B.noShow(v, this.who));
    else if (k === "cancel") this.said(B.cancel(v, "business", this.who), "bo_ok_cancelled");
    else if (k === "yes" || k === "no") { const r = B.answer(v, k === "yes", this.who); if (this.said(r, k === "yes" ? "bo_ok_booked" : "bo_ok_cancelled")) got(v, r.code); }
    else if (k === "take") { const r = B.book(v); if (this.said(r, r.waits === "business" ? "bo_ok_asked" : "bo_ok_booked")) got(v, r.code); }
    else if (k === "unwait") { const w = B.waits.find((y) => y.id === v); if (w) this.said(B.leaveWait(v, w.customer)); }
    else if (k === "unclash") this.said(B.settleClash(v, "cancel", this.who), "bo_ok_cancelled");
    else if (k === "keep" || k === "give") this.said(B.settle(v, k === "keep", this.who));
    else if (k === "block") { const d = boDate(f["bd"]), a = boClock(f["ba"]), z = boClock(f["bz"]), u = this.sel("bu", B.units.map((y) => y.id)); if (d === null || a === null || z === null) this.said({ ok: false, why: "time" }); else { const r = B.block({ unit: u, from: bkAt(d, a, this.zone()), to: bkAt(d, z, this.zone()), why: "closed", by: this.who }); if (this.said(r)) { clear("bd", "ba", "bz"); if (r.clash?.length) this.note = { ok: true, text: this.t("bo_block_clash", { n: r.clash.length }) }; } } }
    else if (k === "read") { const r = X.readCalendar(this.sel("cu", B.units.map((y) => y.id)), (f["cs"] ?? "").trim(), f["ct"] ?? "", this.who); if (this.said(r)) { clear("ct"); this.note = { ok: true, text: this.t("bo_calendar_read", { added: r.added ?? 0, gone: r.gone ?? 0, bad: r.bad ?? 0 }) }; } }
    else if (k === "write") this.outText = X.writeCalendar(this.sel("cu", B.units.map((y) => y.id)));
    else if (k === "lockin" || k === "lockoff") { const u = this.sel("wu", B.units.filter((x) => x.kind === "room").map((x) => x.id)); if (k === "lockin" && !(f["wl"] ?? "").trim()) this.said({ ok: false, why: "name" }); else if (this.said(X.setLock(u, k === "lockin" ? f["wl"]! : "", this.who))) delete f["wl"]; }
    else if (k === "keystop" || k === "keyon") this.said(X.stopKey(v, k === "keystop", this.who));
    else if (k === "wayin") { if (!(f["ww"] ?? "").trim()) this.said({ ok: false, why: "name" }); else if (this.said(X.setWay(this.sel("wu", B.units.filter((u) => u.kind === "room").map((u) => u.id)), f["ww"]!, this.who))) delete f["ww"]; }
    else if (k === "keepfree") { const id = this.sel("ps", this.svcs().map((y) => y[0])), n = (f["kfa"] ?? "").trim() ? this.minor(f["kfa"]!) : 0; if (n === null) this.said({ ok: false, why: "not_whole" }); else if (this.said(X.setKeep(id, n, this.who))) delete f["kfa"]; }
    else if (k === "rules") { const id = this.sel("ps", this.svcs().map((y) => y[0])), g = (key: string): number | undefined => (f[key]?.trim() ? boInt(f[key]) : undefined), h = g("rnot"), o: Record<string, number | undefined> = { min_nights: g("rmin"), max_nights: g("rmax"), notice_s: h === undefined ? undefined : h * 3600, ahead_days: g("rahe"), arrive_max: g("rarr") }; if (this.said(X.setRules(id, Object.fromEntries(Object.entries(o).filter(([, n]) => n !== undefined)), this.who))) clear("rmin", "rmax", "rnot", "rahe", "rarr"); }
    else if (k === "last") { if (this.said(X.setLast(this.sel("ps", this.svcs().map((y) => y[0])), boInt(f["lh"]) * 3600, boInt(f["lp"]) * 100, this.who))) clear("lh", "lp"); }
    else if (k === "repeat") { const r = X.repeat(this.sel("ps", this.svcs().map((y) => y[0])), { start: this.stamp(f["ed"]) || 0, guests: 1 }, { every: Number(this.sel("ee", BOOKINGS.plus.repeat.every_days.map(String))), times: boInt(f["en"]), customer: (f["ec"] ?? "").trim() || this.t("of_customer"), source: "front_desk" }); if (this.said(r)) { for (const id of r.made ?? []) { const q = B.book(id); if (q.code) this.codes.set(id, q.code); } this.note = { ok: true, text: `${this.t("bo_repeat_made", { n: r.made!.length })}${r.missed!.length ? ` ${this.t("bo_repeat_missed", { list: r.missed!.map((m) => this.when(m.start)).join(", ") })}` : ""}` }; clear("ed", "en"); } }
    else if (k === "sellpass") { const sv = this.sel("pv", this.svcs().map((y) => y[0])), n = this.c.minor(f["pp"] ?? "", this.cur()), uses = boInt(f["pu"]); if (this.said(n === null ? { ok: false, why: "not_whole" } : X.sellPass({ name: `${uses} × ${this.sName(sv)}`, services: [sv], uses, days: boInt(f["pd"]), price: n, currency: this.cur(), customer: (f["pc"] ?? "").trim(), by: this.who }))) clear("pc", "pu", "pd", "pp"); }
    else if (k === "kind") { const sv = this.sel("kv", this.svcs().map((y) => y[0])), n = this.c.minor(f["kp"] ?? "", this.cur()), uses = boInt(f["ku"]); if (this.said(n === null ? { ok: false, why: "not_whole" } : X.setKind({ name: `${uses} × ${this.sName(sv)}`, services: [sv], uses, days: boInt(f["kd"]), price: n, currency: this.cur() }, this.who), "bo_ok_pass_online")) clear("ku", "kd", "kp"); }
    else if (k === "kindoff") this.said(X.endKind(v, this.who), "bo_ok_pass_off");
    else if (k === "passcash") { const q = X.passes.find((y) => y.id === v); if (q) this.said(X.passPaid(v, q.price, `cash:${v}`), "bo_ok_paid"); }
    else if (k === "giftcash") { const q = X.gifts.find((y) => y.id === v); if (q) this.said(X.giftPaid(v, q.amount, `cash:${v}`), "bo_ok_paid"); }
    else if (k === "gift") { const n = this.c.minor(f["ga"] ?? "", this.cur()), code = this.code(10); if (this.said(n === null ? { ok: false, why: "not_whole" } : X.gift({ amount: n, currency: this.cur(), days: boInt(f["gd"]), code }))) { this.fresh = code; clear("ga", "gd"); } }
    else if (k === "usepass" || k === "usegift") {
      const b = this.sel("ub", B.bookings.filter((y) => y.state === "held" && y.until! > this.now).map((y) => y.id)), rest = this.code(10);
      const r = k === "usepass" ? X.usePass(b, this.sel("up", X.passes.filter((y) => y.paid).map((y) => y.id))) : X.useGift(b, f["uc"] ?? "", rest); if (this.said(r, "bo_ok_paid")) { got(b, r.code); if ((r as { rest?: number }).rest) this.fresh = rest; clear("uc"); }
    }
    else if (k === "reply") { if (this.said(X.reply(v, f[`rp_${v}`] ?? "", this.who))) clear(`rp_${v}`); }
    else if (k === "askq" || k === "unask") { const id = this.sel("qs", this.svcs().map((y) => y[0])), was = X.forms.get(id) ?? []; if (this.said(X.setForm(id, k === "askq" ? [...was, { q: f["qq"] ?? "", must: true }] : was.filter((_, i) => i !== Number(v)), this.who))) clear("qq"); }
    else if (k === "units") this.saveUnits();
    else if (k === "service") {
      const kind = this.sel("sk", BO_KINDS.map((y) => y[0])) as BkKind, [, way, uk] = BO_KINDS.find((y) => y[0] === kind)!, price = this.c.minor(f["sp"] ?? "", this.cur()), pct = (key: string): number => (f[key]?.trim() ? boInt(f[key]) * 100 : 0), us = B.units.filter((u) => u.kind === uk).map((u) => u.id), timed = way !== "nights", mins = f["sm"]?.trim() ? boInt(f["sm"]) : 60;
      const r = price === null ? { ok: false, why: "not_whole" } : B.addService({ place: B.places[0]!.id, name: (f["sn"] ?? "").trim() || this.t(`bo_k_${kind}`), way, kind, price, currency: this.cur(), ...(kind === "space" && this.sel("spp", ["hour", "booking"]) === "hour" ? { per: "hour" as const } : {}), ...(timed ? { minutes: mins } : {}), needs: ["class", "tickets", "seats"].includes(way) || !us.length ? [] : [us], rule: this.sel("sr", ["flexible", "standard", "fixed"]) as BkRule, deposit_bp: pct("sd"), late_bp: pct("sl"), no_show_bp: pct("sl"), approve: this.sel("sa", ["no", "yes"]) === "yes", by: this.who });
      if (this.said(r)) clear("sn", "sp", "sm", "sd", "sl");
    }
    else if (k === "need") { if (f[`n_${v}`]) delete f[`n_${v}`]; else f[`n_${v}`] = "1"; }
    else if (k === "shelf") { const id = this.sel("fs", this.svcs().map((y) => y[0])), s = B.service(id)!, on = BOOKFIND.needs.filter((n) => f[`n_${n}`]); if (this.said(B.offer(id, this.sel("fk", BOOKFIND.services.filter((y) => y.way === s.way && y.id !== "flight").map((y) => y.id)), on, this.who), "bo_ok_shelf_on")) for (const n of on) delete f[`n_${n}`]; }
    else if (k === "unshelf") this.said(B.offer(v, null, [], this.who), "bo_ok_shelf_off");
    else if (k === "session") { const t = this.stamp(f["xt"]); if (this.said(Number.isNaN(t) ? { ok: false, why: "time" } : B.addSession({ service: this.sel("xs", this.svcs(["class", "tickets", "seats"]).map((y) => y[0])), from: t, room: boInt(f["xr"]), by: this.who }))) clear("xt", "xr"); }
    else if (this.wk.act(k, p.slice(3).join(":"))) return true;
    else return this.hp.act(k, p.slice(3)) || this.mp.act(k, p.slice(3)) || this.lp.act(k, p.slice(3)) || this.cv.act(k, p.slice(3)) || this.cb.act(k, p.slice(3)) || this.sv.act(k, p.slice(3)) || this.vt.act(k, p.slice(3)) || this.sy.act(k, p.slice(3)) || this.sk.act(k, p.slice(3)) || this.wi.act(k, p.slice(3)) || this.ph.act(k, p.slice(3)) || this.pg.act(k, p.slice(3)) || this.vm.act(k, p.slice(3));
    return true;
  }
  /** A code of letters and digits that cannot be mixed up, each picked evenly at random. */
  private code(n: number): string { const a = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; let s = ""; while (s.length < n) { const b = crypto.getRandomValues(new Uint8Array(1))[0]!; if (b < 248) s += a[b % 31]; } return s; }
  input(key: string, value: string): boolean {
    if (!key.startsWith("of:bo:")) return false;
    const k = key.slice(6);
    if (k === "who" && this.c.desk) return false; if (k === "who") { this.who = value; this.note = null; return true; }
    if (k.startsWith("grid:")) { this.grid().input(k.slice(5), value); return false; }
    if (k.startsWith("pp:")) return this.pp.input(k.slice(3), value);
    if (this.hp.input(k, value) || this.mp.input(k, value) || this.lp.input(k, value) || this.cv.input(k, value) || this.cb.input(k, value) || this.sv.input(k, value) || this.vt.input(k, value) || this.sy.input(k, value) || this.pg.input(k, value) || this.ph.input(k, value) || this.vm.input(k, value)) return false;
    if (k.startsWith("f:")) { this.f[k.slice(2)] = value; return ["pgs", "fs", "wm", "ns", "ps", "qs", "sk", "hb", "ow", "oh", "mb", "gh", "lt", "la", "lb", "lw", "zs", "yk", "sk1", "dd", "bl", "cl2", "sy", "sw"].includes(k.slice(2)); }
    return false;
  }
}

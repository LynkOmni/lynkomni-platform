/** The pages for homes, flats and long stays in LynkBooking (section 8; blueprint 64.12.12; catalog/homes.v1.json): the homes with their owners and
 *  rules, owners' statements, moving a guest or staying longer, and helpers. Drawn on ts/src/homelive.ts, inside LynkBooking's pages
 *  (ts/src/bookview.ts), whose parts and typed values it shares. Words hm_ (web/office). */
import { DataGrid } from "./datagrid.js";
import { bkAt, bkDate, bkDay } from "./booklive.js";
import type { Bk, BkRes } from "./booklive.js";
import type { BookView } from "./bookview.js";
import { noticeHtml } from "./errorbox.js";
import { HOMES } from "./homes.generated.js";
import type { HmHome, HmKind, HmOut, HmPart, HmRight, LiveHomes } from "./homelive.js";
import { uploadHtml } from "./placeholder.js";
import { sha256, shaHex } from "./sha256.js";

export const HM_PAGES = ["bk_homes", "bk_owners", "bk_moves", "bk_helpers"] as const;
const hvwEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const hvInt = (s: string | undefined): number => (/^\d{1,9}$/.test((s ?? "").trim()) ? Number((s ?? "").trim()) : NaN), hvPct = (s: string | undefined): number => { const m = /^(\d{1,3})(?:[.,](\d{1,2}))?$/.exec((s ?? "").trim()); return m ? Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0")) : NaN; };
const hvDate = (s: string | undefined): string | null => { const d = (s ?? "").trim(), t = Date.parse(`${d}T00:00:00Z`); return /^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === d ? d : null; };
const HV_KIND: Record<HmKind, string> = { home: "hm_k_home", flat: "hm_k_flat", room: "bo_u_room", family_room: "hm_k_family", group_house: "hm_k_group", unusual: "hm_k_unusual", bed: "hm_k_bed" };
const HV_OUT: Record<HmOut, string> = { water: "hm_o_water", electricity: "dv_electricity", heating: "hm_o_heating", lift: "hm_o_lift", internet: "hm_o_internet" };
const HV_RIGHT: Record<HmRight, string> = { calendar: "of_page_bk_calendar", prices: "of_page_bk_prices", messages: "of_messages", guests: "bo_guests", cleaning: "of_page_bk_rooms" };
const HV_HOW: Record<HmPart["how"], string> = { bp: "hm_h_share", stay: "ho_h_stay", night: "ho_h_night" };
const HV_OPT = { here: "hm_way_here", part: "hm_way_part", away_and_back: "hm_way_back", elsewhere: "hm_way_else" } as const;

export class HomePages {
  private print = ""; private last: { why: string; lines: [string, string][] } | null = null; private out: string | null = null;
  constructor(private v: BookView) {}
  private get L(): LiveHomes { return this.v.homes; }
  private get B() { return this.v.booking; }
  private t = (k: string, x?: Record<string, string | number>): string => this.v.t(k, x);
  private m(n: number, cur = this.v.cur()): string { return this.v.money(n, cur); }
  private name(s: string): string { return this.B.service(s)?.name ?? ""; }
  private all(): HmHome[] { return [...this.L.homes.values()]; }
  private opts(): [string, string][] { return this.all().map((h) => [h.service, this.name(h.service)]); }
  private owners(): string[] { return [...new Set(this.all().map((h) => h.owner))].sort(); }
  private li(a: string, b: string, strong = false): string { const s = (x: string): string => (strong ? `<strong>${hvwEsc(x)}</strong>` : hvwEsc(x)); return `<li><span>${s(a)}</span><span>${s(b)}</span></li>`; }
  private lines(l: readonly { name: string; note: string; end: string }[]): string { return `<ul class="rows">${l.map((x) => `<li><span><span><strong>${hvwEsc(x.name)}</strong><br><span class="note">${hvwEsc(x.note)}</span></span></span>${x.end.startsWith("<button") ? `<span class="acl-acts">${x.end}</span>` : `<span>${x.end}</span>`}</li>`).join("")}</ul>`; }
  private stays(): Bk[] { return this.B.bookings.filter((b) => this.L.homes.has(b.service) && ["confirmed", "checked_in"].includes(b.state) && b.to > this.v.now).sort((a, b) => Number(b.state === "checked_in") - Number(a.state === "checked_in") || a.from - b.from); }

  draw(page: string): string {
    const none = !this.L.homes.size && page !== "bk_homes";
    return `${this.v.top(page)}${none ? `<div class="of-empty"><p>${hvwEsc(this.t("sd_none"))}</p><p class="note">${hvwEsc(this.t("hm_first"))}</p></div>` : page === "bk_homes" ? this.homesPage() : page === "bk_owners" ? this.ownersPage() : page === "bk_moves" ? this.movesPage() : this.helpersPage()}`;
  }

  // ---- the homes
  private homesPage(): string {
    const v = this.v, today = bkDate(v.now, v.zone()), open = this.L.homes.get(v.open), rows = this.all().map((h) => { const n = h.limit ? this.L.nightsLeft(h.service, today, h.limit.nights) : null; return { name: `${this.name(h.service)} · ${this.t(HV_KIND[h.kind])}`, note: [h.owner, h.street, n === null ? "" : this.t("hm_nights_left", { n }), h.hidden ? this.t("hm_hidden") : ""].filter(Boolean).join(" · "), end: v.btn(`open:${h.service}`, open === h ? "gr_close" : "bo_open") }; });
    const l = open && this.L.long.get(open.service), e = open && this.L.meters.get(open.service)?.electricity, long = open ? v.section(`${this.name(open.service)} · ${this.t("hm_long")}`, `${l || e ? `<ul class="rows">${l ? this.li(this.t("hm_week_off"), `${l.week_bp / 100}%`) + this.li(this.t("hm_month_off"), `${l.month_bp / 100}%`) : ""}${e ? this.li(this.t("hm_unit_price"), this.m(e.unit)) + this.li(this.t("hm_unit_free"), String(e.free)) : ""}</ul>` : ""}<div class="acl-form">${v.num("hw", "hm_week_off", "10")}${v.num("hq", "hm_month_off", "25")}${v.field("hu", "hm_unit_price", "0.25")}${v.num("hf", "hm_unit_free", "100")}</div>${v.acts(v.btn(`longstay:${open.service}`, "acl_save", "primary"))}`, "hm_long_rule") : "";
    const add = v.section(this.t("hm_add"), `<div class="acl-form">${v.field("hn", "crl_f_name", `${this.t("hm_k_flat")} 5`)}${v.select("hk", "bo_kind", HOMES.kinds.map((k) => [k, this.t(HV_KIND[k])]))}${v.num("hg", "bo_fits", "4")}${v.field("hp", "ho_h_night", "80")}${v.field("ho", "gl_f_owner", "Ada Eze")}${v.field("hs", "crl_f_address", "12 Hill Street")}${v.field("hl", "sc_cert_licence", "ST-2041")}${v.num("hm", "hm_limit", "90")}</div>${v.acts(v.btn("addhome", "hm_add", "primary"))}`, "hm_add_rule");
    return `${rows.length ? this.lines(rows) : `${v.none()}${this.B.services.length ? "" : v.acts(v.btn("sample", "so_load_sample"))}`}${long}${add}`;
  }

  // ---- what each owner gets
  private month(): string { const m = /^\d{4}-(0[1-9]|1[0-2])$/.exec((this.v.f["om"] ?? "").trim()); return m ? m[0] : this.v.day.slice(0, 7); }
  private ownersPage(): string {
    const v = this.v, owner = v.sel("ow", this.owners()), mo = this.month(), next = bkDay(`${mo}-28`, 5).slice(0, 7), s = this.L.statement(owner, `${mo}-01`, bkDay(`${next}-01`, -1)), cur = v.cur();
    const rows = s.lines.map((l) => { const b = this.B.get(l.booking)!; return { name: `${b.customer} · ${this.name(b.service)}`, note: `${v.span(b)} · ${[...(l.commission ? [`${this.t("cm_page_crm_commission")} ${this.m(l.commission, cur)}`] : []), ...l.parts.map((p) => `${p.who} ${this.m(p.amount, cur)}`)].join(" · ")}`, end: hvwEsc(this.m(l.owner, cur)) }; });
    const sums = `<ul class="rows">${this.li(this.t("of_income"), this.m(s.income))}${this.li(this.t("cm_page_crm_commission"), this.m(-s.commission))}${this.li(this.t("hm_others"), this.m(-s.others))}${s.costs.map((c) => this.li(`${c.what} · ${this.name(c.service)}`, this.m(-c.amount))).join("")}${this.li(this.t("hm_owner_gets"), this.m(s.owner), true)}</ul>`;
    const home = v.sel("oh", this.opts().map((x) => x[0])), rules = this.L.rules.get(home) ?? [], parts = v.section(this.t("hm_parts"), `<div class="acl-form">${v.select("oh", "hm_k_home", this.opts())}</div>${rules.length ? this.lines(rules.map((r, i) => ({ name: `${r.who} · ${r.how === "bp" ? `${r.amount / 100}%` : this.m(r.amount)}`, note: `${this.t(HV_HOW[r.how])}${r.from > "2000-01-01" ? ` · ${this.t("acl_f_from")} ${r.from}` : ""}${r.to ? ` · ${this.t("acl_f_to")} ${r.to}` : ""}`, end: v.btn(`unpart:${i}`, "bo_remove") }))) : ""}<div class="acl-form">${v.field("oq", "of_col_who", "Clean Co")}${v.select("ok", "bo_kind", HOMES.share.parts.map((p) => [p, this.t(HV_HOW[p])]))}${v.field("oa", "hm_amount_or_percent", "20")}</div>${v.acts(v.btn("part", "ex_add_line", "primary"))}`, "hm_parts_rule");
    const cost = v.section(this.t("fa_col_costs"), `<div class="acl-form">${v.field("oc", "of_col_what", this.t("fa_mk_repair"))}${v.field("od", "of_col_amount", "43")}</div>${v.acts(v.btn("homecost", "ex_add_line"))}`), hand = v.section(this.t("hm_hand"), `<div class="acl-form">${v.select("hf1", "of_role_manager", [...new Set(this.all().map((h) => h.manager))].map((x) => [x, x]))}${v.field("hf2", "hm_manager_new", "New Keys Ltd")}${v.field("hf3", "so_f_promo_from", v.day)}</div>${v.acts(v.btn("handover", "hm_hand"))}`, "hm_hand_rule");
    return `<div class="acl-form">${v.select("ow", "gl_f_owner", this.owners().map((o) => [o, o]))}${v.field("om", "gl_col_month", mo)}</div>${v.acts(v.btn("seen", "bo_show"))}<h2>${hvwEsc(`${owner} · ${mo}`)}</h2>${rows.length ? this.lines(rows) : v.none()}${sums}${parts}${cost}${hand}${this.villageBox(mo)}`;
  }

  // ---- a village that lists together
  private vg = new Map<"families" | "works", DataGrid>(); private vwhy = new Map<string, (string | null)[]>();
  private vgrid(k: "families" | "works"): DataGrid {
    let g = this.vg.get(k); if (!g) { g = k === "families" ? new DataGrid("hmf", [{ key: "name", label: "pp_g_side1", kind: "text", example: "Uwase" }, { key: "phone", label: "crl_f_phone", kind: "text", example: "+250 788 100 200" }], 2) : new DataGrid("hmw", [{ key: "name", label: "pp_g_side1", kind: "text", example: "Uwase" }, { key: "day", label: "acl_f_date", kind: "date" }, { key: "nights", label: "bo_nights", kind: "amount", eg: "2" }, { key: "meals", label: "ex_cat_meals", kind: "amount", eg: "4" }], 2, { day: this.v.day }); this.vg.set(k, g); }
    return g;
  }
  private villageBox(mo: string): string {
    const v = this.v, L = this.L, r = L.village(mo), p = L.fund.get("village"), nm = (i: string): string => L.families.get(i)?.name ?? "", grid = (k: "families" | "works", w: string): string => `${this.vgrid(k).html(this.t, hvwEsc, `of:bo:vgrid:${k}`, this.vwhy.get(k) ?? [])}${v.acts(v.btn(`vadd:${k}`, w))}`;
    const asks = L.doubts.filter((d) => d.state === "asked").map((d) => `${noticeHtml(this.t, { level: "info", text: this.t("hm_v_doubt", { who: nm(d.family), month: d.month }) })}${v.acts(v.btn(`vseen:${d.family}:${d.month}`, "hm_v_done"))}`).join("");
    const list = L.families.size ? `${this.lines(r.families.map((f) => ({ name: nm(f.family), note: `${this.t("bo_nights")} ${r.work.get(f.family)!.nights} · ${this.t("ex_cat_meals")} ${r.work.get(f.family)!.meals}`, end: hvwEsc(this.m(f.amount)) })))}<ul class="rows">${this.li(this.t("of_income"), this.m(r.income))}${this.li(this.t("hm_v_pot"), this.m(r.fund), true)}</ul>` : "";
    const price = v.manages() ? `${p ? `<ul class="rows">${this.li(this.t("hm_v_night"), this.m(p.night))}${this.li(this.t("hm_v_meal"), this.m(p.meal))}${this.li(this.t("hm_v_fund"), String(p.fund_bp / 100))}</ul>` : ""}<div class="acl-form">${v.field("vn", "hm_v_night", "40")}${v.field("vm", "hm_v_meal", "5")}${v.field("vf", "hm_v_fund", "10")}</div>${v.acts(v.btn("vprice", "acl_save"))}` : "";
    return v.section(this.t("hm_v_title"), `${asks}${list}${price}${v.manages() ? grid("families", "acl_save") : ""}${L.families.size ? grid("works", "acl_save") : ""}`, "hm_v_rule");
  }
  input(k: string, value: string): boolean { if (!k.startsWith("vgrid:")) return false; const [, g, ...r] = k.split(":"); this.vgrid(g as "families").input(r.join(":"), value); return true; }
  private vadd(k: "families" | "works"): void {
    const v = this.v, L = this.L, rows = this.vgrid(k).filled(), left: typeof rows = [], why: string[] = []; if (!rows.length) { v.said({ ok: false, why: "name" }); return; }
    for (const r of rows) { const s = (x: string): string => (r[x] ?? "").trim(), n = (x: string): number => (s(x) ? hvInt(r[x]) : 0), d = hvDate(s("day")), f = [...L.families].find(([, y]) => y.name.toLowerCase() === s("name").toLowerCase())?.[0]; const a = k === "families" ? L.family({ name: s("name"), phone: s("phone") }, v.who) : !d ? { ok: false, why: "time" } : L.worked({ family: f ?? "", day: d, nights: n("nights"), meals: n("meals") }, v.who); if (!a.ok) { left.push(r); why.push({ phone: "bo_why_phone", twice: "acl_why_twice", name: "bo_why_name", time: "bo_why_time", not_whole: "bo_why_number" }[a.why ?? ""] ?? "sd_why_state"); } }
    this.vg.delete(k); if (left.length) this.vgrid(k).rows = left; this.vwhy.set(k, why); if (left.length < rows.length) v.said({ ok: true }); else v.note = null;
  }

  // ---- moving a guest, staying longer, an outage
  private movesPage(): string {
    const v = this.v, all = this.stays(), said = this.last ? `<div role="status">${noticeHtml(this.t, { level: "info", text: this.last.why, how: "" })}<ul class="rows">${this.last.lines.map(([a, b]) => this.li(a, b)).join("")}</ul></div>` : ""; if (!all.length) return `${v.none()}${this.outagePart()}`;
    const id = v.sel("mb", all.map((b) => b.id)), b = this.B.get(id)!, cur = b.quote.currency, pick = `<div class="acl-form">${v.select("mb", "bo_booking", all.map((x) => [x.id, `${x.customer} · ${this.name(x.service)}`]))}</div><p>${hvwEsc(`${v.span(b)} · ${v.st(b)}`)}</p>`;
    if (b.state === "confirmed") { const p = this.L.instead(id).slice(0, 3); return `${pick}${said}${v.section(this.t("hm_cannot"), `${p.length ? this.lines(p.map((x) => ({ name: this.name(x.service), note: `${this.t("hm_away", { m: x.away_m })} · ${this.m(x.quote.total, cur)}`, end: "" }))) : `<p class="note">${hvwEsc(this.t("hm_none_equal"))}</p>`}<div class="acl-form">${v.field("mr", "ho_other_ride", "12")}</div>${v.acts(v.btn(`hostcancel:${id}`, p.length ? "hm_move_guest" : "bo_cancel_booking", "primary"))}`, "hm_cannot_rule")}${this.outagePart()}`; }
    const n = v.f["ml"]?.trim() ? hvInt(v.f["ml"]) : 0, l = n ? this.L.longer(id, n) : null, longer = v.section(this.t("hm_longer"), `<div class="acl-form">${v.num("ml", "hm_more_nights", "3")}</div>${v.acts(v.btn("seen", "ho_work_out"))}${l ? `${this.lines(l.options.map((o) => ({ name: this.t(HV_OPT[o.how], { n: o.nights, home: o.away ? this.name(o.away.service) : this.name(b.service) }), note: this.m(o.total, cur), end: o.how === "here" || o.how === "part" ? v.btn(`stayon:${id}:${o.nights}`, "bo_book") : "" })))}${l.taken.length ? `<p class="note">${hvwEsc(this.t("hm_taken", { list: l.taken.join(", ") }))}</p>${v.acts(v.btn(`muststay:${id}`, "hm_must_stay"))}<p class="note">${hvwEsc(this.t("hm_must_rule"))}</p>` : ""}` : ""}`);
    const reads = this.L.reads.filter((r) => r.booking === id), m = this.L.meters.get(b.service)?.electricity, meter = m ? v.section(this.t("sn_f_reading"), `${reads.length ? `<ul class="rows">${reads.map((r) => this.li(bkDate(r.t, v.zone()), String(r.n))).join("")}</ul>` : ""}<div class="acl-form">${v.num("me", "sn_f_reading", "41250")}${this.file("reading")}</div>${v.acts(v.btn(`reading:${id}`, "iv_add_reading", "primary"))}`, "hm_meter_rule") : "";
    const early = v.f["md"]?.trim() ? hvDate(v.f["md"]) : null, e = early ? this.L.leaveLong(id, early) : null, leave = this.L.long.has(b.service) ? v.section(this.t("ho_leaves_early"), `<div class="acl-form">${v.field("md", "ho_leaving_day", bkDay(bkDate(b.to, v.zone()), -1))}</div>${e ? `<ul class="rows">${this.li(this.t("hm_stayed"), this.m(e.stayed, cur))}${this.li(this.t("ho_house_keeps"), this.m(e.keeps, cur))}${this.li(this.t("ho_guest_gets"), this.m(e.back, cur), true)}</ul>` : ""}${v.acts(v.btn("seen", "ho_work_out"), e ? v.btn(`leftlong:${id}:${early}:${e.back}`, "ho_leaves_early", "primary") : "")}`, "hm_leave_rule") : "";
    const over = v.section(this.t("hm_over"), `<div class="acl-form">${v.num("oc1", "hm_counted", "6")}${v.num("oc2", "hm_most_more", "2")}${v.field("oc3", "hm_each_more", "25")}${this.file("over")}</div>${v.acts(v.btn(`over:${id}`, "ho_work_out"))}`, "hm_over_rule");
    return `${pick}${said}${longer}${meter}${leave}${over}${this.outagePart()}`;
  }
  private file(id: string): string { return `<label class="of-field" for="hm_${id}"><span>${hvwEsc(this.t("pt_pk_photo"))}</span><input id="hm_${id}" type="file" data-file="of:hm:${id}" accept=".png,.jpg,.jpeg,.webp"></label>${this.print ? uploadHtml(this.t("hm_photo_in"), 100, "queued", this.t) : ""}`; }
  /** A picture is kept only as its fingerprint here: the picture itself goes to LynkFiles. */
  fileIn(key: string, bytes: Uint8Array): boolean { if (!key.startsWith("of:hm:")) return false; this.print = shaHex(sha256(bytes)); return true; }
  private outagePart(): string {
    const v = this.v, o = this.L.outages.find((x) => x.id === this.out), z = v.zone(), now = `${bkDate(v.now, z)} ${v.hm(v.now)}`;
    return v.section(this.t("hm_outage"), `${o ? this.lines(o.rows.map((r) => { const b = this.B.get(r.booking)!; return { name: `${b.customer} · ${this.name(b.service)}`, note: v.st(b), end: hvwEsc(this.m(r.back, b.quote.currency)) }; })) || v.none() : ""}<div class="acl-form">${v.select("uw", "of_col_what", (Object.keys(HV_OUT) as HmOut[]).map((k) => [k, this.t(HV_OUT[k])]))}${v.field("ua", "acl_f_from", now)}${v.field("ub", "acl_f_to", now)}</div>${v.acts(v.btn("outage", "ho_work_out"))}`, "hm_outage_rule");
  }

  // ---- helpers and the payout account
  private helpersPage(): string {
    const v = this.v, host = v.sel("gh", this.owners()), mine = this.L.helpers.filter((h) => h.host === host), pay = this.L.payouts.filter((p) => p.owner === host);
    const list = mine.length ? this.lines(mine.map((h) => ({ name: h.who, note: h.rights.map((r) => this.t(HV_RIGHT[r])).join(", "), end: v.btn(`unhelp:${h.who}`, "bo_remove") }))) : v.none();
    const add = v.section(this.t("hm_help_add"), `<div class="acl-form">${v.field("gw", "crl_f_name", "Jean")}${v.select("gr", "hm_may", (HOMES.helper.rights as readonly HmRight[]).map((r) => [r, this.t(HV_RIGHT[r])]))}</div>${v.acts(v.btn("help", "ex_add_line", "primary"))}`, "hm_help_rule");
    const po = v.section(this.t("hm_new_account"), `${pay.length ? this.lines(pay.map((p) => ({ name: p.to, note: `${this.t("hm_asked_by", { who: p.by })} · ${this.t(p.state === "waits_for_host" ? "hm_waits_host" : p.state === "agreed" ? "hm_agreed" : "hm_refused")}`, end: p.state === "waits_for_host" ? v.btn(`payyes:${p.id}`, "acl_yes") + v.btn(`payno:${p.id}`, "acl_no") : "" }))) : ""}<div class="acl-form">${v.field("gp", "hm_new_account", "MoMo · Ada Eze")}${v.select("gq", "of_col_who", [[host, host], ...mine.map((h) => [h.who, h.who] as [string, string])])}</div>${v.acts(v.btn("askpay", "hm_ask"))}`, "hm_payout_rule");
    return `<div class="acl-form">${v.select("gh", "gl_f_owner", this.owners().map((o) => [o, o]))}</div>${list}${add}${po}`;
  }

  // ---- steps
  private stamp(s: string | undefined): number { const m = /^(\d{4}-\d\d-\d\d)[ T](\d{1,2}):(\d\d)$/.exec((s ?? "").trim()), d = m && hvDate(m[1]); return d && Number(m[2]) < 24 && Number(m[3]) < 60 ? bkAt(d, Number(m[2]) * 60 + Number(m[3]), this.v.zone()) : NaN; }
  act(k: string, x: string[]): boolean {
    const v = this.v, L = this.L, B = this.B, f = v.f, [a = "", b = "", c = ""] = x, clear = (...l: string[]): void => { for (const y of l) delete f[y]; }, money = (s: string | undefined): number => v.minor(s ?? "") ?? NaN, say = (r: BkRes, w?: string): boolean => v.said(r, w), bad = (why: string): true => { say({ ok: false, why }); return true; };
    if (k !== "seen") this.last = null; if (k === "seen") return true;
    if (k === "addhome") {
      const name = (f["hn"] ?? "").trim(), owner = (f["ho"] ?? "").trim(), fits = f["hg"]?.trim() ? hvInt(f["hg"]) : 2, price = money(f["hp"]), lim = f["hm"]?.trim() ? hvInt(f["hm"]) : null; if (!name || !owner) return bad("name"); if (!(price >= 1) || !(fits >= 1) || (lim !== null && !(lim >= 1))) return bad("not_whole"); if (!v.manages()) return bad("not_allowed");
      const pl = v.placeId(), u = B.addUnit({ place: pl, name, kind: "room", fits, by: v.who }); if (!say(u)) return true; const s = B.addService({ place: pl, name, way: "nights", kind: "stay", price, currency: v.cur(), needs: [[u.id!]], late_bp: 5000, no_show_bp: 10000, by: v.who }); if (!say(s)) return true;
      if (say(L.addHome({ service: s.id!, owner, manager: this.t("of_sample_business"), kind: v.sel("hk", HOMES.kinds) as HmKind, at: [0, 0], street: (f["hs"] ?? "").trim(), has: [], limit: lim === null ? null : { nights: lim, per: "year" }, licence: (f["hl"] ?? "").trim() || null }, v.who))) clear("hn", "ho", "hg", "hp", "hs", "hl", "hm"); return true;
    }
    if (k === "longstay") { const w = f["hw"]?.trim() ? hvPct(f["hw"]) : 0, q = f["hq"]?.trim() ? hvPct(f["hq"]) : w; let ok = true; if (f["hw"]?.trim() || f["hq"]?.trim()) { if (Number.isNaN(w) || Number.isNaN(q) || q < w || q >= 10000) return bad("not_whole"); ok = say(L.setLong(a, w, q, v.who)); } if (ok && (f["hu"]?.trim() || f["hf"]?.trim())) { const u = money(f["hu"]), n = f["hf"]?.trim() ? hvInt(f["hf"]) : 0; if (!(u >= 1) || Number.isNaN(n)) return bad("not_whole"); ok = say(L.setMeter(a, "electricity", u, n, v.who)); } if (ok) clear("hw", "hq", "hu", "hf"); return true; }
    if (k === "vgrid") { this.vgrid(a as "families").act(x.slice(1).join(":")); return true; } if (k === "vadd") { this.vadd(a as "families"); return true; } if (k === "vseen") { say(L.settleDoubt(a, b, v.who)); return true; }
    if (k === "vprice") { const p = L.fund.get("village"), g = (key: string, old: number | undefined): number => (f[key]?.trim() ? money(f[key]) : old ?? NaN), bp = f["vf"]?.trim() ? hvPct(f["vf"]) : p?.fund_bp ?? NaN; if (say(L.setFund({ night: g("vn", p?.night), meal: g("vm", p?.meal), fund_bp: bp }, v.who))) clear("vn", "vm", "vf"); return true; }
    if (k === "part") { const home = v.sel("oh", this.opts().map((y) => y[0])), how = v.sel("ok", HOMES.share.parts) as HmPart["how"], who = (f["oq"] ?? "").trim(), n = how === "bp" ? hvPct(f["oa"]) : money(f["oa"]); if (!who) return bad("name"); if (!(n >= 1)) return bad("not_whole"); const r = L.setParts(home, [...(L.rules.get(home) ?? []), { who, how, amount: n, from: "2000-01-01", to: null }], v.who); if (say(r.ok || r.why === "not_allowed" ? r : { ok: false, why: "not_whole" })) clear("oq", "oa"); return true; }
    if (k === "unpart") { const home = v.sel("oh", this.opts().map((y) => y[0])); say(L.setParts(home, (L.rules.get(home) ?? []).filter((_, i) => i !== Number(a)), v.who)); return true; }
    if (k === "homecost") { const n = money(f["od"]), what = (f["oc"] ?? "").trim(); if (!what) return bad("name"); if (say(L.cost({ service: v.sel("oh", this.opts().map((y) => y[0])), date: v.day, what, amount: n }))) clear("oc", "od"); return true; }
    if (k === "handover") { const d = f["hf3"]?.trim() ? hvDate(f["hf3"]) : v.day, from = v.sel("hf1", [...new Set(this.all().map((h) => h.manager))]); if (!d) return bad("time"); if (!f["hf2"]?.trim()) return bad("name"); const r = L.handOver(from, f["hf2"].trim(), d, v.who); if (say(r)) { v.note = { ok: true, text: this.t("hm_handed", { homes: r.homes!, n: r.coming!.length }) }; clear("hf2", "hf3"); } return true; }
    if (k === "hostcancel") { const ride = f["mr"]?.trim() ? money(f["mr"]) : 0, b0 = B.get(a)!; if (Number.isNaN(ride)) return bad("not_whole"); const r = L.hostCancels(a, ride, v.who), cur = b0.quote.currency; if (r.why === "none_equal") v.note = { ok: true, text: this.t("bo_ok_cancelled") }; else if (say(r)) { clear("mr", "mb"); this.last = { why: this.t("hm_moved_to", { guest: b0.customer, home: this.name(r.move!.to.service) }), lines: [[this.t("hm_guest_pays"), this.m(r.move!.guest_pays, cur)], [this.t("hm_you_pay"), this.m(r.host_pays!, cur)]] }; f["mb"] = r.new_id!; } return true; }
    if (k === "stayon") { const b0 = B.get(a)!, h = B.hold(b0.service, { date: bkDate(b0.to, v.zone()), nights: Number(b), guests: b0.guests, prefer: b0.units[0]! }, { customer: b0.customer, source: "returning" }); if (!say(h)) return true; if (say(B.book(h.id!), "bo_ok_booked")) clear("ml"); return true; }
    if (k === "muststay") { const r = L.mustStay(a, hvInt(f["ml"]), v.who), cur = B.get(a)!.quote.currency; if (r.why === "none_equal") v.note = { ok: false, text: this.t("hm_none_equal") }; else if (say(r, "bo_ok_booked")) { clear("ml"); this.last = { why: this.t("bo_ok_booked"), lines: [[this.t("hm_guest_pays"), this.m(r.pays!, cur)], ...r.moved!.map((m) => [this.t("hm_moved_to", { guest: B.get(m.booking)!.customer, home: this.name(m.to.service) }), this.m(m.guest_pays, cur)] as [string, string]), [this.t("hm_costs_more"), this.m(r.extra!, cur)]] }; } return true; }
    if (k === "reading") { const n = hvInt(f["me"]); if (Number.isNaN(n)) return bad("not_whole"); if (!this.print) { v.note = { ok: false, text: this.t("hm_need_photo") }; return true; } const r = L.read(a, "electricity", n, this.print, v.who); if (r.why === "no_proof") { v.note = { ok: false, text: this.t("hm_need_photo") }; this.print = ""; return true; } if (say(r.why === "lower" ? { ok: false, why: "not_whole" } : r)) { clear("me"); this.print = ""; v.note = { ok: true, text: r.pays ? this.t("hm_read_done", { used: r.used!, pays: this.m(r.pays, B.get(a)!.quote.currency) }) : this.t("iv_reading_added") }; } return true; }
    if (k === "leftlong") { if (say(L.leftLong(a, b, Number(c), v.who))) clear("md"); return true; }
    if (k === "over") { const n = hvInt(f["oc1"]), most = f["oc2"]?.trim() ? hvInt(f["oc2"]) : 0, each = f["oc3"]?.trim() ? money(f["oc3"]) : 0, cur = B.get(a)!.quote.currency; if ([n, most, each].some(Number.isNaN)) return bad("not_whole"); if (!this.print) { v.note = { ok: false, text: this.t("hm_need_photo") }; return true; } const r = L.over(a, n, this.print, { most, each }); if (say(r)) { this.print = ""; v.note = null; this.last = { why: this.t("hm_over"), lines: [[this.t("hm_may_stay"), `${r.extra} · ${this.m(r.pays!, cur)}`], ...(r.must_go ? [[this.t("hm_must_go"), String(r.must_go)], [this.t("hm_latest"), v.when(r.by!)], [this.t("hm_place_for_them"), r.place ? this.name(r.place.service) : "–"]] as [string, string][] : [])] }; } return true; }
    if (k === "outage") { const from = this.stamp(f["ua"]), to = this.stamp(f["ub"]); if (Number.isNaN(from) || Number.isNaN(to) || to <= from) return bad("time"); const r = L.outage(this.all().map((h) => h.service), v.sel("uw", Object.keys(HV_OUT)) as HmOut, from, to, v.who); if (say(r)) { this.out = r.id!; clear("ua", "ub"); } return true; }
    const host = v.sel("gh", this.owners()), have = L.helpers.find((h) => h.host === host && h.who === (k === "unhelp" ? a : (f["gw"] ?? "").trim()))?.rights ?? [];
    if (k === "help") { const who = (f["gw"] ?? "").trim(), r = v.sel("gr", HOMES.helper.rights) as HmRight; if (!who || who === host) return bad("name"); if (say(L.help(host, who, [...new Set([...have, r])], host))) clear("gw"); return true; }
    if (k === "unhelp") { say(L.help(host, a, [], host)); return true; }
    if (k === "askpay") { const r = L.askPayout(host, (f["gp"] ?? "").trim(), v.sel("gq", [host, ...L.helpers.filter((h) => h.host === host).map((h) => h.who)])); if (say(r.ok ? r : { ok: false, why: r.why === "waits" ? "already" : "name" })) clear("gp"); return true; }
    if (k === "payyes" || k === "payno") { say(L.hostSays(a, host, k === "payyes")); return true; }
    return false;
  }

  /** Four sample homes of two owners, with a long stay in one of them. */
  sample(place: string, d: string, z: string, by: string, unit: number): void {
    const B = this.B, L = this.L, v = this.v, names = [1, 2, 3, 4].map((n) => `${this.t("hm_k_flat")} ${n}`), S = names.map((name, i) => { const u = B.addUnit({ place, name, kind: "room", fits: 4, by }).id!, s = B.addService({ place, name, way: "nights", kind: "stay", price: (70 + 10 * i) * unit, currency: v.cur(), needs: [[u]], late_bp: 5000, no_show_bp: 10000, by }).id!; L.addHome({ service: s, owner: i < 2 ? "Ada Eze" : "Jean Mugisha", manager: this.t("of_sample_business"), kind: "flat", at: [i * 4000, 0], street: `${12 + 2 * i} Hill Street`, has: [], limit: i === 1 ? { nights: 90, per: "year" } : null, licence: null }, by); L.setParts(s, [{ who: "Clean Co", how: "stay", amount: 20 * unit, from: "2000-01-01", to: null }, { who: this.t("of_sample_business"), how: "bp", amount: 2000, from: "2000-01-01", to: null }], by); return s; });
    L.setLong(S[0]!, 1000, 2500, by); L.setMeter(S[0]!, "electricity", Math.max(1, Math.floor(unit / 4)), 100, by); const c = (n: number): string => this.t(`of_sample_customer_${n}`), take = (s: string, date: string, nights: number, who: string, enter: boolean): void => { const now = v.now; if (enter) v.now = bkAt(date, 480, z); const id = B.hold(s, { date, nights, guests: 2 }, { customer: who, source: enter ? "lynkbooking" : "own_link" }).id; if (id) { B.book(id); if (enter) { v.now = B.get(id)!.from; B.selfIn(id, who); v.hotel.open(id, by); } } v.now = now; };
    take(S[0]!, bkDay(d, -20), 30, c(1), true); take(S[0]!, bkDay(d, 12), 2, c(2), false); take(S[1]!, bkDay(d, -3), 2, c(3), true); take(S[2]!, bkDay(d, 2), 3, c(3), false); L.help("Ada Eze", "Jean", ["calendar", "messages"], "Ada Eze"); L.askPayout("Ada Eze", "MoMo · Ada Eze", "Jean");
    L.setFund({ night: 40 * unit, meal: 5 * unit, fund_bp: 1000 }, by); ["Uwase", "Habimana", "Mutoni"].forEach((name, i) => { const f = L.family({ name, phone: `+25078800010${i + 1}` }, by).id!; L.worked({ family: f, day: d.slice(0, 8) + "01", nights: [5, 2, 0][i]!, meals: [3, 8, 12][i]! }, by); }); L.doubts.push({ family: [...L.families.keys()][1]!, month: d.slice(0, 7), t: v.now, state: "asked", by: null });
  }
}

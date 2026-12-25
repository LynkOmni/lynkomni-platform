/** LynkTrace in the browser and the Business app (section 7B; catalog/shipping.v1.json): shipments, delivery times with the receiver's
 *  hand-over code, details to check, carriers and their offers, and what is shown to people outside. Pages are drawn only here, from
 *  LynkTrace's engines (ts/src/tracelive.ts and ts/src/tracewide.ts), which work on their own with no other LynkOmni product. No
 *  position is shown: the map has the business's own places and where a parcel was last scanned, never where a driver is. Words live in web/office (prefix tc_). The host binds data-act (of:tc:...) and data-in (of:tc:...). */
import { SHIPPING } from "./shipping.generated.js";
import { LiveTrace } from "./tracelive.js";
import type { TrProblem, TrRes, TrScan, TrShipment, TrStep } from "./tracelive.js";
import { TP_WHY, TracePack } from "./tracepack.js";
import { LiveTraceWide } from "./tracewide.js";
import type { TwFix, TwHeld, TwTender } from "./tracewide.js";
import { noticeHtml } from "./errorbox.js";
import { DataGrid } from "./datagrid.js";
import type { GridCol } from "./datagrid.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";
import { maTrace } from "./moveassist.js";
import { PlaceBook, pbKey } from "./placebook.js";
import { PageMap } from "./pagemap.js";
import type { PmShow } from "./pagemap.js";
import { mwTown } from "./mapworld.js";
import { tmPlace } from "./terrmap.js";
import type { LocPlace } from "./location.js";

type Tf = (k: string, v?: Record<string, string | number>) => string;
export interface TvCtx { t: Tf; icon: (id: string) => string; today: string; /** Minutes between UTC and the business's own time. */ offset?: () => number; currency: () => string; /** Draws an outside address the way this page may: a link behind the leaving notice, or the address with its QR. */ out?: (href: string, label: string) => string; money?: (minor: number, currency: string) => string; minor?: (typed: string, currency: string) => number | null; /** Where a customer of LynkCRM with this name is, when LynkCRM is there. */ placeOf?: (name: string) => LocPlace | null }
export const TC_PAGES = ["tc_shipments", "tc_windows", "tc_checks", "tc_packing", "tc_claims", "tc_offers", "tc_shared"] as const;
const tvEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const TV_STAFF = [{ id: "grace", role: "owner", word: "of_sample_staff_1", role_word: "of_role_owner" }, { id: "eric", role: "manager", word: "of_sample_staff_2", role_word: "of_role_manager" }] as const;
const TV_DAY = 86_400, TV_CODE = "K7M4P2";                          // the sample receiver's code; real codes are kept in the cloud, never here
const TV_WHY: Record<string, string> = { ref_missing: "tc_why_ref", ref: "tc_why_ref", already_there: "tc_why_ref", pieces: "tc_why_pieces", times: "tc_why_times", time: "tc_why_times", not_offered: "tc_why_not_offered", moved_enough: "tc_why_not_offered", too_late: "tc_why_not_offered", no_more_visits: "tc_why_visits", code_locked: "tc_why_locked", page: "tc_why_page", number: "tc_why_ref", words: "tc_why_words", not_joined: "tc_why_join_first", who: "crl_why_name", days: "tc_why_days", room: "gd_why_number", misses_next_leg: "tc_why_next_leg", said_no: "tc_b_no", places: "tc_why_places" };
const tvDay = (d: string): number | null => { const t = Date.parse(`${d}T00:00:00Z`); return /^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === d ? t / 1000 : null; };
const tvInt = (s: string): number => (/^\d{1,9}$/.test(s.trim()) ? Number(s.trim()) : NaN);

export class TraceView {
  who = "grace"; note: { ok: boolean; text: string; how?: string } | null = null; sampleOn = false; open = "";
  f: Record<string, string> = {};
  now: number;
  private people: { id: string; role: string }[] = TV_STAFF.map((p) => ({ id: p.id, role: p.role }));
  private L: LiveTrace; private W: LiveTraceWide; private P!: TracePack;
  /** Where the business's places are, and the map they stand on (MAP). */
  book = new PlaceBook((n) => this.c.placeOf?.(n) ?? null, mwTown); private spot = ""; private map = new PageMap((k, v) => this.t(k, v), "tcMap", () => this.mapWhat());
  private fresh: { id: string; code: string } | null = null; private seenId = "";
  constructor(private c: TvCtx) { this.now = (tvDay(c.today) ?? 0) + 8 * 3600; this.L = new LiveTrace(this.people, () => this.now); this.W = this.wide(); }
  private wide(): LiveTraceWide {
    this.P = new TracePack({ t: this.t, esc: tvEsc, f: this.f, who: () => this.who, staff: () => TV_STAFF.map((p) => [p.id, this.t(p.word)]), now: () => this.now, sample: () => this.sampleOn, field: (...a) => this.field(...a), select: (...a) => this.select(...a), btn: (...a) => this.btn(...a), table: (...a) => this.table(...a), section: (...a) => this.section(...a), none: () => this.none(), top: (p) => this.top(p), said: (r, w) => this.said(r, w),
      money: (n, cur) => this.money(n, cur), minor: (x, cur) => this.c.minor?.(x, cur) ?? (/^\d{1,9}$/.test(x.trim()) ? Number(x.trim()) * 100 : null), cur: () => this.cur(), when: (x) => this.when(x), day: (x) => { const d = tvDay(x); return d === null ? null : d - this.off(); }, way: (x) => this.way(x), pick: (k, l) => this.pickOne(k, l) }, this.L);
    const W = new LiveTraceWide(this.L, (_, typed) => this.sampleOn && typed.trim().toUpperCase() === TV_CODE); W.hand = (id, x) => this.P.hand(id, x); return W;
  }
  /** The goods themselves: packing, seals, papers, claims and recalls (ts/src/tracecare.ts). */
  get care(): TracePack["K"] { return this.P.K; }
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  get X(): LiveTraceWide { return this.W; }
  reset(): void { this.note = null; this.open = ""; this.fresh = null; }

  // ---- parts -------------------------------------------------------------------------------------------------------------------
  private off(): number { return (this.c.offset?.() ?? 0) * 60; }
  private when(s: number): string { return new Date((s + this.off()) * 1000).toISOString().slice(0, 16).replace("T", " "); }
  private span(a: number, b: number): string { return `${this.when(a)} – ${this.when(b).slice(11)}`; }
  private money(n: number, cur: string): string { return this.c.money ? this.c.money(n, cur) : `${n} ${cur}`; }
  private btn(act: string, word: string, cls = "secondary"): string { return `<button class="${cls}" data-act="of:tc:${tvEsc(act)}">${tvEsc(this.t(word))}</button>`; }
  private field(id: string, key: string, label: string, eg: string, more = ""): string {
    return `<label class="of-field" for="${id}"><span>${tvEsc(this.t(label))}</span><input id="${id}" data-in="of:tc:f:${key}" autocomplete="off" value="${tvEsc(this.f[key] ?? "")}" placeholder="${tvEsc(this.t("of_grid_eg", { x: eg }))}"${more}></label>`;
  }
  private select(id: string, key: string, label: string, opts: readonly [string, string][]): string {
    const v = opts.some(([a]) => a === this.f[key]) ? this.f[key]! : opts[0]?.[0] ?? "";
    return `<label class="of-field" for="${id}"><span>${tvEsc(this.t(label))}</span><select id="${id}" data-in="of:tc:f:${key}">${opts.map(([a, b]) => `<option value="${tvEsc(a)}"${a === v ? " selected" : ""}>${tvEsc(b)}</option>`).join("")}</select></label>`;
  }
  private table(head: string[], rows: string[][], num: number[] = []): string {
    const h = head.map((x) => this.t(x));
    return `<div class="dg-wrap${h.length >= 3 ? " acl-wrap acl-wide" : ""}"><table class="of-table${h.length >= 3 ? " of-stack" : ""}"><thead><tr>${h.map((x, i) => `<th${num.includes(i) ? ' class="of-num"' : ""}>${tvEsc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${num.includes(i) ? ' class="of-num"' : ""} data-label="${tvEsc(h[i] ?? "")}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }
  private none(): string { return `<p class="note">${tvEsc(this.t("sd_none"))}</p>`; }
  private section(title: string, body: string, rule?: string): string { return `<section class="of-form"><h2>${tvEsc(title)}</h2>${rule ? `<p class="note">${tvEsc(this.t(rule))}</p>` : ""}${body}</section>`; }
  private top(page: string): string {
    const n = !this.note ? "" : this.note.ok ? noticeHtml(this.t, { level: "success", text: this.note.text }) : noticeHtml(this.t, { level: "error", text: this.note.text, how: this.note.how ?? this.t("wf_fix") });
    const who = `<label class="of-field acl-who" for="tcWho"><span>${tvEsc(this.t("acl_working_as"))}</span><select id="tcWho" data-in="of:tc:who">${TV_STAFF.map((p) => `<option value="${p.id}"${p.id === this.who ? " selected" : ""}>${tvEsc(`${this.t(p.word)} · ${this.t(p.role_word)}`)}</option>`).join("")}</select></label>`;
    const clock = this.sampleOn ? `<p class="note">${tvEsc(this.when(this.now))}</p><div class="acl-acts">${this.btn("tick:3600", "sd_hour_later")}${this.btn(`tick:${TV_DAY}`, "sd_day_later")}</div>` : "";
    return `<h1>${tvEsc(this.t(`of_page_${page}`))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${tvEsc(this.t("tc_sample_on"))}</span></p>` : ""}<div class="acl-form">${who}</div>${clock}${n}<p class="note">${tvEsc(this.t(`tc_rule_${page.slice(3)}`))}</p>`;
  }
  private said(r: TrRes, word = "acl_ok_kept"): boolean {
    this.note = r.ok ? { ok: true, text: this.t(word) } : r.why === "not_allowed" ? { ok: false, text: this.t("sd_why_state"), how: this.t("fd_ask_manager") } : { ok: false, text: this.t(TV_WHY[r.why ?? ""] ?? TP_WHY[r.why ?? ""] ?? "sd_why_state", { mark: "{ref}" }) };
    return r.ok;
  }
  private ref(id: string): string { return this.L.get(id)?.ref ?? ""; }
  private way(s: TrShipment): string { return `${s.legs[0]!.from} – ${s.legs.at(-1)!.to}`; }
  private stepWord(x: string): string { return this.t(`tc_s_${x}`); }
  private onWay(): TrShipment[] { return this.L.shipments.filter((s) => this.L.receiverView(s.id)!.step !== "delivered"); }
  private pickOne(key: string, list: readonly TrShipment[]): string { return list.some((s) => s.id === this.f[key]) ? this.f[key]! : list[0]?.id ?? ""; }

  // ---- pages -------------------------------------------------------------------------------------------------------------------
  draw(page: string): string {
    if (!this.L.shipments.length && page !== "tc_shipments") return `${this.top(page)}<div class="of-empty"><p>${tvEsc(this.t("sd_none"))}</p><p class="note">${tvEsc(this.t("tc_first"))}</p><div class="acl-acts">${this.btn("sample", "so_load_sample", "primary")}</div></div>`;
    return page === "tc_shipments" ? this.shipmentsPage() : page === "tc_windows" ? this.windowsPage() : page === "tc_checks" ? this.checksPage() : page === "tc_packing" ? this.P.packing() : page === "tc_claims" ? this.P.claims() : page === "tc_offers" ? this.offersPage() : page === "tc_shared" ? this.sharedPage() : "";
  }

  private tg = new DataGrid("tc", [], 0); private tgWhy: (string | null)[] = [];
  private grid(): DataGrid {
    const cols: GridCol[] = [{ key: "ref", label: "acl_col_reference", kind: "text", example: "CM-1001" }, { key: "from", label: "wh_f_place_from", kind: "text" }, { key: "to", label: "wh_f_place_to", kind: "text" }, { key: "carrier", label: "tc_carrier", kind: "text" }, { key: "pieces", label: "tc_pieces", kind: "text" }, { key: "kg", label: "tc_kg_each", kind: "text" }, { key: "leave", label: "tc_leaves", kind: "date" }, { key: "arrive", label: "tc_arrives", kind: "date" }];
    const g = new DataGrid("tc", cols, 0), blank = Object.fromEntries(cols.map((c) => [c.key, ""]));
    g.rows = this.tg.rows.length ? this.tg.rows : [{ ...blank }, { ...blank }];
    (g as unknown as { pasted: string }).pasted = (this.tg as unknown as { pasted: string }).pasted ?? "";
    this.tg = g; return g;
  }
  private saveShipments(): void {
    const g = this.grid(), rows = g.filled(), keep: Record<string, string>[] = [], why: string[] = [];
    let good = 0;
    for (const r of rows) {
      const v = (k: string): string => (r[k] ?? "").trim(), a = tvDay(v("leave")), b = tvDay(v("arrive")), n = v("pieces") ? tvInt(v("pieces")) : 1, kg = tvInt(v("kg"));
      const res: TrRes = !v("from") || !v("to") ? { ok: false, why: "places" } : a === null || b === null || b < a ? { ok: false, why: "times" } : !(n >= 1 && n <= 500 && kg >= 1) ? { ok: false, why: "pieces" }
        // a day's shipment leaves in the morning and is due by the evening of the day typed
        : this.L.send({ ref: v("ref"), weights: Array.from({ length: n }, () => kg * 1000), by: this.who, legs: [{ mode: "road", carrier: v("carrier") || this.t("tc_own"), from: v("from"), to: v("to"), leave: a + 8 * 3600 - this.off(), arrive: b + 18 * 3600 - this.off(), cost: 0, currency: this.cur() }] });
      if (res.ok) good++; else { keep.push(r); why.push(TV_WHY[res.why ?? ""] ?? "sd_why_state"); }
    }
    g.rows = keep; if (!keep.length) g.reset(2); this.tgWhy = why;
    if (!rows.length) this.note = { ok: false, text: this.t("tc_why_ref") };
    else this.note = why.length ? { ok: false, text: `${good ? `${this.t("acl_rows_saved", { n: good })} ` : ""}${this.t("crl_rows_to_fix", { n: why.length })}` } : { ok: true, text: this.t("acl_rows_saved", { n: good }) };
  }
  private cur(): string { return this.c.currency(); }
  private stateCell(s: TrShipment): string {
    const v = this.L.receiverView(s.id)!, p = s.issues.find((i) => i.ended === null);
    return `${tvEsc(this.stepWord(v.step))}${v.pieces > 1 ? ` · ${v.delivered}/${v.pieces}` : ""}${p ? `<br><strong>${tvEsc(this.t(`tc_p_${p.problem}`))}</strong>` : ""}`;
  }
  private shipmentsPage(): string {
    const rows = this.L.shipments.map((s) => { const a = this.L.arrival(s.id)!; return [`<strong>${tvEsc(s.ref)}</strong><br><span class="note">${tvEsc(this.way(s))}</span>`, tvEsc(s.legs[0]!.carrier), this.stateCell(s), `${tvEsc(this.when(a.arrive))}<br><span class="note">${tvEsc(this.t(a.from === "arrived" ? "tc_arrived" : a.from === "history" ? "tc_from_past" : "tc_from_plan"))}</span>`, this.btn(`open:${s.id}`, "sd_open", "link")]; });
    const add = this.section(this.t("tc_add"), `${this.grid().html(this.c.t, tvEsc, "of:tc:grid", this.tgWhy)}<div class="acl-acts">${this.btn("saveships", "acl_save", "primary")}${this.L.shipments.length ? "" : this.btn("sample", "so_load_sample")}</div>`);
    return `${this.top("tc_shipments")}${this.open ? this.onePart(this.open) : ""}${rows.length ? this.table(["tc_shipment", "tc_carrier", "of_col_state", "tc_arrives", "of_col_action"], rows) : `<div class="of-empty"><p>${tvEsc(this.t("sd_none"))}</p><p class="note">${tvEsc(this.t("tc_first"))}</p></div>`}${this.mapPart()}${add}`;
  }
  /** LynkAssist's skill in LynkTrace: why it is late or stuck, and what fits. */
  private help(id: string): string {
    const a = maTrace(this.L, id), li = (x: string): string => `<li><span>${tvEsc(x)}</span></li>`;
    if (!a || !["owner", "manager"].includes(this.people.find((p) => p.id === this.who)?.role ?? "")) return "";
    const place = this.L.get(id)!.scans.filter((x) => x.place).at(-1)?.place ?? "–";
    const why = [...a.why.map((w) => this.t(`la_r_${w}`)), ...(a.problem ? [this.t(`tc_p_${a.problem}`)] : []), ...a.missing.slice(0, 5).map((n) => this.t("tc_fx_scan", { n, place }))];
    return `<div><h3>${tvEsc(this.t("of_page_acc_assist"))}</h3><ul class="rows">${why.map(li).join("")}</ul>${a.next.length ? `<p><strong>${tvEsc(this.t("of_col_action"))}</strong></p><ul class="rows">${a.next.map((n) => li(this.t(`la_n_${n}`))).join("")}</ul>` : ""}<p class="note">${tvEsc(this.t("la_never_trace"))}</p></div>`;
  }
  private onePart(id: string): string {
    const s = this.L.get(id);
    if (!s) return "";
    const done = this.L.receiverView(id)!.step === "delivered", p = s.issues.find((i) => i.ended === null);
    const last = s.scans.slice(-6).reverse().map((x) => `<li><span>${tvEsc(`${this.stepWord(x.step)}${s.weights.length > 1 ? ` · ${this.t("tc_piece_n", { n: x.piece })}` : ""}`)}</span><span class="note">${tvEsc(`${this.when(x.t)}${x.place ? ` · ${x.place}` : ""}`)}</span></li>`).join("");
    const scan = done ? "" : `<div class="acl-form">${this.select("tcPiece", "piece", "tc_piece", [["all", this.t("tc_all_pieces")] as [string, string], ...s.weights.map((_, i) => [String(i + 1), this.t("tc_piece_n", { n: i + 1 })] as [string, string])])}${this.select("tcStep", "step", "pl_f_step", SHIPPING.steps.map((x) => [x, this.stepWord(x)]))}${this.field("tcPlace", "place", "tc_place", this.t("tc_eg_place"))}</div><div class="acl-acts">${this.btn("scan", "tc_note_step", "primary")}</div>`;
    const prob = done ? "" : p ? `<p><strong>${tvEsc(this.t(`tc_p_${p.problem}`))}</strong></p><div class="acl-acts">${this.btn(`solved:${p.id}`, "sd_state_solved")}</div>`
      : `<div class="acl-form">${this.select("tcProb", "prob", "of_col_problem", (Object.keys(SHIPPING.exceptions) as TrProblem[]).map((x) => [x, this.t(`tc_p_${x}`)]))}</div><div class="acl-acts">${this.btn("problem", "tc_tell_problem")}</div>`;
    const leg = Math.max(0, s.legs.findIndex((l) => l.came === null)), l = s.legs[leg]!, page = this.W.theirPage(id, leg), joined = this.W.joined.some((c) => c.carrier === l.carrier && !c.stopped);
    const theirs = !joined ? "" : `<div class="acl-form">${this.field("tcNo", "no", "tc_their_number", "RC 4711")}</div><div class="acl-acts">${this.btn(`number_of:${leg}`, "acl_save")}</div>${page && this.c.out ? this.c.out(page, this.t("tc_see_theirs", { carrier: l.carrier })) : ""}`;
    return this.section(`${s.ref} · ${this.way(s)}`, `<p>${this.stateCell(s)}</p>${last ? `<ul class="rows acl-trail">${last}</ul>` : ""}${this.help(id)}${theirs}${scan}${prob}<div class="acl-acts">${this.btn("close", "gr_close", "link")}</div>`);
  }

  private windowsPage(): string {
    const W = this.W, now = this.now, room = (id: string, n: number): string => `${W.visits.filter((v) => v.window === id).length}/${n}`;
    const rows = W.windows.filter((w) => w.to > now).sort((a, b) => a.from - b.from).map((w) => [tvEsc(this.span(w.from, w.to)), tvEsc(room(w.id, w.room)), tvEsc(W.visits.filter((v) => v.window === w.id).map((v) => this.ref(v.shipment)).join(", ") || "–")]);
    const add = this.section(this.t("tc_add_window"), `<div class="acl-form">${this.field("tcWd", "wd", "sc_f_day", this.c.today)}${this.field("tcWa", "wa", "wh_f_from", "09:00")}${this.field("tcWb", "wb", "wh_f_to", "11:00")}${this.field("tcWr", "wr", "tc_room", "8", ' inputmode="numeric"')}</div><div class="acl-acts">${this.btn("window", "acl_save", "primary")}</div>`);
    const list = this.onWay(), id = this.pickOne("ws", list), v = W.visits.find((x) => x.shipment === id), offered = id ? W.windowsFor(id) : [];
    const one = !id ? "" : this.section(this.t("tc_for_receiver"), `<div class="acl-form">${this.select("tcWs", "ws", "tc_shipment", list.map((s) => [s.id, `${s.ref} · ${s.legs.at(-1)!.to}`]))}${offered.length ? this.select("tcWp", "wp", "of_page_tc_windows", offered.map((w) => [w.id, this.span(w.from, w.to)])) : ""}</div>
      ${v?.window ? `<p>${tvEsc(this.t("tc_picked", { time: this.span(W.windows.find((w) => w.id === v.window)!.from, W.windows.find((w) => w.id === v.window)!.to) }))} · ${tvEsc(this.t("tc_moved_n", { n: v.moves }))} · ${tvEsc(this.t("tc_missed_n", { n: v.missed }))}</p>` : ""}${offered.length ? "" : `<p class="note">${tvEsc(this.t("tc_no_window"))}</p>`}
      <div class="acl-acts">${offered.length ? this.btn("pick", "tc_pick", "primary") : ""}${v?.window ? this.btn("missed", "tc_p_nobody_home") : ""}</div>
      <div class="acl-form">${this.field("tcCode", "code", "tc_code", this.sampleOn ? TV_CODE : "ABC234")}</div>${this.P.extra(this.L.get(id)!)}${this.sampleOn ? `<p class="note">${tvEsc(this.t("tc_sample_code", { code: TV_CODE }))}</p>` : ""}<div class="acl-acts">${this.btn("deliver", "tc_hand_over", "primary")}${v && v.wrong >= SHIPPING.last_mile.code_tries ? this.btn("unlock", "tc_new_code") : ""}</div>`);
    return `${this.top("tc_windows")}${rows.length ? this.table(["of_page_tc_windows", "tc_taken", "tc_shipment"], rows) : this.none()}${one}${add}`;
  }

  private held(h: TwHeld): string {
    return `<li><span><strong>${tvEsc(this.ref(h.shipment))}</strong> · ${tvEsc(this.t("tc_carrier_says", { carrier: `\u2068${h.carrier}\u2069`, word: `\u2068${h.word}\u2069` }))}<br><span class="note">${tvEsc(this.when(h.t))}</span></span></li><li class="acl-form">${this.select(`tcH${h.id.replace(/\W/g, "_")}`, `h:${h.id}`, "tc_means", SHIPPING.steps.map((x) => [x, this.stepWord(x)]))}<span class="acl-acts">${this.btn(`settle:${this.W.held.indexOf(h)}`, "acl_save", "primary")}${this.btn(`nothing:${this.W.held.indexOf(h)}`, "tc_no_step")}</span></li>`;
  }
  private fixText(f: TwFix): string { return f.what === "number" ? this.t("tc_fx_number", { typed: f.now, right: f.suggest ?? "" }) : f.what === "scan_missing" ? this.t("tc_fx_scan", { n: f.piece ?? 1, place: f.now || "–" }) : this.t("tc_fx_no_word"); }
  private checksPage(): string {
    const held = this.W.held.filter((h) => !h.done), fixes = this.W.fixes.filter((f) => !f.done);
    const words = held.length ? this.section(this.t("tc_words_waiting"), `<ul class="rows">${held.map((h) => this.held(h)).join("")}</ul>`) : "";
    const list = fixes.length ? `<ul class="rows">${fixes.map((f) => `<li><span><strong>${tvEsc(this.ref(f.shipment))}</strong><br>${tvEsc(this.fixText(f))}</span><span class="acl-acts">${this.btn(`fix:yes:${f.id}`, f.what === "number" ? "tc_correct" : "tc_asked_them")}${f.what === "number" ? this.btn(`fix:no:${f.id}`, "tc_not_this", "link") : ""}</span></li>`).join("")}</ul>` : `<p class="note">${tvEsc(this.t("tc_all_fine"))}</p>`;
    const num = this.section(this.t("tc_find"), `<div class="acl-form">${this.field("tcNum", "num", "acl_col_reference", "CM-1010")}</div><div class="acl-acts">${this.btn("number", "tc_find", "primary")}</div>`);
    return `${this.top("tc_checks")}<div class="acl-acts">${this.btn("look", "tc_check_now", "primary")}</div>${words}${list}${num}`;
  }

  private tender(x: TwTender): string {
    const s = this.L.get(x.shipment)!, over = this.now >= x.until, b = x.booked, groups = this.W.compare(x.id, this.who) ?? [];
    const rows = groups.flatMap((g) => g.offers.map((o) => [`<strong>${tvEsc(o.carrier)}</strong>`, tvEsc(this.money(o.price, o.currency)), tvEsc(this.when(o.arrive)), tvEsc(o.on_time_bp === null ? this.t("tc_too_few") : `${Math.round(o.on_time_bp / 100)}% (${o.legs})`), b?.carrier === o.carrier ? tvEsc(this.t(`tc_b_${b.answer}`)) : b && b.answer !== "no" ? "" : this.btn(`book:${x.id}:${o.carrier}`, "tc_book", "link")]));
    const sample = this.sampleOn ? b?.answer === "waiting" ? `<div class="acl-acts">${this.btn(`says:yes:${x.id}`, "tc_sample_yes")}${this.btn(`says:no:${x.id}`, "tc_sample_no")}</div>` : "" : "";
    return this.section(`${s.ref} · ${this.way(s)}`, `<p class="note">${tvEsc(this.t(over ? "tc_offers_closed" : "tc_offers_until", { time: this.when(x.until) }))}</p>${rows.length ? this.table(["tc_carrier", "of_price", "tc_arrives", "of_case_on_time", "of_col_action"], rows, [1]) : this.none()}${sample}`);
  }
  private offersPage(): string {
    const W = this.W, joined = W.joined.filter((c) => !c.stopped), free = this.L.shipments.filter((s) => s.legs[0]!.left === null && s.legs[0]!.leave > this.now && this.L.receiverView(s.id)!.step === "waiting");
    const cs = joined.length ? this.table(["tc_carrier", "tc_their_words", "of_col_action"], joined.map((c) => [`<strong>${tvEsc(c.carrier)}</strong>`, tvEsc(Object.entries(c.words).map(([w, s]) => `${w}: ${this.stepWord(s)}`).join(" · ")), `${this.btn(`page:${W.joined.indexOf(c)}`, "tc_page", "link")} ${this.btn(`unplug:${W.joined.indexOf(c)}`, "tc_unplug", "link")}`])) : this.none();
    const pg = joined.length ? `<div class="acl-form">${this.field("tcPg", "pg", "tc_page", "https://roadco.example/track/{ref}")}</div>` : "";
    const join = `<div class="acl-form">${this.field("tcCn", "cn", "tc_carrier", "RoadCo")}${SHIPPING.steps.map((x) => this.field(`tcW_${x}`, `w:${x}`, `tc_s_${x}`, x === "picked_up" ? "COLLECTED" : x === "at_hub" ? "DEPOT IN" : x === "on_the_way" ? "LINEHAUL" : x === "out_for_delivery" ? "ON VAN" : "PARCEL SHOP")).join("")}</div><div class="acl-acts">${this.btn("join", "tc_join")}</div>`;
    const ask = free.length && joined.length ? this.section(this.t("tc_ask_offers"), `<div class="acl-form">${this.select("tcAs", "as", "tc_shipment", free.map((s) => [s.id, `${s.ref} · ${this.way(s)}`]))}${this.field("tcAh", "ah", "tc_answer_hours", "6", ' inputmode="numeric"')}</div><div class="acl-acts">${this.btn("ask", "tc_ask_offers", "primary")}</div>`) : "";
    return `${this.top("tc_offers")}${W.tenders.map((x) => this.tender(x)).reverse().join("")}${ask}${this.section(this.t("tc_carriers"), cs + pg + join, "tc_rule_carriers")}`;
  }

  private sharedPage(): string {
    const W = this.W, rows = W.shares.map((x) => { const live = x.stopped === null && this.now < x.ends, w = x.what;
      return [`<strong>${tvEsc(x.to)}</strong>`, tvEsc("shipment" in w ? this.ref(w.shipment) : `${w.from} – ${w.to}`), `${tvEsc(this.t(live ? "tc_until" : "tc_ended", { time: this.when(x.stopped ?? x.ends) }))}<br><span class="note">${tvEsc(this.t("tc_opened_n", { n: x.opened.length }))}</span>`, live ? `${this.btn(`see:${x.id}`, "tc_as_they_see", "link")} ${this.btn(`stop:${x.id}`, "ag_stop", "link")}` : ""]; });
    const lanes = [...new Set(this.L.shipments.map((s) => this.way(s)))], what: [string, string][] = [...this.L.shipments.map((s) => [`s:${s.id}`, s.ref] as [string, string]), ...lanes.map((x, i) => [`l:${i}`, this.t("tc_lane", { way: x })] as [string, string])];
    const add = this.section(this.t("tc_share"), `<div class="acl-form">${this.select("tcSw", "sw", "tc_what", what)}${this.field("tcSt", "st", "tc_who", this.t("tc_eg_who"))}${this.field("tcSd", "sd", "tc_days", "7", ' inputmode="numeric"')}</div><div class="acl-acts">${this.btn("share", "tc_share", "primary")}</div>`);
    const code = this.fresh ? this.section(this.t("tc_link_code"), `<p><code data-names="off" style="overflow-wrap:anywhere">${tvEsc(this.fresh.code)}</code></p>`, "tc_link_once") : "";
    const x = W.shares.find((y) => y.id === this.seenId), seen = x && x.stopped === null && this.now < x.ends ? this.section(this.t("tc_as_they_see"), this.table(["tc_shipment", "of_col_state", "tc_arrives"], W.seen(x.id).map((s) => [tvEsc(s.ref), `${tvEsc(this.stepWord(s.step))} · ${s.delivered}/${s.pieces}${s.problem ? `<br><strong>${tvEsc(this.t("of_col_problem"))}</strong>` : ""}`, tvEsc(this.when(s.arrive))]))) : "";
    return `${this.top("tc_shared")}${code}${seen}${rows.length ? this.table(["tc_who", "tc_what", "of_col_state", "of_col_action"], rows) : this.none()}${add}`;
  }

  // ---- on the map ---------------------------------------------------------------------------------------------------------------
  /** The way of a shipment in the places' own words, and how far along it was last seen: a scan, or the last leg that ended. */
  private seen(s: TrShipment): { way: string[]; at: number } {
    const way = [s.legs[0]!.from, ...s.legs.map((l) => l.to)], last = s.scans.filter((x) => x.place).reduce<TrScan | null>((a, x) => (a && a.t > x.t ? a : x), null); let at = 0, t = 0;
    s.legs.forEach((l, i) => { if (l.left !== null) t = l.left; if (l.came !== null) { at = i + 1; t = l.came; } });
    if (!last || last.t < t) return { way, at }; const k = way.findIndex((p) => pbKey(p) === pbKey(last.place!)); if (k >= 0) return { way, at: k };
    way.splice(at + 1, 0, last.place!); return { way, at: at + 1 };          // a place on the way that the plan did not name
  }
  private stands(): Map<string, { name: string; list: TrShipment[] }> { const m = new Map<string, { name: string; list: TrShipment[] }>(); for (const s of this.onWay()) { const w = this.seen(s), n = w.way[w.at]!, k = pbKey(n); (m.get(k) ?? m.set(k, { name: n, list: [] }).get(k)!).list.push(s); } return m; }
  private names(): string[] { return this.onWay().flatMap((s) => this.seen(s).way); }
  private mapWhat(): PmShow {
    const at = (n: string): LocPlace | null => this.book.get(n)?.at ?? null, keys = [...this.stands()], paths: { pts: LocPlace[]; gap?: boolean }[] = [], drawn = new Set<string>();
    for (const s of this.onWay()) { const w = this.seen(s); w.way.forEach((b, i) => { const a = i ? at(w.way[i - 1]!) : null, c = at(b), gap = i > w.at, k = `${a}|${c}|${gap}`; if (a && c && !drawn.has(k)) { drawn.add(k); paths.push({ pts: [a, c], ...(gap ? { gap } : {}) }); } }); }
    const ends = new Map(this.names().map((n) => [pbKey(n), n] as const)), all = [...ends].map(([k, name], i) => ({ k, name, i, list: keys.find(([x]) => x === k)?.[1].list ?? [] }));
    return { label: this.t("tcm_title"), act: "of:tc:place", paths, many: (x) => `×${x.length}`, items: all.flatMap((p) => { const q = at(p.name); return q ? [{ id: `p${p.i}`, at: q, text: String(p.list.length), name: `${p.name}: ${this.t("of_page_tc_shipments")} ${p.list.length}`, on: this.spot === p.k }] : []; }) };
  }
  private mapPart(): string {
    if (!this.onWay().length) return ""; const names = this.names(), missing = this.book.missing(names), placed = names.some((n) => this.book.get(n)), here = this.stands().get(this.spot);
    const list = !this.spot || !placed ? "" : `<p aria-live="polite"><strong>${tvEsc(this.names().find((n) => pbKey(n) === this.spot) ?? "")}</strong></p>${here ? `<ul class="rows">${here.list.map((s) => `<li><span><strong>${tvEsc(s.ref)}</strong><br><span class="note">${tvEsc(this.way(s))}</span></span>${this.btn(`open:${s.id}`, "sd_open", "link")}</li>`).join("")}</ul>` : `<p class="note">${tvEsc(this.t("sd_none"))}</p>`}`;
    const put = missing.length ? `<h3>${tvEsc(this.t("tcm_places"))}</h3><p class="note">${tvEsc(this.t("fcm_places_rule"))} ${tvEsc(this.t("tcm_town"))}</p><div class="acl-form">${this.select("tcPn", "pn", "fcm_col_missing", missing.map((n) => [n, n]))}${this.field("tcPp", "pp", "fcm_col_place", "-1.9441, 30.0619")}</div><div class="acl-acts">${this.btn("placed", "acl_save")}</div>` : "";
    return this.section(this.t("tcm_title"), `${placed ? this.map.html() : ""}${list}${put}`, "tcm_rule");
  }
  // ---- the sample --------------------------------------------------------------------------------------------------------------
  private loadSample(): void {
    const t0 = this.now = (tvDay(this.c.today) ?? 0) + 8 * 3600 - this.off(), H = 3600, cur = this.cur(), city = (n: 1 | 2 | 3): string => this.t(n === 1 ? "tc_eg_shop" : n === 2 ? "tc_eg_who" : "tc_eg_place");
    this.people = [...TV_STAFF.map((p) => ({ id: p.id as string, role: p.role as string })), { id: "RoadCo", role: "carrier" }, { id: "SkyCo", role: "carrier" }];
    this.sampleOn = true; this.book = new PlaceBook((n) => this.c.placeOf?.(n) ?? null, mwTown); for (const [n, at] of [[1, [-1_286_400, 36_817_200]], [2, [-91_700, 34_768_000]], [3, [-303_100, 36_080_000]]] as const) this.book.set(city(n), [...at], "grace"); this.L = new LiveTrace(this.people, () => this.now); this.W = this.wide();
    const L = this.L, W = this.W, one = (ref: string, pieces: number, kg: number, from: string, to: string, carrier: string, leave: number, arrive: number, cost = 0): string => L.send({ ref, weights: Array.from({ length: pieces }, () => kg * 1000), by: "grace", legs: [{ mode: "road", carrier, from, to, leave: t0 + leave * H, arrive: t0 + arrive * H, cost, currency: cur }] }).id!;
    W.join("RoadCo", { COLLECTED: "picked_up", "DEPOT IN": "at_hub", "ON VAN": "out_for_delivery" }, "grace"); W.setPage("RoadCo", "https://roadco.example/track/{ref}", "grace"); W.join("SkyCo", { UPLIFTED: "picked_up", LANDED: "at_hub" }, "grace");
    for (let i = 0; i < 5; i++) { const id = one(`CM-09${i + 1}0`, 1, 5, city(1), city(2), "RoadCo", -150 + i * 24, -144 + i * 24 - (i === 2 ? 2 : 0), 1_500); const l = L.get(id)!.legs[0]!; L.leg(id, 0, "left", l.leave, "RoadCo"); L.leg(id, 0, "came", l.leave + 5 * H, "RoadCo"); L.handOver(id, { pieces: [1], from: "sender", to: "receiver", method: "code", proof_ok: true, t: l.leave + 5 * H, by: "grace" }); }
    const a = one("CM-1001", 2, 12, city(1), city(2), "RoadCo", -3, 4), b = one("CM-1010", 1, 4, city(1), city(2), "RoadCo", -30, -26); one("CM-1022", 4, 250, city(1), city(3), this.t("tc_own"), 30, 54);
    L.leg(a, 0, "left", t0 - 3 * H, "RoadCo"); L.leg(b, 0, "left", t0 - 30 * H, "RoadCo");
    const say = (id: string, ref: string, piece: number, word: string, h: number): void => { W.report({ id, carrier: "RoadCo", ref, piece, word, t: t0 - h * H }); };
    say("1", "CM-1001", 1, "COLLECTED", 3); say("2", "CM-1001", 2, "COLLECTED", 3); say("3", "CM-1001", 1, "X-DOCK", 1); say("4", "CM-1010", 1, "COLLECTED", 30);
    L.scan(a, { id: "hub", piece: 1, step: "at_hub", place: this.t("tc_eg_place"), t: t0 - H, by: "grace" });
    for (const h of [5, 8, 26]) W.offerWindow({ from: t0 + h * H, to: t0 + (h + 2) * H, room: 4, by: "grace" });
    W.pick(b, W.windows[0]!.id); W.wrongNumber("CM-1100"); W.look();
    const big = L.shipments.at(-1)!.id; W.ask({ shipment: big, leg: 0, carriers: ["RoadCo", "SkyCo"], until: t0 + 6 * H, by: "grace" }); this.sampleOffers(W.tenders[0]!);
    this.P.loadSample(a, b, big);
    W.share({ what: { from: city(1), to: city(2) }, to: this.t("tc_eg_who"), days: 7, digest: shaHex(sha256(shaUtf8("sample"))), by: "grace" });
  }
  private sampleOffers(x: TwTender): void {
    const l = this.L.get(x.shipment)!.legs[x.leg]!, cur = this.cur(), p = (units: number): number => this.c.minor?.(String(units), cur) ?? units * 100;
    x.carriers.forEach((c, i) => this.W.offer(x.id, { carrier: c, price: p(480 - (i % 2) * 40), currency: cur, arrive: l.leave + (20 + (i % 2) * 10) * 3600 }));
  }

  // ---- actions -----------------------------------------------------------------------------------------------------------------
  private at(day: number | null, hour: string): number { const m = /^(\d{1,2}):(\d\d)$/.exec(hour.trim()); return day === null || !m || Number(m[1]) > 23 || Number(m[2]) > 59 ? NaN : day + Number(m[1]) * 3600 + Number(m[2]) * 60 - this.off(); }
  act(a: string): boolean {
    if (!a.startsWith("of:tc:")) return false;
    const p = a.split(":"), k = p[2] ?? "", v = p[3] ?? "", f = this.f, W = this.W, L = this.L, clear = (...ks: string[]): void => { for (const x of ks) f[x] = ""; };
    this.note = null; if (k !== "share") this.fresh = null;
    if (k === "sample") this.loadSample();
    else if (k === "tick") this.now += Number(v);
    else if (k === "grid") { const n = this.grid().act(p.slice(3).join(":")); if (n > 0) this.note = { ok: true, text: this.t("of_grid_added", { n }) }; }
    else if (k === "place") { const ids = v.split("+"), names = [...new Map(this.names().map((n) => [pbKey(n), n] as const)).keys()], i = Number(ids[0]!.slice(1)); this.map.pressed(ids); this.spot = this.spot === names[i] ? "" : names[i] ?? ""; }
    else if (k === "placed") { const list = this.book.missing(this.names()), n = list.includes(f["pn"] ?? "") ? f["pn"]! : list[0] ?? "", r = this.book.set(n, tmPlace(f["pp"] ?? ""), this.who); this.note = r.ok ? { ok: true, text: this.t("fcm_ok_places", { n: 1 }) } : { ok: false, text: this.t(r.why!) }; if (r.ok) clear("pn", "pp"); }
    else if (k === "saveships") this.saveShipments();
    else if (k === "open") { this.open = v; clear("piece", "place"); }
    else if (k === "close") this.open = "";
    else if (k === "scan") {
      const s = L.get(this.open); if (!s) return true;
      const all = (f["piece"] || "all") === "all", list = all ? s.weights.map((_, i) => i + 1) : [Number(f["piece"])];
      let r: TrRes = { ok: true };
      for (const n of list) if (r.ok) r = L.scan(s.id, { id: `m${this.now}-${s.scans.length}-${n}`, piece: n, step: (f["step"] || SHIPPING.steps[0]) as TrStep, place: (f["place"] ?? "").trim() || null, t: this.now, by: this.who });
      if (this.said(r)) clear("place");
    }
    else if (k === "problem") this.said(L.problem(this.open, (f["prob"] || Object.keys(SHIPPING.exceptions)[0]) as TrProblem, this.who));
    else if (k === "solved") this.said(L.solved(this.open, v, this.who));
    else if (k === "window") { const d = tvDay((f["wd"] ?? "").trim()), from = this.at(d, f["wa"] ?? ""), to = this.at(d, f["wb"] ?? ""); if (this.said(W.offerWindow({ from, to, room: tvInt(f["wr"] ?? ""), by: this.who }))) clear("wa", "wb", "wr"); }
    else if (k === "pick" || k === "missed" || k === "deliver" || k === "unlock") {
      const id = this.pickOne("ws", this.onWay()), off = W.windowsFor(id), s = L.get(id); if (!s) return true;
      if (k === "pick") this.said(W.pick(id, off.some((w) => w.id === f["wp"]) ? f["wp"]! : off[0]?.id ?? ""));
      else if (k === "missed") this.said(W.missed(id, this.who));
      else if (k === "unlock") { if (this.said(W.unlock(id, this.who))) clear("code"); }
      else {
        const left = s.weights.map((_, i) => i + 1).filter((n) => !L.pieces(id)[n - 1]!.delivered), last = s.hands.at(-1)?.to, from = last === "agency" || last === "carrier" || last === "pickup_point" ? last : "rider";
        const r = W.deliver(id, { pieces: left, from, code: f["code"] ?? "", by: this.who });
        if (r.why === "code_wrong") this.note = { ok: false, text: this.t("tc_why_code", { n: r.left ?? 0 }) }; else if (this.said(r, "so_o_delivered")) clear("code");
      }
    }
    else if (k === "look") { const n = W.look().length; this.note = { ok: true, text: n ? this.t("tc_found_n", { n }) : this.t("tc_all_fine") }; }
    else if (k === "settle" || k === "nothing") { const h = W.held[Number(v)]; if (h) this.said(W.settle(h.id, k === "nothing" ? null : (f[`h:${h.id}`] || SHIPPING.steps[0]) as TrStep, this.who)); }
    else if (k === "fix") this.said(W.answerFix(p[4] ?? "", v === "yes", this.who));
    else if (k === "number") { const n = (f["num"] ?? "").trim(), ref = n && W.known(n), s = L.shipments.find((x) => x.ref === ref);
      if (s) this.note = { ok: true, text: `${s.ref}: ${this.stepWord(L.receiverView(s.id)!.step)}` }; else if (n && W.wrongNumber(n)) this.note = { ok: true, text: this.t("tc_found_n", { n: 1 }) }; else this.note = { ok: false, text: this.t("tc_why_unknown") }; }
    else if (k === "join") {
      const name = (f["cn"] ?? "").trim(), words = Object.fromEntries(SHIPPING.steps.map((x) => [(f[`w:${x}`] ?? "").trim(), x]).filter(([w]) => w)) as Record<string, TrStep>;
      if (!name || TV_STAFF.some((s) => s.id === name)) { this.said({ ok: false, why: "words" }); return true; }
      if (!this.people.some((x) => x.id === name)) this.people.push({ id: name, role: "carrier" });
      if (this.said(W.join(name, words, this.who))) clear("cn", ...SHIPPING.steps.map((x) => `w:${x}`));
    }
    else if (k === "page") { const c = W.joined[Number(v)]; if (c && this.said(W.setPage(c.carrier, f["pg"] ?? "", this.who))) clear("pg"); }
    else if (k === "number_of") { if (this.said(W.setNumber(this.open, Number(v), f["no"] ?? "", this.who))) clear("no"); }
    else if (k === "unplug") { const c = W.joined[Number(v)]; if (c) this.said(W.unplug(c.carrier, this.who)); }
    else if (k === "ask") { const free = L.shipments.filter((s) => s.legs[0]!.left === null && s.legs[0]!.leave > this.now), id = this.pickOne("as", free), h = tvInt(f["ah"] ?? ""); if (this.said(W.ask({ shipment: id, leg: 0, carriers: W.joined.filter((c) => !c.stopped).map((c) => c.carrier), until: h >= 1 ? this.now + h * 3600 : NaN, by: this.who })) && this.sampleOn) this.sampleOffers(W.tenders.at(-1)!); }
    else if (k === "book") this.said(W.book(v, p.slice(4).join(":"), this.who), "tc_b_waiting");
    else if (k === "says") { const x = W.tenders.find((y) => y.id === p[4]); if (x?.booked) this.said(W.answered(x.id, x.booked.carrier, v === "yes"), v === "yes" ? "tc_b_yes" : "tc_b_no"); }
    else if (k === "share") {
      const w = f["sw"] || (L.shipments[0] ? `s:${L.shipments[0].id}` : ""), lane = [...new Map(L.shipments.map((s) => [this.way(s), s])).values()][Number(w.slice(2))], b = crypto.getRandomValues(new Uint8Array(24)), code = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
      const r = W.share({ what: w.startsWith("l:") && lane ? { from: lane.legs[0]!.from, to: lane.legs.at(-1)!.to } : { shipment: w.slice(2) }, to: f["st"] ?? "", days: tvInt(f["sd"] ?? ""), digest: shaHex(sha256(shaUtf8(code))), by: this.who });
      if (this.said(r)) { this.fresh = { id: r.id!, code }; clear("st", "sd"); }
    }
    else if (k === "see") this.seenId = this.seenId === v ? "" : v;
    else if (k === "stop") this.said(W.stopShare(v, this.who));
    else if (k === "k") return this.P.act(v, p[4] ?? "", p.slice(5).join(":"));
    else return false;
    return true;
  }
  input(key: string, value: string): boolean {
    if (!key.startsWith("of:tc:")) return false;
    const k = key.slice(6);
    if (k === "who") { this.who = value; this.note = null; return true; }
    if (k.startsWith("grid:")) { this.grid().input(k.slice(5), value); return false; }
    if (k.startsWith("f:")) { this.f[k.slice(2)] = value; return ["f:ws", "f:ks", "f:kp", "f:cs"].includes(k); }
    if (k.startsWith("k:")) return this.P.input(k.slice(2), value);
    return false;
  }
}

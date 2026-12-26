/** LynkTrace's Packing page and its Claims and recalls page (TRACKING UPDATE 72.9), drawn from ts/src/tracecare.ts only. The host is
 *  ts/src/traceview.ts, which gives its own parts (fields, buttons, tables), so both look and answer the same. Words: tc_ in web/office. */
import { SHIPPING } from "./shipping.generated.js";
import type { LiveTrace, TrHolder, TrRes, TrShipment } from "./tracelive.js";
import { LiveTraceCare } from "./tracecare.js";
import type { TkAnswer, TkClaim, TkWhy } from "./tracecare.js";
import { DataGrid } from "./datagrid.js";
import { qrSvg } from "./qr.js";

export interface TpHost {
  t: (k: string, v?: Record<string, string | number>) => string; esc: (s: unknown) => string; f: Record<string, string>; who: () => string; staff: () => [string, string][]; now: () => number; sample: () => boolean;
  field: (id: string, key: string, label: string, eg: string, more?: string) => string; select: (id: string, key: string, label: string, opts: readonly [string, string][]) => string; btn: (act: string, word: string, cls?: string) => string;
  table: (head: string[], rows: string[][], num?: number[]) => string; section: (title: string, body: string, rule?: string) => string; none: () => string; top: (page: string) => string; said: (r: TrRes, word?: string) => boolean;
  money: (n: number, cur: string) => string; minor: (typed: string, cur: string) => number | null; cur: () => string; when: (s: number) => string; day: (typed: string) => number | null; way: (s: TrShipment) => string; pick: (key: string, list: readonly TrShipment[]) => string;
}
export const TRP_WHY: Record<string, string> = { short: "tc_why_short", seal_twice: "tc_why_seal", seal_unread: "tc_why_seal", check_first: "tc_why_seal", second_person: "tc_why_second", paper_missing: "tc_why_paper", held_back: "tc_why_held", items: "tc_why_items", twice: "tc_why_items", tariff: "tc_why_tariff", too_much: "tc_why_much", claimed: "tc_why_claimed", answer_amount: "tc_why_answer", claim_late: "tc_why_late", no_list: "tc_why_list", empty_box: "tc_why_empty", not_ordered: "so_why_line", too_many: "mk_why_more", qty: "so_why_qty", grams: "so_why_qty", reason: "so_why_reason", own: "so_why_own", not_found: "gr_why_missing", file: "fa_why_evidence", paper_name: "fa_why_evidence", not_approved: "ap_why_not_approved" };
const tpInt = (s: string | undefined): number => (/^\d{1,9}$/.test((s ?? "").trim()) ? Number((s ?? "").trim()) : NaN);

export class TracePack {
  readonly K: LiveTraceCare; private g = new DataGrid("tk", [], 0); private bad: (string | null)[] = []; private found: { code: string; lot: string } | null = null;
  constructor(private h: TpHost, private L: LiveTrace) { this.K = new LiveTraceCare(L); }
  private t(k: string, v?: Record<string, string | number>): string { return this.h.t(k, v); }
  private person(id: string): string { return this.h.staff().find(([k]) => k === id)?.[1] ?? id; }
  private ship(): TrShipment | undefined { return this.L.get(this.h.pick("ks", this.L.shipments)); }
  private piece(s: TrShipment): string { return this.h.select("tkP", "kp", "tc_piece", s.weights.map((_, i) => [String(i + 1), this.t("tc_piece_n", { n: i + 1 })])); }
  private pieceNow(s: TrShipment): number { const n = tpInt(this.h.f["kp"]); return s.weights[n - 1] ? n : 1; }
  private second(): string { return this.h.select("tkW", "kw", "ag_need_second", [["", "–"], ...this.h.staff()]); }
  private sealFields(s: TrShipment, pieces: readonly number[]): string { return pieces.slice(0, 20).map((n) => this.h.field(`tkS${n}`, `seal${n}`, "tc_pk_seal", "S-1001", "").replace(this.h.esc(this.t("tc_pk_seal")), this.h.esc(this.t("tc_pk_seal", { n })))).join(""); }
  private seals(s: TrShipment): Record<number, string> { return Object.fromEntries(s.weights.map((_, i) => [i + 1, (this.h.f[`seal${i + 1}`] ?? "").trim()] as const).filter(([, v]) => v)); }
  /** What the delivery page asks for beside the receiver's code when a shipment has seals or needs two people. */
  extra(s: TrShipment): string { const b = this.K.boxes.get(s.id), left = b ? [...b.seals.keys()].filter((p) => this.L.holder(s, p) !== "receiver") : []; return b && (left.length || b.two) ? `<div class="acl-form">${this.sealFields(s, left)}${b.two ? this.second() : ""}</div>` : ""; }
  hand: LiveTrace["handOver"] = (id, x) => { const s = this.L.get(id); return this.K.handOver(id, { ...x, ...(s ? { seals: this.seals(s) } : {}), ...(this.h.f["kw"] ? { witness: this.h.f["kw"] } : {}) }); };

  // ---- packing
  private grid(): DataGrid {
    const g = new DataGrid("tk", [{ key: "code", label: "tx_f_code", kind: "text", example: "MILK-1L" }, { key: "name", label: "so_f_item", kind: "text" }, { key: "qty", label: "of_quantity", kind: "text" }, { key: "each", label: "of_price", kind: "text", rest: true }, { key: "origin", label: "bu_f_country", kind: "text", format: "country", example: "RW", rest: true }, { key: "tariff", label: "tc_pk_tariff", kind: "text", example: "040120", rest: true }], 0);
    g.rows = this.g.rows.length ? this.g.rows : [{ code: "", name: "", qty: "", each: "", origin: "", tariff: "" }, { code: "", name: "", qty: "", each: "", origin: "", tariff: "" }];
    (g as unknown as { pasted: string }).pasted = (this.g as unknown as { pasted: string }).pasted ?? "";
    this.g = g; return g;
  }
  private saveList(s: TrShipment): void {
    const g = this.grid(), rows = g.filled(), cur = this.h.cur();
    const items = rows.map((r) => { const v = (k: string): string => (r[k] ?? "").trim(), each = v("each") ? this.h.minor(v("each"), cur) : 0; return { code: v("code"), name: v("name"), qty: tpInt(v("qty")), each: each ?? -1, origin: v("origin").toUpperCase(), tariff: v("tariff").replace(/[\s.]/g, "") }; });
    // each row is tried on its own, so the reason stands on the row that has it
    this.bad = items.map((i, n) => (items.findIndex((j) => j.code.toUpperCase() === i.code.toUpperCase()) !== n || !i.code || !i.name || !(i.qty > 0) || i.each < 0 ? "tc_why_items" : (i.origin && !/^[A-Z]{2}$/.test(i.origin)) || (i.tariff && !/^\d{6,10}$/.test(i.tariff)) ? "tc_why_tariff" : null));
    const r: TrRes = this.bad.some((b) => b) ? { ok: false, why: "items" } : this.K.expect(s.id, items, cur, this.h.who());
    if (this.h.said(r)) { g.reset(2); this.bad = []; }
  }
  private lines(s: TrShipment): string {
    const p = this.K.packing(s.id), rows = p.lines.map((l) => [`<strong>${this.h.esc(l.name)}</strong><br><span class="note">${this.h.esc(l.code)}</span>`, this.h.esc(`${l.have}/${l.want}`)]);
    const b = this.K.boxes.get(s.id), off = [...new Set((b?.reads ?? []).filter((r) => r.differs).map((r) => r.piece))];
    const flags = [...p.check.map((n) => this.t("tc_pk_check", { n })), ...off.map((n) => this.t("tc_pk_seal_off", { n }))];
    return `${rows.length ? this.h.table(["so_f_item", "tc_pk_have"], rows, [1]) : ""}${flags.length ? `<ul class="rows">${flags.map((x) => `<li><strong>${this.h.esc(x)}</strong></li>`).join("")}</ul>` : ""}${p.short ? `<p class="note">${this.h.esc(p.short)}</p>` : ""}`;
  }
  private papers(s: TrShipment): string {
    const b = this.K.boxes.get(s.id), leg = this.legNow(s), rows = (b?.papers ?? []).map((p, i) => [`<strong>${this.h.esc(p.name)}</strong><br><span class="note">${this.h.esc(p.source)}</span>`, this.h.esc(p.file ?? this.t("fa_res_missing")), p.file ? "" : this.h.btn(`k:paper:${i}`, "acl_save", "link")]);
    const miss = leg === null ? [] : this.K.papersMissing(s.id, leg);
    const add = leg === null || s.legs[leg]!.left !== null ? "" : `<div class="acl-form">${this.h.field("tkPn", "pn", "tc_pk_paper", "CMR")}${this.h.field("tkPs", "ps", "fa_col_source", this.t("sn_hint_carrier"))}</div><div class="acl-acts">${this.h.btn("k:need", "acl_save")}</div>`;
    return this.h.section(this.t("tc_pk_papers"), `${rows.length ? this.h.table(["tc_pk_paper", "of_send_file", "of_col_action"], rows) : ""}${miss.length ? `<div class="acl-form">${this.h.field("tkPf", "pf", "of_send_file", "CMR-118.pdf")}${this.h.field("tkPw", "pw", "of_credit_reason", this.t("cd_hint_reason"))}</div><div class="acl-acts">${this.h.btn("k:without", "tc_pk_without")}</div>` : ""}${add}`, "tc_pk_customs");
  }
  /** The part of the trip that starts or ends next. */
  private legNow(s: TrShipment): number | null { const i = s.legs.findIndex((l) => l.came === null); return i < 0 ? null : i; }
  packing(): string {
    const top = this.h.top("tc_packing"), s = this.ship(); if (!s) return top + this.h.none();
    const p = this.K.packing(s.id), b = this.K.boxes.get(s.id), gone = s.hands.length > 0, done = s.weights.every((_, i) => this.L.holder(s, i + 1) === "receiver"), leg = this.legNow(s);
    const choose = `<div class="acl-form">${this.h.select("tkS", "ks", "tc_shipment", this.L.shipments.map((x) => [x.id, `${x.ref} · ${this.h.way(x)}`]))}</div>`;
    const list = p.lines.length || p.closed || gone ? "" : this.h.section(this.t("tc_pk_list"), `${this.grid().html((k, v) => this.t(k, v), this.h.esc, "of:tc:k:grid", this.bad)}<div class="acl-acts">${this.h.btn("k:list", "acl_save", "primary")}</div>`);
    const pack = p.closed || gone ? "" : `${p.lines.length ? this.h.section(this.t("tc_pk_in"), `<div class="acl-form">${this.piece(s)}${this.h.field("tkC", "kc", "tx_f_code", p.lines[0]!.code)}${this.h.field("tkQ", "kq", "of_quantity", "1", ' inputmode="numeric"')}${this.h.field("tkL", "kl", "wh_f_lot", "118")}</div><div class="acl-acts">${this.h.btn("k:pack", "tc_pk_in", "primary")}</div>`) : ""}
      ${this.h.section(this.t("sn_f_grams"), `<div class="acl-form">${p.lines.length ? "" : this.piece(s)}${this.h.field("tkG", "kg", "sn_f_grams", "12000", ' inputmode="numeric"')}</div><div class="acl-acts">${this.h.btn("k:weigh", "acl_save")}</div>`)}
      ${this.h.section(this.t("tc_pk_close"), `<div class="acl-form">${this.sealFields(s, s.weights.map((_, i) => i + 1))}${this.h.select("tkT", "kt", "tc_pk_two", [["", this.t("acl_no")], ["1", this.t("acl_yes")]])}${p.lines.length && !p.ready ? this.h.field("tkR", "kr", "of_credit_reason", this.t("of_hint_reason")) : ""}</div><div class="acl-acts">${this.h.btn("k:close", "tc_pk_close", "primary")}</div>`)}`;
    const labels = p.closed && !done ? this.h.section(this.t("tc_pk_labels"), `<ul class="rows">${this.K.labels(s.id).slice(0, 20).map((l) => `<li><span class="tk-qr" style="inline-size:96px;block-size:96px;display:inline-block">${qrSvg(l.text, l.text, (x) => this.h.esc(x))}</span><strong data-names="off">${this.h.esc(l.text)}</strong></li>`).join("")}</ul>`) : "";
    const hand = done || (p.lines.length && !p.closed) ? "" : this.h.section(this.t("tc_hand_over"), `${b && (b.seals.size || b.two) ? this.extra(s) : ""}<div class="acl-form">${this.h.select("tkH", "kh", "tc_who", [["rider", this.t("tc_own")], ["carrier", this.t("tc_carrier")], ["pickup_point", this.t("tc_s_at_pickup_point")]])}</div><div class="acl-acts">${this.h.btn("k:hand", "tc_hand_over", "primary")}</div>`);
    const go = leg === null ? "" : `<div class="acl-acts">${this.h.btn(s.legs[leg]!.left === null ? "k:left" : "k:came", s.legs[leg]!.left === null ? "tc_leaves" : "tc_arrived")}</div>`;
    return `${top}${choose}${this.lines(s)}${list}${pack}${labels}${hand}${s.legs.length && !done ? this.papers(s) : ""}${go}`;
  }

  // ---- claims and recalls
  private stateWord(c: TkClaim): string { return c.state === "answered" ? (c.answer!.what === "paid" ? this.t("of_state_paid") : c.answer!.what === "part" ? this.t("of_state_part_paid") : this.t("tc_p_refused")) : c.state === "sent" ? this.t("of_state_issued") : c.state === "approved" ? this.t("so_q_approved") : this.t("acl_pending"); }
  private whyWord(w: TkWhy): string { return this.t(w === "damaged" ? "tc_p_damaged" : w === "lost" ? "wh_r_lost" : w === "late" ? "of_case_late" : "tc_cl_spoiled"); }
  private one(c: TkClaim): string {
    const x = this.K.file(c.id)!, s = this.L.get(c.shipment)!;
    const facts = [...(x.chain_whole && !x.gaps ? [] : [this.t("tc_cl_gap")]), ...x.seals_differ.map((n) => this.t("tc_pk_seal_off", { n })), ...x.weight_check.map((n) => this.t("tc_pk_check", { n })), ...x.problems.map((p) => this.t(`tc_p_${p}`)), ...x.files];
    const act = c.state === "draft" ? this.h.btn(`k:approve:${c.id}`, "of_do_approve", "primary") : c.state === "approved" ? this.h.btn(`k:sent:${c.id}`, "of_state_issued", "primary") : "";
    const ans = c.state === "sent" ? `<div class="acl-form">${this.h.select("tkAw", "aw", "cm_col_answer", [["paid", this.t("of_state_paid")], ["part", this.t("of_state_part_paid")], ["refused", this.t("tc_p_refused")]])}${this.h.field("tkAa", "aa", "acl_f_amount_plain", "120")}${this.h.field("tkAe", "ae", "fa_f_evidence", "letter.pdf")}</div><div class="acl-acts">${this.h.btn(`k:answer:${c.id}`, "acl_save", "primary")}</div>` : "";
    return this.h.section(`${s.ref} · ${this.whyWord(c.why)}`, `<p><strong>${this.h.esc(this.h.money(c.answer?.what === "part" ? c.answer.amount : c.amount, c.currency))}</strong> · ${this.h.esc(c.to)} · ${this.h.esc(this.stateWord(c))}</p><p class="note">${this.h.esc(`${this.t("so_f_promo_to")}: ${this.h.when(c.until).slice(0, 10)} · ${this.person(c.by)}`)}</p>${facts.length ? `<ul class="rows">${facts.map((y) => `<li><span>${this.h.esc(y)}</span></li>`).join("")}</ul>` : ""}${act ? `<div class="acl-acts">${act}</div>` : ""}${ans}`);
  }
  claims(): string {
    const top = this.h.top("tc_claims"), list = this.L.shipments.filter((s) => this.K.boxes.get(s.id)?.packed.length), s = list.find((x) => x.id === this.h.f["cs"]) ?? list[0];
    const b = s && this.K.boxes.get(s.id), one = s && b ? Math.min(this.pieceNow(s), s.weights.length) : 1;
    const add = !s || !b ? "" : this.h.section(this.t("tc_cl_new"), `<div class="acl-form">${this.h.select("tkCs", "cs", "tc_shipment", list.map((x) => [x.id, `${x.ref} · ${this.h.way(x)}`]))}${this.piece(s)}${this.h.select("tkCy", "cy", "of_credit_reason", SHIPPING.care.claims.whys.map((w) => [w, this.whyWord(w)]))}${this.h.field("tkCt", "ct", "tc_cl_to", "RoadCo")}${this.h.field("tkCa", "ca", "acl_f_amount_plain", "120")}${this.h.field("tkCu", "cu", "so_f_promo_to", this.h.when(this.h.now() + 14 * 86_400).slice(0, 10))}${this.h.field("tkCf", "cf", "fa_f_evidence", "photo-1.jpg")}</div><p class="note">${this.h.esc(this.t("tc_cl_worth", { amount: this.h.money(this.K.worth(s.id, [one]), b.currency) }))}</p><div class="acl-acts">${this.h.btn("k:claim", "acl_save", "primary")}</div>`);
    const r = this.found && this.K.reach(this.found.code, this.found.lot), sum = (x: readonly { qty: number }[]): number => x.reduce((n, y) => n + y.qty, 0), names = (x: readonly { shipment: string; piece: number }[]): string => x.map((y) => `${this.L.get(y.shipment)!.ref} ${y.piece}/${this.L.get(y.shipment)!.weights.length}`).join(", ");
    const seen = !r ? "" : !r.qty ? `<p class="note">${this.h.esc(this.t("wh_trace_none"))}</p>` : `<ul class="rows">${([["tc_rc_held", r.held], ["tc_rc_tell", r.tell], ["tc_rc_back", r.back]] as const).map(([k, x]) => `<li><span><strong>${this.h.esc(this.t(k, { n: sum(x) }))}</strong>${x.length ? `<br><span class="note">${this.h.esc(names(x))}</span>` : ""}</span></li>`).join("")}</ul><div class="acl-form">${this.h.field("tkRw", "rw", "of_credit_reason", this.t("sd_hint_cause_note"))}</div><div class="acl-acts">${this.h.btn("k:recall", "tc_rc_hold", "primary")}</div>`;
    const recall = this.h.section(this.t("tc_rc_title"), `<div class="acl-form">${this.h.field("tkRc", "rc", "tx_f_code", "MILK-1L")}${this.h.field("tkRl", "rl", "wh_f_lot", "118")}</div><div class="acl-acts">${this.h.btn("k:reach", "tc_find")}</div>${seen}`);
    const held = this.K.holds.filter((x) => !x.ended), hold = held.length ? this.h.section(this.t("tc_rc_list"), `<ul class="rows">${held.map((x, i) => `<li><span><strong>${this.h.esc(`${this.L.get(x.shipment)!.ref} · ${this.t("tc_piece_n", { n: x.piece })}`)}</strong><br><span class="note">${this.h.esc(`${x.why} · ${this.person(x.by)}`)}</span></span><span class="acl-acts">${this.h.btn(`k:free:${i}`, "acl_release")}</span></li>`).join("")}</ul><div class="acl-form">${this.h.field("tkFw", "fw", "of_credit_reason", this.t("pa_hint_why"))}</div>`) : "";
    return `${top}${this.K.claims.map((c) => this.one(c)).reverse().join("")}${add}${recall}${hold}`;
  }

  // ---- actions
  act(k: string, v: string, rest: string): boolean {
    const f = this.h.f, K = this.K, who = this.h.who(), s = this.ship(), clear = (...ks: string[]): void => { for (const x of ks) f[x] = ""; };
    if (k === "grid") { this.grid().act(`${v}${rest ? `:${rest}` : ""}`); return true; }
    if (k === "claim") {
      const list = this.L.shipments.filter((x) => K.boxes.get(x.id)?.packed.length), c = list.find((x) => x.id === f["cs"]) ?? list[0]; if (!c) return true;
      const cur = K.boxes.get(c.id)!.currency, until = this.h.day((f["cu"] ?? "").trim()), n = this.h.minor(f["ca"] ?? "", cur);
      if (until === null) { this.h.said({ ok: false, why: "times" }); return true; }
      const late = until + 86_399 < this.h.now();
      if (late) { this.h.said({ ok: false, why: "claim_late" }); return true; }
      if (this.h.said(K.claim(c.id, { pieces: [this.pieceNow(c)], why: (f["cy"] || "damaged") as TkWhy, amount: n ?? 0, to: f["ct"] ?? "", until: until + 86_399, files: (f["cf"] ?? "").trim() ? [f["cf"]!.trim()] : [], by: who }))) clear("ct", "ca", "cu", "cf");
      return true;
    }
    if (k === "approve") { this.h.said(K.approve(v, who)); return true; }
    if (k === "sent") { const r = K.sent(v, who); this.h.said(r.why === "too_late" ? { ok: false, why: "claim_late" } : r); return true; }
    if (k === "answer") { const c = K.claims.find((x) => x.id === v), w = (f["aw"] || "paid") as TkAnswer; if (c && this.h.said(K.answer(v, { what: w, amount: w === "refused" ? 0 : w === "paid" && !(f["aa"] ?? "").trim() ? c.amount : this.h.minor(f["aa"] ?? "", c.currency) ?? -1, evidence: f["ae"] ?? "", by: who }))) clear("aa", "ae"); return true; }
    if (k === "reach") { this.found = (f["rc"] ?? "").trim() ? { code: f["rc"]!, lot: f["rl"] ?? "" } : null; if (!this.found) this.h.said({ ok: false, why: "not_found" }); return true; }
    if (k === "recall") { if (this.found && this.h.said(K.recall(this.found.code, this.found.lot, f["rw"] ?? "", who))) clear("rw"); return true; }
    if (k === "free") { const x = K.holds.filter((y) => !y.ended)[Number(v)]; if (x && this.h.said(K.letGo(x.shipment, x.piece, f["fw"] ?? "", who))) clear("fw"); return true; }
    if (!s) return true;
    if (k === "list") this.saveList(s);
    else if (k === "pack") { if (this.h.said(K.pack(s.id, { piece: this.pieceNow(s), code: f["kc"] ?? "", qty: tpInt(f["kq"] || "1"), lot: f["kl"] ?? "", by: who }))) clear("kc", "kq"); }
    else if (k === "weigh") { if (this.h.said(K.weigh(s.id, this.pieceNow(s), tpInt(f["kg"]), who))) clear("kg"); }
    else if (k === "close") { if (this.h.said(K.close(s.id, { seals: this.seals(s), short: f["kr"] ?? "", two: f["kt"] === "1", by: who }))) clear("kr", "kt", ...s.weights.map((_, i) => `seal${i + 1}`)); }
    else if (k === "hand") {
      const left = s.weights.map((_, i) => i + 1).filter((p) => this.L.holder(s, p) !== "receiver"), from = left.length ? this.L.holder(s, left[0]!) : "sender", to = (f["kh"] || "rider") as TrHolder;
      if (this.h.said(this.hand(s.id, { pieces: left, from, to, method: "signature", proof_ok: true, t: this.h.now(), by: who }))) clear("kw", ...s.weights.map((_, i) => `seal${i + 1}`));
    }
    else if (k === "need") { if (this.h.said(K.needPaper(s.id, this.legNow(s) ?? 0, f["pn"] ?? "", f["ps"] ?? "", who))) clear("pn", "ps"); }
    else if (k === "paper") { const p = K.boxes.get(s.id)?.papers[Number(v)]; if (p && this.h.said(K.paper(s.id, p.leg, p.name, f["pf"] ?? "", who))) clear("pf"); }
    else if (k === "without") { if (this.h.said(K.goWithout(s.id, this.legNow(s) ?? 0, f["pw"] ?? "", who))) clear("pw"); }
    else if (k === "left" || k === "came") { const n = this.legNow(s); if (n !== null) this.h.said(this.L.leg(s.id, n, k, this.h.now(), who)); }
    else return false;
    return true;
  }
  input(k: string, v: string): boolean { if (k.startsWith("grid:")) { this.grid().input(k.slice(5), v); return false; } return false; }

  /** The sample: milk on its way, a recalled lot, a claim that waits, and a paper still missing. */
  loadSample(a: string, b: string, big: string): void {
    const K = this.K, L = this.L, cur = this.h.cur(), each = this.h.minor("2", cur) ?? 200, item = (code: string, name: string, qty: number): { code: string; name: string; qty: number; each: number; origin: string; tariff: string } => ({ code, name, qty, each, origin: "", tariff: "" }), name = this.t("so_f_item");
    K.expect(a, [item("MILK-1L", `${name} 1`, 24)], cur, "grace"); K.pack(a, { piece: 1, code: "MILK-1L", qty: 12, lot: "118", by: "grace" }); K.pack(a, { piece: 2, code: "MILK-1L", qty: 12, lot: "119", by: "grace" }); K.weigh(a, 1, 13_400, "grace"); K.close(a, { by: "grace" });
    K.expect(b, [item("MILK-1L", `${name} 1`, 6)], cur, "grace"); K.pack(b, { piece: 1, code: "MILK-1L", qty: 6, lot: "118", by: "grace" }); K.close(b, { by: "grace" });
    K.claim(b, { pieces: [1], why: "late", amount: each * 6, to: "RoadCo", until: this.h.now() + 10 * 86_400, files: ["photo-1.jpg"], by: "eric" });
    K.expect(big, [item("MILK-1L", `${name} 1`, 40), item("CUP-6", `${name} 2`, 8)], cur, "grace"); K.pack(big, { piece: 1, code: "MILK-1L", qty: 10, lot: "119", by: "grace" }); K.needPaper(big, 0, "CMR", L.get(big)!.legs[0]!.carrier, "grace");
    this.h.f["ks"] = big;
  }
}

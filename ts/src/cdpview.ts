/** LynkCRM's and LynkGrow's customer data on screen (enterprise step 11; catalog/customer-data.v1.json; Johnny's CRM-07B): Same person
 *  (likely matches with their evidence, joining and undoing), Data use (purposes, a person's own answers, audiences) and Privacy
 *  requests (requests, legal holds, country rules). Drawn only here from ts/src/cdplive.ts, on LynkCRM's contacts, LynkGrow's audience
 *  and its forms. Words live in web/office (prefix cd_). The host binds data-act (of:cd:...) and data-in (of:cd:...). */
import { LiveCustomerData, cdCrmSource, cdFormSource, cdGrowHandover, cdGrowSource } from "./cdplive.js";
import type { CdAudState, CdAudience, CdChannel, CdEventKind, CdKind, CdPurpose, CdRef, CdReqState, CdRequest, CdRes, CdUse } from "./cdplive.js";
import { CUSTOMER_DATA } from "./customerdata.generated.js";
import type { LiveCRM } from "./crmlive.js";
import type { LiveGrow } from "./growlive.js";
import type { LiveGrowth } from "./growthlive.js";
import { ACC_PEOPLE } from "./accview.js";
import { noticeHtml } from "./errorbox.js";

export interface CdCtx { t: (k: string, v?: Record<string, string | number>) => string; icon: (id: string) => string; today: string; crm: () => LiveCRM; crmSample: () => void; grow: () => LiveGrow; forms: () => LiveGrowth; /** What the law keeps when this customer's person is deleted. */ mustKeep?: (contact: string) => readonly string[] }
export const CD_PAGES = ["crm_same_person", "crm_data_use", "crm_privacy"] as const;
const CDV = CUSTOMER_DATA;
const cdEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const CD_EVENT: Record<CdEventKind, string> = { bought: "gr_ev_purchased", asked_help: "cd_ev_asked_help", page_seen: "cd_ev_page_seen", feature_used: "cd_ev_feature_used", product_seen: "cd_ev_product_seen", basket_left: "cd_ev_basket_left", message_opened: "cd_ev_message_opened" };
const CD_CHANNEL: Record<CdChannel, string> = { email: "gr_ch_email", text: "gr_ch_text", in_app: "gr_ch_in_app" };
const CD_LEFT: Record<string, string> = { held: "ct_hold", country: "cd_l_country", no_permission: "cd_l_no_permission", stopped: "cd_l_stopped", no_consent: "gr_skip_no_consent", no_address: "gr_skip_no_address" };
const CD_RSTATE: Record<CdReqState, string> = { open: "sd_state_open", recognised: "cd_rs_recognised", waiting_second: "acl_pending", done: "of_done", refused: "pa_refused" };
const CD_ASTATE: Record<CdAudState, string> = { draft: "of_state_draft", in_review: "acl_pending", approved: "of_state_approved", ended: "iv_sub_ended" };
const CD_FIELD: Record<string, string> = { name: "crl_f_name", email: "crl_f_email", phone: "crl_f_phone", title: "crl_f_title", country: "gl_f_jurisdiction", language: "crl_f_lang", organisations: "crl_f_account", company: "crl_f_account", job_title: "crl_f_title" };
const CD_LISTED = 20;

export class CdView {
  note: { ok: boolean; text: string } | null = null; jump: string | null = null; sampleOn = false; who = "u-owner"; copy = "";
  private f: Record<string, string> = {}; private off = new Set<string>(); private E: LiveCustomerData | null = null; private tickN = 0;
  constructor(private c: CdCtx) {}
  takeJump(): string | null { const j = this.jump; this.jump = null; return j; }
  private get base(): number { return Math.round(Date.parse(`${this.c.today}T08:00:00Z`) / 60000); }
  get X(): LiveCustomerData {
    if (!this.E) {
      const grow = this.c.grow(), seat = (who: string): string => grow.people.find((p) => p.role === ACC_PEOPLE.find((x) => x.id === who)?.role)?.id ?? "";
      this.E = new LiveCustomerData(ACC_PEOPLE, [cdCrmSource(this.c.crm(), (k) => this.c.mustKeep?.(k) ?? []), cdGrowSource(grow, this.base - 1440), cdFormSource(this.c.forms(), this.base - 1440)], () => this.base + this.tickN, cdGrowHandover(grow, seat));
    }
    return this.E;
  }
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  private btn(act: string, word: string, cls = "secondary"): string { return `<button class="${cls}" data-act="of:cd:${cdEsc(act)}">${cdEsc(this.t(word))}</button>`; }
  private acts(list: string[]): string { return list.length ? `<div class="acl-acts">${list.join("")}</div>` : ""; }
  private field(id: string, key: string, label: string, hint: string, mode = "text"): string {
    return `<label class="of-field" for="${id}"><span>${cdEsc(this.t(label))}</span><input id="${id}" data-in="of:cd:f:${key}" inputmode="${mode}" autocomplete="off" value="${cdEsc(this.f[key] ?? "")}" placeholder="${cdEsc(this.t("of_grid_eg", { x: /^[a-z]+_/.test(hint) ? this.t(hint) : hint }))}"></label>`;
  }
  private select(id: string, key: string, label: string, opts: readonly [string, string][]): string {
    const v = opts.some(([a]) => a === this.f[key]) ? this.f[key]! : opts[0]?.[0] ?? ""; this.f[key] = v;
    return `<label class="of-field" for="${id}"><span>${cdEsc(this.t(label))}</span><select id="${id}" data-in="of:cd:f:${key}">${opts.map(([a, b]) => `<option value="${cdEsc(a)}"${a === v ? " selected" : ""}>${cdEsc(b)}</option>`).join("")}</select></label>`;
  }
  private table(head: string[], rows: string[][]): string {
    return `<div class="dg-wrap${head.length > 3 ? " acl-wide" : ""}"><table class="of-table of-stack"><thead><tr>${head.map((h) => `<th>${cdEsc(this.t(h))}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((x, i) => `<td data-label="${cdEsc(this.t(head[i] ?? ""))}">${x}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }
  private none = (): string => `<p class="note">${cdEsc(this.t("so_none"))}</p>`;
  private purposes(asked = false): [string, string][] { return (Object.keys(CDV.purposes) as CdPurpose[]).filter((p) => !asked || CDV.purposes[p].basis === "asked").map((p) => [p, this.t(`cd_p_${p}`)] as [string, string]); }
  private channels(): [string, string][] { return (Object.keys(CDV.channels) as CdChannel[]).map((c) => [c, this.t(CD_CHANNEL[c])] as [string, string]); }
  /** The service a record is kept in, by its name (names are never translated). */
  private service(id: string): string { return id === "crm" ? "LynkCRM" : id === "grow" ? "LynkGrow" : this.t("gw_forms"); }
  private who1(ref: CdRef): string {
    const r = this.X.record(ref); if (!r) return `<span class="note">${cdEsc(this.t("crl_ev_erased"))}</span>`;
    return `<strong>${cdEsc(r.name || r.email || r.phone)}</strong><br><span class="note">${cdEsc(this.service(ref.source))}${[r.email, r.phone, r.org, r.country].filter(Boolean).map((x) => `<br><bdi>${cdEsc(x)}</bdi>`).join("")}</span>`;
  }
  private name(ref: CdRef): string { for (const x of [ref, ...this.X.group(ref)]) { const n = this.X.record(x)?.name; if (n) return n; } return this.X.record(ref)?.email || this.t("crl_ev_erased"); }
  private day(min: number): string { return `<bdi class="of-nowrap">${cdEsc(new Date(min * 60000).toISOString().slice(0, 10))}</bdi>`; }
  private top(page: string, rule: string): string {
    return `<h1>${cdEsc(this.t(`of_page_${page}`))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${cdEsc(this.t("cd_sample_on"))}</span></p>` : ""}
      <label class="of-field acl-who" for="cdWho"><span>${cdEsc(this.t("acl_working_as"))}</span><select id="cdWho" data-in="of:cd:who">${ACC_PEOPLE.map((p) => `<option value="${p.id}"${p.id === this.who ? " selected" : ""}>${cdEsc(p.role === "owner" ? this.t(p.name) : `${this.t(p.name)} · ${this.t(`of_role_${p.role}`)}`)}</option>`).join("")}</select></label>
      <p class="note">${cdEsc(rule)}</p>${this.note ? noticeHtml(this.t, this.note.ok ? { level: "success", text: this.note.text } : { level: "error", text: this.note.text, how: this.t("acl_fix_and_save") }) : ""}`;
  }
  private foot(page: string): string { return this.acts([...CD_PAGES.filter((p) => p !== page).map((p) => this.btn(`go:${p}`, `of_page_${p}`)), ...(this.sampleOn ? [] : [this.btn("sample", "bu_load_sample")])]); }

  draw(page: string): string {
    const X = this.X;
    if (!X.sources.some((s) => s.records().length)) return `${this.top(page, this.t(page === "crm_same_person" ? "cd_rule_match" : page === "crm_data_use" ? "cd_rule_use" : "cd_rule_privacy", { n: CDV.undo_days }))}<div class="of-empty"><p>${cdEsc(this.t("fa_first"))}</p>${this.acts([this.btn("sample", "bu_load_sample", "primary"), this.btn("go:crm_contacts", "of_page_crm_contacts")])}</div>`;
    return page === "crm_same_person" ? this.people() : page === "crm_data_use" ? this.use() : this.privacy();
  }

  // ---- Same person ------------------------------------------------------------------------------------------------------------------
  private people(): string {
    const X = this.X, all = X.matches(), may = X.decides(this.who);
    const cards = all.slice(0, CD_LISTED).map((m, i) => { const stop = may ? X.joinProblem(m.a, m.b, "-", this.who) : null; return `<section class="of-form"><h3>${cdEsc(this.t(`cd_lv_${m.level}`))} · ${cdEsc(this.t("cd_score", { n: m.score }))}</h3>
      <div class="cd-pair"><div>${this.who1(m.a)}</div><div>${this.who1(m.b)}</div></div><p>${cdEsc(m.evidence.map((e) => this.t(`cd_e_${e}`)).join(" · "))}</p>
      ${stop ? `<p class="note">${cdEsc(this.t(stop))}</p>` : may ? `${m.level === "sure" ? "" : this.field(`cdR${i}`, `why${i}`, "so_f_reason", "cd_hint_reason")}${this.acts([this.btn(`join:${i}`, "cd_join", "primary"), this.btn(`not:${i}`, "crl_not_same")])}` : ""}</section>`; }).join("");
    const joined = [...X.joins].reverse().map((j) => [cdEsc(this.name(j.a)), cdEsc([...new Set([j.a, j.b].map((r) => this.service(r.source)))].join(", ")), `${this.day(j.at)}${j.reason ? `<br><span class="note">${cdEsc(j.reason)}</span>` : ""}`, j.undone ? cdEsc(this.t("gl_undone")) : may && X.undoOpen(j) ? this.btn(`undo:${j.n}`, "of_undo") : ""]);
    return `${this.top("crm_same_person", this.t("cd_rule_match", { n: CDV.undo_days }))}<h2>${cdEsc(this.t("bi_st_to_check"))} (${all.length})</h2>${cards || this.none()}
      <h2>${cdEsc(this.t("fc_col_joined"))}</h2>${joined.length ? this.table(["pl_f_person", "fa_mk_service", "gl_col_when", "of_col_action"], joined) : this.none()}${this.foot("crm_same_person")}`;
  }

  // ---- Data use ---------------------------------------------------------------------------------------------------------------------
  private use(): string {
    const X = this.X, no = Object.values(X.refused).reduce((a, b) => a + (b ?? 0), 0), kept = (p: string): number => X.events.filter((e) => e.purpose === p).length;
    const table = this.table(["cd_col_purpose", "cd_col_keep", "cd_col_kept"], (Object.keys(CDV.purposes) as CdPurpose[]).map((p) => [`${cdEsc(this.t(`cd_p_${p}`))}<br><span class="note">${cdEsc(this.t(`cd_b_${CDV.purposes[p].basis}`))}</span>`, cdEsc(this.t("so_days", { n: CDV.purposes[p].keep_days })), String(kept(p))]));
    const purpose = ((this.f["apurpose"] ?? "") in CDV.purposes ? this.f["apurpose"] : "offers") as CdPurpose; this.f["apurpose"] = purpose;
    const kinds = (Object.keys(CDV.events) as CdEventKind[]).filter((k) => CDV.events[k] === purpose).map((k) => [k, this.t(CD_EVENT[k])] as [string, string]);
    return `${this.top("crm_data_use", this.t("cd_rule_use"))}${table}${no ? `<p class="note">${cdEsc(this.t("cd_not_kept", { n: no }))}</p>` : ""}
      <h2>${cdEsc(this.t("cd_audiences"))}</h2>${X.audiences.map((a) => this.audience(a)).join("") || this.none()}
      <section class="of-form"><h3>${cdEsc(this.t("cd_new_audience"))}</h3><div class="acl-form">${this.field("cdAN", "aname", "crl_f_name", "cd_hint_audience")}${this.select("cdAP", "apurpose", "cd_col_purpose", this.purposes())}${this.select("cdAK", "akind", "cd_f_did", kinds)}${this.field("cdAM", "amin", "cd_f_least", "2", "numeric")}${this.field("cdAD", "adays", "cd_f_days", "30", "numeric")}</div>${this.acts([this.btn("audience", "acl_save", "primary")])}</section>
      <section class="of-form"><h3>${cdEsc(this.t("cd_answer_title"))}</h3><p class="note">${cdEsc(this.t("cd_answer_rule"))}</p><div class="acl-form">${this.field("cdPF", "pfind", "cd_f_find", "maya@halden.example", "email")}${this.select("cdPP", "ppurpose", "cd_col_purpose", this.purposes(true))}${this.select("cdPA", "pans", "cm_col_answer", [["yes", this.t("acl_yes")], ["no", this.t("acl_no")]])}${this.field("cdPH", "phow", "cd_f_how", "ld_src_form")}</div>${this.acts([this.btn("permit", "acl_save", "primary")])}</section>${this.foot("crm_data_use")}`;
  }
  private audience(a: CdAudience): string {
    const X = this.X, may = X.decides(this.who), key = `ch${a.id}`, ch = ((this.f[key] ?? "") in CDV.channels ? this.f[key] : "email") as CdChannel, p = X.preview(a.id, ch), left = Object.entries(p.left), act: string[] = [];
    if (a.state === "draft") act.push(this.btn(`amove:${a.id}:in_review`, "of_send_for_approval", "primary"));
    if (a.state === "in_review" && may) act.push(this.btn(`amove:${a.id}:approved`, "of_do_approve", "primary"));
    if (a.state === "approved" && may) act.push(this.btn(`use:${a.id}`, "cd_use_it", "primary"));
    if (a.state !== "ended" && (may || a.maker === this.who)) act.push(this.btn(`amove:${a.id}:ended`, "so_promo_end"));
    const uses = (Object.keys(CDV.audience.uses) as CdUse[]).map((u) => [u, this.t(u === "campaign" ? "gr_col_campaign" : `cd_u_${u}`)] as [string, string]);
    return `<section class="of-form"><h3>${cdEsc(a.name)}</h3><p class="note">${cdEsc(this.t(`cd_p_${a.purpose}`))} · ${cdEsc(this.t(CD_ASTATE[a.state]))}<br>${a.conditions.map((c) => cdEsc(`${this.t(CD_EVENT[c.kind])}: ${c.min}+ · ${this.t("so_days", { n: c.days })}`)).join("<br>")}</p>
      ${a.state === "ended" ? "" : `<div class="acl-form">${this.select(`cdC${a.id}`, key, "gr_col_channel", this.channels())}${a.state === "approved" ? this.select(`cdU${a.id}`, `use${a.id}`, "cd_f_use", uses) : ""}</div>
      ${this.table(["cd_in_it", "cd_can_reach", "gp_left"], [[String(p.matched), String(p.ready.length), left.length ? left.map(([k, n]) => `${cdEsc(this.t(CD_LEFT[k]!))}: ${n}`).join("<br>") : "0"]])}`}${this.acts(act)}</section>`;
  }

  // ---- Privacy requests ---------------------------------------------------------------------------------------------------------------
  private privacy(): string {
    const X = this.X, may = X.decides(this.who), holds = X.holds.filter((h) => !h.lifted), kinds = CDV.requests.kinds.map((k) => [k, this.t(`cd_k_${k}`)] as [string, string]);
    const requests = [...X.requests].reverse().map((r) => [`<strong>${cdEsc(this.t(`cd_k_${r.kind}`))}</strong><br><span class="note">${cdEsc(this.name(r.ref))}</span>`, `${this.day(r.due)}${X.late(r) ? `<br><strong>${cdEsc(this.t("dl_overdue"))}</strong>` : ""}`, `${cdEsc(this.t(CD_RSTATE[r.state]))}${r.kept.length ? `<br><span class="note">${cdEsc(this.t("cd_kept", { list: r.kept.map((k) => (k === "invoices" ? this.t("of_page_inv_list") : k)).join(", ") }))}</span>` : ""}${r.why ? `<br><span class="note">${cdEsc(r.why)}</span>` : ""}`, this.requestActs(r, may)]);
    const countries = [...X.countries].filter((c) => c.state !== "ended").map((c) => [`<strong>${cdEsc(c.country)}</strong><br><span class="note">${cdEsc(c.source)}</span>`, `${cdEsc(`${this.t("cd_f_request_days")}: ${c.request_days}`)}${c.keep_days ? `<br>${cdEsc(`${this.t("cd_f_keep_days")}: ${c.keep_days}`)}` : ""}${c.channels_off.length ? `<br>${cdEsc(this.t("cd_c_off"))}: ${cdEsc(c.channels_off.map((x) => this.t(CD_CHANNEL[x as CdChannel])).join(", "))}` : ""}`,
      c.state === "reviewed" ? `${cdEsc(c.reviewer)}<br><span class="note">${cdEsc(c.review)} · ${this.day(c.until)}</span>` : cdEsc(this.t("cd_c_proposed"))]);
    const waiting = X.countries.filter((c) => c.state === "proposed");
    return `${this.top("crm_privacy", this.t("cd_rule_privacy"))}<h2>${cdEsc(this.t("cd_requests"))}</h2>${requests.length ? this.table(["of_col_what", "iv_col_due", "of_col_state", "of_col_action"], requests) : this.none()}${this.theirCopy()}
      <section class="of-form"><h3>${cdEsc(this.t("cd_new_request"))}</h3><div class="acl-form">${this.field("cdQF", "qfind", "cd_f_find", "maya@halden.example", "email")}${this.select("cdQK", "qkind", "cd_f_asks", kinds)}${this.f["qkind"] === "correct" ? `${this.field("cdQN", "qname", "crl_f_name", "Maya Lindqvist-Berg")}${this.field("cdQE", "qemail", "crl_f_email", "maya.berg@halden.example", "email")}${this.field("cdQP", "qphone", "crl_f_phone", "+1 425 555 0100", "tel")}` : ""}</div>${this.acts([this.btn("ask", "acl_save", "primary")])}</section>
      <h2>${cdEsc(this.t("ct_hold"))}</h2><p class="note">${cdEsc(this.t("cd_hold_rule"))}</p>${holds.length ? this.table(["pl_f_person", "so_f_reason", "of_col_action"], holds.map((h) => [cdEsc(this.name(h.ref)), cdEsc(h.reason), may ? `<div class="cd-cell">${this.field(`cdF${h.id}`, `lift${h.id}`, "so_f_reason", "cd_hint_reason")}${this.acts([this.btn(`lift:${h.id}`, "ct_lift_hold")])}</div>` : ""])) : this.none()}
      ${may ? `<section class="of-form"><div class="acl-form">${this.field("cdHF", "hfind", "cd_f_find", "maya@halden.example", "email")}${this.field("cdHR", "hwhy", "so_f_reason", "ct_hint_hold")}</div>${this.acts([this.btn("hold", "ct_set_hold", "primary")])}</section>` : ""}
      <h2>${cdEsc(this.t("cd_countries"))}</h2><p class="note">${cdEsc(this.t("cd_country_rule"))}</p>${countries.length ? this.table(["gl_f_jurisdiction", "cpq_f_rule", "dl_sl_legal_review"], countries) : this.none()}
      ${waiting.length && may ? `<section class="of-form"><h3>${cdEsc(this.t("cd_record_review"))}</h3><div class="acl-form">${this.select("cdVC", "vcountry", "gl_f_jurisdiction", waiting.map((c) => [c.country, c.country] as [string, string]))}${this.field("cdVL", "vlawyer", "cd_f_lawyer", "K. Weber")}${this.field("cdVR", "vref", "acl_f_ref", "14/2027")}</div>${this.acts([this.btn("review", "acl_save", "primary")])}</section>` : ""}
      <section class="of-form"><h3>${cdEsc(this.t("cd_new_rule"))}</h3><div class="acl-form">${this.field("cdLC", "lcountry", "crl_f_country", "DE")}${this.field("cdLS", "lsource", "cd_f_source", "cd_hint_source")}${this.field("cdLQ", "lreq", "cd_f_request_days", "30", "numeric")}${this.field("cdLK", "lkeep", "cd_f_keep_days", "365", "numeric")}</div>
        <p class="note">${cdEsc(this.t("cd_c_off"))}</p>${this.channels().map(([c, w], i) => `<label class="gw-tick" for="cdOff${i}"><input type="checkbox" id="cdOff${i}" data-act="of:cd:off:${c}"${this.off.has(c) ? " checked" : ""}><span>${cdEsc(w)}</span></label>`).join("")}${this.acts([this.btn("rule", "acl_save", "primary")])}</section>${this.foot("crm_privacy")}`;
  }
  private requestActs(r: CdRequest, may: boolean): string {
    const a: string[] = []; let box = "";
    if (r.state === "open") { box = this.field(`cdW${r.id}`, `how${r.id}`, "cd_f_recognised", "cd_hint_recognised"); a.push(this.btn(`know:${r.id}`, "acl_save", "primary")); }
    if (r.state === "recognised") a.push(this.btn(`do:${r.id}`, r.kind === "delete" ? "of_ask_second_person" : "cd_answer_it", "primary"));
    if (r.state === "waiting_second" && may) a.push(this.btn(`do:${r.id}`, "gl_delete_record", "primary"));
    if (r.answer) a.push(this.btn(`copy:${r.id}`, "cd_their_copy"));
    return box ? `<div class="cd-cell">${box}${this.acts(a)}</div>` : this.acts(a);
  }
  /** The person's own copy, laid out in words, so the page's print, Word, Excel and CSV buttons give it to them. */
  private theirCopy(): string {
    const r = this.copy ? this.X.request(this.copy) : undefined; if (!r?.answer) return "";
    const a = r.answer as { records: Record<string, unknown>[]; events: { kind: CdEventKind; purpose: CdPurpose; about: string; at: number }[]; permissions: { purpose: CdPurpose; given: boolean; at: number; how: string }[] }, rows: string[][] = [];
    for (const rec of a.records) for (const part of (rec["answers"] as Record<string, unknown>[] | undefined) ?? [rec]) for (const [k, v] of Object.entries(part)) if (CD_FIELD[k] && v && String(v)) rows.push([cdEsc(this.service(String(rec["service"]))), cdEsc(this.t(CD_FIELD[k]!)), `<bdi>${cdEsc(Array.isArray(v) ? v.join(", ") : v)}</bdi>`]);
    for (const e of a.events) rows.push([cdEsc(this.t(`cd_p_${e.purpose}`)), cdEsc(this.t(CD_EVENT[e.kind])), `${cdEsc(e.about)} ${this.day(e.at)}`]);
    for (const p of a.permissions) rows.push([cdEsc(this.t("cd_answer_title")), cdEsc(this.t(`cd_p_${p.purpose}`)), `${cdEsc(this.t(p.given ? "acl_yes" : "acl_no"))}, ${cdEsc(p.how)} ${this.day(p.at)}`]);
    return `<h3>${cdEsc(this.t("cd_their_copy"))}: ${cdEsc(this.name(r.ref))}</h3>${this.table(["fa_col_source", "of_col_what", "of_col_value"], rows)}`;
  }

  // ---- the sample: entered through the same actions --------------------------------------------------------------------------------------
  private loadSample(): void {
    if (this.sampleOn) return; this.sampleOn = true;
    const crm = this.c.crm(), grow = this.c.grow(); if (!crm.liveContacts().length) this.c.crmSample();
    const X = this.X, maker = grow.people.find((p) => p.role === "manager")!.id, all = { email: "asked", push: "asked" };
    grow.addContacts([{ key: "cd1", name: "Maya Lindqvist", email: "maya.lindqvist@halden.example", country: "US", app: true, consent: all }, { key: "cd2", name: "Arjun Mehta", email: "arjun@home.example", phone: "+91 80 5550 2020", country: "IN", app: true, consent: all },
      { key: "cd3", name: "Sophie Laurent", email: "sophie.laurent@halden.example", country: "FR", consent: all }, { key: "cd4", name: "Lena Fox", email: "lena@fox.example", country: "DE", app: true, consent: all }], maker);
    const g = (key: string): CdRef => ({ source: "grow", key }), how = this.t("ld_src_form");
    X.collect(g("cd3"), "product_seen", "Surface"); for (const k of ["cd1", "cd2", "cd4"]) X.permit(g(k), "offers", true, how); X.permit(g("cd4"), "improve", true, how);
    for (const k of ["cd1", "cd2", "cd4"]) for (let i = 0; i < 2; i++) X.collect(g(k), "product_seen", "Surface"); X.collect(g("cd1"), "bought", "Surface"); X.collect(g("cd4"), "page_seen", "Surface");
    grow.suppress("cd2", "unsubscribed", "email", maker);
    const maya = crm.contactFor("maya.lindqvist@halden.example", ""); if (maya) X.join({ source: "crm", key: maya.id }, g("cd1"), "u-jean");
    const a = X.addAudience({ name: this.t("cd_hint_audience"), purpose: "offers", conditions: [{ kind: "product_seen", min: 2, days: 30 }] }, "u-amina").id!; X.move(a, "in_review", "u-amina"); X.move(a, "approved", "u-jean");
    const r = X.ask(g("cd1"), "see", "u-amina").id!; X.recognise(r, this.t("cd_hint_recognised"), "u-amina"); X.fulfil(r, "u-amina"); X.ask(g("cd4"), "delete", "u-amina"); X.hold(g("cd3"), this.t("ct_hint_hold"), "u-jean");
    X.propose({ country: "DE", channels_off: ["email"], keep_days: 180, request_days: 30, source: this.t("cd_hint_source") }, "u-amina"); this.tickN++;
  }

  // ---- presses and typing ------------------------------------------------------------------------------------------------------------------
  private said(r: CdRes, ok = "fw_ok_saved", v?: Record<string, string | number>): boolean { this.note = r.ok ? { ok: true, text: this.t(ok, v) } : { ok: false, text: this.t(r.why ?? "fa_why_state") }; return r.ok; }
  private int(key: string): number { const s = (this.f[key] ?? "").trim(); return /^\d{1,5}$/.test(s) ? Number(s) : NaN; }
  private clear(...keys: string[]): void { for (const k of keys) delete this.f[k]; }
  private person(key: string): CdRef | null { const r = this.X.find(this.f[key] ?? ""); if (!r) this.note = { ok: false, text: this.t("cd_why_find") }; return r; }
  act(a: string): boolean {
    if (!a.startsWith("of:cd:")) return false;
    const [, , k = "", v = "", w = ""] = a.split(":"), X = this.X, who = this.who, f = this.f; if (k !== "off") { this.note = null; this.tickN++; }
    if (k === "sample") this.loadSample();
    else if (k === "go") this.jump = v;
    else if (k === "join" || k === "not") { const m = X.matches()[Number(v)]; if (m && this.said(k === "join" ? X.join(m.a, m.b, who, f[`why${v}`] ?? "") : X.notTheSame(m.a, m.b, who))) for (let i = 0; i < CD_LISTED; i++) delete f[`why${i}`]; }
    else if (k === "undo") this.said(X.undo(Number(v), who), "gl_ok_undone");
    else if (k === "audience") { if (this.said(X.addAudience({ name: f["aname"] ?? "", purpose: f["apurpose"] as CdPurpose, conditions: [{ kind: f["akind"] as CdEventKind, min: this.int("amin"), days: this.int("adays") }] }, who))) this.clear("aname", "amin", "adays"); }
    else if (k === "amove") this.said(X.move(v, w as CdAudState, who));
    else if (k === "use") { const r = X.activate(v, (f[`use${v}`] || "campaign") as CdUse, (f[`ch${v}`] || "email") as CdChannel, who); this.said(r, "cd_ok_used", { n: r.value ?? 0 }); }
    else if (k === "permit") { const p = this.person("pfind"); if (p && this.said(X.permit(p, f["ppurpose"] as CdPurpose, f["pans"] !== "no", f["phow"] ?? ""))) this.clear("pfind", "phow"); }
    else if (k === "ask") { const p = this.person("qfind"); if (p && this.said(X.ask(p, f["qkind"] as CdKind, who, { name: f["qname"] ?? "", email: f["qemail"] ?? "", phone: f["qphone"] ?? "" }))) this.clear("qfind", "qname", "qemail", "qphone"); }
    else if (k === "know") { if (this.said(X.recognise(v, f[`how${v}`] ?? "", who))) this.clear(`how${v}`); }
    else if (k === "do") { if (this.said(X.fulfil(v, who)) && X.request(v)?.answer) this.copy = v; if (X.request(this.copy)?.answer === null) this.copy = ""; }
    else if (k === "copy") this.copy = this.copy === v ? "" : v;
    else if (k === "hold") { const p = this.person("hfind"); if (p && this.said(X.hold(p, f["hwhy"] ?? "", who))) this.clear("hfind", "hwhy"); }
    else if (k === "lift") { if (this.said(X.lift(v, f[`lift${v}`] ?? "", who))) this.clear(`lift${v}`); }
    else if (k === "off") { if (!this.off.delete(v)) this.off.add(v); }
    else if (k === "rule") { const keep = (f["lkeep"] ?? "").trim(); if (this.said(X.propose({ country: (f["lcountry"] ?? "").trim().toUpperCase(), channels_off: [...this.off], keep_days: keep ? this.int("lkeep") : null, request_days: this.int("lreq"), source: f["lsource"] ?? "" }, who))) { this.clear("lcountry", "lsource", "lreq", "lkeep"); this.off.clear(); } }
    else if (k === "review") { if (this.said(X.review(f["vcountry"] ?? "", f["vlawyer"] ?? "", f["vref"] ?? "", who))) this.clear("vlawyer", "vref"); }
    return true;
  }
  /** Typing keeps its value; the choosers that change what the page shows ask for a redraw. */
  input(key: string, value: string): boolean {
    if (!key.startsWith("of:cd:")) return false;
    if (key === "of:cd:who") { this.who = value; this.note = null; } else if (key.startsWith("of:cd:f:")) this.f[key.slice(8)] = value;
    return true;
  }
}

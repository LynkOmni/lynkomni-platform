/** Ask a professional on screen (CONNECT UPDATE 71.9; catalog/professionals.v1.json): find one and send a question with chosen parts
 *  (ag_pro), and the page a business shows when it is a professional itself, with the questions it received (ag_mypage). Rules only in
 *  ts/src/proslive.ts. Words: web/office (prefix px_); acts and inputs: of:px:… */
import { LiveProfessionals, pflLicensed } from "./proslive.js";
import type { PflCase, PflForPro, PflKind, PflPart, PflProfession, PflRes, PflState } from "./proslive.js";
import { PROS } from "./pros.generated.js";
import { noticeHtml } from "./errorbox.js";
import { parseAmount } from "./enterprise.js";
import { glDecimals } from "./glcore.js";
import { dayNumber, fromDayNumber } from "./books.js";

type PxT = (k: string, v?: Record<string, string | number>) => string;
export interface PxCtx { t: PxT; icon: (id: string) => string; today: string; lang: () => string; money: (minor: number, currency: string) => string; country: () => string; currency: () => string; business?: () => string; /** each part as it stands now, or no lines when the business has none */ part: (kind: PflKind) => PflPart; codeWords: () => readonly string[] }
export const PX_PAGES = ["ag_pro", "ag_mypage"] as const;
const PX_STAFF = [["olga", "Olga", "owner"], ["paul", "Paul", "manager"], ["amina", "Amina", "accountant"]] as const, PX_ME = "me", PX_ADATUM = "adatum";
const PX_WORD: Record<PflProfession, string> = { accountant: "of_role_accountant", bookkeeper: "px_p_bookkeeper", tax_adviser: "px_p_tax_adviser", lawyer: "cd_f_lawyer", notary: "px_p_notary", financial_adviser: "px_p_financial_adviser", hr_adviser: "px_p_hr_adviser" };
const PX_STATE: Record<PflState, string> = { waiting: "pt_ls_offered", priced: "px_s_priced", open: "px_s_open", answered: "sc_col_response", declined: "wf_lv_declined", expired: "so_q_expired", closed: "bu_o_closed" };
const PX_KIND: Record<PflKind, string> = { answer: "px_k_answer", trial_balance: "acl_tb", unpaid: "px_k_unpaid", contracts: "of_page_fl_contracts" };
const PX_WHY: Record<string, string> = { role: "fa_why_role", form: "px_n_form", private: "cu_why_private", hidden: "acl_why_state", licence: "px_n_licence", many: "px_n_many", state: "acl_why_state", own: "acl_why_state", parts: "acl_why_state" };
const pxEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const pxList = (s: string): string[] => s.split(/[,،、，;\n]+/).map((x) => x.trim()).filter(Boolean);

export class ProsView {
  sampleOn = false; private who = "olga"; private note: { ok: boolean; text: string } | null = null; private f: Record<string, string> = {}; private at = ""; private drawn = ""; private shown: { id: string; parts: readonly PflPart[] } | null = null; private said: string[] = [];
  private E = this.fresh();
  constructor(private readonly c: PxCtx) {}
  get live(): LiveProfessionals { return this.E; }
  /** In the sample the register's answers are invented and labelled; otherwise only the cloud brings them. */
  private fresh(): LiveProfessionals { return new LiveProfessionals(() => this.c.today, (pro, _p, country) => (this.sampleOn && pro === PX_ADATUM && country === this.land ? { checked: this.back(9), until: this.back(-200) } : null), () => this.c.codeWords()); }
  private back(n: number): string { return fromDayNumber(dayNumber(this.c.today) - n); }
  private get land(): string { return this.c.country() || "GB"; }
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  private get role(): string { return PX_STAFF.find(([id]) => id === this.who)![2]; }
  private get by(): string { return PX_STAFF.find(([id]) => id === this.who)![1]; }
  private get us(): string { return this.c.business?.() || this.t("of_sample_business"); }
  /** Whose page ag_mypage is: the business's own, or in the sample a professional's, so both sides can be tried. */
  private get pro(): string { return this.sampleOn ? PX_ADATUM : PX_ME; }
  private day = (d: string): string => new Intl.DateTimeFormat(this.c.lang(), { dateStyle: "medium", timeZone: "UTC" }).format(Date.parse(`${d}T00:00:00Z`));
  private land2 = (c: string): string => { try { return new Intl.DisplayNames([this.c.lang()], { type: "region" }).of(c) ?? c; } catch { return c; } };
  /** LynkAssist's own answer about something it does not advise on: the question and the answer come along. */
  from(question: string, answer: string): void { this.said = [question.trim(), answer.trim()].filter(Boolean); this.f["q"] = question.trim().slice(0, PROS.text_most); this.f["k:answer"] = "1"; }
  loadSample(): void {
    this.sampleOn = true; this.E = this.fresh(); this.at = ""; this.shown = null; const E = this.E, t = this.t, langs = ["English", "Français"];
    E.show(PX_ADATUM, "owner", { name: "Adatum Law", professions: ["lawyer", "hr_adviser"], about: t("px_x_law"), countries: [this.land], languages: langs }); E.show("tailspin", "owner", { name: "Tailspin Books", professions: ["bookkeeper"], about: t("px_x_law"), countries: [this.land], languages: ["English"] });
    const r = E.send({ client: "fabrikam", clientName: "Fabrikam", by: "Kim", role: "owner", country: this.land }, { pro: PX_ADATUM, profession: "hr_adviser", question: t("px_x_q"), parts: [], days: PROS.days_first }); if (r.ok) this.note = null;
  }

  // ---- parts of a page ---------------------------------------------------------------------------------------------------------------
  private btn(a: string, w: string, cls = "secondary", name = ""): string { return `<button type="button" class="${cls}"${/^(send|show|price|answer)(:|$)/.test(a) ? " data-send" : ""} data-act="of:px:${pxEsc(a)}"${name ? ` aria-label="${pxEsc(`${this.t(w)}: ${name}`)}"` : ""}>${pxEsc(this.t(w))}</button>`; }
  private acts(...x: string[]): string { const l = x.filter(Boolean); return l.length ? `<div class="acl-acts">${l.join("")}</div>` : ""; }
  private part(title: string, body: string, rule = ""): string { return `<section class="of-form" data-form><h2>${pxEsc(this.t(title))}</h2>${rule ? `<p class="note">${pxEsc(rule)}</p>` : ""}${body}</section>`; }
  private box(k: string, w: string, eg: string, was = "", must = true, mode = "text"): string { return `<label class="of-field" for="px-${pxEsc(k)}"><span>${pxEsc(this.t(w))}</span><input id="px-${pxEsc(k)}"${must ? " data-must" : ""} inputmode="${mode}" data-in="of:px:f:${pxEsc(k)}" autocomplete="off" value="${pxEsc(this.f[k] ?? was)}" placeholder="${pxEsc(eg)}"></label>`; }
  private long(k: string, w: string, eg: string, was = "", most: number = PROS.text_most): string { return `<label class="of-field" for="px-${pxEsc(k)}"><span>${pxEsc(this.t(w))}</span><textarea class="of-note" id="px-${pxEsc(k)}" data-must data-draft="px-${pxEsc(k)}" data-in="of:px:f:${pxEsc(k)}" maxlength="${most}" placeholder="${pxEsc(eg)}">${pxEsc(this.f[k] ?? was)}</textarea></label>`; }
  private sel(k: string, w: string, was: string, all: readonly (readonly [string, string])[]): string { const on = this.f[k] ?? was; return `<label class="of-field" for="px-${k}"><span>${pxEsc(this.t(w))}</span><select id="px-${k}" data-in="of:px:f:${k}">${all.map(([x, y]) => `<option value="${pxEsc(x)}"${x === on ? " selected" : ""}>${pxEsc(y)}</option>`).join("")}</select></label>`; }
  private tick(k: string, word: string, was = false): string { const on = (this.f[k] ?? (was ? "1" : "")) === "1"; return `<button type="button" class="secondary${on ? " on" : ""}" aria-pressed="${on}" data-act="of:px:tick:${on ? 0 : 1}:${pxEsc(k)}">${on ? this.c.icon("ui-check") : ""}<span>${pxEsc(word)}</span></button>`; }
  private nm = (s: string): string => `<strong data-names="off"><bdi>${pxEsc(s)}</bdi></strong>`;
  private prof = (id: PflProfession): string => this.t(PX_WORD[id]);
  private profs(): [string, string][] { return PROS.professions.map((p) => [p.id, this.prof(p.id)] as [string, string]).sort((a, b) => a[1].localeCompare(b[1], this.c.lang())); }
  private state(c: PflCase | PflForPro): string { return this.t(PX_STATE[c.state], { day: this.day(c.until) }); }
  private price(c: PflCase | PflForPro): string { return c.price ? this.c.money(c.price.minor, c.price.currency) : ""; }
  private partsHtml(parts: readonly PflPart[]): string { return parts.map((p) => `<details class="px-part" open><summary>${pxEsc(p.title)}</summary><ul class="px-lines" data-names="off">${p.lines.map((l) => `<li><bdi>${pxEsc(l)}</bdi></li>`).join("")}</ul></details>`).join(""); }

  draw(page: string): string {
    if (page !== this.drawn) { this.drawn = page; this.note = null; this.shown = null; } const e = pxEsc, t = this.t, n = this.note;
    const staff = `<label class="of-field acl-who" for="pxWho"><span>${e(t("acl_working_as"))}</span><select id="pxWho" data-in="of:px:who">${PX_STAFF.map(([id, name, role]) => `<option value="${id}"${id === this.who ? " selected" : ""}>${e(`${name} · ${t(role === "accountant" ? "of_role_accountant" : `rc_role_${role}`)}`)}</option>`).join("")}</select></label>`;
    const top = `<h1>${e(t(`of_page_${page}`))}</h1><p class="note">${e(t(page === "ag_pro" ? "px_rule" : "px_licence_rule"))}</p>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${e(t(page === "ag_pro" ? "px_sample" : "px_sample_mine"))}</span></p>` : ""}${this.sampleOn && page === "ag_mypage" ? "" : `<div class="acl-form">${staff}</div>`}${n ? noticeHtml(t, n.ok ? { level: "success", text: n.text } : { level: "error", text: n.text, how: t("rc_fix") }) : ""}`;
    return `${top}${page === "ag_pro" ? this.client() : this.mine()}`;
  }

  // ---- the business: find one, choose what goes, agree, read ---------------------------------------------------------------------------
  private client(): string {
    const e = pxEsc, t = this.t, found = this.E.find({ country: this.land, words: this.f["words"] ?? "", profession: this.f["prof"] ?? "", language: this.f["lang"] ?? "", not: PX_ME });
    const look = this.part("tc_find", `<div class="acl-form">${this.sel("prof", "px_f_profession", "", [["", t("cc_any")], ...this.profs()])}${this.box("words", "hb_search", t("of_page_fl_contracts"), "", false)}${this.box("lang", "crl_f_lang", "English", "", false)}</div><p class="note">${e(`${this.land2(this.land)} · ${t("px_order")}`)}</p>${found.length ? found.map((p) => `<article class="px-one"><h3>${this.nm(p.name)}</h3><p>${e(p.about)}</p><p class="note">${e(p.languages.join(", "))}</p><ul class="px-lines">${p.professions.map((x) => `<li><strong>${e(this.prof(x.id))}</strong> · ${e(x.checked ? t("px_checked", { day: this.day(x.checked) }) : t("px_not_checked"))}</li>`).join("")}</ul>${this.acts(...p.professions.map((x) => this.btn(`pick:${p.pro}:${x.id}`, p.professions.length > 1 ? PX_WORD[x.id] : "rd_choose", "secondary", p.name)), this.btn(`report:${p.pro}`, "mk_report", "link", p.name))}</article>`).join("") : `<div class="of-empty"><p>${e(t("px_none"))}</p>${this.sampleOn ? "" : this.acts(this.btn("sample", "so_load_sample", "primary"))}</div>`}`);
    const [pro = "", prof = ""] = this.at.split("|"), on = found.find((p) => p.pro === pro) ?? this.E.pages.find((p) => p.pro === pro), kinds = PROS.parts.map((k) => (k === "answer" ? { kind: k, title: t(PX_KIND[k]), lines: this.said } : this.c.part(k))).filter((p) => p.lines.length);
    const picked = kinds.filter((p) => this.f[`k:${p.kind}`] === "1").map((p) => this.E.clean({ ...p, title: t(PX_KIND[p.kind]) }));
    const send = on ? this.part("bd_ask_title", `<p>${this.nm(on.name)} · ${e(this.prof(prof as PflProfession))}</p>${this.long("q", "bd_ask_title", t("px_x_q"))}${kinds.length ? `<h3>${e(t("ct_files"))}</h3><p class="note">${e(t("px_files_rule"))}</p><div class="kd-pick" role="group" aria-label="${e(t("ct_files"))}" data-order="fixed" data-why="steps">${kinds.map((p) => this.tick(`k:${p.kind}`, t(PX_KIND[p.kind]))).join("")}</div>${this.partsHtml(picked)}` : ""}<div class="acl-form">${this.sel("days", "px_days", String(PROS.days_first), PROS.days.map((d) => [String(d), t("so_days", { n: d })] as const))}</div>${this.acts(this.btn("send", "of_send_open", "primary"), this.btn("back", "of_cancel"))}`) : "";
    const mine = this.E.mine(PX_ME), rows = mine.map((c) => `<article class="px-one"><h3>${this.nm(this.E.pages.find((p) => p.pro === c.pro)?.name ?? "")}</h3><p dir="auto">${e(c.question)}</p><p role="status"><strong>${e(this.state(c))}</strong></p>${c.price ? `<p>${e(t("of_price"))}: <strong>${e(this.price(c))}</strong></p>` : ""}${c.parts.length ? `<p class="note">${e(c.parts.map((p) => t(PX_KIND[p.kind])).join(", "))}</p>` : ""}${c.looked.length ? `<p class="note">${e(`${t("px_looked", { n: c.looked.length })} · ${this.day(c.looked[c.looked.length - 1]!.day)}`)}</p>` : ""}${c.answer ? `<blockquote class="px-said" dir="auto">${e(c.answer).replace(/\n/g, "<br>")}</blockquote><p class="note">${e(t("px_own_advice"))}</p>` : ""}${this.acts(c.state === "priced" ? this.btn(`agree:${c.id}`, "px_agree", "primary") : "", ["waiting", "priced"].includes(c.state) ? this.btn(`close:${c.id}`, "of_cancel") : ["open", "answered"].includes(c.state) ? this.btn(`close:${c.id}`, "px_end") : "")}</article>`).join("");
    return `${send}${mine.length ? this.part("px_yours", rows, t("px_paid_where")) : ""}${look}`;
  }

  // ---- the professional: the page, and the questions --------------------------------------------------------------------------------------
  private mine(): string {
    const e = pxEsc, t = this.t, p = this.E.pages.find((x) => x.pro === this.pro), asks = this.E.forPro(this.pro), lands = p?.countries ?? [this.land];
    const need = p ? p.professions.filter((x) => pflLicensed(x)) : [], rows = p?.shown ? need.flatMap((x) => lands.map((l) => { const on = this.E.openIn(p, l).find((y) => y.id === x); return `<li><strong>${e(this.prof(x))}</strong> · ${e(this.land2(l))}: ${e(on?.checked ? t("px_checked", { day: this.day(on.checked) }) : t("gr_chan_soon"))}</li>`; })) : [];
    const form = `<div class="acl-form">${this.box("name", "crl_f_name", "Adatum Law", p?.name ?? this.us)}${this.box("countries", "pl_f_countries", "GB, FR", lands.join(", "))}${this.box("langs", "fb_f_languages", "English, Français", p?.languages.join(", "))}</div><h3>${e(t("px_f_profession"))}</h3><div class="kd-pick" role="group" aria-label="${e(t("px_f_profession"))}" data-order="alpha">${this.profs().map(([id, w]) => this.tick(`p:${id}`, w, !!p?.professions.includes(id as PflProfession))).join("")}</div>${this.long("about", "px_f_about", t("px_x_law"), p?.about, PROS.about_most)}${rows.length ? `<ul class="px-lines">${rows.join("")}</ul>` : ""}${this.acts(this.btn("show", "px_show", "primary"), p?.shown ? this.btn("hide", "sc_hide") : "")}`;
    const one = (c: PflForPro): string => `<article class="px-one" data-form><h3>${this.nm(c.clientName)}</h3><p class="note">${e(this.prof(c.profession))}</p><p dir="auto">${e(c.question)}</p>${c.titles.length ? `<p class="note">${e(`${t("ct_files")}: ${c.titles.join(", ")}`)}</p>` : ""}<p role="status"><strong>${e(this.state(c))}</strong>${c.price ? ` · ${e(this.price(c))}` : ""}</p>${c.state === "waiting" ? `<div class="acl-form">${this.box(`m:${c.id}`, "of_price", "120.00", "", true, "decimal")}</div><p class="note">${e(t("px_files_rule"))}</p>${this.acts(this.btn(`price:${c.id}`, "of_send_open", "primary"), this.btn(`no:${c.id}`, "wk_decline"))}` : ""}${c.openNow ? `${c.titles.length ? (this.shown?.id === c.id ? this.partsHtml(this.shown.parts) : this.acts(this.btn(`open:${c.id}`, "px_open"))) : ""}${this.long(`a:${c.id}`, "cm_col_answer", t("px_x_law"))}${this.acts(this.btn(`answer:${c.id}`, "of_send_open", "primary"))}` : ""}${c.answer ? `<blockquote class="px-said" dir="auto">${e(c.answer).replace(/\n/g, "<br>")}</blockquote>` : ""}</article>`;
    return `${this.part("px_requests", asks.length ? asks.map(one).join("") : `<div class="of-empty"><p>${e(t("of_reminder_none"))}</p>${this.sampleOn ? "" : this.acts(this.btn("sample", "so_load_sample"))}</div>`)}${this.part("cw_about", `<p role="status">${e(t("of_col_state"))}: <strong>${e(t(p?.shown ? "fc_shown" : "of_hidden"))}</strong></p>${form}`)}`;
  }

  private tell(r: PflRes, ok: string): boolean { this.note = r.ok ? { ok: true, text: this.t(ok) } : { ok: false, text: this.t(PX_WHY[r.why]!, { n: PROS.open_most }) }; return r.ok; }
  act(a: string): boolean {
    if (!a.startsWith("of:px:")) return false; const [k = "", x = "", y = "", z = ""] = a.slice(6).split(":"), E = this.E, role = this.sampleOn && this.drawn === "ag_mypage" ? "owner" : this.role; this.note = null;
    if (k === "sample") this.loadSample(); else if (k === "tick") this.f[z ? `${y}:${z}` : y] = x === "1" ? "1" : "0";
    else if (k === "pick") this.at = `${x}|${y}`; else if (k === "back") this.at = "";
    else if (k === "report") this.tell(E.report(PX_ME, x), "sa_ok_reported");
    else if (k === "send") {
      const [pro = "", profession = ""] = this.at.split("|"), parts = PROS.parts.filter((q) => this.f[`k:${q}`] === "1").map((q) => ({ ...(q === "answer" ? { kind: q, lines: this.said } : this.c.part(q)), title: this.t(PX_KIND[q]) })).filter((q) => q.lines.length);
      if (this.tell(E.send({ client: PX_ME, clientName: this.us, by: this.by, role, country: this.land }, { pro, profession, question: this.f["q"] ?? "", parts, days: Number(this.f["days"] ?? PROS.days_first) }), "pa_ok_delivered")) { this.at = ""; this.f = {}; this.said = []; }
    } else if (k === "agree") { const c = E.mine(PX_ME).find((q) => q.id === x); if (c?.price) this.tell(E.agree(PX_ME, role, x, c.price), "rc_ok_saved"); } else if (k === "close") this.tell(E.close(PX_ME, role, x), "rc_ok_saved");
    else if (k === "show") {
      const p = E.pages.find((q) => q.pro === this.pro), on = PROS.professions.filter((q) => (this.f[`p:${q.id}`] ?? (p?.professions.includes(q.id) ? "1" : "")) === "1").map((q) => q.id);
      if (this.tell(E.show(this.pro, role, { name: this.f["name"] ?? p?.name ?? this.us, professions: on, about: this.f["about"] ?? p?.about ?? "", countries: pxList(this.f["countries"] ?? (p?.countries ?? [this.land]).join(",")), languages: pxList(this.f["langs"] ?? p?.languages.join(",") ?? "") }), "rc_ok_saved")) this.f = {};
    } else if (k === "hide") this.tell(E.hide(this.pro, role), "rc_ok_saved");
    else if (k === "price") { const cur = this.c.currency(), minor = parseAmount(this.f[`m:${x}`] ?? "", glDecimals(cur) ?? 2); if (this.tell(minor === null ? { ok: false, why: "form" } : E.price(this.pro, x, { minor, currency: cur }), "pa_ok_delivered")) delete this.f[`m:${x}`]; }
    else if (k === "no") this.tell(E.price(this.pro, x, null), "rc_ok_saved"); else if (k === "open") { const parts = E.open(this.pro, this.sampleOn ? "Ada" : this.by, x); if (parts) this.shown = { id: x, parts }; }
    else if (k === "answer") { if (this.tell(E.answer(this.pro, x, this.f[`a:${x}`] ?? ""), "pa_ok_delivered")) delete this.f[`a:${x}`]; }
    return true;
  }
  input(key: string, value: string): boolean { if (!key.startsWith("of:px:")) return false; const k = key.slice(6); if (k === "who") { if (PX_STAFF.some(([id]) => id === value)) { this.who = value; this.note = null; } } else if (k.startsWith("f:")) this.f[k.slice(2)] = value; return true; }
}

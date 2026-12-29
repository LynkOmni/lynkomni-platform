/** Brands on LynkMarket in the shop's own place (the Brands tab of ts/src/marketdesk.ts): questions about the shop's items with its
 *  answer, the brands it holds, and reporting an item. Rules: ts/src/brandcare.ts; the cloud (services/brand_care.py) alone keeps, hides,
 *  removes or decides anything, and this part only asks. Words: web/market (prefix mkb_). */
import { BRAND_CARE } from "./brandcare.generated.js";
import { bcMay, bcProblem, bcReasonsFor } from "./brandcare.js";
import type { BcDo, BcKind, BcReason, BcRecord, BcStep } from "./brandcare.js";
import { noticeHtml } from "./errorbox.js";
import { uploadHtml } from "./placeholder.js";
import type { MsLook } from "./marketdesk.js";

export interface BvQuestion { id: string; name: string; brand: string; reason: BcReason | "look_alike"; text: string; step: BcStep; hidden: boolean; answerBy: number | null; againBy: number | null }
export interface BvBrand { id: string; name: string; kind: BcKind; until: string; state: "waiting" | "confirmed" | "refused" }
export interface BvReport { id: string; name: string; reason: BcReason; step: BcStep }
export interface BvDesk { questions: BvQuestion[]; notes: { item: string; brand: string; do: BcDo }[]; brands: BvBrand[]; reports: BvReport[]; pausedUntil: number | null }
export type BvAsk = { what: "brand_answer" | "brand_again"; id: string; text: string; file: string } | { what: "brand_add"; record: BcRecord & { day: string } } | { what: "brand_report"; brand: string; address: string; reason: BcReason; text: string; bought: string } | { what: "brand_withdraw"; id: string };
export type BvLook = MsLook;

const BV_R: Record<BcReason, string> = { fake: "mkb_r_fake", name_misused: "mkb_r_name", copied_design: "mkb_r_design", copied_picture: "mkb_r_picture" };
const BV_K: Record<BcKind, string> = { trademark: "mkb_trademark", design: "mkb_design", copyright: "mkb_copyright" };
const BV_STEP: Record<BcStep, string> = { asked: "mkb_shop_answers", answered: "mkb_answered", again: "mkb_answered", kept: "mkb_kept", removed: "mkb_removed", removed_for_good: "mkb_removed", withdrawn: "trk_cancelled" };
const BV_NONE = { name: "", kind: "trademark" as BcKind, number: "", office: "", until: "", document: "", country: "" };
const bvDay = (iso: string): number | null => (/^\d{4}-\d\d-\d\d$/.test(iso) && !Number.isNaN(Date.parse(iso)) ? Date.parse(iso) / 86400000 : null);
/** The item an address on shop.lynkomni.com means: its id decides (core/readable.py), whatever name stands before it. */
export const bvItem = (address: string): string | null => /(?:^|[/-])(LOLST-[0-9A-Z-]+)\/?$/i.exec(address.trim().split(/[?#]/)[0]!)?.[1]?.toUpperCase() ?? null;

export class BrandDesk {
  open = ""; private text: Record<string, string> = {}; private files: Record<string, string> = {}; private tried = false; private rec = { ...BV_NONE }; private brand = ""; private reason: BcReason | "" = ""; private address = ""; private sure = false;
  told: { level: "success" | "error"; text: string; how?: string } | null = null;
  constructor(readonly d: BvDesk) {}
  get waiting(): number { return this.d.questions.filter((q) => q.step === "asked").length; }
  private clear(): void { this.open = ""; this.tried = false; this.rec = { ...BV_NONE }; this.brand = this.reason = this.address = ""; this.sure = false; this.files = {}; this.text = {}; }

  private btn(o: BvLook, act: string, word: string, main = false): string { return `<button type="button" class="${main ? "primary inline" : "ghost inline"}"${main && /^(answer|again|add|report):/.test(act) ? " data-send" : ""} data-act="ms:b:${act}"${o.online ? "" : ` disabled data-why="${o.esc(o.t("fd_go_online"))}"`}><span>${o.esc(o.t(word))}</span></button>`; }
  private back(o: BvLook): string { return `<button type="button" class="ghost inline" data-act="ms:b:never"><span>${o.esc(o.t("nv_back"))}</span></button>`; }
  private field(o: BvLook, k: string, word: string, value: string, hint: string, more = ""): string { return `<label class="ms-field" for="bv_${k}"><span>${o.esc(o.t(word))}</span><input class="text" id="bv_${k}" data-must type="text" autocomplete="off" maxlength="120" data-in="ms:b-${k}" placeholder="${o.esc(hint)}" value="${o.esc(value)}"${more}></label>`; }
  private area(o: BvLook, id: string, word: string): string { return `<label class="ms-field" for="bv_text"><span>${o.esc(o.t(word))}</span><textarea class="text" id="bv_text" data-must rows="3" maxlength="${BRAND_CARE.longest_text}" data-in="ms:b-text" data-draft="market:brand:${o.esc(id)}" placeholder="${o.esc(o.t("mkb_text_x"))}">${o.esc(this.text[id] ?? "")}</textarea></label>`; }
  private file(o: BvLook, id: string, word: string, must: boolean): string { const f = this.files[id]; return `<div class="ms-field"><span>${o.esc(o.t(word))}</span><label class="ghost inline ms-file"><input type="file" id="bv_file" accept=".pdf,.jpg,.jpeg,.png,.webp"${must ? " data-must" : ""} data-file="ms:${o.esc(id)}"><span>${o.esc(o.t("mkb_file"))}</span></label>${f ? uploadHtml(f, 100, "queued", o.t) : ""}</div>`; }
  private radios<K extends string>(o: BvLook, name: string, legend: string, items: readonly { id: K; word: string }[], on: string): string { return `<fieldset class="ms-choose" data-order="fixed" data-why="most_used"><legend>${o.esc(o.t(legend))}</legend>${items.map((x) => `<label><input type="radio" name="bv_${name}" data-act="toggle:ms:b:${name}:${x.id}"${x.id === on ? " checked" : ""}><span>${o.esc(o.t(x.word))}</span></label>`).join("")}</fieldset>`; }
  private need(o: BvLook, bad: boolean, how = "mkd_choose"): string { return this.tried && bad ? noticeHtml(o.t, { level: "error", text: o.t("mk_need"), how: o.t(how) }) : ""; }

  html(o: BvLook): string {
    const { t, esc } = o, day = (s: number): string => new Intl.DateTimeFormat(o.lang, { day: "numeric", month: "long", year: "numeric" }).format(new Date(s * 1000));
    const said = this.told ? noticeHtml(t, { level: this.told.level, text: this.told.text, ...(this.told.how ? { how: this.told.how } : {}) } as Parameters<typeof noticeHtml>[1]) : "";
    if (this.open === "new") return `${said}${this.newBrand(o)}`; if (this.open === "report") return `${said}${this.newReport(o)}`;
    const notes = this.d.notes.length ? `<section class="card">${this.d.notes.map((n) => `<p>${esc(t(n.do === "keep_proof" ? "mkb_keep" : "mkb_near", { item: n.item, brand: n.brand }))}</p>`).join("")}</section>` : "";
    const qs = this.d.questions.map((q) => {
      const again = q.step === "removed" && !!q.againBy && q.againBy >= o.now, form = this.open === q.id && (q.step === "asked" || again);
      const does = form ? `<div data-form>${this.need(o, !(this.text[q.id] ?? "").trim(), "mkd_type_answer")}${this.area(o, q.id, "mkb_say")}${this.file(o, q.id, "mkb_proof", false)}<div class="ms-acts">${this.btn(o, `${again ? "again" : "answer"}:${q.id}`, "mkd_send_answer", true)}${this.back(o)}</div></div>` : q.step === "asked" ? `<div class="ms-acts">${this.btn(o, `take:${q.id}`, "mkd_answer_it", true)}</div>` : again ? `<div class="ms-acts">${this.btn(o, `take:${q.id}`, "mkb_again")}</div>` : "";
      const state = q.step === "asked" ? "" : BV_STEP[q.step];
      return `<section class="card"><h2>${esc(q.name)}</h2><p>${esc(q.reason === "look_alike" ? t("mkb_q_look", { brand: q.brand }) : t("mkb_q_says", { brand: q.brand, what: t(BV_R[q.reason]) }))}</p>${q.text ? `<blockquote class="ms-said" dir="auto">${esc(q.text)}</blockquote>` : ""}${state ? `<p><strong>${esc(t(state))}</strong></p>` : ""}${q.hidden && (q.step === "asked" || q.step === "answered") ? `<p>${esc(t("mkb_hidden"))}</p>` : ""}${q.answerBy && q.step === "asked" ? `<p class="ms-due">${esc(t("mkd_answer_by", { time: o.clock(q.answerBy) }))}</p>` : ""}${again ? `<p>${esc(t("mkb_again_by", { date: day(q.againBy!) }))}</p>` : ""}${does}</section>`;
    }).join("");
    const brands = this.d.brands.map((b) => `<li class="kv"><span><bdi>${esc(b.name)}</bdi><span class="sub ms-under">${esc(t(BV_K[b.kind]))}</span></span><strong>${esc(t(b.state === "confirmed" ? "mkb_counts" : b.state === "waiting" ? "mkb_checking" : "ppl_at_vstate_refused"))}</strong></li>`).join("");
    const paused = this.d.pausedUntil && this.d.pausedUntil > o.now ? noticeHtml(t, { level: "info", text: t("mkb_paused", { date: day(this.d.pausedUntil) }) }) : "", can = this.d.brands.some((b) => b.state === "confirmed") && !paused;
    const reports = this.d.reports.length ? `<section class="card"><h2>${esc(t("mkb_reports"))}</h2><ul class="ms-lines" data-order="fixed" data-why="time_size">${this.d.reports.map((r) => `<li class="ms-rep"><div class="kv"><span><bdi>${esc(r.name)}</bdi><span class="sub ms-under">${esc(t(BV_R[r.reason]))}</span></span><strong>${esc(t(BV_STEP[r.step]))}</strong></div>${bcMay(r.step, "withdrawn") ? this.btn(o, `withdraw:${r.id}`, "dm_withdraw") : ""}</li>`).join("")}</ul></section>` : "";
    return `${said}<section class="card"><h2>${esc(t("mkb_questions"))}</h2><p>${esc(t(qs ? "mkb_not_blame" : "mkb_none"))}</p></section>${qs}${notes}<section class="card"><h2>${esc(t("mkb_yours"))}</h2>${brands ? `<ul class="ms-lines" data-order="fixed" data-why="time_size">${brands}</ul>` : `<p>${esc(t("mkb_yours_note"))}</p>`}${paused}<div class="ms-acts">${can ? this.btn(o, "open:report", "mkb_report", true) : ""}${this.btn(o, "open:new", "mkb_add", !can)}</div></section>${reports}`;
  }
  private record(o: BvLook): BcRecord { const r = this.rec; return { name: r.name, kind: r.kind, number: r.number, office: r.office, countries: [r.country || o.country], until: bvDay(r.until), document: this.files["new"] ?? null }; }
  private newBrand(o: BvLook): string {
    const { t, esc } = o, r = this.rec, no = bcProblem(this.record(o), Math.floor(o.now / 86400)), own = r.kind === "copyright";
    return `<section class="card" data-form><h2>${esc(t("mkb_add"))}</h2><p>${esc(t("mkb_yours_note"))}</p>${this.need(o, no !== null && no !== "until")}${this.radios(o, "kind", "mkb_yours", BRAND_CARE.kinds.map((k) => ({ id: k, word: BV_K[k] })), r.kind)}${this.field(o, "name", "ppl_at_name", r.name, "Kivora", ' dir="auto"')}
      ${own ? "" : `${this.field(o, "number", "mkb_number", r.number, "1234567", ' dir="ltr"')}${this.field(o, "office", "mkb_office", r.office, "WIPO", ' dir="auto"')}<label class="ms-field" for="bv_until"><span>${esc(t("mkb_until"))}</span><input class="text" type="date" id="bv_until" data-must data-in="ms:b-until" placeholder="2030-01-31" value="${esc(r.until)}"></label>${this.tried && no === "until" ? noticeHtml(t, { level: "error", text: t("mkb_until_bad"), field: "bv_until", how: t("fd_type_again") }) : ""}`}
      <label class="ms-field" for="bv_country"><span>${esc(t("fd_country"))}</span><select class="text" id="bv_country" data-in="ms:b-country" data-own-from="country">${o.countries.map((c) => `<option value="${esc(c.code)}"${c.code === (r.country || o.country) ? " selected" : ""}>${esc(c.name)}</option>`).join("")}</select></label>${this.file(o, "new", "mkb_proof", true)}
      <div class="ms-acts">${this.btn(o, "add:1", "send", true)}${this.back(o)}</div></section>`;
  }
  private newReport(o: BvLook): string {
    const { t, esc } = o, mine = this.d.brands.filter((b) => b.state === "confirmed"), b = mine.find((x) => x.id === this.brand) ?? mine[0]!, why = bcReasonsFor(b.kind), item = bvItem(this.address);
    return `<section class="card" data-form><h2>${esc(t("mkb_report"))}</h2>${this.need(o, !(this.text["report"] ?? "").trim() || !this.sure || (why.length > 1 && !this.reason))}${mine.length > 1 ? `<label class="ms-field" for="bv_brand"><span>${esc(t("mkb_yours"))}</span><select class="text" id="bv_brand" data-in="ms:b-brand">${mine.map((x) => `<option value="${esc(x.id)}"${x === b ? " selected" : ""}>${esc(x.name)}</option>`).join("")}</select></label>` : ""}
      ${this.field(o, "address", "mkb_address", this.address, "shop.lynkomni.com/…", ' dir="ltr" inputmode="url"')}${this.tried && !item ? noticeHtml(t, { level: "error", text: t("mk_need"), field: "bv_address", how: t("mkb_no_item") }) : ""}
      ${this.radios(o, "reason", "emp_why", why.map((r) => ({ id: r, word: BV_R[r] })), why.length === 1 ? why[0]! : this.reason)}${this.area(o, "report", "mkb_tell")}${this.file(o, "report", "mkb_bought", false)}
      <label class="ms-sure"><input type="checkbox" data-must data-act="toggle:ms:b:sure:1"${this.sure ? " checked" : ""}><span>${esc(t("mkb_sure"))}</span></label><p>${esc(t("mkb_after", { n: o.num(BRAND_CARE.answer_hours) }))}</p><div class="ms-acts">${this.btn(o, "report:1", "mkb_report", true)}${this.back(o)}</div></section>`;
  }

  /** What a tap does (act without its "ms:b:"); an ask is the host's to send. */
  act(act: string, o: BvLook): BvAsk | null {
    const [what = "", id = ""] = act.split(":"); this.told = null; const done = (a: BvAsk): BvAsk | null => { if (!o.online) return null; this.clear(); return a; };
    switch (what) {
      case "open": case "take": this.clear(); this.open = id; return null;
      case "never": this.clear(); return null;
      case "kind": this.rec.kind = id as BcKind; return null;
      case "reason": this.reason = id as BcReason; return null;
      case "sure": this.sure = !this.sure; return null;
      case "withdraw": return o.online ? { what: "brand_withdraw", id } : null;
      case "answer": case "again": { this.tried = true; const text = (this.text[id] ?? "").trim(); return text ? done({ what: what === "again" ? "brand_again" : "brand_answer", id, text, file: this.files[id] ?? "" }) : null; }
      case "add": { this.tried = true; const r = this.record(o); return bcProblem(r, Math.floor(o.now / 86400)) ? null : done({ what: "brand_add", record: { ...r, day: this.rec.until } }); }
      case "report": {
        this.tried = true; const b = this.d.brands.filter((x) => x.state === "confirmed").find((x, i) => (this.brand ? x.id === this.brand : i === 0)); if (!b) return null;
        const why = bcReasonsFor(b.kind), reason = why.length === 1 ? why[0]! : this.reason, text = (this.text["report"] ?? "").trim(); if (!reason || !text || !this.sure || !bvItem(this.address)) return null;
        return done({ what: "brand_report", brand: b.id, address: this.address.trim(), reason, text, bought: this.files["report"] ?? "" });
      }
      default: return null;
    }
  }
  /** Typing keeps what is typed; true when the page must be drawn again (a choice, never a typed letter). */
  input(field: string, value: string): boolean {
    if (field === "text") { this.text[this.open] = value.slice(0, BRAND_CARE.longest_text); return false; }
    if (field === "address") { this.address = value; return false; }
    if (field === "brand") { this.brand = value; this.reason = ""; return true; }
    if (field === "name" || field === "number" || field === "office" || field === "until" || field === "country") { this.rec[field] = value; return field === "country"; }
    return false;
  }
  /** A chosen file: only its name stays here; the file goes to LynkFiles when it is sent. */
  take(id: string, name: string): void { this.files[id] = name; }
}

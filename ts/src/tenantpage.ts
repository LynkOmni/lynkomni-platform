/** What a tenant does for themself, on their own phone (build section 9B; the pages of web/emulators/property-home), drawn from
 *  ts/src/tenantlive.ts: a part of the rent, their own part in a shared home, paying by itself, receipts and papers, the list for moving
 *  in and out, photos and times on a report, notices to the building and its shared spaces. The host gives the page's own parts. */
import { ckParseAmount } from "./checkout.js";
import { CHAT } from "./chat.generated.js";
import type { ChatRegister, ChatState } from "./chat.js";
import { HomeTalk } from "./hometalk.js";
import { copyFieldHtml } from "./copyfield.js";
import { deliverOutput, OUTPUT_KINDS, outputsHtml, saveFile } from "./outputs.js";
import type { OutDoc, OutputKind } from "./outputs.js";
import { pictureHtml, uploadHtml } from "./placeholder.js";
import type { LiveHomeDesk } from "./homedesk.js";
import type { HsService, LiveHomeStart } from "./homestart.js";
import { PROPERTY } from "./property.generated.js";
import { letDays } from "./propertylive.js";
import type { LetLease, LetRes, LiveProperty } from "./propertylive.js";
import type { LivePropertyLinks } from "./propertylinks.js";
import type { LcJob, LiveTogether, LiveUpkeep } from "./propertycare.js";
import type { LiveTenant, TnPaper } from "./tenantlive.js";

const TNR = PROPERTY.tenant;
export interface TpHost {
  t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; f: Record<string, string>;
  H: () => LiveProperty; care: () => LiveUpkeep; T: () => LiveTenant; g: () => LiveTogether; L?: () => LivePropertyLinks; /** What to set up, and points for rent. */ X?: () => LiveHomeStart; /** Asking to change the home, and the papers of the house. */ D?: () => LiveHomeDesk; me: () => string; lease: () => LetLease | undefined; online: () => boolean;
  money: (n: number) => string; date: (d: string) => string; when: (s: number) => string; clock: (s: number) => string; share: (bp: number) => string; seconds: (day: string, hour: number) => number; decimals: () => number; doc: () => { lang: string; dir: "ltr" | "rtl" };
  card: (id: string, title: string, body: string) => string; row: (a: string, b: string, more?: string) => string; ul: (rows: string[]) => string; btn: (a: string, word: string, kind?: string, off?: boolean) => string; box: (id: string, label: string, eg: string, more?: string) => string; tag: (x: string) => string;
  said: (r: LetRes, word?: string) => boolean; redraw: () => void;
}
export const TP_FIELDS = ["tpay", "tmost", "tday", "tfrom", "tto", "sday", "sfrom", "sto", "icname", "icuntil", "wish", "tentry"] as const;
export const TP_WHY: Record<string, string> = { more_than_open: "hom_pay_more", pay_waiting: "hom_pay_wait", not_100: "prp_shares_do_not_add", photos: "hom_photo_bad", taken: "prp_those_days_are_already", limit: "prp_more_than_allowed", too_long: "prp_more_than_allowed", already: "cs_why_twice" };
const TP_SERVICE: Record<HsService, string> = { power: "prp_power", water: "prp_water", gas: "prp_gas", internet: "prp_h_internet" };
const TP_PAPER: Record<TnPaper["kind"], string> = { agreement: "sc_col_agreement", change: "hom_change", receipt: "of_doc_receipt", written: "prp_look", deposit: "prp_rent_deposit", year: "prp_dk_year" };
const TP_BILL: Record<string, string> = { rent: "bu_hint_prefix", service: "prp_running_costs", utility: "prp_water_power", parking: "dv_c_parking", other: "acl_bk_other", late: "prp_late_fee", turnover: "prp_rent_on_sales", rebill: "prp_charged_on" };
const TP_BEGIN: Record<string, string> = { signed: "hom_s_signed", deposit: "hom_s_deposit", first_rent: "hom_s_first", written: "hom_s_written", keys: "hom_s_keys", meters: "hom_s_meters" };
const TP_LEAVE: Record<string, string> = { notice: "hom_l_notice", looked: "hom_l_looked", keys: "hom_l_keys", meters: "hom_s_meters", deposit_back: "hom_l_deposit" };
const TP_FOUND: Record<string, string> = { good: "prp_f_good", worn: "prp_f_worn", damaged: "prp_f_damaged", missing: "prp_f_gone" };
const TP_WAY: Record<string, string> = { cash: "acl_way_cash", link: "online", standing: "hom_auto" };
const TNR_NUM = ' inputmode="numeric"', TNR_DEC = ' inputmode="decimal"';

/** A photo made small on the device: drawn again, so the place and the camera written inside the file are gone. Null when it is no picture. */
export function tpPhoto(file: Blob, done: (src: string | null) => void): void {
  if (file.size > TNR.photos.bytes || !/^image\/(png|jpeg|webp)$/.test(file.type)) { done(null); return; }
  const r = new FileReader(); r.onerror = () => done(null);
  r.onload = () => { const img = new Image(); img.onerror = () => done(null); img.onload = () => { const s = Math.min(1, TNR.photos.side / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement("canvas"); c.width = Math.max(1, Math.round(img.naturalWidth * s)); c.height = Math.max(1, Math.round(img.naturalHeight * s)); const g = c.getContext("2d"); if (!g) { done(null); return; } g.drawImage(img, 0, 0, c.width, c.height); done(c.toDataURL("image/webp", 0.8)); }; img.src = String(r.result); };
  r.readAsDataURL(file);
}

export class TenantPage {
  photos: string[] = []; private talk: HomeTalk | null = null; private job_: string | null | undefined = undefined; private draft = ""; private warn: string[] = []; private went = new Set<string>(); private paper = ""; private big = ""; constructor(private o: TpHost) {}
  private t(k: string, v?: Record<string, string | number>): string { return this.o.t(k, v); }
  private e(k: string, v?: Record<string, string | number>): string { return this.o.esc(this.o.t(k, v)); }
  private note(k: string, v?: Record<string, string | number>): string { return `<p class="note">${this.e(k, v)}</p>`; }
  private cash(id: string): number { return ckParseAmount(this.o.f[id] ?? "", this.o.decimals()) ?? NaN; }
  /** The conversation with the office about this home, or about one repair. */
  get C(): HomeTalk { const o = this.o; return this.talk?.h === o.H() && this.talk.care === o.care() ? this.talk : (this.talk = new HomeTalk(o.H(), o.care(), Date.now, CHAT as unknown as ChatRegister)); }
  get talking(): boolean { return this.job_ !== undefined; }
  write(v: string): void { this.draft = v; }
  tick(): boolean { return this.C.tick(this.o.online()); }
  leave(): void { this.job_ = undefined; this.draft = ""; this.warn = []; }
  private pen(job: string): string { const l = this.o.lease(), n = l ? this.C.thread(this.o.me(), l.id, job || null)?.tenant_unread ?? 0 : 0; return this.o.btn(`tp:write:${job}`, `${this.t("prp_ht_write")}${n ? ` (${n})` : ""}`); }
  chat(icon: (id: string) => string): string {
    const o = this.o, l = o.lease(), job = this.job_ ?? null; if (!l) return this.note("hom_none"); const x = this.C.thread(o.me(), l.id, job); if (x) this.C.read(x.id, "tenant"); const title = job ? o.care().jobs.find((j) => j.id === job)?.what ?? "" : this.t("prp_ht_home");
    return `<p><strong dir="auto">${o.esc(title)}</strong></p>${this.C.html({ t: o.t, icon, chip: (s: ChatState) => `<span class="tag">${this.e(`st_${s}`)}</span>`, clock: (ms) => o.clock(ms / 1000) }, x, "tenant", { title, draft: this.draft, warning: this.warn, online: o.online(), act: "tp:ch" })}${o.btn("tp:back", this.t("back"))}`;
  }
  reset(): void { this.leave(); this.photos = []; this.paper = ""; this.big = ""; }

  // ---- rent ----
  /** Another amount than all of it, for whoever wants to pay a part now. */
  part(l: LetLease): string { const open = this.o.T().open(l.id); return open <= 0 ? "" : this.o.card("some", this.t("hom_pay_part"), `${this.o.box("tpay", "of_col_amount", "250.00", TNR_DEC)}${this.o.btn("tp:pay", this.t("of_do_pay_all"), "secondary", !this.o.online())}`); }
  sharing(l: LetLease): string {
    const o = this.o, T = o.T(), me = o.me(); if (l.tenants.length < 2) return ""; const w = T.waiting(l.id), s = T.splits.find((x) => x.lease === l.id && x !== w);
    const say = !w ? "" : `<div class="mask">${o.ul(w.parts.map((p) => o.row(p.person, w.yes.includes(p.person) ? this.t("sch_a_yes") : "", o.tag(o.share(p.bp)))))}${w.yes.includes(me) ? this.note("hom_split_sent") : `<div class="days">${o.btn("tp:syes", this.t("gd_agree"), "primary", !o.online())}${o.btn("tp:sno", this.t("hom_disagree"), "secondary", !o.online())}</div>`}</div>`;
    const ask = w ? "" : `${l.tenants.map((x, i) => `<label class="mfield" for="tpart${i}"><span dir="auto">${o.esc(x)} (%)</span><input id="tpart${i}" value="${o.esc(o.f[`tpart${i}`] ?? "")}" placeholder="${this.e("of_grid_eg", { x: Math.floor(100 / l.tenants.length) })}" autocomplete="off"${TNR_DEC}></label>`).join("")}${o.btn("tp:split", this.t("bd_ask"), "secondary", !o.online())}`;
    return o.card("split", this.t("hom_split"), `${this.note("hom_split_note")}${s ? o.ul(s.parts.map((p) => o.row(p.person, "", o.tag(o.share(p.bp))))) : ""}${say}${ask}`);
  }
  auto(l: LetLease): string {
    const o = this.o, T = o.T(), s = T.order(o.me(), l.id), n = TNR.standing.told_days; if (o.H().state(l) !== "running") return "";
    if (!s) return o.card("auto", this.t("hom_auto"), `${this.note("hom_auto_note", { n })}${o.box("tmost", "hom_auto_most", "1000.00", TNR_DEC)}${o.btn("tp:auto", this.t("hom_auto_start"), "secondary", !o.online())}`);
    const open = s.told.filter((x) => (x.state === "told" || x.state === "held") && o.H().open(o.H().bills.find((b) => b.id === x.bill)!) > 0);
    return o.card("auto", this.t("hom_auto"), `${s.state === "asked" ? `<p>${this.e("hom_pay_wait")}</p>` : `<p>${this.e("hom_auto_is", { amount: o.money(s.most) })}</p>${open.map((x) => (x.state === "held" ? `<p>${this.e("hom_auto_held", { amount: o.money(x.amount) })}</p>` : `<p>${this.e("hom_auto_next", { amount: o.money(x.amount), day: o.date(x.day) })}</p>${o.btn(`tp:skip:${x.bill}`, this.t("hom_auto_skip"))}`)).join("")}${this.note("hom_auto_note", { n })}`}${o.btn("tp:autoend", this.t("hom_auto_end"), "secondary", !o.online())}`);
  }

  /** Points of the business's own LynkRewards programme: only after this person's own yes, and they may stop at any time. */
  points(l: LetLease): string {
    const o = this.o, X = o.X?.(), me = o.me(); if (!X?.offered(l)) return ""; const on = X.joined(me, l);
    return o.card("points", this.t("prp_pt_title"), `${on ? `<p role="status"><strong>${this.e("prp_pt_have", { n: X.balance(me) })}</strong></p>` : ""}${this.note("prp_pt_tenant")}${o.btn(on ? "tp:ptno" : "tp:ptyes", this.t(on ? "prp_pt_stop" : "prp_pt_yes"), "secondary", !o.online())}`);
  }
  /** Power, water, gas and internet when moving in. What is ticked is seen by this person alone. */
  setup(l: LetLease): string {
    const o = this.o, list = o.X?.().list(o.me(), l) ?? []; if (!list.length) return "";
    return o.card("setup", this.t("prp_st_title"), `${o.ul(list.map((x) => o.row(this.t(TP_SERVICE[x.service]), x.way === "in_rent" ? this.t("prp_st_in_rent") : [x.company, x.note].filter(Boolean).join(" · "), x.way === "in_rent" ? "" : `<button type="button" class="secondary" data-act="tp:set:${x.service}" aria-pressed="${x.done}">${this.e(x.done ? "of_done" : "of_to_do")}</button>`)))}${this.note("prp_st_mine")}${this.note("prp_st_bills")}`);
  }

  // ---- papers, receipts, moving in and out ----
  moving(l: LetLease): string {
    const o = this.o, T = o.T(), going = !!l.notice || o.H().state(l) === "ended", list = going ? T.leaving(l.id).map((x) => ({ w: TP_LEAVE[x.step]!, done: x.done })) : T.begin(l.id).map((x) => ({ w: TP_BEGIN[x.step]!, done: x.done }));
    return !going && (list.every((x) => x.done) || letDays(l.from, o.H().today()) > TNR.begin_days) ? "" : o.card("moving", this.t(going ? "hom_moving_out" : "hom_moving_in"), o.ul(list.map((x) => o.row(this.t(x.w), "", o.tag(this.t(x.done ? "of_done" : "of_to_do"))))));
  }
  private doc(p: TnPaper): OutDoc {
    const o = this.o, H = o.H(), { lang, dir } = o.doc(), word = this.t(TP_PAPER[p.kind]), base = { title: word, lang, dir, file: `${word} ${p.day}` };
    if (p.kind === "receipt") { const r = o.T().receipt(o.me(), p.id)!; return { ...base, about: [`${r.place} · ${r.home}`, o.date(r.day), r.by, this.t(TP_WAY[r.way]!)], sections: [{ heading: o.money(r.amount), table: { head: [this.t("acl_f_from"), this.t("acl_f_to"), this.t("of_col_amount")], num: [2], rows: r.put.map((x) => { const b = H.bills.find((y) => y.id === x.bill)!; return [o.date(b.from), o.date(b.to), { text: o.money(x.amount), minor: x.amount, decimals: o.decimals() }]; }) }, lines: [`${this.t("sch_code_f")}: ${r.code}`, this.t("hom_receipt_note")] }] }; }
    if (p.kind === "written") { const c = o.care().checks.find((x) => x.id === p.id)!; return { ...base, about: [o.date(c.day), ...(c.signed ? [this.t("sg_ok_signed", { name: c.signed.by })] : [])], sections: [{ heading: word, table: { head: [this.t("prp_room"), this.t("of_col_what"), this.t("of_col_state")], rows: c.items.map((i) => [i.room, i.item, `${this.t(TP_FOUND[i.found]!)}${i.note ? `. ${i.note}` : ""}`]) }, ...(c.signed?.note ? { lines: [c.signed.note] } : {}) }] }; }
    if (p.kind === "year") { const y = o.T().year(o.me(), p.id, p.at)!, x = H.lease(p.id)!; return { ...base, title: `${word}: ${p.at}`, file: `${word} ${p.at}`, about: [`${H.placeOf(x).name} · ${H.unit(x.unit)!.name}`, x.tenants.join(", ")], sections: [{ heading: `${this.t("of_total")}: ${o.money(y.total)}`, lines: [...y.rows.map((r) => `${this.t(TP_BILL[r.kind]!)}: ${o.money(r.amount)}`), ...(y.ahead ? [`${this.t("prp_paid_ahead")}: ${o.money(y.ahead)}`] : [])] }] }; }
    const l = H.lease(p.id)!, home = `${H.placeOf(l).name} · ${H.unit(l.unit)!.name}`, signed = (x: Record<string, string>): string[] => l.tenants.map((n) => `${n}: ${x[n] ? o.date(x[n]!.slice(0, 10)) : "–"}`);
    if (p.kind === "deposit") { const d = H.deposits.find((x) => x.lease === l.id)!; return { ...base, about: [home, d.ref], sections: [{ heading: o.money(d.amount), lines: [o.date(d.day), ...d.back.map((b) => `${this.t("prp_given_back")}: ${o.date(b.day)}, ${o.money(b.amount)}`), this.t("hom_deposit_safe")] }] }; }
    if (p.kind === "change") { const g = l.pages[p.at]!; return { ...base, about: [home, o.date(g.from)], sections: [{ heading: g.rent !== null ? `${this.t("prp_rent_each_month")}: ${o.money(g.rent)}` : word, lines: [g.words, ...signed(g.signed)] }] }; }
    const end = H.ends(l); return { ...base, about: [home, `${o.date(l.from)}${end ? ` – ${o.date(end)}` : ""}`], sections: [{ heading: word, lines: [`${this.t("prp_rent_each_month")}: ${o.money(l.rent)}`, `${this.t("prp_rent_deposit")}: ${o.money(l.deposit)}`, `${this.t("ct_f_notice")}: ${l.notice_days}`, ...l.extras.map((x) => `${x.name}: ${o.money(x.amount)}`), l.words, ...signed(l.signed)] }] };
  }
  papers(): string {
    const o = this.o, list = o.T().papers(o.me()); if (!list.length) return ""; const key = (p: TnPaper): string => `${p.kind}-${p.id}-${p.at}`, one = list.find((p) => key(p) === this.paper);
    const rows = list.slice(0, 12).map((p) => o.row(p.kind === "year" ? `${this.t("prp_dk_year")}: ${p.at}` : this.t(TP_PAPER[p.kind]), `${o.date(p.day)}${p.kind === "receipt" ? ` · ${o.money(o.T().receipt(o.me(), p.id)!.amount)}` : ""}`, o.btn(`tp:paper:${key(p)}`, this.t("gl_open_view"))));
    if (!one) return o.card("papers", this.t("hom_papers"), o.ul(rows));
    const d = this.doc(one); return o.card("papers", this.t("hom_papers"), `<div class="mask" role="status"><p><strong>${o.esc(d.title)}</strong></p>${d.about.map((x) => `<p dir="auto">${o.esc(x)}</p>`).join("")}${d.sections.map((s) => `${s.heading !== d.title ? `<p><strong dir="auto">${o.esc(s.heading)}</strong></p>` : ""}${s.table ? o.ul(s.table.rows.map((r) => { const x = r.map((c) => (typeof c === "string" ? c : c.text)); return one.kind === "receipt" ? o.row(`${x[0]} – ${x[1]}`, "", o.tag(x[2]!)) : o.row(`${x[0]}: ${x[1]}`, x[2]!); })) : ""}${(s.lines ?? []).slice(one.kind === "receipt" ? 1 : 0).map((x) => `<p dir="auto">${o.esc(x)}</p>`).join("")}`).join("")}${one.kind === "receipt" ? copyFieldHtml(o.t, { name: this.t("sch_code_f"), value: o.T().receipt(o.me(), one.id)!.code, ltr: true }) : ""}${outputsHtml(o.t, o.esc, "tp:out")}${o.btn("tp:paper:", this.t("gr_close"))}</div>${o.ul(rows)}`);
  }

  /** Asking before changing something: the answer, with what to keep to, stays with the home. */
  wishes(l: LetLease): string {
    const o = this.o, D = o.D?.(); if (!D || o.H().state(l) !== "running") return ""; const list = D.wishesOf(o.me(), l.id);
    return o.card("wishes", this.t("prp_dk_wishes"), `${this.note("prp_dk_wish_note")}${list.length ? o.ul(list.map((x) => o.row(x.what, x.words || o.date(x.day), x.state === "asked" ? (x.person === o.me() ? o.btn(`tp:wback:${x.id}`, this.t("dv_take_back"), "secondary", !o.online()) : o.tag(this.t("prp_dk_waits"))) : o.tag(this.t(x.state === "yes" ? "prp_dk_yes" : "prp_dk_no"))))) : ""}${o.box("wish", "prp_dk_wish_f", this.t("prp_dk_wish_eg"))}${o.btn("tp:wish", this.t("bd_ask"), "secondary", !o.online())}`);
  }
  house(): string {
    const o = this.o, l = o.D?.().papersFor(o.me()) ?? []; return !l.length ? "" : o.card("house", this.t("prp_dk_house"), l.map((x) => `<article class="mask"><p><strong dir="auto">${o.esc(x.title)}</strong></p>${x.text ? `<p dir="auto">${o.esc(x.text)}</p>` : ""}<p class="note">${o.esc(o.date(x.day))}</p>${x.file ? o.btn(`tp:hfile:${x.id}`, this.t("gl_open_view")) : ""}</article>`).join(""));
  }
  /** What whoever comes should know; on this job only. */
  entry(): string { return `${this.o.box("tentry", "prp_dk_entry", this.t("prp_dk_entry_eg"), ` maxlength="${PROPERTY.desk.entry_most}"`)}${this.note("prp_dk_entry_note")}`; }

  // ---- a report ----
  /** Photos chosen for a new report. The sample button stands in for a camera and says so. */
  picker(): string { const n = this.photos.length; return `<p class="note">${this.e("hom_photos_note", { n: TNR.photos.most })}</p>${this.strip(this.photos, true)}${n >= TNR.photos.most ? "" : `<label class="secondary tp-pick" for="tphoto"><span>${this.e("bd_add")}</span><input id="tphoto" type="file" accept="image/png,image/jpeg,image/webp" multiple></label>${this.o.btn("tp:sample", this.t("emk_fi_sample_photo"))}`}`; }
  private strip(list: readonly string[], mine = false, went = true): string { return !list.length ? "" : `<div class="tp-photos">${list.map((x, i) => `<figure><button class="tp-shot" data-act="tp:big:${mine ? "new" : "job"}-${i}" aria-expanded="${this.big === `${mine ? "new" : "job"}-${i}`}">${pictureHtml(x, this.t("prp_photo_n", { n: i + 1 }), "4 / 3")}</button>${mine ? this.o.btn(`tp:drop:${i}`, this.t("ex_remove")) : uploadHtml(this.t("prp_photo_n", { n: i + 1 }), went ? 100 : 0, went ? "accepted" : "queued", this.o.t)}</figure>`).join("")}</div>`; }
  job(j: LcJob): string {
    const o = this.o, off = o.T().times[j.id], wait = (j.state === "new" || (j.state === "given" && !j.visit?.yes)); if (o.online()) this.went.add(j.id); const shots = this.strip(j.photos, false, this.went.has(j.id)); if (!wait) return shots + (j.state === "closed" ? "" : this.pen(j.id));
    const list = off ? `${o.ul(off.list.map((x) => o.row(`${o.when(x.from)} – ${o.clock(x.to)}`, "")))}${o.btn(`tp:notimes:${j.id}`, this.t("hom_times_back"))}` : "";
    const more = (off?.list.length ?? 0) >= TNR.times.most ? "" : `${o.box("tday", "sc_f_day", o.H().today(), TNR_NUM)}<div class="tp-two">${o.box("tfrom", "acl_f_from", "9:00", TNR_NUM)}${o.box("tto", "acl_f_to", "12:00", TNR_NUM)}</div>${o.btn(`tp:time:${j.id}`, this.t("ex_add_line"))}`;
    return `${shots}<details class="tp-times"${off || o.f["tday"] ? " open" : ""}><summary>${this.e("hom_times")}</summary>${this.note("hom_times_note")}${list}${more}</details>${this.pen(j.id)}`;
  }

  // ---- the building ----
  building(): string {
    const o = this.o, T = o.T(), me = o.me(), l = o.lease(); if (!l) return this.note("hom_none"); const seen = T.noticesFor(me), sp = T.spaces(me, o.g());
    const news = o.card("news", this.t("of_page_dev_notices"), seen.length ? seen.map((x) => `<article class="mask${x.kind === "urgent" ? " tp-now" : ""}"><p><strong dir="auto">${o.esc(x.title)}</strong>${x.kind === "urgent" ? ` ${o.tag(this.t("of_prio_urgent"))}` : ""}</p><p dir="auto">${o.esc(x.text)}</p><p class="note">${o.esc(o.date(x.day))} – ${o.esc(o.date(x.until))}</p>${x.seen ? "" : o.btn(`tp:saw:${x.id}`, this.t("vt_read"))}</article>`).join("") : this.note("hom_nothing"));
    const rooms = !sp.length ? "" : o.card("spaces", this.t("prp_shared_spaces"), `${this.note("hom_space_note")}${sp.map((s) => `<div class="mask"><p><strong dir="auto">${o.esc(s.name)}</strong></p>${this.note("hom_space_most", { n: s.most_hours })}${s.taken.length ? o.ul(s.taken.map((b) => o.row(`${o.when(b.from)} – ${o.clock(b.to)}`, this.t(b.mine ? "hom_space_mine" : "bo_taken"), b.mine ? o.btn(`tp:unbook:${b.mine}`, this.t("of_cancel"), "secondary", !o.online()) : ""))) : ""}${o.f["space"] !== s.id ? o.btn(`tp:pick:${s.id}`, this.t("bo_book"), "secondary", !o.online()) : `${o.box("sday", "sc_f_day", o.H().today(), TNR_NUM)}<div class="tp-two">${o.box("sfrom", "acl_f_from", "9:00", TNR_NUM)}${o.box("sto", "acl_f_to", "12:00", TNR_NUM)}</div>${o.btn(`tp:book:${s.id}`, this.t("bo_book"), "primary", !o.online())}`}</div>`).join("")}`);
    return news + this.house() + this.events() + o.card("write", this.t("prp_ht_home"), this.pen("")) + rooms;
  }

  events(): string {
    const o = this.o, l = o.T().eventsFor(o.me()), most = TNR.events.people_most; if (!l.length) return "";
    return o.card("events", this.t("bo_f_event"), `${l.map((x) => `<article class="mask"><p><strong dir="auto">${o.esc(x.title)}</strong></p><p>${o.esc(`${o.when(x.from)} – ${o.clock(x.to)}`)}</p><p dir="auto">${o.esc(x.text)}</p><p>${this.e("prp_e_n", { n: x.people })}</p>${x.mine ? `<p role="status">${this.e("hom_ev_mine", { n: x.mine })}</p>${o.btn(`tp:come:${x.id}:0`, this.t("hom_ev_not"), "secondary", !o.online())}` : `<label class="mfield" for="ev_${x.id}"><span>${this.e("hom_ev_how")}</span><select id="ev_${x.id}" data-order="fixed" data-why="numbered">${Array.from({ length: most }, (_, i) => `<option value="${i + 1}"${o.f[`ev_${x.id}`] === String(i + 1) ? " selected" : ""}>${i + 1}</option>`).join("")}</select></label>${o.btn(`tp:come:${x.id}:`, this.t("hom_ev_come"), "primary", !o.online())}`}</article>`).join("")}${this.note("hom_ev_note")}`);
  }
  /** Insurance of the tenant's own things: a price from the insurer, or their own shown. Nothing is needed and nothing is ticked in advance. */
  things(l: LetLease): string {
    const o = this.o, L = o.L?.(), me = o.me(), c = L?.covers.filter((x) => x.lease === l.id && x.kind === "things" && x.for === me).at(-1), p = o.T().proofs.find((x) => x.person === me && x.lease === l.id), q = c?.offer; if (o.H().state(l) !== "running") return "";
    const buy = !L ? "" : !L.coverOn() ? this.note("dp_x_coming_soon") : c && c.state !== "refused" && c.state !== "ended" ? `${q ? o.ul([o.row(this.t("fa_f_insurer"), "", o.tag(q.insurer)), o.row(this.t("gl_ev_month"), "", o.tag(o.money(q.price))), o.row(this.t("of_col_what"), q.covers)]) : ""}${c.state === "covered" ? `<p role="status">${this.e("prp_covered", { from: o.date(c.from!), to: o.date(c.to!) })}</p>` : c.state === "offered" ? o.btn(`tp:cover:${c.id}`, this.t("prp_take_cover"), "primary", !o.online()) : `<p role="status">${this.e("hom_ins_wait")}</p>`}` : `${c?.why ? `<p dir="auto">${o.esc(c.why)}</p>` : ""}${o.btn("tp:insure", this.t("prp_ask_price"), "secondary", !o.online())}`;
    const own = p ? `${o.ul([o.row(p.insurer, `${this.t("gl_f_until")}: ${o.date(p.until)}`, o.btn("tp:unproof", this.t("ex_remove"), "secondary", !o.online()))])}` : `<details class="tp-times"${o.f["icname"] || o.f["icuntil"] ? " open" : ""}><summary>${this.e("hom_ins_have")}</summary>${this.note("hom_ins_rule")}${o.box("icname", "fa_f_insurer", `${this.t("fa_f_insurer")} A`)}${o.box("icuntil", "gl_f_until", `${Number(o.H().today().slice(0, 4)) + 1}-01-31`, TNR_NUM)}${o.btn("tp:proof", this.t("acl_save"), "secondary", !o.online())}</details>`;
    return o.card("things", this.t("hom_ins"), `${this.note("prp_cover_rule")}${buy}${own}`);
  }

  // ---- acts ----
  private window(day: string, from: string, to: string): { from: number; to: number } | null { const d = (this.o.f[day] ?? "").trim(), hour = (x: string): number => { const m = /^\s*(\d{1,2})(?::00)?\s*$/.exec(this.o.f[x] ?? ""); return m ? Number(m[1]) : NaN; }, a = hour(from), b = hour(to); return /^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && [a, b].every((x) => Number.isInteger(x) && x >= 0 && x <= 24) && a < b ? { from: this.o.seconds(d, a), to: this.o.seconds(d, b) } : null; }
  private clear(...k: string[]): void { for (const x of k) delete this.o.f[x]; }
  act(rest: string): void {
    const o = this.o, [k = "", v = "", x = ""] = rest.split(":"), T = o.T(), me = o.me(), l = o.lease(), on = o.online();
    if (k === "write") { this.job_ = v || null; this.draft = ""; this.warn = []; return; } if (k === "back") { this.leave(); return; }
    if (k === "ch") { if (v === "edit") this.warn = []; else if ((v === "send" || v === "sendmasked") && l && this.job_ !== undefined) { const r = this.C.write(me, l.id, this.job_, this.draft, o.t, on, v === "sendmasked"); this.warn = r.why === "masked" ? r.found ?? [] : []; if (r.ok) this.draft = ""; else if (r.why === "not_allowed") o.said(r); } return; }
    if (k === "big") { this.big = this.big === v ? "" : v; return; } if (k === "drop") { this.photos.splice(Number(v), 1); return; } if (k === "paper") { this.paper = v; return; } if (k === "pick") { o.f["space"] = o.f["space"] === v ? "" : v; return; }
    if (k === "sample") { if (this.photos.length < TNR.photos.most) this.photos.push(tpSample()); return; }
    if (k === "out") { const p = T.papers(me).find((x) => `${x.kind}-${x.id}-${x.at}` === this.paper); if (p && (OUTPUT_KINDS as readonly string[]).includes(v)) deliverOutput(this.doc(p), v as OutputKind); return; }
    if (!l) return;
    if (k === "pay" && on) { const r = T.pay(me, l.id, this.cash("tpay")); if (r.ok) this.clear("tpay"); else o.said(r); }
    else if (k === "auto" && on) { const r = T.askStanding(me, l.id, this.cash("tmost")); if (r.ok) this.clear("tmost"); else o.said(r); }
    else if (k === "autoend" && on) o.said(T.endStanding(me, l.id)); else if (k === "skip") o.said(T.leaveOut(me, l.id, v));
    else if (k === "split" && on) { const parts = l.tenants.map((person, i) => ({ person, bp: ckParseAmount(o.f[`tpart${i}`] ?? "", 2) ?? NaN })); if (o.said(T.split(me, l.id, parts), "hom_split_sent")) this.clear(...l.tenants.map((_, i) => `tpart${i}`)); }
    else if (k === "syes" && on) o.said(T.splitYes(me, l.id, true)); else if (k === "sno" && on) o.said(T.splitYes(me, l.id, false));
    else if (k === "time") { const w = this.window("tday", "tfrom", "tto"), old = T.times[v]?.list ?? []; if (o.said(w ? T.offerTimes(v, me, [...old, w]) : { ok: false, why: "typed" })) this.clear("tday", "tfrom", "tto"); }
    else if (k === "notimes") o.said(T.offerTimes(v, me, [])); else if (k === "saw") T.sawNotice(v, me);
    else if (k === "book" && on) { const w = this.window("sday", "sfrom", "sto"); if (o.said(w ? T.book(me, o.g(), v, w.from, w.to) : { ok: false, why: "typed" })) this.clear("sday", "sfrom", "sto", "space"); }
    else if (k === "come" && on) { if (o.said(T.come(me, v, x === "0" ? 0 : Number(o.f[`ev_${v}`] || 1)))) this.clear(`ev_${v}`); }
    else if (k === "insure" && on && o.L) o.said(o.L().askCover(me, "things", l.id), "hom_ins_wait"); else if (k === "cover" && on && o.L) o.said(o.L().takeCover(me, v, o.L().print(v)), "hom_ins_wait");
    else if (k === "proof" && on) { if (o.said(T.showProof(me, l.id, o.f["icname"] ?? "", (o.f["icuntil"] ?? "").trim()))) this.clear("icname", "icuntil"); } else if (k === "unproof" && on) o.said(T.dropProof(me, l.id));
    else if (k === "wish" && on && o.D) { if (o.said(o.D().ask(me, l.id, o.f["wish"] ?? ""), "prp_dk_waits")) this.clear("wish"); } else if (k === "wback" && on && o.D) o.said(o.D().takeBack(me, v));
    else if (k === "hfile") { const p = o.D?.().papersFor(me).find((z) => z.id === v)?.file; if (p) saveFile(p.name, p.type, p.data); }
    else if (k === "set") o.X?.().tick(me, l, v as HsService); else if ((k === "ptyes" || k === "ptno") && on && o.X) o.said(o.X().join(me, l, k === "ptyes"));
    else if (k === "unbook" && on) o.said(T.unbook(me, o.g(), v));
  }
  /** The files a person chose; each is checked and made small on the device before it joins the report. */
  files(list: ArrayLike<Blob>): void { const o = this.o; for (const f of Array.from(list).slice(0, TNR.photos.most - this.photos.length)) tpPhoto(f, (src) => { if (src && this.photos.length < TNR.photos.most) this.photos.push(src); else if (!src) o.said({ ok: false, why: "photos" }); o.redraw(); }); }
}
/** A drawn picture that stands in for a camera in the emulator: a pipe with a drop, no words. */
export function tpSample(): string {
  const c = document.createElement("canvas"); c.width = 320; c.height = 240; const g = c.getContext("2d"); if (!g) return ""; const s = getComputedStyle(document.documentElement), col = (n: string): string => s.getPropertyValue(n).trim() || "currentColor";
  g.fillStyle = col("--bg-subtle"); g.fillRect(0, 0, 320, 240); g.fillStyle = col("--border-strong"); g.fillRect(40, 60, 170, 34); g.fillRect(176, 60, 34, 70); g.fillStyle = col("--brand-primary"); g.beginPath(); g.moveTo(193, 145); g.quadraticCurveTo(170, 185, 193, 195); g.quadraticCurveTo(216, 185, 193, 145); g.fill(); return c.toDataURL("image/webp", 0.8);
}

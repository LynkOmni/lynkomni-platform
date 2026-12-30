/** Who a booking is for (LynkBooking section 8; catalog/details.v1.json): the details a service needs before it can be booked, on one page for every service,
 *  and the same details under the booking afterwards, where they can be changed and a document can still be added. A later part of LynkBooking's page.
 *  A document's number, country and last day are only asked, never looked up or compared: the document itself is looked at at the border or the desk.
 *  Nothing here goes into an event or into the booking's own record. Words bc_who_, bc_f_ (web/bookcust), bo_ (web/office). */
import type { BcLook } from "./bookcust.js";
import { bkDay } from "./booklive.js";
import { DETAILS } from "./details.generated.js";
import { noticeHtml } from "./errorbox.js";

export type WdSvc = keyof typeof DETAILS.services;
export interface WdPerson { given: string; family: string; y: string; m: string; d: string; nat: string; /** The document for a border, or the driver's licence. */ kind: "passport" | "id"; no: string; from: string; ey: string; em: string; ed: string; later: boolean; /** The document lies in the cloud; here is only the end of its number. */ short?: boolean }
/** What this booking needs: how many people, the children last, over a border or not, and until which day a document must be good. */
export interface WdNeed { svc: WdSvc; n: number; kids: number; border: boolean; /** A vehicle that needs a licence, or that comes along on a boat. */ vehicle: boolean; first: string; until: string }
export interface WdSet { people: WdPerson[]; /** The other names of a group, one on each line. */ names: string; names_later: boolean; /** The country of the phone number. */ land: string; tel: string; tel_ok: boolean; mail: string; mail_ok: boolean; plate: string; arrive: string; occasion: string; what: string; note: string }
export interface WdHost { look: () => BcLook; today: () => string; online: () => boolean; countries: () => { v: string; w: string }[]; phone: (id: string, label: string, digits: string, tried: boolean) => string; email: (id: string, label: string, text: string, tried: boolean) => string; /** A phone number to show back, with its country. */ tel: (digits: string, land: string) => string; /** What the person's own account holds, filled in only when they ask for it. */ account: () => { given: string; family: string; born: string; land: string; tel: string; mail: string } | null; /** The details go to the cloud, which keeps them for this booking. */ save?: (id: string, x: { need: WdNeed; set: WdSet }) => void }
interface WdRow { lead: string; each?: boolean; always?: readonly string[]; border?: readonly string[]; vehicle?: readonly string[]; ask: readonly string[] }
export type WdWhy = "name" | "born" | "age" | "nat" | "no" | "from" | "until" | "old";

const wdRow = (s: WdSvc): WdRow => DETAILS.services[s];
export const wdPerson = (): WdPerson => ({ given: "", family: "", y: "", m: "", d: "", nat: "", kind: "passport", no: "", from: "", ey: "", em: "", ed: "", later: false });
export const wdSet = (): WdSet => ({ people: [], names: "", names_later: false, land: "", tel: "", tel_ok: false, mail: "", mail_ok: false, plate: "", arrive: "unknown", occasion: "", what: "", note: "" });
/** Everything asked for this booking. */
export function wdFields(n: WdNeed): Set<string> { const r = wdRow(n.svc); return new Set([...(r.always ?? []), ...(n.border ? r.border ?? [] : []), ...(n.vehicle ? r.vehicle ?? [] : []), ...r.ask]); }
export const wdGroup = (n: WdNeed): boolean => !!wdRow(n.svc).each && n.n >= DETAILS.group_from;
/** How many people fill in their own part: everyone, only the one who leads, or the leader of a group whose other names are a list. */
export const wdCount = (n: WdNeed): number => (wdRow(n.svc).each && !wdGroup(n) ? Math.max(1, n.n) : 1);
const wdDate = (y: string, m: string, d: string): string => { const x = y && m && d ? `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}` : ""; return x && bkDay(x, 0) === x ? x : ""; };
const wdNo = (s: string): string => s.replace(/[\s-]/g, "").toUpperCase();
/** Whole years on a day. */
export function wdAge(born: string, on: string): number { return Number(on.slice(0, 4)) - Number(born.slice(0, 4)) - (on.slice(5) < born.slice(5) ? 1 : 0); }
/** The first thing to put right with one person; null when their part is complete. `child`: they travel on a child's ticket. */
export function wdWhy(p: WdPerson, need: WdNeed, today: string, child: boolean): WdWhy | null {
  const f = wdFields(need); if (!p.given.trim() || !p.family.trim()) return "name";
  if (f.has("born")) { const b = wdDate(p.y, p.m, p.d); if (!b || b > today) return "born"; if (need.kids || child) { const a = wdAge(b, need.first); if (child !== a < DETAILS.child_under) return "age"; } }
  if (f.has("nat") && !p.nat) return "nat"; if ((!f.has("doc") && !f.has("licence")) || p.later || p.short) return null;
  if (!new RegExp(`^[A-Z0-9]{${DETAILS.licence_from},20}$`).test(wdNo(p.no))) return "no"; if (!p.from) return "from"; const e = wdDate(p.ey, p.em, p.ed); return !e ? "until" : e < need.until ? "old" : null;
}
/** The other names of a group: how many there are, and the first line that is not a whole name. */
export function wdNames(text: string): { names: string[]; bad: number } { const names = text.split(/\r?\n/).map((x) => x.replace(/[\t,]/g, " ").replace(/\s+/g, " ").trim()).filter(Boolean); return { names, bad: names.findIndex((x) => x.split(" ").length < 2 || /\d/.test(x)) + 1 }; }
/** Complete enough to book. What may come later never holds a booking up. */
export function wdReady(s: WdSet, need: WdNeed, today: string): boolean {
  const n = wdCount(need), f = wdFields(need), g = wdNames(s.names); if (!s.tel_ok || !s.mail_ok || (f.has("plate") && wdNo(s.plate).length < 2)) return false;
  if (wdGroup(need) && !s.names_later && (g.bad || g.names.length !== need.n - 1)) return false;
  return Array.from({ length: n }, (_, i) => s.people[i] ?? wdPerson()).every((p, i) => !wdWhy(p, need, today, wdChild(need, i)));
}
const wdChild = (n: WdNeed, i: number): boolean => wdCount(n) > 1 && i >= n.n - n.kids;
/** Still to add before the day: people without a document, and names of a group. */
export function wdOpen(s: WdSet, need: WdNeed): { docs: number; names: boolean } { const f = wdFields(need); return { docs: f.has("doc") || f.has("licence") ? s.people.slice(0, wdCount(need)).filter((p) => p.later).length : 0, names: wdGroup(need) && s.names_later }; }

export type WdAsked = { do: "go"; act: string } | { do: "saved"; id: string } | { do: "back"; id: string } | null;
export class WhoPart {
  /** What is typed now; it stays for the next booking of this visit, without documents. */
  S = wdSet(); /** The page that is open: the step that waits for it, or the booking whose details are changed. */ at: { act: string; id: string; need: WdNeed; tried: boolean } | null = null;
  kept = new Map<string, { need: WdNeed; set: WdSet }>();
  constructor(private h: WdHost) {}
  private get k(): BcLook { return this.h.look(); }
  private t = (w: string, v?: Record<string, string | number>): string => this.k.t(w, v);
  /** Before the step that books: true when the details are asked first. */
  first(act: string, need: WdNeed): void { this.at = { act, id: "", need, tried: false }; this.S = structuredClone(this.S); for (const p of this.S.people) Object.assign(p, { no: "", from: "", ey: "", em: "", ed: "", later: false, short: false }); Object.assign(this.S, { names: "", names_later: false, plate: "", arrive: "unknown", occasion: "", what: "", note: "" }); this.fill(); }
  /** The details belong to this booking from now on. */
  keep(id: string, x: { need: WdNeed; set: WdSet }): void { this.kept.set(id, structuredClone(x)); this.h.save?.(id, x); }
  /** What the cloud has, for every booking of this person. */
  got(l: readonly { booking: string; need: WdNeed; set: WdSet }[]): void { for (const x of l) this.kept.set(x.booking, { need: x.need, set: { ...wdSet(), ...x.set, tel_ok: true, mail_ok: true, people: x.set.people.map((p) => ({ ...wdPerson(), ...p })) } }); }
  private fill(): void { const n = wdCount(this.at!.need); while (this.S.people.length < n) this.S.people.push(wdPerson()); }

  // ---- small parts
  private btn(act: string, word: string, kind: "primary" | "secondary" = "secondary", net = false): string { const e = this.k.esc, off = net && !this.h.online(); return `<button type="button" class="${kind}" data-act="wd:${e(act)}"${off ? ` disabled data-why="${e(this.t("bc_offline"))}"` : net ? " data-wait" : ""}>${e(word)}</button>`; }
  private pick(id: string, label: string, value: string, list: readonly { v: string; w: string }[], order: string, bad = false): string { const e = this.k.esc; return `<label class="bc-f" for="wd${id}"><span>${e(label)}</span><select id="wd${id}" data-in="wd:${id}" ${order}${bad ? ' aria-invalid="true"' : ""}>${list.map((x) => `<option value="${e(x.v)}"${x.v === value ? " selected" : ""}${x.v ? "" : ' data-place="first"'}>${e(x.w)}</option>`).join("")}</select></label>`; }
  private text(id: string, label: string, value: string, hint: string, more: string, bad = false): string { const e = this.k.esc; return `<label class="bc-f" for="wd${id}"><span>${e(label)}</span><input id="wd${id}" type="text" data-in="wd:${id}" value="${e(value)}" placeholder="${e(hint)}" autocomplete="off" ${more}${bad ? ' aria-invalid="true"' : ""}></label>`; }
  /** A document's number: no example value, never remembered. */
  private secret(id: string, label: string, value: string, bad: boolean): string { const e = this.k.esc; return `<label class="bc-f" for="wd${id}"><span>${e(label)}</span><input id="wd${id}" type="text" data-in="wd:${id}" value="${e(value)}" dir="ltr" autocomplete="off" autocapitalize="characters" spellcheck="false" data-sensitive data-recents="off"${bad ? ' aria-invalid="true"' : ""}></label>`; }
  private area(id: string, label: string, value: string, hint: string): string { const e = this.k.esc; return `<label class="bc-f" for="wd${id}"><span>${e(label)}</span><textarea id="wd${id}" rows="3"${id === "names" ? "" : ' maxlength="500"'} data-in="wd:${id}" data-unsaved="off" placeholder="${e(hint)}">${e(value)}</textarea></label>`; }
  private tick(id: string, on: boolean, word: string): string { return `<div class="bc-needs"><label><input type="checkbox" data-in="wd:${id}"${on ? " checked" : ""}><span>${this.k.esc(word)}</span></label></div>`; }
  private day(id: string, label: string, v: readonly [string, string, string], years: readonly number[], bad: boolean): string {
    const { esc, num } = this.k, none = { v: "", w: "–" }, size = 'data-order="fixed" data-why="time_size"', months = Array.from({ length: 12 }, (_, i) => ({ v: String(i + 1), w: new Intl.DateTimeFormat(this.k.locale, { month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2024, i, 15))) })), key = id.split("."), a = key.pop()!, f = key.join(".") + ".";
    return `<p class="fv-lab" id="wdl${esc(id)}">${esc(label)}</p><div class="fv-born" role="group" aria-labelledby="wdl${esc(id)}">${this.pick(`${f}${a}d`, "", v[0], [none, ...Array.from({ length: 31 }, (_, i) => ({ v: String(i + 1), w: num(i + 1) }))], size, bad)}${this.pick(`${f}${a}m`, "", v[1], [none, ...months], size, bad)}${this.pick(`${f}${a}y`, "", v[2], [none, ...years.map((y) => ({ v: String(y), w: String(y) }))], size, bad)}</div>`;
  }
  private lead(need: WdNeed): string { const l = wdRow(need.svc).lead; return this.t(({ you: "bc_who_name", traveller: "bc_f_who", driver: "bc_who_l_driver", guest: "bc_who_l_guest", other: "bc_who_l_other" } as Record<string, string>)[l]!); }
  private title(need: WdNeed): string { return wdRow(need.svc).each && need.n > 1 ? this.t("bc_f_who") : this.t("bc_who_l_you"); }

  // ---- the page
  html(): string {
    const at = this.at; if (!at) return ""; const { esc, num } = this.k, S = this.S, { need, tried } = at, f = wdFields(need), n = wdCount(need), y0 = Number(this.h.today().slice(0, 4)), own = this.h.account();
    const card = (i: number): string => {
      const p = S.people[i]!, child = wdChild(need, i), why = tried ? wdWhy(p, need, this.h.today(), child) : null, id = `p.${i}`, one = n === 1, off = !p.given.trim() ? "given" : "family", lic = f.has("licence"), word = one ? (wdRow(need.svc).each && need.n > 1 ? this.t("bc_who_l_group") : this.lead(need)) : this.t(child ? "bc_who_child" : wdRow(need.svc).lead === "traveller" ? "bc_pax" : "bc_who_adult", { n: num(child ? i - (need.n - need.kids) + 1 : i + 1) });
      const box = `${lic ? "" : this.pick(`${id}.kind`, this.t("bc_who_doc"), p.kind, [{ v: "passport", w: this.t("bc_f_pass") }, { v: "id", w: this.t("bc_who_id") }], 'data-order="fixed" data-why="most_used"')}${this.secret(`${id}.no`, this.t(lic ? "bc_who_lic_no" : "bc_who_no"), p.no, why === "no")}${this.pick(`${id}.from`, this.t("bc_f_pass_from"), p.from, [{ v: "", w: "–" }, ...this.h.countries()], 'data-order="alpha"', why === "from")}${this.day(`${id}.e`, this.t("bc_f_pass_until"), [p.ed, p.em, p.ey], Array.from({ length: lic ? 31 : 16 }, (_, q) => y0 + q), why === "until" || why === "old")}`;
      const paper = f.has("doc") || lic ? `<section class="fv-pass"><h3 class="bc-g">${esc(this.t(lic ? "bc_who_lic" : "bc_who_papers"))}</h3><p class="bc-sub">${esc(this.t(lic ? "bc_who_lic_how" : "bc_who_papers_how"))}</p>${p.later ? "" : p.short ? `<p>${esc(this.t("bc_who_end", { n: p.no }))}</p><div class="bc-acts">${this.btn(`paper:${i}`, this.t("bc_who_change"))}</div>` : box}${this.tick(`${id}.later`, p.later, this.t("bc_who_later"))}</section>` : "";
      const say = !why ? "" : why === "name" ? noticeHtml(this.t, { level: "error", text: this.t("bo_why_name"), how: this.t("bc_who_fill"), field: `wd${id}.${off}` }) : why === "age" ? noticeHtml(this.t, { level: "error", text: this.t("bc_who_age"), how: this.t("bc_who_age_how"), field: `wd${id}.bd` }) : why === "no" ? noticeHtml(this.t, { level: "error", text: this.t("bc_who_no_bad"), how: this.t("fd_type_again"), field: `wd${id}.no` }) : why === "old" ? noticeHtml(this.t, { level: "error", text: this.t(lic ? "bc_who_lic_old" : "bc_who_old"), how: this.t("bc_who_new"), field: `wd${id}.ed` }) : noticeHtml(this.t, { level: "error", text: this.t("bc_f_pick_it", { what: this.t({ born: "bc_f_born", nat: "bc_f_nat", from: "bc_f_pass_from", until: "bc_f_pass_until" }[why]) }), how: "", field: `wd${id}.${{ born: "bd", nat: "nat", from: "from", until: "ed" }[why]}` });
      return `<fieldset class="bc-card fv-p"${why ? " data-bad" : ""}><legend class="bc-g">${esc(word)}</legend>${!i && own && !p.given && !p.family ? `<div class="bc-acts">${this.btn("mine", this.t("bc_who_mine"))}</div>` : ""}${this.text(`${id}.given`, this.t("bc_who_given"), p.given, "Maria", 'autocapitalize="words" data-names="off"', why === "name" && off === "given")}${this.text(`${id}.family`, this.t("bc_who_family"), p.family, "Silva", 'autocapitalize="words" data-names="off"', why === "name" && off === "family")}${f.has("doc") || lic ? `<p class="bc-sub">${esc(this.t("bc_who_as"))}</p>` : ""}${f.has("born") ? this.day(`${id}.b`, this.t("bc_f_born"), [p.d, p.m, p.y], Array.from({ length: 111 }, (_, q) => y0 - q), why === "born" || why === "age") : ""}${f.has("nat") ? this.pick(`${id}.nat`, this.t("bc_f_nat"), p.nat, [{ v: "", w: "–" }, ...this.h.countries()], 'data-order="alpha"', why === "nat") : ""}${paper}${say}</fieldset>`;
    };
    const g = wdNames(S.names), all = need.n - 1, gbad = tried && !S.names_later && (g.bad || g.names.length !== all), group = wdGroup(need) ? `<section class="bc-card"${gbad ? " data-bad" : ""}><h2 class="bc-g">${esc(this.t("bc_who_others"))}</h2>${S.names_later ? "" : this.area("names", this.t("bc_f_g_names"), S.names, "Maria Silva\nDaniel Otieno")}${this.tick("names_later", S.names_later, this.t("bc_who_later"))}${gbad ? noticeHtml(this.t, { level: "error", text: g.names.length !== all ? this.t("bc_f_g_count", { n: num(g.names.length), all: num(all) }) : this.t("bc_f_g_line", { n: num(g.bad) }), how: this.t("fd_type_again"), field: "wdnames" }) : ""}</section>` : "";
    const pbad = tried && f.has("plate") && wdNo(S.plate).length < 2, plate = f.has("plate") ? `<section class="bc-card"${pbad ? " data-bad" : ""}><h2 class="bc-g">${esc(this.t("bc_who_vehicle"))}</h2>${this.text("plate", this.t("bc_who_plate"), S.plate, "AB 123 CD", 'dir="ltr" autocapitalize="characters" spellcheck="false"', pbad)}${pbad ? noticeHtml(this.t, { level: "error", text: this.t("bc_who_plate_no"), how: this.t("bc_who_fill"), field: "wdplate" }) : ""}</section>` : "";
    const more = ["arrive", "occasion", "what", "note"].filter((x) => f.has(x)).map((x) => (x === "arrive" ? this.pick("arrive", this.t("bc_who_arrive"), S.arrive, DETAILS.arrive.map((v) => ({ v, w: this.arrives(v) })), 'data-order="fixed" data-why="time_size"') : x === "occasion" ? this.pick("occasion", this.t("bc_who_occasion"), S.occasion, [{ v: "", w: this.t("bc_who_o_none") }, ...DETAILS.occasions.map((v) => ({ v, w: this.t(`bc_who_o_${v}`) }))], 'data-order="alpha"') : x === "what" ? this.text("what", this.t("bc_who_what"), S.what, this.t("bc_who_what_eg"), "") : this.area("note", this.t("bc_who_note"), S.note, this.t("bc_who_note_eg")))).join("");
    const reach = tried && !(S.mail_ok && S.tel_ok);
    return `<div class="bc wd"><div class="bc-head"><button type="button" class="bc-back" data-act="wd:back" aria-label="${esc(this.t("back"))}">${this.k.icon("ui-arrow-left")}</button><h1>${esc(this.title(need))}</h1></div><p class="bc-sub">${esc(this.t("bc_who_why"))}</p>${Array.from({ length: n }, (_, i) => card(i)).join("")}${group}<section class="bc-card"${reach ? " data-bad" : ""}><h2 class="bc-g">${esc(this.t("bc_who_reach"))}</h2><p class="bc-sub">${esc(this.t("bc_who_reach_how"))}</p>${this.h.email("wdmail", this.t("bc_f_mail"), S.mail, tried && !S.mail_ok)}${this.h.phone("wdtel", this.t("bc_f_phone"), S.tel, tried && !S.tel_ok)}</section>${plate}${more ? `<section class="bc-card">${more}</section>` : ""}<div class="bc-acts">${this.btn("go", this.t(at.id ? "bc_who_save" : "bc_f_continue"), "primary", true)}</div></div>`;
  }
  private arrives(v: string): string { if (v === "unknown") return this.t("bc_who_a_unknown"); if (v === "after") return this.t("bc_who_a_after"); const [a, b] = v.split("-").map((h) => new Intl.DateTimeFormat(this.k.locale, { hour: "2-digit", minute: "2-digit", timeZone: "UTC" }).format(Number(h) * 3_600_000)); return `${a} – ${b}`; }

  // ---- under the booking
  under(b: { id: string; state: string }): string {
    const x = this.kept.get(b.id); if (!x) return ""; const { esc, num } = this.k, s = x.set, f = wdFields(x.need), may = ["held", "asked", "confirmed"].includes(b.state), open = wdOpen(s, x.need), names = s.people.slice(0, wdCount(x.need)), li = (a: string, v: string): string => (v ? `<div><dt>${esc(a)}</dt><dd data-names="off">${esc(v)}</dd></div>` : "");
    const paper = (p: WdPerson): string => (!f.has("doc") && !f.has("licence") ? "" : p.later ? this.t("bc_who_none") : this.t("bc_who_end", { n: wdNo(p.no).slice(-3) }));
    return `<section class="bc-card wd-has"><h2 class="bc-g">${esc(this.t("bc_who_title"))}</h2>${may && (open.docs || open.names) ? noticeHtml(this.t, { level: "warning", text: this.t(open.names ? "bc_who_miss_names" : f.has("licence") ? "bc_who_miss_lic" : "bc_who_miss"), fix: { label: this.t("bc_who_add"), act: `wd:edit:${b.id}` } }) : ""}<ul class="wd-l">${names.map((p) => `<li><strong data-names="off">${esc(`${p.given} ${p.family}`)}</strong>${paper(p) ? `<span class="bc-sub">${esc(paper(p))}</span>` : ""}</li>`).join("")}${wdGroup(x.need) && !open.names ? `<li>${esc(this.t("bc_who_plus", { n: num(x.need.n - 1) }))}</li>` : ""}</ul><dl class="bc-sums">${li(this.t("bc_f_mail"), s.mail)}${li(this.t("bc_f_phone"), this.h.tel(s.tel, s.land))}${li(this.t("bc_who_plate"), f.has("plate") ? wdNo(s.plate) : "")}${li(this.t("bc_who_t_arrive"), f.has("arrive") && s.arrive !== "unknown" ? this.arrives(s.arrive) : "")}${li(this.t("bc_who_t_occasion"), s.occasion ? this.t(`bc_who_o_${s.occasion}`) : "")}${li(this.t("bc_who_t_what"), s.what)}${li(this.t("bc_who_t_note"), s.note)}</dl>${may ? `<div class="bc-acts">${this.btn(`edit:${b.id}`, this.t("bc_who_change"), "secondary", true)}</div>` : ""}</section>`;
  }

  act(a: string): WdAsked {
    const i = a.indexOf(":"), k = i < 0 ? a : a.slice(0, i), v = i < 0 ? "" : a.slice(i + 1), at = this.at;
    if (k === "edit") { const x = this.kept.get(v); if (x) { this.S = structuredClone(x.set); this.at = { act: "", id: v, need: x.need, tried: false }; this.fill(); } return null; } if (!at) return null;
    if (k === "paper") { const p = this.S.people[Number(v)]; if (p) Object.assign(p, { no: "", from: "", ey: "", em: "", ed: "", short: false }); return null; }
    if (k === "back") { this.at = null; return { do: "back", id: at.id }; }
    if (k === "mine") { const o = this.h.account(), p = this.S.people[0]; if (o && p) { const [y = "", m = "", d = ""] = o.born.split("-"); Object.assign(p, { given: o.given, family: o.family, y, m: String(Number(m) || ""), d: String(Number(d) || "") }); if (!this.S.mail) { this.S.mail = o.mail; this.S.mail_ok = true; } if (!this.S.tel) { this.S.land = o.land; this.S.tel = o.tel; this.S.tel_ok = true; } } return null; }
    if (k !== "go" || !this.h.online()) return null; at.tried = true; if (!wdReady(this.S, at.need, this.h.today())) return null;
    if (at.id) { this.keep(at.id, { need: at.need, set: this.S }); this.at = null; return { do: "saved", id: at.id }; }
    this.at = null; return { do: "go", act: at.act };
  }
  /** True when the page is drawn again: after a choice, never while somebody types. */
  input(f: string, v: string, on: boolean, tick: boolean): boolean {
    const [a = "", i = "", k = ""] = f.split("."), S = this.S as unknown as Record<string, string | boolean>;
    if (a === "p") { const p = this.S.people[Number(i)] as unknown as Record<string, string | boolean> | undefined, to = ({ bd: "d", bm: "m", by: "y" } as Record<string, string>)[k] ?? k; if (!p || !(to in p)) return false; p[to] = tick ? on : v.slice(0, 60); return tick; }
    if (["names_later", "names", "plate", "arrive", "occasion", "what", "note"].includes(a)) S[a] = tick ? on : v.slice(0, a === "names" ? 4000 : 500); return tick;
  }
}
export const wdOpenPart = (h: WdHost): WhoPart => new WhoPart(h);

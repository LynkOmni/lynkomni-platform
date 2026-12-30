/** What a helper does by hand on a business's own help desk (SUPPORT; claude/lynkomni-options-lynksupport.md, rows A): urgent, aside until a
 *  day, two tickets of one customer put together, another kind, language or brand, one step on several tickets, a question written down
 *  for somebody who asked in person, a ticket on paper, and who did what. Every rule is the engine's (ts/src/ownhelp.ts by_hand). Drawn
 *  inside ts/src/ownhelpview.ts, which hands in its own fields and buttons. Words: prefix ohb_. Acts are ohb:<what>:<id>. */
import { emailFieldHtml } from "./emailfield.js";
import type { EmailValue } from "./emailfield.js";
import { noticeHtml } from "./errorbox.js";
import type { Notice } from "./errorbox.js";
import type { OhAskIt, OhMany, OhTicket, OwnHelpDesk } from "./ownhelp.js";
import { SUPPORT_PLANS } from "./supportplans.generated.js";

type Opt = { value: string; label: string };
interface OhhLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; lang: string; dir: "ltr" | "rtl"; num: (n: number) => string; when: (at: number) => string; business: string }
/** The desk's own fields, so everything on it looks the same. */
/** A small form a helper can send in a ticket: the questions of the help page of that brand. */
export interface OhhForm { id: string; name: string; asks: readonly OhAskIt[] }
export interface OhhKit { btn: (act: string, key: string, cls?: string, more?: string) => string; pick: (id: string, box: string, label: string, now: string, list: readonly Opt[], first?: boolean) => string; box: (id: string, box: string, label: string, value: string, hint: string, long?: boolean) => string; toggle: (act: string, label: string, on: boolean) => string; must: (html: string, ...ids: string[]) => string; sorted: (list: readonly Opt[]) => Opt[]; name: (id: string) => string; langs: readonly string[]; brands: readonly { id: string; name: string; forms?: (lang: string) => readonly OhhForm[] }[]; langName: (x: string) => string }
export interface OhhState { tool: "" | "aside" | "merge" | "set" | "form" | "bin"; /** The ticket that is about to be merged into the open one. */ sure: string; /** Tickets ticked in a list; null: not choosing. */ pick: string[] | null; what: OhMany; to: string; why: string; /** The ready answer the text began as. */ ready: string; ask: { who: string; name: string; email: EmailValue; text: string; tried: boolean; /** The ready form it begins with. */ start: string } | null; rows: number }
export const newOhhState = (): OhhState => ({ tool: "", sure: "", pick: null, what: "solve", to: "", why: "", ready: "", ask: null, rows: 10 });
const ohhOpen = (t: OhTicket): boolean => t.step === "waiting" || t.step === "with_helper" || t.step === "for_customer";

/** The mornings a ticket can come back: the desk's own opening time, some days from now. */
export function ohhDays(D: OwnHelpDesk, now: number): number[] { const c = D.hours[0]!.cal, day = Math.floor((now + c.offset) / 1440); return [1, 2, 3, 7, 14, 30].map((n) => (day + n) * 1440 + c.open - c.offset); }
const ohhDate = (L: OhhLook, D: OwnHelpDesk, at: number): string => new Intl.DateTimeFormat(L.lang, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format((at + D.hours[0]!.cal.offset) * 60_000);
export function ohhHandHtml(L: OhhLook, K: OhhKit, D: OwnHelpDesk, h: OhhState, me: string, now: number, t: OhTicket): string {
  const mine = t.helper === me, waits = !!t.form && t.form.done === undefined, { t: w, esc } = L; if (!ohhOpen(t) || !(mine || D.may(me, "review"))) return ""; const forms = mine && !waits ? K.brands.find((b) => b.id === t.brand)?.forms?.(t.lang) ?? [] : [], twins = D.twins(me, t.id), on = (x: OhhState["tool"]): string => ` aria-expanded="${h.tool === x}"`;
  const body = h.tool === "aside" && mine ? `<p>${esc(w("ohb_aside_rule"))}</p><div class="ohv-days ohr-wide" role="group" aria-label="${esc(w("ohb_aside"))}">${ohhDays(D, now).map((x) => K.toggle(`ohb:until:${x}`, ohhDate(L, D, x), t.aside === x)).join("")}</div>`
    : h.tool === "merge" && twins.length ? `<p>${esc(w("ohb_merge_rule"))}</p><ul class="sup-list" data-order="fixed" data-why="time_size">${twins.map((x) => `<li class="sup-row sup-k"><span class="sup-title" dir="auto">${esc(x.text)}</span><span class="sup-ref"><bdi>${esc(x.ref)}</bdi></span>${h.sure === x.id ? noticeHtml(w, { level: "warning", text: w("ohb_merge_rule"), fix: { label: w("ohb_merge"), act: `ohb:merge:${x.id}` } }) : `<div class="sup-btns">${K.btn(`ohb:sure:${x.id}`, "ohb_merge")}</div>`}</li>`).join("")}</ul>`
    : h.tool === "set" ? `${D.kinds.length ? K.pick("ohbKind", "hb_kind", "ohw_kind", t.kind, [{ value: "", label: w("sud_t_general") }, ...K.sorted(D.kinds.map((k) => ({ value: k.id, label: k.name })))], false) : ""}${K.pick("ohbLang", "hb_lang", "sud_lang", t.lang, K.sorted([...new Set([t.lang, ...K.langs])].map((x) => ({ value: x, label: K.langName(x) }))), false)}${K.brands.length > 1 ? K.pick("ohbBrand", "hb_brand", "ohv_brand", t.brand, K.sorted(K.brands.map((b) => ({ value: b.id, label: b.name }))), false) : ""}`
    : h.tool === "bin" && D.mayBin(me, t.id) ? noticeHtml(w, { level: "warning", text: w("obn_rule", { days: ohhDays30(L) }), fix: { label: w("obn_title"), act: "ohv:bin" } })
    : h.tool === "form" && forms.length ? `<p>${esc(w("ohn_form_rule"))}</p><div class="sup-btns" role="group" aria-label="${esc(w("ohn_send"))}">${K.sorted(forms.map((f) => ({ value: f.id, label: f.name }))).map((f) => `<button type="button" data-act="ohb:form:${esc(f.value)}" dir="auto">${esc(f.label)}</button>`).join("")}</div>` : "";
  return `<section class="sup-card">${waits ? `<p role="status"><strong>${esc(w("ohn_wait"))}</strong> · <span dir="auto">${esc(t.form!.name)}</span></p>${mine ? `<div class="sup-btns">${K.btn("ohb:unform", "ohp_back")}</div>` : ""}` : ""}${t.aside === undefined ? "" : `<p><strong>${esc(w("ohb_aside"))}</strong> · ${esc(ohhDate(L, D, t.aside))}</p>${mine ? `<div class="sup-btns">${K.btn("ohb:until:0", "ohb_back")}</div>` : ""}`}<div class="ohv-days ohr-wide">${K.toggle("ohb:urgent", w("ohw_urgent"), t.urgent)}${t.stars === null ? K.toggle("ohb:norate", w("ohb_norate"), !!t.norate) : ""}</div><div class="sup-btns">${mine ? K.btn("ohb:tool:aside", "ohb_aside", "", t.answered === null ? ` disabled data-why="${esc(w("sud_answer_first"))}"` : on("aside")) : ""}${twins.length ? K.btn("ohb:tool:merge", "ohb_merge", "", on("merge")) : ""}${forms.length ? K.btn("ohb:tool:form", "ohn_send", "", on("form")) : ""}${K.btn("ohb:tool:set", "ohv_change", "", on("set"))}${D.mayBin(me, t.id) ? K.btn("ohb:tool:bin", "obn_title", "", on("bin")) : ""}</div>${body}</section>`;
}
/** Help articles the helper can put into the answer. */
export const ohhArticles = (L: OhhLook, K: OhhKit, D: OwnHelpDesk): string => { const live = D.articles.filter((a) => D.mayOpen(a, "customer")); return live.length ? K.pick("ohbArticle", "hb_article", "sow_l_articles", "", K.sorted(live.map((a) => ({ value: a.id, label: a.title[L.lang.split("-")[0]!] ?? Object.values(a.title)[0] ?? "" })))) : ""; };
/** One step on several tickets of a list. */
export function ohhManyHtml(L: OhhLook, K: OhhKit, D: OwnHelpDesk, h: OhhState): string {
  const { t: w, esc } = L, n = h.pick?.length ?? 0; if (!h.pick) return `<div class="sup-btns">${K.btn("ohb:several", "ohb_several")}</div>`;
  const what: readonly [OhMany, string][] = [["solve", "sud_solve"], ["wait", "sud_wait"], ["urgent", "ohv_t_urgent"], ...(D.kinds.length ? [["kind", "ohw_kind"] as [OhMany, string]] : []), ...(D.labels.length ? [["label", "ohd_label"] as [OhMany, string]] : []), ...(D.teams.length > 1 ? [["pass", "ohv_t_team"] as [OhMany, string]] : [])];
  return `<section class="sup-card" data-form><p role="status"><strong>${esc(w("ohb_chosen", { n: L.num(n) }))}</strong></p><div class="ohv-days ohr-wide" role="group" aria-label="${esc(w("ohb_several"))}">${what.map(([x, k]) => K.toggle(`ohb:what:${x}`, w(k), h.what === x)).join("")}</div>${h.what === "kind" ? K.must(K.pick("ohbTo", "hb_to", "ohw_kind", h.to, K.sorted(D.kinds.map((k) => ({ value: k.id, label: k.name })))), "ohbTo") : h.what === "label" ? K.must(K.pick("ohbTo", "hb_to", "ohd_label", h.to, K.sorted(D.labels.map((k) => ({ value: k.id, label: k.name })))), "ohbTo") : h.what === "pass" ? K.must(`${K.pick("ohbTo", "hb_to", "sul_to", h.to, K.sorted(D.teams.map((m) => ({ value: m.id, label: m.name }))))}${K.box("ohbWhy", "hb_why", "sul_reason", h.why, w("sul_note_hint"))}`, "ohbTo", "ohbWhy") : ""}
    <div class="sup-btns">${K.btn("ohb:many", "ohb_do", "sup-primary", n ? " data-send" : ` disabled data-why="${esc(w("sud_pick"))}"`)}${K.btn("ohb:several", "sul_stay")}</div></section>`;
}
/** Somebody asked at the counter: a customer the desk already knows, or a name and an email address. */
export function ohhAskHtml(L: OhhLook, K: OhhKit, D: OwnHelpDesk, h: OhhState, me: string): string {
  const A = h.ask, { t: w, esc } = L; if (!A) return ""; const known = new Map(D.tickets.filter((t) => t.name && t.customer !== me && !t.customer.startsWith("kept:") && t.way !== "api" && D.sees(me, t.id)).map((t) => [t.customer, t.name])), wrong = (bad: boolean, key: string, label: string, focus: string): string => (A.tried && bad ? noticeHtml(w, { level: "error", text: w(key), fix: { label: w(label), focus } }) : "");
  return `<section class="sup-card" data-form><h2>${esc(w("ohb_for"))}</h2><p>${esc(w("ohb_for_rule"))}</p>${D.starts.length ? K.pick("ohbStart", "hb_start", "ohn_start", A.start, [{ value: "", label: w("ohb_nothing") }, ...K.sorted(D.starts.map((x) => ({ value: x.id, label: x.name })))], false) : ""}${known.size ? K.pick("ohbWho", "hb_who", "oht_customer", A.who, [{ value: "", label: w("ohb_new_customer") }, ...K.sorted([...known].slice(-200).map(([value, label]) => ({ value, label })))], false) : ""}${A.who ? "" : `${K.must(K.box("ohbName", "hb_name", "ohv_name", A.name, "Jean"), "ohbName")}${wrong(!A.name.trim(), "sud_empty", "ohv_name", "ohbName")}${emailFieldHtml({ t: w }, { id: "ohbMail", label: w("ohr_w_email"), text: A.email.text, submitted: A.tried, dataIn: "ohb:email" })}`}
    ${K.must(K.box("ohbText", "hb_text", "ohv_text", A.text, w("sup_is_delivery_late"), true), "ohbText")}${wrong(!A.text.trim(), "sup_text_missing", "ohv_text", "ohbText")}<div class="sup-btns">${K.btn("ohb:ask", "sow_save", "sup-primary", " data-send")}${K.btn("ohb:notask", "sul_stay")}</div></section>`;
}
const ohhDays30 = (L: OhhLook): string => new Intl.NumberFormat(L.lang, { style: "unit", unit: "day", unitDisplay: "long" }).format(SUPPORT_PLANS.desk.bin.days);
// ---- who did what ----------------------------------------------------------------------------------------------------------------
const OHH_THING: readonly [RegExp, string][] = [[/^page_/, "olp_title"], [/^ticket_(removed|put_back)$/, "obn_title"], [/^person_|^people/, "sow_l_helpers"], [/^team_/, "sow_l_teams"], [/^hours_/, "ohv_hours"], [/^times?_/, "ohv_answer_in"], [/^kind_/, "ohv_kinds"], [/^ready_/, "sow_l_ready_answers"], [/^article_/, "sow_l_articles"], [/^rules?_/, "ohv_rules"], [/^guide_/, "ohg_title"], [/^label_/, "ohd_labels"], [/^field_/, "ohd_fields"], [/^section_/, "ohd_sections"], [/^report_/, "ohr_own"], [/^own_role_|^role_/, "ohx_roles"], [/^view_/, "ohw_saved"], [/^start_/, "ohn_starts"], [/^idle_/, "ohn_idle"], [/^partner_/, "oho_title"], [/^sign_in_/, "ohx_sign_in"], [/^(try_|went_live|taken_back)/, "ohp_title"], [/^data_taken/, "ohv_take"], [/^kept_from/, "oha_from"], [/^helper_away/, "oha_give"], [/^(asked_second|second_)/, "ohv_waits_yes"], [/^looked/, "ohv_work"]];
const OHH_HOW: readonly [RegExp, string][] = [[/_added$/, "ohp_new"], [/_(changed)$/, "ohp_changed"], [/_removed$/, "ohv_removed"], [/^ticket_put_back$/, "ohd_put_back"], [/_(approved|yes)$/, "ohv_approve"], [/_(no|refused)$/, "ohv_refuse"], [/_(on|live|started)$/, "ohv_on"], [/_(off|left|stopped)$/, "ohv_off"], [/_shown$/, "ohv_live"], [/_planned$/, "ohd_show_on"], [/_hidden$/, "ohv_hidden"], [/^looked$/, "ohv_open"], [/^taken_back$/, "ohp_back"]];
/** One line of the log in the reader's words. */
export function ohhLogLine(L: OhhLook, K: OhhKit, D: OwnHelpDesk, x: { by: string; what: string; id: string; why?: string }): { title: string; who: string; about: string } {
  const say = (list: readonly [RegExp, string][]): string => { const k = list.find(([r]) => r.test(x.what))?.[1]; return k ? L.t(k) : ""; }, first = (r: Record<string, string>): string => r[L.lang.split("-")[0]!] ?? Object.values(r)[0] ?? "";
  const of = D.person(x.id)?.name ?? D.left.get(x.id) ?? D.find(x.id)?.ref ?? [...D.teams, ...D.labels, ...D.fields, ...D.hours, ...D.kinds, ...D.guides, ...D.reports, ...D.starts, ...D.roles, ...D.views].find((y) => y.id === x.id)?.name ?? D.ready.find((y) => y.id === x.id)?.title ?? (D.articles.some((y) => y.id === x.id) ? first(D.articles.find((y) => y.id === x.id)!.title) : "");
  return { title: [say(OHH_THING) || L.t("ohv_setup"), say(OHH_HOW)].filter(Boolean).join(" · "), who: x.by === "company" ? L.t("ohx_sign_in") : K.name(x.by), about: [of, x.why ?? ""].filter(Boolean).join(" · ") };
}
export function ohhLogHtml(L: OhhLook, K: OhhKit, D: OwnHelpDesk, h: OhhState, me: string): string {
  const all = D.actions(me), { esc } = L; if (!all) return ""; const rows = [...all].reverse();
  return `<section class="sup-card"><h2>${esc(L.t("ohb_log"))}</h2>${rows.length ? `<ul class="sup-list" data-order="fixed" data-why="time_size">${rows.slice(0, h.rows).map((x) => { const y = ohhLogLine(L, K, D, x); return `<li class="sup-row sup-k"><span class="sup-title">${esc(y.title)}</span>${y.about ? `<span dir="auto">${esc(y.about)}</span>` : ""}<span dir="auto">${esc(y.who)} · ${esc(L.when(x.at))}</span></li>`; }).join("")}</ul>` : `<p>${esc(L.t("sud_none"))}</p>`}${rows.length > h.rows ? `<div class="sup-btns">${K.btn("ohb:more", "ohw_more")}</div>` : ""}</section>`;
}
// ---- presses ---------------------------------------------------------------------------------------------------------------------
export interface OhhHost { D: OwnHelpDesk; me: string; now: number; open: string; /** How many messages the helper has seen. */ read: number; forms: (brand: string, lang: string) => readonly OhhForm[]; say: (r: { ok: boolean; why?: string; limit?: number }, field?: { label: string; focus: string }, done?: string) => Notice }
/** One press: the message to show, and the ticket to open. null: not one of these. */
export function ohhAct(L: OhhLook, h: OhhState, H: OhhHost, act: string): { msg: Notice | null; open?: string } | null {
  const m = /^ohb:([a-z]+)(?::(.*))?$/.exec(act); if (!m) return null; const what = m[1]!, a = m[2] ?? "", { D, me, now } = H, quiet = { msg: null };
  if (what === "tool") { h.tool = h.tool === a ? "" : a as OhhState["tool"]; h.sure = ""; return quiet; }
  if (what === "norate") return { msg: H.say(D.noRating(me, H.open, !D.find(H.open)?.norate, now)) };
  if (what === "urgent") return { msg: H.say(D.setUrgent(me, H.open, !D.find(H.open)?.urgent, now)) };
  if (what === "until") { const r = D.setAside(me, H.open, Number(a), now); if (r.ok) h.tool = ""; return { msg: H.say(r) }; }
  if (what === "sure") { h.sure = a; return quiet; }
  if (what === "merge") { const ref = D.find(H.open)?.ref ?? "", r = D.merge(me, H.open, a, now); if (!r.ok) return { msg: H.say(r) }; h.tool = ""; h.sure = ""; return { msg: { level: "success", text: L.t("ohb_merged", { number: ref }) } }; }
  if (what === "several") { h.pick = h.pick ? null : []; h.to = ""; h.why = ""; return quiet; }
  if (what === "pick") { if (h.pick) h.pick = h.pick.includes(a) ? h.pick.filter((x) => x !== a) : [...h.pick, a]; return quiet; }
  if (what === "what") { h.what = a as OhMany; h.to = ""; return quiet; }
  if (what === "many") {
    const r = (h.what === "kind" || h.what === "label" || h.what === "pass") && !h.to ? { ok: false, why: "not_found" as const } : D.many(me, h.pick ?? [], h.what, h.to, h.why, now); if (!("done" in r) || !r.done) return { msg: H.say(r, { label: "sul_to", focus: "ohbTo" }) };
    if (h.what === "pass" && !r.ok && r.why === "no_reason") return { msg: { level: "error", text: L.t("sud_write_why"), fix: { label: L.t("sul_reason"), focus: "ohbWhy" } } };
    D.assign(now); h.pick = (r.left ?? []).map((x) => x.id); if (!h.pick.length) h.pick = null; return { msg: { level: r.left?.length ? "info" : "success", text: L.t("ohb_many", { n: L.num(r.done.length), m: L.num(r.left?.length ?? 0) }) } };
  }
  if (what === "form") { const T = D.find(H.open), f = H.forms(T?.brand ?? "", T?.lang ?? "").find((x) => x.id === a); if (!f) return quiet; const r = D.sendForm(me, H.open, f, now, H.read); if (r.ok) h.tool = ""; return { msg: H.say(r) }; }
  if (what === "unform") return { msg: H.say(D.dropForm(me, H.open, now)) };
  if (what === "for") { h.ask = h.ask ? null : { who: "", name: "", email: { text: "", valid: false }, text: "", tried: false, start: "" }; return quiet; }
  if (what === "notask") { h.ask = null; return quiet; }
  if (what === "ask" && h.ask) {
    const A = h.ask, old = D.tickets.filter((t) => t.customer === A.who).at(-1); A.tried = true; if (!A.text.trim() || (!A.who && (!A.name.trim() || !A.email.valid))) return quiet;
    const r = D.openFor(me, { customer: A.who || `mail-${A.email.text.trim().toLowerCase()}`, name: old?.name ?? A.name, way: old?.way ?? "email", text: A.text, lang: old?.lang ?? L.lang, ...(old ? { brand: old.brand } : {}), ...(A.start && D.starts.some((x) => x.id === A.start) ? { start: A.start } : {}) }, now); if (!r.ok) return { msg: H.say(r) };
    if (!old) D.find(r.id!)!.mail = { sure: true }; h.ask = null; D.assign(now); return { msg: { level: "success", text: L.t("sow_saved") }, open: r.id! };
  }
  if (what === "more") { h.rows += 20; return quiet; }
  return null;
}
/** Typing and choosing in these boxes. A choice of kind, language or brand counts at once. */
export function ohhInput(h: OhhState, H: OhhHost, k: string, value: string): "typed" | "chosen" | "" {
  if (k === "hb_why") { h.why = value; return "typed"; } if (k === "hb_to") { h.to = value; return "chosen"; } if (k === "hb_start" && h.ask) { const was = H.D.starts.find((x) => x.id === h.ask!.start)?.text ?? ""; if (!h.ask.text.trim() || h.ask.text === was) h.ask.text = H.D.starts.find((x) => x.id === value)?.text ?? ""; h.ask.start = value; return "chosen"; } if (k === "hb_who" && h.ask) { h.ask.who = value; return "chosen"; } if ((k === "hb_name" || k === "hb_text") && h.ask) { h.ask[k === "hb_name" ? "name" : "text"] = value; return "typed"; }
  const x = /^hb_(kind|lang|brand)$/.exec(k)?.[1]; if (!x) return ""; H.say(H.D.change(H.me, H.open, { [x]: value }, H.now)); return "chosen";
}

/** Records of the business's own that a question can be about, such as machines, rooms or cars, and handing a question to another business after the customer's yes (SUPPORT,
 *  "Bold rows" E, 2026-12-30). The rules are the engine's (ts/src/ownhelp.ts); this part only draws. Words: prefix ohz_. Drawn inside ts/src/ownhelpview.ts and ts/src/ownpageview.ts. */
import { noticeHtml } from "./errorbox.js";
import { spHas } from "./supportplan.js";
import { SUPPORT_PLANS } from "./supportplans.generated.js";
import { handleFieldHtml } from "./usernames.js";
import type { OhhKit } from "./ownhandview.js";
import type { OhSortField, OhThing, OhTicket, OwnHelpDesk } from "./ownhelp.js";

interface OhzLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; lang: string; num: (n: number) => string }
const OHZ_KIND: Readonly<Record<string, string>> = { text: "ohv_text", number: "ohd_number", day: "ohd_day", choice: "ohd_choice", yes: "ohd_yesno" };
const ohzLines = (s: string): string[] => s.split("\n").map((x) => x.trim()).filter(Boolean);
/** A chooser or a box whose label is a name the business gave. */
const ohzSelect = (L: OhzLook, id: string, box: string, name: string, now: string, list: readonly { value: string; label: string }[]): string => `<label class="sup-field" for="${id}"><span dir="auto">${L.esc(name)}</span><select id="${id}" data-in="ohv:${box}">${list.map((o) => `<option value="${L.esc(o.value)}"${o.value === now ? " selected" : ""}>${L.esc(o.label)}</option>`).join("")}</select></label>`;
const ohzValue = (L: OhzLook, f: OhSortField, v: string): string => (f.kind === "yes" ? L.t(v === "yes" ? "owp_yes" : "owp_no") : f.kind === "day" ? new Intl.DateTimeFormat(L.lang, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(Date.parse(`${v}T00:00:00Z`)) : v);

// ---- setting them up -------------------------------------------------------------------------------------------------------------
export function ohzSortForm(L: OhzLook, K: OhhKit, f: Readonly<Record<string, string>>): string {
  const { t } = L, rows = ohzLines(f["sfields"] ?? "");
  return `${K.box("ohvName", "name", "ohv_name", f["name"] ?? "", t("ohg_eg"))}${K.box("ohzFields", "sfields", "ohd_fields", f["sfields"] ?? "", `${t("ohv_name")}\n${t("ohd_day")}`, true)}${rows.map((n, i) => `${ohzSelect(L, `ohzKind${i}`, `sk_${i}`, n, f[`sk_${i}`] || "text", K.sorted(SUPPORT_PLANS.desk.things.kinds.map((k) => ({ value: k, label: t(OHZ_KIND[k]!) }))))}${f[`sk_${i}`] === "choice" ? K.box(`ohzChoices${i}`, `sc_${i}`, "ohd_choices", f[`sc_${i}`] ?? "", t("ohv_words_hint"), true) : ""}`).join("")}`;
}
export function ohzSortFill(D: OwnHelpDesk, id: string): Record<string, string> { const s = D.sorts.find((x) => x.id === id); return s ? { name: s.name, sfields: s.fields.map((x) => x.name).join("\n"), ...Object.fromEntries(s.fields.flatMap((x, i) => [[`sk_${i}`, x.kind], [`sc_${i}`, x.choices.join(", ")]])) } : {}; }
export function ohzSortOf(f: Readonly<Record<string, string>>, words: (s: string) => string[]): { name: string; fields: { name: string; kind: string; choices: string[] }[] } { return { name: f["name"] ?? "", fields: ohzLines(f["sfields"] ?? "").map((name, i) => ({ name, kind: f[`sk_${i}`] || "text", choices: words(f[`sc_${i}`] ?? "") })) }; }
export function ohzThingForm(L: OhzLook, K: OhhKit, D: OwnHelpDesk, f: Readonly<Record<string, string>>, edit: string): string {
  const { t, esc } = L, old = D.things.find((x) => x.id === edit), sort = D.sorts.find((x) => x.id === (old?.sort ?? (f["tsort"] || D.sorts[0]?.id)));
  const box = (x: OhSortField): string => { const id = `ohzF_${x.id}`, now = f[`t_${x.id}`] ?? ""; return x.kind === "choice" || x.kind === "yes" ? ohzSelect(L, id, `t_${x.id}`, x.name, now, [{ value: "", label: t("sud_pick") }, ...(x.kind === "yes" ? ["yes", "no"] : x.choices).map((c) => ({ value: c, label: ohzValue(L, x, c) }))]) : `<label class="sup-field" for="${esc(id)}"><span dir="auto">${esc(x.name)}</span><input id="${esc(id)}" data-in="ohv:t_${esc(x.id)}" aria-label="${esc(x.name)}" ${x.kind === "day" ? 'type="date" placeholder="2027-01-31"' : x.kind === "number" ? 'inputmode="decimal" placeholder="12.50"' : `placeholder="${esc(t("sud_note_hint"))}"`} value="${esc(now)}"></label>`; };
  return `${old || D.sorts.length < 2 ? "" : K.pick("ohzSort", "tsort", "ohz_sort", sort?.id ?? "", K.sorted(D.sorts.map((x) => ({ value: x.id, label: x.name }))), false)}${K.box("ohvName", "name", "ohv_name", f["name"] ?? "", `${t("ohg_eg")} 12`)}${(sort?.fields ?? []).map(box).join("")}`;
}
export const ohzThingFill = (x: OhThing): Record<string, string> => ({ name: x.name, tsort: x.sort, ...Object.fromEntries(Object.entries(x.said).map(([k, v]) => [`t_${k}`, v])) });
export const ohzThingOf = (D: OwnHelpDesk, f: Readonly<Record<string, string>>): { sort: string; name: string; said: Record<string, string> } => ({ sort: f["tsort"] || (D.sorts[0]?.id ?? ""), name: f["name"] ?? "", said: Object.fromEntries(Object.entries(f).filter(([k]) => k.startsWith("t_")).map(([k, v]) => [k.slice(2), v.trim().replace(/^(-?[0-9]+),([0-9]+)$/, "$1.$2")])) });
/** One record in a line: its kind and what is filled in. */
export function ohzSays(L: OhzLook, D: OwnHelpDesk, x: OhThing): string { const s = D.sorts.find((y) => y.id === x.sort); return [s?.name ?? "", ...(s?.fields ?? []).filter((f) => x.said[f.id]).map((f) => `${f.name}: ${ohzValue(L, f, x.said[f.id]!)}`)].filter(Boolean).join(" · "); }

// ---- on a ticket -----------------------------------------------------------------------------------------------------------------
export function ohzOnTicket(L: OhzLook, K: OhhKit, D: OwnHelpDesk, me: string, x: OhTicket, may: boolean): string {
  if (!D.things.length) return ""; const { t, esc } = L, now = D.things.find((y) => y.id === x.thing), same = D.sameThing(me, x.id), last = D.things.slice(-500), list = now && !last.includes(now) ? [now, ...last] : last; if (!may && !now) return "";
  return `<section class="sup-card">${may ? K.pick("ohzAbout", "about", "ohz_about", x.thing ?? "", [{ value: "", label: t("ohb_nothing") }, ...K.sorted(list.map((y) => ({ value: y.id, label: y.name })))], false) : `<h2>${esc(t("ohz_about"))}</h2><p dir="auto">${esc(now!.name)}</p>`}${now ? `<p dir="auto">${esc(ohzSays(L, D, now))}</p>` : ""}${same.length ? `<h2>${esc(t("ohz_same"))} ${esc(L.num(same.length))}</h2><ul class="sup-list" data-order="fixed" data-why="time_size">${same.slice(0, 10).map((id) => { const y = D.find(id)!; return `<li class="sup-row"><button type="button" class="sup-q" data-act="ohv:open:${esc(id)}"><span class="sup-ref"><bdi>${esc(y.ref)}</bdi></span><span dir="auto">${esc(y.text)}</span></button></li>`; }).join("")}</ul>` : ""}</section>`;
}
/** Handing the question to another business: asked for here, and nothing leaves before the customer's yes. */
export function ohzHand(L: OhzLook, K: OhhKit, D: OwnHelpDesk, x: OhTicket, mine: boolean, open: boolean, handle: string, none: boolean): string {
  const { t, esc } = L; if (!mine || !spHas(D.tier, "outside_experts") || x.main || D.tickets.some((y) => y.main === x.id)) return "";
  if (x.goes) return `<section class="sup-card"><p role="status"><strong>${esc(t("ohz_wait"))}</strong> · <bdi>${esc(x.goes.name)}</bdi></p><div class="sup-btns">${K.btn("ohv:offerback", "ohp_back")}</div></section>`;
  return `<section class="sup-card">${open ? `<div data-form><h2>${esc(t("ohz_hand"))}</h2><p>${esc(t("ohz_hand_rule"))}</p>${handleFieldHtml({ id: "ohzHandle", kind: "business", value: handle, label: t("ohz_handle"), attrs: 'data-in="ohv:handle" data-must' })}${none ? noticeHtml(t, { level: "error", text: t("ohz_e_none"), fix: { label: t("ohz_handle"), focus: "ohzHandle" } }) : ""}<div class="sup-btns">${K.btn("ohv:offer", "ohz_hand", "sup-primary", " data-send")}${K.btn("ohv:handto", "sul_stay")}</div></div>` : `<div class="sup-btns">${K.btn("ohv:handto", "ohz_hand")}</div>`}</section>`;
}
/** What the customer reads before anything goes: which business, and exactly which words. */
export function ohzCustomer(L: OhzLook, g: { name: string; text: string }, btn: (act: string, key: string, cls?: string) => string): string {
  const { t, esc } = L; return `<section class="sup-card"><p><strong dir="auto">${esc(t("ohz_ask", { business: g.name }))}</strong></p><p>${esc(t("ohz_only"))} <q dir="auto">${esc(g.text)}</q></p><div class="sup-btns">${btn("owp:goyes", "ohz_yes", "sup-primary")}${btn("owp:gono", "owp_no")}</div></section>`;
}

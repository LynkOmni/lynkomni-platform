/** The rest of "Your look" on screen (SUPPORT, owner locked 2026-12-25; claude/lynkomni-support-chat-plans.md section 4): one part at a
 *  time, from the engine ts/src/ownlook.ts, with what comes with a higher plan shown and named, never hidden. Drawn only here, inside the
 *  page of ts/src/supportownview.ts, which keeps the preview. Words: prefix olv_. Acts are olv:<what>:<id>; boxes are olv:<box>. */
import { SUPPORT_PLANS } from "./supportplans.generated.js";
import { olBetter, olCheck, olColours, olFooter, olMany, olMarkStars, olMarks, olReady, olSay, olWelcome, olWord } from "./ownlook.js";
import type { OlBad, OlGreet, OlKind, OlMoment, OlMore, OlNow, OlPart, OlQuestion, OlTrial, OlWhen } from "./ownlook.js";
import type { SpLook, SpTier } from "./supportplan.js";
import { noticeHtml } from "./errorbox.js";
import { sortedOptions } from "./menuorder.js";
import { qrSvg } from "./qr.js";
import { avatarHtml } from "./brandview.js";
import { contrastX100, parseColour } from "./branding.js";
import type { Mode } from "./branding.js";

const OV = SUPPORT_PLANS.look.parts;
type OvT = (k: string, v?: Record<string, string | number>) => string;
export interface OlvLook { t: OvT; esc: (s: string) => string; lang: string; num: (n: number) => string; /** Read from right to left: the start of a line is then its right side. */ rtl?: boolean; /** A day (2027-02-01) as this person reads it. */ day?: (iso: string) => string }
export type OlvPart = "main" | "looks" | "assistant" | OlPart;
export const OLV_PARTS: readonly OlvPart[] = ["main", "looks", "assistant", "ready", "colours", "words", "greets", "footer", "chat", "letters", "sounds", "layout", "questions", "rating", "code"];
export interface OlvState { tier: SpTier; part: OlvPart; more: OlMore; tried: boolean; day: string; planned: string; /** The figures of a welcome with two versions, handed in by the host. */ trial?: (id: string) => OlTrial }

const olvOff = (L: OlvLook, st: OlvState, from: string): string => (["free", "plus", "pro", "max"].indexOf(st.tier) >= ["free", "plus", "pro", "max"].indexOf(from) ? "" : ` disabled data-why="${L.esc(L.t("sow_e_plan"))}"`);
const olvFrom = (L: OlvLook, st: OlvState, from: string): string => (olvOff(L, st, from) ? ` <span class="sow-from">${L.esc(L.t("sow_from", { plan: L.t(`pv_${from}`) }))}</span>` : "");
function olvBox(L: OlvLook, st: OlvState, box: string, label: string, value: string, hint: string, o: { from?: string; long?: boolean; ltr?: boolean; n?: number; rows?: number } = {}): string {
  const from = o.from ?? "free", id = `olv_${box.replace(/\W/g, "_")}`, more = ` data-in="olv:${box}"${o.ltr ? ' dir="ltr"' : ""}${olvOff(L, st, from)}`;
  return `<label class="sup-field" for="${id}"><span>${L.esc(L.t(label))}${o.n ? ` ${L.esc(L.num(o.n))}` : ""}${olvFrom(L, st, from)}</span>${o.long ? `<textarea id="${id}" class="sow-long" rows="${o.rows ?? 2}" data-draft="support:look" placeholder="${L.esc(hint)}"${more}>${L.esc(value)}</textarea>` : `<input id="${id}" autocomplete="off" value="${L.esc(value)}" placeholder="${L.esc(hint)}"${more}>`}</label>`;
}
const olvPick = (L: OlvLook, box: string, label: string, now: string, list: readonly { value: string; label: string }[]): string => { const id = `olv_${box.replace(/\W/g, "_")}`; return `<label class="sup-field" for="${id}"><span>${L.esc(L.t(label))}</span><select id="${id}" data-in="olv:${box}">${list.map((o) => `<option value="${L.esc(o.value)}"${o.value === now ? " selected" : ""}>${L.esc(o.label)}</option>`).join("")}</select></label>`; };
/** Numbered choices, each drawn as it will look; those of a higher plan stand after them in one line. */
function olvChoices(L: OlvLook, st: OlvState, what: "ready" | "footer" | "chat" | "letters" | "sounds" | "layout", now: number, draw: (i: number) => string): string {
  const have = olMany(st.tier, what), next = (["plus", "pro"] as const).find((x) => olMany(x, what) > have);
  return `<div class="olv-grid" role="group" aria-label="${L.esc(L.t(`olv_p_${what}`))}">${Array.from({ length: have }, (_, i) => `<button type="button" class="olv-card" data-act="olv:${what}:${i}" aria-pressed="${i === now}">${draw(i)}<span>${L.esc(L.t("olv_choice", { n: L.num(i + 1) }))}</span></button>`).join("")}</div>${next && !(["plus", "pro", "max"] as string[]).slice(0, ["plus", "pro", "max"].indexOf(st.tier) + 1).includes(next) ? `<p><span class="sow-from">${L.esc(L.t("sow_from", { plan: L.t(`pv_${next}`) }))}: ${L.esc(L.num(olMany(next, what)))}</span></p>` : ""}`;
}
/** An example that fits the moment. */
const olvEg = (L: OlvLook, k: OlMoment | OlWhen): string => (k === "waiting" ? L.t("ohv_ready_hint", { name: "Jean", number: "2101" }) : k === "solved" ? L.t("sup_i_resolved") : k === "thanks" ? L.t("olv_eg_thanks") : k === "away" ? L.t("sow_v_ok") : k === "closed" ? L.t("olv_eg_closed") : L.t("sow_welcome_hint"));
const olvLang = (w: Record<string, string> | undefined, lang: string): string => w?.[lang] ?? "";
const olvLines = (s: string): string[] => s.split("\n").map((x) => x.trim()).filter(Boolean);
const OLV_WHEN: readonly OlWhen[] = ["open", "closed", "new", "back"];
const OLV_BAD: Readonly<Record<OlBad["why"], string>> = { plan: "sow_e_plan", colour: "sow_e_colour", empty: "sud_empty", link: "olv_e_link", choices: "olv_e_choices", after: "olv_e_after", limit: "sow_e_plan", page: "olw_e_page", when: "olw_e_when", foot: "olv_e_foot", marks: "olv_e_marks" };
/** What this person must correct, each with the way to its box, also when the box is in another part. */
export const olvBadHtml = (L: OlvLook, st: OlvState): string => olCheck(st.tier, st.more).map((b) => noticeHtml(L.t, { level: "error", text: L.t(OLV_BAD[b.why]), fix: st.part === b.part && !["preset", "style", "code", "size", "shape", "ready", "letters", "sounds", "layout"].includes(b.box) ? { label: L.t("fd_go_to", { field: L.t(`olv_p_${b.part}`) }), focus: `olv_${b.box.replace(/\W/g, "_")}` } : { label: L.t(`olv_p_${b.part}`), act: `olv:part:${b.part}` } })).join("");

function olvQuestion(L: OlvLook, st: OlvState, q: OlQuestion, i: number): string {
  const { t } = L, before = st.more.questions.slice(0, i).filter((x) => x.kind === "choice"), opts = [{ value: "", label: t("olv_always") }, ...before.flatMap((b) => b.choices.map((c) => ({ value: JSON.stringify([b.id, c]), label: `${olvLang(b.ask, L.lang)} ${c}` })))];
  return `<fieldset class="sow-set olv-q" aria-label="${L.esc(t("olv_q"))} ${L.esc(L.num(i + 1))}">${olvBox(L, st, `ask${i}`, "olv_q", olvLang(q.ask, L.lang), t("olv_q_hint"), { n: i + 1, long: true })}${olvPick(L, `kind${i}`, "olv_q_kind", q.kind, (["text", "choice", "number"] as const).map((k) => ({ value: k, label: t(`olv_k_${k}`) })))}${q.kind === "choice" ? olvBox(L, st, `choices${i}`, "olv_choices", q.choices.join("\n"), t("sud_t_orders"), { long: true }) : ""}
    <label class="sow-tick" for="olv_must${i}"><input type="checkbox" id="olv_must${i}" data-in="olv:must${i}"${q.must ? " checked" : ""}><span>${L.esc(t("olv_must"))}</span></label>${before.length && !olvOff(L, st, OV.question_after_from) ? olvPick(L, `after${i}`, "olv_after", q.after ? JSON.stringify([q.after.id, q.after.is]) : "", opts) : ""}<div class="sup-btns"><button type="button" data-act="olv:remove:${i}">${L.esc(t("olv_remove"))}</button></div></fieldset>`;
}
/** Languages a welcome can be for: those of the page itself, without written forms. */
const OLV_LANGS = ["am", "ar", "bn", "de", "en", "es", "fr", "ha", "hi", "it", "ja", "ko", "nl", "pl", "pt", "ru", "rw", "sw", "tr", "uk", "ur", "yo", "zh", "zu"] as const;
const olvDay = (L: OlvLook, d: number): string => new Intl.DateTimeFormat(L.lang, { weekday: "short", timeZone: "UTC" }).format(Date.UTC(2024, 0, d));
function olvGreet(L: OlvLook, st: OlvState, g: OlGreet, i: number): string {
  const { t, esc } = L, G = OV.greets, max = !olvOff(L, st, G.more_from), names = new Intl.DisplayNames([L.lang], { type: "language", fallback: "code" }), T = olvLang(g.second, L.lang) ? st.trial?.(g.id) : undefined, says = T ? olBetter(T) : "";
  return `<fieldset class="sow-set olv-q" aria-label="${esc(t("olv_p_greets"))} ${esc(L.num(i + 1))}">${olvBox(L, st, `gpage${i}`, "olw_page", g.page, "/prices", { ltr: true, n: i + 1 })}${olvPick(L, `gwho${i}`, "olw_who", g.who || "all", [{ value: "all", label: t("olw_all") }, { value: "new", label: t("olw_new") }, { value: "back", label: t("olw_back") }])}${olvBox(L, st, `gwords${i}`, "sow_welcome", olvLang(g.words, L.lang), t("sow_welcome_hint"), { long: true })}
    ${max ? `${olvPick(L, `glang${i}`, "sud_lang", g.lang || "all", [{ value: "all", label: t("olw_lang") }, ...sortedOptions(OLV_LANGS.map((x) => ({ value: x as string, label: names.of(x) ?? x })), L.lang).rest])}${olvPick(L, `gopen${i}`, "olw_when", g.open || "all", [{ value: "all", label: t("olw_always") }, { value: "open", label: t("ohv_hours") }, { value: "closed", label: t("ohr_closed") }])}<fieldset class="sow-set"><legend>${esc(t("olw_days"))}</legend><div class="ohv-days">${[1, 2, 3, 4, 5, 6, 7].map((d) => `<button type="button" class="ohv-day" data-act="olv:gday:${i}-${d}" aria-pressed="${g.days.includes(d)}">${esc(olvDay(L, d))}</button>`).join("")}</div></fieldset>${olvBox(L, st, `gsecond${i}`, "olw_second", olvLang(g.second, L.lang), t("olv_btn_hint"), { long: true })}` : `<p>${esc(t("olw_second"))}, ${esc(t("sud_lang"))}, ${esc(t("ohv_hours"))}${olvFrom(L, st, G.more_from)}</p>`}
    ${T ? `<div class="olw-trial"><p>${esc(t("olw_count", { v: "A", n: L.num(T.a.saw), m: L.num(T.a.asked) }))}</p><p>${esc(t("olw_count", { v: "B", n: L.num(T.b.saw), m: L.num(T.b.asked) }))}</p><p><strong>${esc(says === "early" ? t("olw_early", { n: L.num(G.min_people) }) : says === "same" ? t("olw_even") : t("olw_better", { v: says.toUpperCase() }))}</strong></p><div class="sup-btns">${(["a", "b"] as const).map((v) => `<button type="button" data-act="olv:gkeep:${g.id}-${v}">${esc(t("olw_keep", { v: v.toUpperCase() }))}</button>`).join("")}</div></div>` : ""}<div class="sup-btns"><button type="button" data-act="olv:gremove:${i}" aria-label="${esc(t("olv_remove"))}: ${esc(L.num(i + 1))}">${esc(t("olv_remove"))}</button></div></fieldset>`;
}
/** What each part of a foot is called. */
const OLV_FOOT: Readonly<Record<string, string>> = { name: "sow_name", contact: "olv_contact", hours: "ohv_hours", links: "olv_links", social: "olv_social", legal: "olv_legal" };
/** One part, ready to change. */
export function olvPartHtml(L: OlvLook, st: OlvState, look: SpLook): string {
  const m = st.more, { t, esc } = L, colour = (i: number): string => SUPPORT_PLANS.look.ready_colours[OV.ready[i]!.colour]!, ways = (list: readonly string[], now: string, box: string, froms: Readonly<Record<string, string>>, word: (x: string) => string): string => `<div class="sup-btns" role="group" aria-label="${esc(t(`olv_p_${st.part}`))}">${list.map((x) => `<button type="button" data-act="olv:${box}:${x}" aria-pressed="${x === now}"${olvOff(L, st, froms[x] ?? "free")}>${esc(t(word(x)))}${olvFrom(L, st, froms[x] ?? "free")}</button>`).join("")}</div>`;
  switch (st.part) {
    case "ready": return olvChoices(L, st, "ready", m.ready, (i) => `<i class="olv-swatch" style="background:${colour(i)}"></i><b class="olv-letters" style="${olvFont(OV.ready[i]!.letters, true)}">Aa</b>`);
    case "colours": return `<p>${esc(t("olv_as_main"))}</p>${(["second", "message", "button"] as const).map((k) => olvBox(L, st, k, `olv_${k}`, m[k], "#1D4ED8", { from: OV.colours_from[k], ltr: true })).join("")}<fieldset class="sow-set"><legend>${esc(t("olv_dark"))}</legend>${(["main", "second", "message", "button"] as const).map((k) => olvBox(L, st, `dark_${k}`, k === "main" ? "sow_colour" : `olv_${k}`, m.dark?.[k] ?? "", "#1D4ED8", { from: OV.dark.from, ltr: true })).join("")}</fieldset>`;
    case "words": return `${(OV.words as readonly OlMoment[]).map((k) => olvBox(L, st, `w_${k}`, `olv_w_${k}`, olvLang(m.words[k], L.lang), olvEg(L, k), { from: OV.words_from[k], long: true })).join("")}${OLV_WHEN.map((k) => olvBox(L, st, `v_${k}`, `olv_w_${k}`, olvLang(m.welcomes[k], L.lang), olvEg(L, k), { from: OV.welcome_when[k], long: true })).join("")}`;
    case "footer": { const p = OV.footers[m.footer.preset] as readonly string[]; return `${olvChoices(L, st, "footer", m.footer.preset, (i) => `<span class="olv-foot" aria-hidden="true">${(OV.footers[i] as readonly string[]).map(() => "<i></i>").join("")}</span>`)}<label class="sow-tick" for="olv_columns"><input type="checkbox" id="olv_columns" data-in="olv:columns"${m.footer.columns === 2 ? " checked" : ""}${olvOff(L, st, OV.columns_from)}><span>${esc(t("olv_columns"))}${olvFrom(L, st, OV.columns_from)}</span></label>${p.includes("contact") ? olvBox(L, st, "contact", "olv_contact", m.footer.contact, "help@example.com") : ""}${p.includes("links") ? olvBox(L, st, "links", "olv_links", m.footer.links.join("\n"), "https://example.com", { long: true, ltr: true }) : ""}${p.includes("social") ? olvBox(L, st, "social", "olv_social", m.footer.social.join("\n"), "https://example.com", { long: true, ltr: true }) : ""}${p.includes("legal") ? olvBox(L, st, "legal", "olv_legal", m.footer.legal, t("olv_legal_hint")) : ""}<fieldset class="sow-set"><legend>${esc(t("olv_feet"))}</legend>${(m.feet ?? []).map((f, i) => `<div class="olv-q">${olvBox(L, st, `fpage${i}`, "olw_page", f.page, "/shop*", { ltr: true, n: i + 1 })}${olvPick(L, `fpreset${i}`, "olv_p_footer", String(f.preset), OV.footers.map((p, n) => ({ value: String(n), label: `${t("olv_choice", { n: L.num(n + 1) })}: ${(p as readonly string[]).map((x) => t(OLV_FOOT[x]!)).join(", ")}` })))}<div class="sup-btns"><button type="button" data-act="olv:fremove:${i}" aria-label="${esc(t("olv_remove"))}: ${esc(L.num(i + 1))}">${esc(t("olv_remove"))}</button></div></div>`).join("")}<div class="sup-btns"><button type="button" data-act="olv:foot"${olvOff(L, st, OV.feet.from)}>${esc(t("ohv_add"))}${olvFrom(L, st, OV.feet.from)}</button></div></fieldset>`; }
    case "chat": return `${olvChoices(L, st, "chat", m.chat.shape, (i) => olvButtonHtml(L, m, i, true))}<p><strong>${esc(t("olv_side"))}</strong></p>${ways(["start", "end"], m.chat.side, "side", {}, (x) => ((x === "start") !== (L.rtl === true) ? "olv_left" : "olv_right"))}${olvBox(L, st, "btnwords", "olv_btn_words", olvLang(m.chat.words, L.lang), t("olv_btn_hint"), { from: OV.button_words_from })}${olvBox(L, st, "hello", "olv_hello", olvLang(m.chat.hello, L.lang), t("sow_welcome_hint"), { from: OV.hello_from, long: true })}<p><strong>${esc(t("olv_size"))}</strong></p>${ways(OV.button_sizes, m.chat.size, "size", { small: OV.button_size_from, large: OV.button_size_from }, (x) => `olv_${x}`)}`;
    case "letters": return olvChoices(L, st, "letters", m.letters, (i) => `<b class="olv-letters" style="${olvFont(i, true)}">${esc(look.name.slice(0, 12) || "Aa")}</b>`);
    case "sounds": return `${olvChoices(L, st, "sounds", m.sounds, () => "")}<div class="sup-btns"><button type="button" data-act="olv:listen">${esc(t("olv_listen"))}</button></div>`;
    case "layout": return olvChoices(L, st, "layout", m.layout ?? 0, (i) => `<span class="olv-lay olv-lay-${OV.layouts[i]!.head}" aria-hidden="true"><b></b>${OV.layouts[i]!.order.map((x) => `<i class="olv-lay-${x}"></i>`).join("")}</span>`);
    case "questions": return `${m.questions.map((q, i) => olvQuestion(L, st, q, i)).join("")}<div class="sup-btns"><button type="button" data-act="olv:ask">${esc(t("ohv_add"))}</button></div>`;
    case "greets": return `<p>${esc(t("olw_rule")).replace("/shop*", '<bdi dir="ltr">/shop*</bdi>')}</p>${m.greets.map((g, i) => olvGreet(L, st, g, i)).join("")}<div class="sup-btns"><button type="button" data-act="olv:greet"${olvOff(L, st, OV.greets.from)}>${esc(t("ohv_add"))}${olvFrom(L, st, OV.greets.from)}</button></div>`;
    case "rating": return `${ways(["stars", "faces", "thumbs", "own"], m.rating.style, "style", OV.ratings, (x) => `olv_r_${x}`)}${olvRatingHtml(L, m)}${m.rating.style === "own" ? olvBox(L, st, "marks", "olv_r_marks", olvLang(m.rating.marks, L.lang), ["bad", "ok", "good"].map((x) => t(`olv_m_${x}`)).join("\n"), { from: OV.ratings.own, long: true, rows: OV.own_marks[1] }) : ""}${olvBox(L, st, "rask", "olv_r_ask", olvLang(m.rating.ask, L.lang), t("olv_r_hint"), { from: OV.rating_question_from, long: true })}`;
    case "code": return `${ways(["standard", "colour", "framed"], m.code, "code", OV.codes, (x) => `olv_c_${x}`)}`;
    default: return "";
  }
}
/** The letters of a style, from the page's own and those every device already has. */
export const olvFont = (i: number, head = false): string => { const f = OV.letters[i] ?? OV.letters[0]!; return `font-family:${head ? f.head : f.body}${head ? `;font-weight:${f.weight}` : ""}`; };
/** The chat button; in the picker only its shape. */
export function olvButtonHtml(L: OlvLook, m: OlMore, shape = m.chat.shape, small = false, icon = ""): string {
  const words = small ? "" : olvLang(m.chat.words, L.lang), kind = OV.button_shapes[shape] ?? "round"; return `<span class="olv-btn olv-${kind} olv-size-${small ? "small" : m.chat.size}"${small ? ' aria-hidden="true"' : ""}>${icon ? `<span class="olv-icon" aria-hidden="true">${avatarHtml({ name: "", src: icon, size: "s", shape: "square" })}</span>` : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>'}${words ? `<span dir="auto">${L.esc(words)}</span>` : ""}</span>`;
}
const OLV_FACE = (mouth: string): string => `<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M9 9.5v.5M15 9.5v.5"/><path d="${mouth}"/></g></svg>`;
const OLV_THUMB = (down: boolean): string => `<svg viewBox="0 0 24 24" aria-hidden="true"><path ${down ? 'transform="rotate(180 12 12)" ' : ""}d="M7 11v9H4v-9zM7 11l4-7c1.500 0 2.500 1 2.200 2.600L12.600 10H19c1.200 0 2 1 1.700 2.200l-1.500 6.300c-.2.900-1 1.500-1.900 1.500H7" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linejoin="round"/></svg>`;
const OLV_STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.500l2.600 5.400 5.900.8-4.300 4.100 1 5.900-5.200-2.800-5.200 2.800 1-5.900-4.300-4.100 5.900-.8z" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linejoin="round"/></svg>';
/** The marks a customer can choose, and how many stars each one counts for. */
export function olvRates(L: OlvLook, m: OlMore): { svg: string; stars: number; /** The business's own sign or word, when it has its own. */ word?: string }[] {
  const own = m.rating.style === "own" ? olMarks(olSay(m.rating.marks, L.lang)).slice(0, OV.own_marks[1]) : [], n = olMarkStars(own.length); if (own.length > 1) return own.map((w, i) => ({ svg: `<b class="olv-mark" dir="auto">${L.esc(w)}</b>`, stars: n[i]!, word: w }));
  return m.rating.style === "faces" ? [OLV_FACE("M8.500 16.500c1.500-2 5.500-2 7 0"), OLV_FACE("M8.500 15.500h7"), OLV_FACE("M8.500 14.500c1.500 2.500 5.500 2.500 7 0")].map((svg, i) => ({ svg, stars: 1 + i * 2 })) : m.rating.style === "thumbs" ? [{ svg: OLV_THUMB(true), stars: 1 }, { svg: OLV_THUMB(false), stars: 5 }] : [1, 2, 3, 4, 5].map((stars) => ({ svg: OLV_STAR, stars }));
}
/** The rating as the customer will meet it; a picture of it here, so it cannot be pressed. */
export function olvRatingHtml(L: OlvLook, m: OlMore): string {
  return `<div class="olv-rate" role="img" aria-label="${L.esc(L.t(`olv_r_${m.rating.style}`))}"><p dir="auto">${L.esc(olvLang(m.rating.ask, L.lang) || L.t("olv_r_hint"))}</p><span>${olvRates(L, m).map((x) => x.svg).join("")}</span></div>`;
}
/** The printed code: black on white for reading, or the business's own readable colour, as long as a phone can read it. */
export function olvCodeHtml(L: OlvLook, look: SpLook, m: OlMore, address: string, logo = ""): string {
  const c = olColours(look, m, "light"), dark = !!c && contrastX100(parseColour(c.main.fill)!, [255, 255, 255]) >= 450, style = m.code === "standard" || !dark ? "" : ` style="--olv-code:${c!.main.fill}"`; return `<figure class="olv-code olv-code-${m.code}"${style}>${m.code === "framed" ? olvLogo(look.name, logo) : ""}${qrSvg(address, L.t("olv_code_alt"), L.esc)}${m.code === "framed" ? `<figcaption dir="auto">${L.esc(look.name)}</figcaption>` : ""}</figure><p class="sup-ref" data-names="off"><bdi>${L.esc(address.replace("https://", ""))}</bdi></p>`;
}
/** The printed code on paper: once, on a poster (A4) or as a sheet of 24 labels. Only what the page carries itself; dark on white, or a phone cannot read it. */
export function olvPrintHtml(L: OlvLook, look: SpLook, m: OlMore, address: string, logo: string, what: "code" | "poster" | "labels"): string {
  const { esc } = L, c = olColours(look, m, "light"), ink = m.code !== "standard" && c && contrastX100(parseColour(c.main.fill)!, [255, 255, 255]) >= 450 ? c.main.fill : "CanvasText", qr = qrSvg(address, L.t("olv_code_alt"), esc), pic = logo ? `<div class="p" style="background-image:url(${esc(logo)})"></div>` : "", where = `<p class="w" dir="ltr">${esc(address.replace("https://", ""))}</p>`, name = `<h1 dir="auto">${esc(look.name)}</h1>`;
  const body = what === "labels" ? `<div class="s">${Array.from({ length: 24 }, () => `<div class="l">${qr}<strong dir="auto">${esc(look.name)}</strong></div>`).join("")}</div>` : `<main class="${what}">${pic}${name}${what === "poster" ? `<p class="h" dir="auto">${esc(olWelcome(look, m, L.lang, { open: true, back: false }))}</p>` : ""}<div class="q">${qr}</div>${where}</main>`;
  return `<!DOCTYPE html><html lang="${esc(L.lang)}" dir="${L.rtl ? "rtl" : "ltr"}"><head><meta charset="utf-8"><title>${esc(look.name)}</title><style>
@page { size: A4; margin: ${what === "labels" ? "8mm" : "16mm"}; } :root { color-scheme: light; } body { margin: 0; font-family: Inter, system-ui, sans-serif; color: ${ink}; text-align: center; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
svg { inline-size: 100%; block-size: auto; display: block; fill: currentColor; } svg .qr-bg { fill: Canvas; } main { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8mm; min-block-size: 250mm; } main.code { min-block-size: 0; gap: 4mm; }
.p { inline-size: 60mm; block-size: 30mm; background: center / contain no-repeat; } h1 { margin: 0; font-size: ${what === "poster" ? "34pt" : "18pt"}; overflow-wrap: anywhere; } .h { margin: 0; font-size: 20pt; } .q { inline-size: ${what === "poster" ? "120mm" : "60mm"}; } .w { margin: 0; font-size: ${what === "poster" ? "14pt" : "10pt"}; }
.s { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4mm; } .l { break-inside: avoid; padding: 2mm; } .l svg { inline-size: 30mm; margin: 0 auto; } .l strong { display: block; font-size: 8pt; overflow-wrap: anywhere; }
</style></head><body>${body}</body></html>`;
}
/** The arrangement of the page: the order of its parts, and its head. */
export const olvLay = (m: OlMore): (typeof OV.layouts)[number] => OV.layouts[m.layout ?? 0] ?? OV.layouts[0]!;
/** The business's own logo beside its name; without one only the name. */
export const olvLogo = (name: string, src: string): string => (src ? `<span class="sow-mark" aria-hidden="true">${avatarHtml({ name, src, size: "m", shape: "square" })}</span>` : "");
/** The pictures in the foot (Pro), each with what it shows for people who cannot see it. */
export interface OlvShow { src: string; shows: string }
export const olvShowsHtml = (L: OlvLook, pics: readonly OlvShow[]): string => (pics.length ? `<div class="olv-shows">${pics.map((p, i) => avatarHtml({ name: p.shows.trim() || `${L.t("olv_pic")} ${L.num(i + 1)}`, src: p.src, size: "m", shape: "square" })).join("")}</div>` : "");
/** The customer page with everything chosen: the first words, the questions, the foot and the button. */
export function olvPreviewHtml(L: OlvLook, look: SpLook, m: OlMore, mode: Mode, business: string, hours: string, now: OlNow = { open: true, back: false }, logo = "", icon = "", face = "", pics: readonly OlvShow[] = []): string {
  const c = olColours(look, m, mode); if (!c) return ""; const f = olFooter(look.name || business, m, hours, now.page ?? ""), waits = olWord(m, "waiting", L.lang);
  return `<div class="olv-pv ${mode} olv-head-${olvLay(m).head}" data-names="off" style="--sow-fill:${c.main.fill};--sow-on:${c.main.on};--olv-second:${c.second.fill};--olv-msg:${c.message.fill};--olv-on-msg:${c.message.on};--olv-main:${c.button.fill};--olv-on-main:${c.button.on};--olv-line:${c.button.ink};${olvFont(m.letters)}">
    <div class="sow-bar" style="${olvFont(m.letters, true)}">${olvLogo(look.name || business, logo)}<strong dir="auto">${L.esc(look.name || business)}</strong></div><p class="olv-msg" dir="auto">${L.esc(olWelcome(look, m, L.lang, now))}</p>${waits ? `<p class="olv-msg" dir="auto">${L.esc(waits)}</p>` : ""}
    ${m.questions.filter((q) => !q.after).map((q) => `<p class="olv-ask" dir="auto">${L.esc(olvLang(q.ask, L.lang))}</p>`).join("")}<p class="sow-who">${face ? `<span class="olv-face" aria-hidden="true">${avatarHtml({ name: "", src: face, size: "s", shape: "circle" })}</span> ` : ""}${look.assistant ? `<strong dir="auto">${L.esc(look.assistant)}</strong> · ` : ""}${L.esc(L.t("sow_np"))}</p>
    <div class="olv-feet${m.footer.columns === 2 ? " olv-two" : ""}">${f.map((x) => x.text.map((y) => `<p class="sow-foot"><bdi>${L.esc(y.replace(/^https:\/\//, ""))}</bdi></p>`).join("")).join("")}<p class="sow-foot">${L.esc(L.t("sow_behind", { name: business }))}</p>${look.powered ? `<p class="sow-foot">${L.esc(L.t("sow_powered_by"))}</p>` : ""}</div>${olvShowsHtml(L, pics)}<div class="olv-place olv-${m.chat.side}">${olSay(m.chat.hello, L.lang) ? `<p class="olv-hello" dir="auto">${L.esc(olSay(m.chat.hello, L.lang))}</p>` : ""}${olvButtonHtml(L, m, m.chat.shape, false, icon)}</div></div>`;
}
/** The email a customer gets about a ticket, as it will look: the name on every plan, the logo and colours from Plus, the page's own head from Pro (services/own_look.py letter). */
export function olvMailHtml(L: OlvLook, st: OlvState, look: SpLook, mode: Mode, business: string, logo = ""): string {
  const m = st.more, c = olColours(look, m, mode); if (!c) return ""; const name = look.name || business, own = st.tier !== "free", head = st.tier === "pro" || st.tier === "max" ? olvLay(m).head : "bar", waits = olWord(m, "waiting", L.lang);
  return `<div class="olv-pv olv-mail ${mode} olv-head-${head}${own ? "" : " olv-plain"}" data-names="off" style="--sow-fill:${c.main.fill};--sow-on:${c.main.on};--olv-second:${c.main.fill}"><div class="sow-bar">${own ? olvLogo(name, logo) : ""}<strong dir="auto">${L.esc(name)}</strong></div>
    <p class="olv-mail-t">${L.esc(L.t("olv_mail_title"))}</p>${waits ? `<p class="olv-mail-x" dir="auto">${L.esc(waits)}</p>` : ""}<div class="olv-feet">${olFooter(name, m, "").filter((x) => x.part !== "name").map((x) => x.text.map((y) => `<p class="sow-foot"><bdi>${L.esc(y.replace(/^https:\/\//, ""))}</bdi></p>`).join("")).join("")}${name !== business ? `<p class="sow-foot" dir="auto">${L.esc(business)}</p>` : ""}${look.powered ? `<p class="sow-foot">${L.esc(L.t("sow_powered_by"))}</p>` : ""}</div></div>`;
}
/** One press; the look and the rest change together when a ready look is taken. Null: not this part's. */
export function olvAct(L: OlvLook, st: OlvState, look: SpLook, act: string): { look?: SpLook; listen?: number; /** A version that is kept; the host tells the looks. */ keep?: { id: string; version: "a" | "b" } } | null {
  const [area, what = "", a = ""] = act.split(":"), m = st.more, n = Number(a); if (area !== "olv") return null;
  if (what === "part") st.part = a as OlvPart;
  else if (what === "ready") { const r = olReady(n, look, m); if (r && n < olMany(st.tier, "ready")) { st.more = r.more; return { look: r.look }; } }
  else if (what === "footer") m.footer.preset = n; else if (what === "foot") { if (!olvOff(L, st, OV.feet.from) && (m.feet ??= []).length < OV.feet.max) m.feet.push({ page: "", preset: 0 }); } else if (what === "fremove") m.feet?.splice(n, 1); else if (what === "chat") m.chat.shape = n; else if (what === "letters") m.letters = n; else if (what === "layout") m.layout = n; else if (what === "sounds") { m.sounds = n; return { listen: n }; }
  else if (what === "listen") return { listen: m.sounds };
  else if (what === "side") m.chat.side = a as OlMore["chat"]["side"]; else if (what === "size") m.chat.size = a as OlMore["chat"]["size"]; else if (what === "style") m.rating.style = a as OlMore["rating"]["style"]; else if (what === "code") m.code = a as OlMore["code"];
  else if (what === "ask") m.questions.push({ id: `q${m.questions.reduce((x, q) => Math.max(x, Number(q.id.slice(1)) || 0), 0) + 1}`, ask: {}, kind: "text", choices: [], must: false });
  else if (what === "greet") { if (!olvOff(L, st, OV.greets.from) && m.greets.length < OV.greets.max) m.greets.push({ id: `g${m.greets.reduce((x, g) => Math.max(x, Number(g.id.slice(1)) || 0), 0) + 1}`, page: "", who: "", lang: "", open: "", days: [], words: {}, second: {} }); }
  else if (what === "gremove") m.greets.splice(n, 1); else if (what === "gday") { const [i, d] = a.split("-").map(Number) as [number, number], g = m.greets[i]; if (g) g.days = g.days.includes(d) ? g.days.filter((x) => x !== d) : [...g.days, d].sort(); }
  else if (what === "gkeep") { const [id, v] = a.split("-") as [string, "a" | "b"], g = m.greets.find((x) => x.id === id); if (g) { if (v === "b") g.words = { ...g.second }; g.second = {}; } return { keep: { id, version: v } }; }
  else if (what === "remove") { const gone = m.questions.splice(n, 1)[0]; for (const q of m.questions) if (q.after && q.after.id === gone?.id) delete q.after; }
  return {};
}
/** Typing and choosing; "chosen" draws again. */
export function olvInput(L: OlvLook, st: OlvState, box: string, value: string, on = false): "typed" | "chosen" | "" {
  const [area, k = ""] = box.split(":"), m = st.more; if (area !== "olv") return ""; const say = (w: Record<string, string>): void => { if (value.trim()) w[L.lang] = value; else delete w[L.lang]; };
  if (k === "part") { st.part = value as OlvPart; return "chosen"; } if (k === "day") { st.day = value; return "typed"; }
  if (k === "second" || k === "message" || k === "button") { m[k] = value.trim(); return "typed"; }
  const dk = /^dark_(main|second|message|button)$/.exec(k); if (dk) { (m.dark ??= { main: "", second: "", message: "", button: "" })[dk[1] as "main"] = value.trim(); return "typed"; }
  const fo = /^f(page|preset)(\d+)$/.exec(k), ft = fo ? m.feet?.[Number(fo[2])] : undefined; if (fo && ft) { if (fo[1] === "page") { ft.page = value.trim(); return "typed"; } ft.preset = Number(value) || 0; return "chosen"; }
  const w = /^([wv])_(\w+)$/.exec(k); if (w) { if (w[1] === "w") say(m.words[w[2] as OlMoment] ??= {}); else say(m.welcomes[w[2] as OlWhen] ??= {}); return "typed"; }
  if (k === "contact" || k === "legal") { m.footer[k] = value; return "typed"; } if (k === "links" || k === "social") { m.footer[k] = olvLines(value); return "typed"; }
  if (k === "hello") { say(m.chat.hello ??= {}); return "typed"; } if (k === "columns") { m.footer.columns = on ? 2 : 1; return "chosen"; }
  if (k === "btnwords") { say(m.chat.words); return "typed"; } if (k === "rask") { say(m.rating.ask); return "typed"; } if (k === "marks") { say(m.rating.marks ??= {}); return "typed"; }
  const gr = /^g(page|who|words|lang|open|second)(\d+)$/.exec(k), g = gr ? m.greets[Number(gr[2])] : undefined; if (gr && g) { if (gr[1] === "page") { g.page = value.trim(); return "typed"; } if (gr[1] === "words") { say(g.words); return "typed"; } if (gr[1] === "second") { say(g.second); return "typed"; } const v = value === "all" ? "" : value; if (gr[1] === "who") g.who = v as OlGreet["who"]; else if (gr[1] === "lang") g.lang = v; else g.open = v as OlGreet["open"]; return "chosen"; }
  const q = /^(ask|kind|choices|must|after)(\d+)$/.exec(k), x = q ? m.questions[Number(q[2])] : undefined; if (!q || !x) return "";
  if (q[1] === "ask") { say(x.ask); return "typed"; } if (q[1] === "choices") { x.choices = olvLines(value); return "typed"; }
  if (q[1] === "kind") x.kind = value as OlKind; else if (q[1] === "must") x.must = on; else if (value) { const [id, is] = JSON.parse(value) as [string, string]; x.after = { id, is }; } else delete x.after;
  return "chosen";
}

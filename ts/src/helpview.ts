/** LynkFAQ on screen (build section 6): the help page, drawn only here from the working engine ts/src/helplive.ts. One page: a search
 *  box, the answer made of the article's own sentences with the article named, and every question the reader may see, A to Z, each
 *  opened in place with Was this helpful? and Still stuck. A reader never sees a title that is not theirs. Text on a tinted box is
 *  always the primary text colour. Words live in the page's own pack with the prefix hp_. Acts are hp:<what>:<id>; the box is hp:q. */
import { HELP_RULES } from "./help.generated.js";
import { hlpTopic } from "./helplive.js";
import type { HlpReader, HlpTopic, LiveHelp } from "./helplive.js";
import { nameById } from "./names.js";
import { sortedOptions } from "./menuorder.js";
import { noticeHtml } from "./errorbox.js";
import { easyButtonHtml, easyHtml, easyReading, readAloudHtml, readAloudNote } from "./readaloud.js";
import type { ReadAloud } from "./readaloud.js";

export interface HpLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; lang: string; today: string;
  /** A day (YYYY-MM-DD) as a date in the reader's language. */
  date: (day: string) => string;
  /** LynkSupport's picture (CHAT IDENTITY 119), handed in by the page: beside what goes with the person to someone who helps. */
  support?: string }
export interface HpState { reader: HlpReader; q: string; asked: string; open: string; saying: string; stuck: string; online: boolean; packDay: string; service: string; /** A long topic the reader opened. */ more?: string; aloud?: ReadAloud;
  /** More about one article, handed in by the page: a button to its full page. */
  beside?: (id: string) => string;
  /** What stands under an answer: That is wrong (ts/src/wrongview.ts), handed in by the page. */
  under?: (a: { id: string; title: string; sentences: string[] }) => string }

const hpBtn = (L: HpLook, act: string, key: string, cls = ""): string => `<button type="button"${cls ? ` class="${cls}"` : ""} data-act="${L.esc(act)}">${L.esc(L.t(key))}</button>`;

/** A topic with more questions than this stays closed until it is opened. */
const HP_LONG = 20;

/** Was this helpful? One answer per person per version; No asks what was wrong; a visitor is asked to sign in. */
function hpHelpful(H: LiveHelp, L: HpLook, st: HpState, id: string): string {
  const head = `<h4>${L.esc(L.t("hp_helpful_q"))}</h4>`;
  if (st.reader.account === "") return `${head}<p class="hp-note">${L.esc(L.t("hp_sign_in_to_answer"))}</p>`;
  if (H.answered(st.reader.account, id, L.today)) return `${head}<p class="hp-note" role="status">${L.esc(L.t("hp_thanks"))}</p>`;
  if (st.saying === id) return `${head}<p class="hp-note">${L.esc(L.t("hp_why"))}</p><div class="hp-btns hp-col">${HELP_RULES.helpful.reasons.map((r) => hpBtn(L, `hp:no:${r}:${id}`, `hp_r_${r}`)).join("")}</div>`;
  return `${head}<div class="hp-btns">${hpBtn(L, `hp:yes:${id}`, "hp_yes")}${hpBtn(L, `hp:say:${id}`, "hp_no")}</div>`;
}
/** Still stuck: what goes with the person to support, so nobody repeats themselves. */
function hpStuck(L: HpLook, st: HpState, id: string, title: string): string {
  if (st.stuck !== id) return `<div class="hp-btns">${hpBtn(L, `hp:stuck:${id}`, "hp_stuck")}</div>`;
  const items = [st.asked ? L.t("hp_h_question", { q: st.asked }) : "", L.t("hp_h_article", { title })].filter((x) => x !== "");
  return `<div class="hp-hand" role="status"><p class="hp-who">${L.support ?? ""}<strong>${L.esc(L.t("hp_handover"))}</strong></p><ul>${items.map((x) => `<li>${L.esc(x)}</li>`).join("")}</ul><p class="hp-note">${L.esc(L.t("hp_stuck_note"))}</p><div class="hp-btns"><a class="hp-go" href="${HELP_RULES.hand_over.address}?article=${L.esc(id)}" data-act="hp:support:${L.esc(id)}">${L.esc(L.t("hp_support"))}</a></div></div>`;
}
function hpArticle(H: LiveHelp, L: HpLook, st: HpState, id: string): string {
  const a = H.read(id, st.reader, L.today); if (!a) return "";
  return `<div class="hp-art">${st.aloud && easyReading() ? easyHtml(L.t, L.esc, [a.summary, ...a.body]) : `<p class="hp-sum">${L.esc(a.summary)}</p>${a.body.map((p) => `<p>${L.esc(p)}</p>`).join("")}`}${st.aloud ? `<div class="hp-btns">${readAloudHtml(L.t, L.esc, st.aloud, id)}${easyButtonHtml(L.t, L.esc)}</div>${readAloudNote(L.t, st.aloud, id)}` : ""}${st.beside?.(id) ?? ""}${hpHelpful(H, L, st, id)}${hpStuck(L, st, id, a.title)}</div>`;
}

/** The whole help page. Offline, the host hands in the engine filled from the saved pack and says the day it was made. */
export function helpPageHtml(H: LiveHelp, L: HpLook, st: HpState): string {
  const box = `<form class="hp-search" role="search" data-act-form="hp:search"><label class="hp-field" for="hpQ"><span>${L.esc(L.t("hp_search_label"))}</span>
      <input type="search" id="hpQ" data-in="hp:q" data-recents="help" value="${L.esc(st.q)}" placeholder="${L.esc(L.t("hp_hint_search"))}" autocomplete="off" enterkeyhint="search"></label>
    <div class="hp-btns">${hpBtn(L, "hp:search", "hp_search_do", "hp-primary")}${st.asked ? hpBtn(L, "hp:clear", "hp_clear") : ""}</div></form>`;
  let found = "", ids: string[] | null = null;
  if (st.asked) {
    const hits = H.search(st.reader, st.asked, L.today, L.lang), ans = H.answer(st.reader, st.asked, L.today, L.lang);
    ids = hits.map((h) => h.id);
    found = hits.length === 0
      ? noticeHtml(L.t, { level: "info", text: L.t("hp_none"), how: L.t("hp_none_next") })
      : ans ? `<section class="hp-answer" aria-live="polite"><h2>${L.esc(L.t("hp_answer"))}</h2>${ans.sentences.map((s) => `<p>${L.esc(s)}</p>`).join("")}<p class="hp-note">${L.esc(L.t("hp_from", { title: ans.title }))}</p>${st.under ? st.under(ans) : ""}</section>` : "";
  }
  const mine = H.list(st.reader, L.today), services = [...new Set(mine.map((a) => a.service).filter((s) => s !== ""))];
  const all = mine.filter((a) => ids !== null || st.service === "" || a.service === st.service).map((a) => H.read(a.id, st.reader, L.today)!).filter((a) => ids === null || ids.includes(a.id));
  const ordered = ids !== null ? ids.map((id) => all.find((a) => a.id === id)!).filter(Boolean) : sortedOptions(all.map((a) => ({ value: a.id, label: a.title })), L.lang).rest.map((o) => all.find((a) => a.id === o.value)!);
  const row = (a: { id: string; title: string }): string => { const open = st.open === a.id;
    return `<li class="hp-row"><button type="button" class="hp-q" data-act="hp:open:${L.esc(a.id)}" aria-expanded="${open}"><span>${L.esc(a.title)}</span></button>${open ? hpArticle(H, L, st, a.id) : ""}</li>`; };
  // every question by topic, the topics and the services A to Z in the reader's language
  const topics = sortedOptions([...new Set(ordered.map((a) => hlpTopic(a.id)))].map((k) => ({ value: k as string, label: L.t(`hp_t_${k}`) })), L.lang).rest;
  const pick = ids !== null || services.length < 2 ? "" : `<label class="hp-field" for="hpService"><span>${L.esc(L.t("hp_service"))}</span><select id="hpService" data-in="hp:service"><option value=""${st.service === "" ? " selected" : ""}>${L.esc(L.t("hp_every_service"))}</option>${sortedOptions(services.map((s) => ({ value: s, label: nameById(s) ?? s })), L.lang).rest.map((o) => `<option value="${L.esc(o.value)}"${o.value === st.service ? " selected" : ""}>${L.esc(o.label)}</option>`).join("")}</select></label>`;
  const lists = ids !== null ? (ordered.length ? `<ul class="hp-list">${ordered.map(row).join("")}</ul>` : "") : topics.map((o) => {
    const mineHere = ordered.filter((a) => hlpTopic(a.id) === (o.value as HlpTopic)), long = mineHere.length > HP_LONG, open = !long || st.more === o.value || mineHere.some((a) => a.id === st.open);
    const head = long ? `<button type="button" class="hp-q" data-act="hp:more:${L.esc(o.value)}" aria-expanded="${open}"><span>${L.esc(o.label)} <span class="hp-count">${new Intl.NumberFormat(L.lang).format(mineHere.length)}</span></span></button>` : L.esc(o.label);
    return `<h3 class="hp-topic${long ? " hp-long" : ""}">${head}</h3>${open ? `<ul class="hp-list">${mineHere.map(row).join("")}</ul>` : ""}`; }).join("");
  return `${st.online ? "" : noticeHtml(L.t, { level: "info", text: L.t("hp_offline", { day: L.date(st.packDay) }) })}${box}${found}
    ${lists ? `<section class="hp-sec"><h2>${L.esc(L.t(ids !== null ? "hp_results" : "hp_all"))}</h2>${pick}${lists}</section>` : ""}`;
}

/** The page's acts. Returns true when the page should be drawn again. */
export function helpAct(H: LiveHelp, st: HpState, L: HpLook, act: string): boolean {
  const [, what = "", a = "", b = ""] = act.split(":");
  if (what === "search") { st.asked = st.q.trim(); st.open = ""; st.stuck = ""; return true; }
  if (what === "clear") { st.q = ""; st.asked = ""; st.open = ""; return true; }
  if (what === "open") { st.open = st.open === a ? "" : a; st.saying = ""; st.stuck = ""; return true; }
  if (what === "more") { const shut = st.more === a || hlpTopic(st.open) === a; st.more = shut ? "" : a; if (shut) st.open = ""; return true; }
  if (what === "yes") { H.helpful(st.reader, a, true, "", L.today); return true; }
  if (what === "say") { st.saying = a; return true; }
  if (what === "no") { H.helpful(st.reader, b, false, a, L.today); st.saying = ""; return true; }
  if (what === "stuck") { st.stuck = a; return true; }
  return false;
}

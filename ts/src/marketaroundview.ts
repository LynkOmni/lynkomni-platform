/** Looking around by topic, Help me choose and lists made together, on screen (rules: ts/src/marketaround.ts; the cloud:
 *  services/market.py). Words: web/market (prefixes mko_t_, mko_g_ and mko_l_). */
import { noticeHtml } from "./errorbox.js";
import { marGuide, marTopic, marTopics } from "./marketaround.js";
import type { MkListing } from "./market.js";
import type { MkLook } from "./marketview.js";

/** What the person chose in Help me choose, for one category; nothing is kept. */
export interface MavState { of: string; band: string; way: string }
export const mavStart = (): MavState => ({ of: "", band: "", way: "" });
/** A list somebody else shared, opened by its link: `adds` when its owner lets others add; mine: what this person added. */
export interface MavList { id: string; name: string; items: string[]; adds: boolean; got: string[]; mine: string[] }
type Card = (x: MkListing, more?: string) => string;

export function mavTopicsHtml(all: readonly MkListing[], pic: (x: MkListing) => string, o: MkLook): string {
  const { t, esc } = o, rows = marTopics.map((id) => ({ id, items: marTopic(all, id) })).filter((x) => x.items.length); if (!rows.length) return "";
  return `<section class="mk-topics" aria-labelledby="mkTopics"><h2 id="mkTopics">${esc(t("mko_t_title"))}</h2><ul data-order="fixed" data-why="most_used">${rows.map((r) => `<li><button type="button" class="mk-topic" data-act="mk:topic:${r.id}"><span class="mk-topicpics" aria-hidden="true">${r.items.map((i) => all.find((x) => x.id === i)!).sort((a, b) => Number(!!b.pic) - Number(!!a.pic)).slice(0, 3).map(pic).join("")}</span><strong>${esc(t(mavTopicWord(r.id)))}</strong></button></li>`).join("")}</ul></section>`;
}
export function mavTopicHtml(id: string, all: readonly MkListing[], card: Card, o: MkLook): string {
  const { t, esc } = o, items = marTopic(all, id);
  return `<h1>${esc(t(mavTopicWord(id)))}</h1>${items.length ? `<ul class="mk-list" data-order="fixed" data-why="most_used">${items.map((i) => card(all.find((x) => x.id === i)!)).join("")}</ul><p class="mk-note">${esc(t("mko_t_how"))}</p>` : `<div class="mk-empty">${o.icon("ui-search")}<p><strong>${esc(t("mk_none"))}</strong></p><button type="button" class="${o.btn.primary}" data-act="mk:home">${esc(t("mk_browse"))}</button></div>`}`;
}
/** Each topic of the register in words; all of them, so a new one is named here first. */
const TOPIC: Record<string, string> = { family_meal: "mko_t_family_meal", school: "mko_t_school", new_home: "mko_t_new_home", for_a_child: "mko_t_for_a_child", celebration: "mko_t_celebration", look_good: "mko_t_look_good", farm: "mko_t_farm", out_and_about: "mko_t_out_and_about" };
export const mavTopicWord = (id: string): string => TOPIC[id] ?? "mko_t_title";
const WHY: Record<string, string> = { price: "mk_s_price_low", unit: "mk_best_value", stars: "mk_s_rating" };
/** In a category: how much, how it should reach them, then at most three items with the reason beside each. */
export function mavGuideHtml(category: string, currency: string, all: readonly MkListing[], s: MavState, card: Card, o: MkLook): string {
  const { t, esc } = o, here = s.of === category, g = marGuide(all, category, currency, here && s.band ? Number(s.band) : null, here && s.way ? s.way : null); if (!g) return "";
  const m = (n: number): string => o.money(n, currency), say = (b: { from: number; to: number | null }, i: number): string => (b.to === null ? t("mko_g_over", { amount: m(b.from - 1) }) : i ? t("mko_g_between", { low: m(b.from), high: m(b.to) }) : t("mk_up_to", { amount: m(b.to) }));
  const radio = (name: string, v: string, on: boolean, word: string): string => `<label><input type="radio" name="${name}" data-act="toggle:mk:${name}:${esc(category)}~${esc(v)}"${on ? " checked" : ""}><span>${esc(word)}</span></label>`;
  return `<details class="mk-tools"${here ? " open" : ""}><summary>${esc(t("mko_g_title"))}</summary><div class="mk-guide"><fieldset class="mk-choose" data-order="fixed" data-why="time_size"><legend>${esc(t("mko_g_price"))}</legend>${radio("g_band", "", !here || !s.band, t("mk_any"))}${g.bands.map((b, i) => radio("g_band", String(i), here && s.band === String(i), say(b, i))).join("")}</fieldset>
    ${g.ways.length > 1 ? `<fieldset class="mk-choose" data-order="fixed" data-why="most_used"><legend>${esc(t("mk_way"))}</legend>${radio("g_way", "", !here || !s.way, t("mk_any"))}${g.ways.map((x) => radio("g_way", x, here && s.way === x, t(`mk_w_${x}`))).join("")}</fieldset>` : ""}
    <div role="status">${!g.n ? noticeHtml(t, { level: "info", text: t("mko_g_none") }) : `<ul class="mk-list" data-order="fixed" data-why="most_used">${g.picks.map((p) => card(all.find((x) => x.id === p.id)!, p.why.length ? `<p class="mk-why">${p.why.map((y) => `<span>${o.icon("ui-check")}${esc(t(WHY[y]!))}</span>`).join("")}</p>` : "")).join("")}</ul>`}</div><p class="mk-note">${esc(t("mko_g_how"))}</p></div></details>`;
}
/** The page of a list's link. Without `adds` it can only be read. */
export function mavListHtml(l: MavList, all: readonly MkListing[], online: boolean, card: Card, o: MkLook): string {
  const { t, esc } = o, items = l.items.flatMap((id) => all.filter((x) => x.id === id && x.live)), off = online ? "" : ` disabled data-why="${esc(t("fd_go_online"))}"`;
  const more = (x: MkListing): string => (!l.adds ? "" : `${l.got.includes(x.id) ? `<p class="mk-why"><span>${o.icon("ui-check")}${esc(t("mko_l_have"))}</span></p>` : ""}<div class="mk-acts"><button type="button" class="${o.btn.secondary}" data-act="mk:l_got:${esc(l.id)}~${esc(x.id)}" aria-label="${esc(`${t(l.got.includes(x.id) ? "mko_l_ungot" : "mko_l_got")}: ${x.name}`)}"${off}>${esc(t(l.got.includes(x.id) ? "mko_l_ungot" : "mko_l_got"))}</button>${l.mine.includes(x.id) ? `<button type="button" class="${o.btn.secondary}" data-act="mk:l_off:${esc(l.id)}~${esc(x.id)}" aria-label="${esc(`${t("mk_remove")}: ${x.name}`)}"${off}>${esc(t("mk_remove"))}</button>` : ""}</div>`);
  return `<h1>${esc(l.name || t("mk_list_first"))}</h1>${l.adds ? noticeHtml(t, { level: "info", text: t("mko_l_open") }) : ""}${items.length ? `<ul class="mk-list" data-order="fixed" data-why="time_size">${items.map((x) => card(x, more(x))).join("")}</ul>` : `<div class="mk-empty">${o.icon("ui-doc")}<p><strong>${esc(t("mk_list_empty"))}</strong></p></div>`}${l.adds || !items.length ? `<div class="mk-acts"><button type="button" class="${o.btn.primary}" data-act="mk:home">${esc(t("mk_browse"))}</button></div>` : ""}`;
}
/** What a tap on such a list does; the cloud answers the same way (services/market.py add_to_list, take_off_list, got_on_list). */
export function mavTap(l: MavList, what: string, id: string, most: number): "full" | null {
  if (!l.adds) return null; const has = l.items.includes(id);
  if (what === "l_got" && has) l.got = l.got.includes(id) ? l.got.filter((x) => x !== id) : [...l.got, id];
  if (what === "l_add" && !has) { if (l.items.length >= most) return "full"; l.items = [...l.items, id]; l.mine = [...l.mine, id]; return null; }
  if ((what === "l_off" || what === "l_add") && l.mine.includes(id)) { l.items = l.items.filter((x) => x !== id); l.mine = l.mine.filter((x) => x !== id); l.got = l.got.filter((x) => x !== id); } return null;
}

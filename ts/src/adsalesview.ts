/** "Adverts" in LynkOmni's Control Center (build section 12; blueprint 67.14, 79.10, 93.6), drawn only here on ts/src/adsales.ts: the
 *  advert to look at now, the clicks a person should look at, and what advertisers still owe. Words asv_, crv_, cc_ (the page's own
 *  pack) and aw_ (web/assist). Acts are asv:<what>:<value>. */
import type { AdHow, AdSalesDesk, SoldAd } from "./adsales.js";
import { adSigns } from "./adsales.js";
import { adCut, adMediaSigns, adShapes } from "./admedia.js";
import type { AdMedia } from "./admedia.js";
import { STU_SHAPE, adMediaHtml, adPictureHtml } from "./admediaview.js";
import type { AdGood } from "./admediaview.js";
import { AD_SALES } from "./adsales.generated.js";
import { noticeHtml } from "./errorbox.js";
import type { Notice } from "./errorbox.js";

export interface AsvFind { ad: string; sign: string; shop: string; device: string; clicks: string[] }
/** An ad on any platform whose link ends at another page than before (services/ad_outside.py link_waiting); it rests until a person decides. */
export interface AsvLink { campaign: string; advertiser: string; text: string; was: string; now: string }
export interface AsvData { desk: AdSalesDesk; odd: AsvFind[]; links?: AsvLink[]; /** what only the cloud can see beside an ad: a photo another shop used first, a borrowed name (services/ad_rest.py signs) */ seen?: Readonly<Record<string, readonly string[]>> }
export interface AsvLook { /** the advertiser's own products, for an advert that shows them */ goods?: (advertiser: string) => readonly AdGood[]; t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; lang: string; money: (cents: number) => string; day: (day: number) => string; when: (minute: number) => string; name: (advertiser: string) => string; country: (code: string) => string; language: (code: string) => string }
export interface AsvView { outcome: string; rule: string; why: string; odd: string; link: string; watched: boolean; msg: Notice | null }
export const newAsvView = (): AsvView => ({ outcome: "", rule: "", why: "", odd: "", link: "", watched: false, msg: null });

export const ASV_STREAM: Readonly<Record<string, string>> = { places: "asv_st_places", receipts: "asv_st_receipts", till: "asv_st_till", dashboard: "asv_st_dashboard", screens: "asv_st_screens", listings: "asv_st_listings", suppliers: "asv_st_suppliers", offers: "asv_st_offers", sponsor: "asv_st_sponsor", bookings: "asv_st_bookings" };
const ASV_HOW: Readonly<Record<AdHow, string>> = { cpm: "asv_h_cpm", cpc: "asv_h_cpc", share: "asv_h_share", month: "asv_h_month" };
const ASV_SIGN: Readonly<Record<string, string>> = { shout: "asv_g_shout", link: "asv_g_link", phone: "asv_g_phone", promise: "asv_g_promise", marks: "asv_g_marks", asked: "asv_g_asked", listen: "asv_g_listen", copied: "asv_s_copied", alike: "asv_s_alike" };
const ASV_RULE: Readonly<Record<string, string>> = { scam: "asv_r_scam", harm: "aw_r_unsafe", untrue: "aw_r_fact", unsuitable: "asv_r_unsuitable" };
const ASV_OUT: Readonly<Record<string, string>> = { approved: "asv_o_approve", change: "asv_o_change", refused: "asv_o_refuse" };
/** The owner and the advert team open this part. */
export const asvMay = (role: string): boolean => role === "owner" || role === "ads_reviewer";
const asvBtn = (L: AsvLook, act: string, word: string, cls = "btn ghost"): string => `<button type="button" class="${cls}" data-act="asv:${L.esc(act)}">${L.esc(L.t(word))}</button>`;
const asvNum = (L: AsvLook, n: number): string => new Intl.NumberFormat(L.lang).format(n);
const asvRow = (L: AsvLook, a: string, b: string): string => `<li><span>${L.esc(L.t(a))}</span><strong>${L.esc(b)}</strong></li>`;
/** Only the words that differ from those that show now: a person looks at nothing twice (improvement 37). */
export const asvChanged = (was: Readonly<Record<string, string>>, now: Readonly<Record<string, string>>): Record<string, string> => Object.fromEntries(Object.entries(now).filter(([l, x]) => was[l] !== x));
const asvPrice = (L: AsvLook, a: SoldAd): string => L.t(ASV_HOW[a.how], { k: asvNum(L, 1000), n: a.how === "share" ? new Intl.NumberFormat(L.lang, { style: "percent", maximumFractionDigits: 2 }).format(a.price / 10_000) : L.money(a.price) });

/** Every shape the place shows, what it says for people who cannot see it, and a video to watch whole before a yes. */
function asvMedia(L: AsvLook, v: AsvView, a: SoldAd, m: AdMedia): string {
  const { t, esc } = L, film = m.format === "video" ? m.files[0]! : null, f = film ? m.cover : m.files[0]!, quote = (x: string): string => `<p dir="auto" data-names="off">${esc(x)}</p>`;
  const cuts = m.format === "cards" ? adMediaHtml(L, m, "square") : m.format === "collection" ? adMediaHtml(L, m, "square", L.goods?.(a.advertiser) ?? []) : f ? `<div class="asv-cuts">${adShapes(a.stream).filter((s) => adCut(s, f.w, f.h, f.crop[s]).ok).map((s) => `<figure>${adPictureHtml(esc, f, s)}<figcaption>${esc(t(STU_SHAPE[s]))}</figcaption></figure>`).join("")}</div>` : "";
  const sec = (ms: number): string => new Intl.NumberFormat(L.lang, { maximumFractionDigits: 1 }).format(ms / 1000);
  return `<div class="asv-media"><h3>${esc(t("adp_files"))}</h3>${cuts}${m.format === "cards" ? "" : `<h3>${esc(t("adp_alt"))}</h3>${quote((film ?? f)!.alt)}`}${film ? `<p>${esc(t("asv_film", { a: sec(m.cut[0]), b: sec(m.cut[1]) }))}</p>${m.captions.length ? `<h3>${esc(t("asv_caps"))}</h3>${m.captions.map(quote).join("")}` : ""}
    ${film.src ? `<p><a class="btn ghost" href="${esc(film.src)}" download="video.${film.type}">${esc(t("asv_watch"))}</a></p>` : ""}<label class="crv-tick" for="asv_seen"><input type="checkbox" id="asv_seen" data-act="asv:watched"${v.watched ? " checked" : ""}><span>${esc(t("asv_watched"))}</span></label>` : ""}</div>`;
}

function asvAdvert(L: AsvLook, v: AsvView, a: SoldAd, me: string, seen: readonly string[] = []): string {
  const { t, esc } = L, words = a.new ? asvChanged(a.words, a.new) : a.words, m = a.new_media ? a.new_media.now : a.media ?? null, signs = [...adSigns(a.new ?? a.words), ...adMediaSigns(m), ...seen], pick = (id: string, label: string, box: string, now: string, first: string, opts: [string, string][]): string =>
    `<label class="field" for="${id}"><span>${esc(t(label))}</span><select id="${id}" data-in="asv:${box}"><option value="">${esc(t(first))}</option>${opts.map(([k, w]) => `<option value="${k}"${k === now ? " selected" : ""}>${esc(t(w))}</option>`).join("")}</select></label>`;
  const form = a.maker === me ? `<p>${esc(t("aw_second"))}</p>` : `<div class="cc-form">${pick("asv_out", "cc_answer", "out", v.outcome, "crv_choose", AD_SALES.look.outcomes.map((o) => [o, ASV_OUT[o]!]))}
    ${v.outcome && v.outcome !== "approved" ? `${pick("asv_rule", "asv_which", "rule", v.rule, "crv_choose", AD_SALES.rules.map((r) => [r, ASV_RULE[r]!]))}
    <label class="field" for="asv_why"><span>${esc(t("aw_why"))}</span><input id="asv_why" data-in="asv:why" value="${esc(v.why)}" placeholder="${esc(t("asv_hint"))}" autocomplete="off"></label>` : ""}</div>
    <div class="cc-acts">${asvBtn(L, `look:${a.id}`, "cc_save", "btn")}</div><p class="cc-small">${esc(t("asv_told"))}</p>`;
  return `<section class="cc-block"><h2>${esc(L.name(a.advertiser))}</h2><p class="cc-meta">${a.due === null ? "" : `<span>${esc(t("crv_due", { when: L.when(a.due) }))}</span>`}</p>${a.new_media ? `<p>${esc(t("asv_new_files"))}</p>` : a.new ? `<p>${esc(t("asv_new_words"))}</p>` : ""}
    <div class="lrv-two"><div data-names="off">${Object.entries(words).map(([l, x]) => `<div class="asv-ad"><span>${esc(L.language(l))}</span><strong lang="${esc(l)}" dir="auto">${esc(x)}</strong></div>`).join("")}</div>
    <div><ul class="cc-rows">${asvRow(L, "asv_where", t(ASV_STREAM[a.stream]!))}${asvRow(L, "cc_s_country", a.countries.map(L.country).join(", "))}${asvRow(L, "asv_price", asvPrice(L, a))}${a.how === "month" ? "" : asvRow(L, "asv_day", L.money(a.day))}${asvRow(L, "asv_all", L.money(a.total))}${asvRow(L, "asv_dates", `${L.day(a.start)} – ${L.day(a.end)}`)}</ul></div></div>
    ${m ? asvMedia(L, v, a, m) : ""}${signs.length ? `<h3>${esc(t("asv_points"))}</h3><ul class="cc-rows">${signs.map((s) => `<li>${esc(t(ASV_SIGN[s]!))}</li>`).join("")}</ul>` : ""}${form}</section>`;
}
function asvOdd(L: AsvLook, D: AsvData, v: AsvView, me: string): string {
  const f = D.odd[0]; if (!f) return "";
  const { t, esc } = L, a = D.desk.ads.get(f.ad)!, id = `${f.ad}:0`;
  return `<section class="cc-block"><h2>${esc(t("asv_odd"))}</h2><p>${esc(t("asv_odd_rule"))}</p><p><strong>${esc(L.name(a.advertiser))}</strong> · <span dir="auto" data-names="off">${esc(Object.values(a.words)[0] ?? "")}</span></p>
    <p>${esc(t(f.sign === "burst" ? "asv_burst" : "asv_rate", { n: asvNum(L, f.clicks.length), m: asvNum(L, AD_SALES.invalid.burst_minutes) }))}</p>${a.by === me ? `<p>${esc(t("aw_second"))}</p>`
      : `<div class="cc-form"><label class="field" for="asv_odd"><span>${esc(t("aw_why"))}</span><input id="asv_odd" data-in="asv:odd" value="${esc(v.odd)}" placeholder="${esc(t("asv_odd_hint"))}" autocomplete="off"></label></div><div class="cc-acts">${asvBtn(L, `take_off:${id}`, "asv_off", "btn")}${asvBtn(L, `keep:${id}`, "asv_keep")}</div>`}</section>`;
}
/** The two addresses are text, never links: nobody opens an unknown page by accident. */
function asvLinkHtml(L: AsvLook, D: AsvData, v: AsvView): string {
  const f = D.links?.[0]; if (!f) return "";
  const { t, esc } = L, at = (w: string, a: string): string => `<li><span>${esc(t(w))}</span><strong dir="ltr" data-names="off">${esc(a)}</strong></li>`;
  return `<section class="cc-block"><h2>${esc(t("asv_link"))}</h2><p>${esc(t("asv_link_rule"))}</p><p><strong>${esc(L.name(f.advertiser))}</strong> · <span dir="auto" data-names="off">${esc(f.text)}</span></p><ul class="cc-rows">${at("asv_was", f.was)}${at("asv_now", f.now)}</ul>
    <div class="cc-form"><label class="field" for="asv_link"><span>${esc(t("aw_why"))}</span><input id="asv_link" data-in="asv:link" value="${esc(v.link)}" placeholder="${esc(t("asv_link_hint"))}" autocomplete="off"></label></div><div class="cc-acts">${asvBtn(L, `link_stop:${f.campaign}`, "asv_link_stop", "btn")}${asvBtn(L, `link_ok:${f.campaign}`, "asv_link_ok")}</div></section>`;
}
export function adSalesHtml(D: AsvData, L: AsvLook, v: AsvView, me: string, role: string, at: number): string {
  if (!asvMay(role)) return "";
  const { t, esc } = L, wait = D.desk.waiting(), a = wait.length ? D.desk.ads.get(wait[0]!)! : null, all = [...D.desk.ads.values()], owed = D.desk.docs.filter((d) => d.kind === "invoice" && d.paid === null);
  const board = `<section class="cc-block"><ul class="cc-rows">${asvRow(L, "asv_waiting", asvNum(L, wait.length))}${asvRow(L, "asv_running", asvNum(L, all.filter((x) => x.state === "approved").length))}${asvRow(L, "asv_owed", L.money(owed.reduce((n, d) => n + d.total, 0)))}</ul></section>`;
  const bills = D.desk.docs.length ? `<section class="cc-block"><h2>${esc(t("asv_bills"))}</h2><ul class="cc-rows">${[...D.desk.docs].reverse().map((d) => `<li><span>${esc(L.name(d.org))}<br>${esc(d.kind === "credit" ? t("asv_b_credit") : d.paid !== null ? t("asv_b_paid") : D.desk.held(d.org, at) ? t("asv_b_late") : t("crv_due", { when: L.day(Math.floor(d.due! / 1440)) }))}</span><strong>${esc(L.money(d.total))}</strong></li>`).join("")}</ul></section>` : "";
  return `${v.msg ? `<div class="cc-msg">${noticeHtml(t, v.msg)}</div>` : ""}${a ? asvAdvert(L, v, a, me, D.seen?.[a.id] ?? []) : `<section class="cc-block"><h2>${esc(t("cp_adverts"))}</h2><p>${esc(t("asv_none"))}</p><p>${esc(t("asv_lead"))}</p></section>`}${asvLinkHtml(L, D, v)}${asvOdd(L, D, v, me)}${board}${bills}`;
}
/** Typing and choosing; "chosen" asks for a new drawing. */
export function adSalesInput(v: AsvView, k: string, value: string): "chosen" | "typed" | "" {
  const [a, w] = k.split(":"); if (a !== "asv") return "";
  if (w === "out") { v.outcome = value; return "chosen"; }
  if (w === "rule") v.rule = value; else if (w === "why") v.why = value; else if (w === "odd") v.odd = value; else if (w === "link") v.link = value; else return "";
  return "typed";
}
/** One press; true when it was this part's. log gets each step with codes only. */
export function adSalesAct(D: AsvData, v: AsvView, t: AsvLook["t"], me: string, role: string, online: boolean, at: number, act: string, log: (type: string, payload: Record<string, unknown>) => void): boolean {
  const [area, w = "", ad = "", n = ""] = act.split(":"); if (area !== "asv" || !asvMay(role)) return false; v.msg = null;
  if (w === "watched") { v.watched = !v.watched; return true; }
  if (!online) { v.msg = { level: "error", text: t("offline"), how: t("fd_go_online") }; return true; }
  if (w === "look") {
    const x = D.desk.ads.get(ad), m = x?.new_media ? x.new_media.now : x?.media;
    if (v.outcome === "approved" && m?.format === "video" && !v.watched) { v.msg = { level: "error", text: t("asv_e_watch"), fix: { label: t("asv_watched"), focus: "asv_seen" } }; return true; }
    const out = v.outcome, rule = v.rule, r = D.desk.look(me, ad, out, rule, v.why, at);
    if (r === "") { Object.assign(v, newAsvView(), { msg: { level: "success", text: t("cc_ok") } }); log("adsale.looked", { ad, outcome: out, rule: out === "approved" ? "" : rule }); return true; }
    v.msg = r === "outcome" ? { level: "error", text: t("crv_choose"), fix: { label: t("cc_answer"), focus: "asv_out" } } : r === "rule" ? { level: "error", text: t("crv_choose"), fix: { label: t("asv_which"), focus: "asv_rule" } }
      : r === "why" ? { level: "error", text: t("aw_need"), fix: { label: t("aw_why"), focus: "asv_why" } } : { level: "info", text: t("aw_second") };
    return true;
  }
  if (w === "link_ok" || w === "link_stop") {
    if (!D.links?.some((x) => x.campaign === ad)) return false; const ok = w === "link_ok";
    if (!ok && !v.link.trim()) { v.msg = { level: "error", text: t("aw_need"), fix: { label: t("aw_why"), focus: "asv_link" } }; return true; }
    D.links = D.links.filter((x) => x.campaign !== ad); v.link = ""; v.msg = { level: "success", text: t("cc_ok") }; log("adreach.link_looked", { campaign: ad, ok }); return true;
  }
  if (w !== "take_off" && w !== "keep") return false;
  const f = D.odd[Number(n)]; if (!f || f.ad !== ad) return false;
  if (D.desk.ads.get(ad)!.by === me) { v.msg = { level: "info", text: t("aw_second") }; return true; }
  if (!v.odd.trim()) { v.msg = { level: "error", text: t("aw_need"), fix: { label: t("aw_why"), focus: "asv_odd" } }; return true; }
  D.odd = D.odd.filter((x) => x.ad !== ad || !x.clicks.some((c) => f.clicks.includes(c)));
  v.odd = ""; v.msg = { level: "success", text: t(w === "take_off" ? "asv_off_ok" : "cc_ok") }; log(w === "take_off" ? "ad.invalid" : "adsale.kept", { ad, clicks: f.clicks.length });
  return true;
}

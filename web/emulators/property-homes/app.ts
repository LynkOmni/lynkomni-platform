/** The homes a business has to let, on anyone's own phone (build section 9B; shop.lynkomni.com/(username)/homes; rules in
 *  catalog/property.v1.json links.homes). Looking needs no account. The whole cost each month and the deposit come first, and only the
 *  neighbourhood: the exact address comes with a booked viewing and goes when it ends. Everything runs on the real engines (LiveHomes on
 *  LynkProperty's ads, viewings and applications). Sample homes only. */
import { PageMap } from "../../../ts/src/pagemap.js";
import type { PmShow } from "../../../ts/src/pagemap.js";
import { mwCountry } from "../../../ts/src/mapworld.js";
import { deviceTrail, type ScreenTrail } from "../../../ts/src/history.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";
import { DeviceMode, wireDevice } from "../../../ts/src/devicemode.js";
import { noticeHtml, wireNotices } from "../../../ts/src/errorbox.js";
import { Country, Words, applyRoot, esc, fitRig, panelChange, panelHtml, plain, stateButtons, pageWaiting } from "../../../ts/src/emulator.js";
import { PageWait } from "../../../ts/src/placeholder.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { hardwareNoneHtml } from "../../../ts/src/devicenote.js";
import { turnDevice } from "../../../ts/src/turn.js";
import { ckParseAmount } from "../../../ts/src/checkout.js";
import { watchNames } from "../../../ts/src/names.js";
import { PROPERTY } from "../../../ts/src/property.generated.js";
import { LiveProperty, letAdd, letDayOk } from "../../../ts/src/propertylive.js";
import type { LetRes, LetUnit } from "../../../ts/src/propertylive.js";
import { LiveAhead } from "../../../ts/src/propertyahead.js";
import { LivePropertyLinks } from "../../../ts/src/propertylinks.js";
import { LiveHomes } from "../../../ts/src/propertyhomes.js";
import { LiveHomeAds } from "../../../ts/src/homeads.js";
import type { HaHas, HaLook } from "../../../ts/src/homeads.js";
import { pictureHtml } from "../../../ts/src/placeholder.js";
import type { PhHome, PhReport } from "../../../ts/src/propertyhomes.js";

declare const DATA: Build;
type View = "list" | "one" | "mine";
const S: PanelState & { view: View; ad: string; me: string } = { online: true, fail: false, type: "shop", tier: "free", country: "", realUser: false, practice: false, dark: false, lang: "en", view: "list", ad: "", me: "" };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const nowS = (): number => Math.floor(Date.now() / 1000), TODAY = (): string => new Date(nowS() * 1000).toISOString().slice(0, 10);

const HM_KIND: Record<string, string> = { home: "prp_home", room: "prp_room", bed: "prp_bed", shop: "of_dept_shop", stall: "prp_market_stall", office: "of_dept_office", storage: "prp_storage", parking: "dv_c_parking", land: "prp_land" };
const HM_ASK: Record<string, string> = { income: "prp_proof_income", reference: "prp_reference_from_landlord", identity: "hms_id", guarantor: "prp_guarantor", deposit: "prp_rent_deposit" };
const HM_HAS: Record<HaHas, string> = { step_free: "prp_h_step_free", lift: "pp_lift", pets: "prp_h_pets", furnished: "prp_h_furnished", parking: "dv_c_parking", garden: "prp_garden", balcony: "pp_q_balc", internet: "prp_h_internet" };
const LOOK = PROPERTY.links.look;
const HM_BAD: Record<PhReport, string> = { not_real: "hms_r_real", wrong_price: "hms_r_price", money_first: "hms_r_money", unfair: "hms_r_unfair" };
const HM_WHY: Record<string, string> = { sign_in: "hms_sign_in", too_many: "hms_many", same_time: "hms_same", already: "hms_same", not_open: "hms_closed", limit: "hms_wish_many" };
const F: { rooms: number; has: HaHas[]; open: boolean; pic: number; map: boolean; only: string[]; kind: string; most: string; tick: Record<string, boolean>; day: string; note: string; why: string } = { rooms: 0, has: [], open: false, pic: 0, map: false, only: [], kind: "", most: "", tick: {}, day: "", note: "", why: "not_real" };
const decimals = (): number => new Intl.NumberFormat("en", { style: "currency", currency: C.pack().currency }).resolvedOptions().maximumFractionDigits ?? 0;
let NOTE: { ok: boolean; text: string } | null = null, H: LiveProperty, P: LiveHomes, ADS: LiveHomeAds, NEWS: { person: string; ad: string }[] = [], NO = 0;
function seed(k = ""): void {
  NOTE = null; NEWS = []; Object.assign(F, { rooms: 0, has: [], open: k === "choices", pic: 0, map: k === "map", only: [], kind: "", most: k === "nofit" ? "1" : "", tick: {}, day: "", note: "", why: "not_real" }); S.me = ["", "map", "signedout", "nofit", "choices"].includes(k) ? "" : "Zoe";
  H = new LiveProperty([{ id: "mia", name: "Mia", role: "manager" }, { id: "leo", name: "Leo", role: "letting" }], TODAY); const A = new LiveAhead(H, nowS), L = new LivePropertyLinks(H, A, { now: nowS });
  P = new LiveHomes(H, A, L, () => `LORPT-${++NO}`); S.ad = ""; ADS = new LiveHomeAds(H);
  const cur = C.pack().currency, unit = 10 ** decimals(), day = TODAY(), noon = (Math.floor(nowS() / 86_400) + 1) * 86_400 + 12 * 3600;
  const place = (name: string, hood: string, lat: number, lon: number): string => { const id = H.addPlace("mia", { name, kind: "building", currency: cur, country: S.country || "XX", owners: [{ owner: "Ann", bp: 10000 }], from: day }).id!; L.setSpot("mia", id, { lat, lon }); L.setHood("mia", id, hood); return id; };
  const river = place("River House", t("prp_hood_eg"), -1_286_400, 36_817_200), hill = place("Hill House", "Hillside", -1_262_300, 36_803_900);
  if (k === "empty") return;
  const add = (at: string, name: string, kind: LetUnit["kind"], area: number, rent: number, heat: number, from: number, words: string, asks: string[] | null, times: number): string => {
    const u = H.addUnit("mia", { place: at, name, kind, area }).id!; if (asks) H.setAsks("leo", u, asks); for (let i = 0; i < times; i++) A.addView("mia", u, noon + i * 90_000, noon + i * 90_000 + 1800);
    return L.advert("leo", { unit: u, rent: rent * unit, from: letAdd(day, from), words, deposit: rent * unit, ...(heat ? { costs: [{ name: t("prp_heating"), amount: heat * unit }] } : {}) }).id!;
  };
  const a = add(river, "A7", "home", 5200, 900, 80, 14, t("hms_words_1"), ["identity", "income", "deposit"], 3); add(river, "A9", "home", 7400, 1240, 110, 30, t("hms_words_2"), ["identity", "income"], 2);
  add(hill, "R2", "room", 1600, 420, 0, 7, t("hms_words_2"), ["identity"], 1); add(hill, "B4", "home", 6100, 980, 0, 21, t("hms_words_1"), null, 0);
  const fact = (id: string, rooms: number, floor: number, has: HaHas[], pics: number): void => { const u = L.adverts.find((x) => x.id === id)!.unit; ADS.setFacts("leo", u, { rooms, floor, has }); for (let i = 0; i < pics; i++) ADS.addPicture("leo", u, roomPicture(i), t(["prp_pic_eg", "hms_pic_2", "hms_pic_3"][i]!)); };
  fact(a, 2, 1, ["pets", "garden", "internet"], 3); const ids = L.adverts.map((x) => x.id); fact(ids[1]!, 3, 4, ["lift", "step_free", "balcony"], 2); fact(ids[2]!, 1, 0, ["furnished", "internet"], 1);
  if (k === "wish" || k === "news") { ADS.wish("Zoe", { rooms: 2, has: ["pets"], most: { amount: 1000 * unit, currency: cur } }); if (k === "news") NEWS = ADS.tell(P).slice(0, 1); }
  if (["one", "signedout", "booked", "applied", "accepted", "refused"].includes(k)) S.ad = a;
  if (k === "booked" || k === "mine") P.book("Zoe", a, P.times(a)[0]!.id);
  if (["applied", "accepted", "refused"].includes(k)) { P.apply("Zoe", a, k === "applied" ? ["identity", "income"] : ["identity", "income", "deposit"]); const x = H.applied[0]!; if (k !== "applied") H.decide(x.id, "mia", k === "accepted", k === "refused" ? "let_to_another" : ""); }
}
/** A drawn room that stands in for a photo in this sample, in the page's own colours: no words and nobody in it. */
function roomPicture(n: number): string {
  const c = document.createElement("canvas"); c.width = 640; c.height = 480; const g = c.getContext("2d"); if (!g) return ""; const st = getComputedStyle(document.documentElement), box = (k: string, x: number, y: number, w: number, h: number): void => { g.fillStyle = st.getPropertyValue(k).trim() || "currentColor"; g.fillRect(x, y, w, h); };
  box("--bg-subtle", 0, 0, 640, 480); box("--border-subtle", 0, 350, 640, 130);
  if (n === 1) { box("--border-strong", 60, 210, 520, 16); box("--brand-subtle", 60, 226, 520, 124); box("--border-strong", 230, 226, 4, 124); box("--border-strong", 406, 226, 4, 124); box("--brand-primary", 270, 60, 100, 90); box("--border-strong", 440, 190, 60, 20); }
  else { const at = n ? 380 : 90; box("--border-strong", at - 8, 60, 186, 180); box("--brand-subtle", at, 68, 80, 164); box("--brand-subtle", at + 90, 68, 80, 164); box("--brand-primary", 460 - at, 290, 170, 60); box("--brand-primary", 460 - at, 230, 26, 70); }
  return c.toDataURL("image/webp", 0.8);
}
const date = (d: string): string => C.date(Date.parse(`${d}T12:00:00Z`)), when = (s: number): string => `${C.date(s * 1000)}, ${C.clock(s * 1000)}`, money = (n: number): string => C.money(n);
const size = (a: number): string => new Intl.NumberFormat(C.locale(), { style: "decimal", maximumFractionDigits: 1 }).format(a / 100) + " m²";
const row = (a: string, b: string, more = ""): string => `<li class="mrow"><div><strong dir="auto">${esc(a)}</strong>${b ? `<span dir="auto">${esc(b)}</span>` : ""}</div>${more}</li>`;
const tag = (x: string): string => `<span class="tag">${esc(x)}</span>`;
const card = (id: string, title: string, body: string): string => `<section class="mcard" aria-labelledby="h_${id}"><h3 id="h_${id}" dir="auto">${esc(title)}</h3>${body}</section>`;
const ul = (rows: string[]): string => `<ul data-order="fixed" data-why="most_used">${rows.join("")}</ul>`;
const btn = (a: string, word: string, kind = "secondary", off = false): string => `<button class="${kind}" data-act="${a}"${off ? " disabled" : ""}>${esc(word)}</button>`;
const note = (k: string, x?: Record<string, string | number>): string => `<p class="note">${esc(t(k, x))}</p>`;
const says = (): string => (NOTE ? noticeHtml(t, NOTE.ok ? { level: "success", text: NOTE.text } : { level: "warning", text: NOTE.text, how: t("fd_check_retry") }) : "");
const offline = (): string => (S.online ? "" : note("fd_go_online"));
const name = (h: PhHome): string => `${t(HM_KIND[h.kind] ?? "prp_home")} · ${size(h.area)}`;
/** Doing something needs an account: the button stands for the sign-in page and the way back. */
const signIn = (): string => `${note("hms_sign_in")}${btn("signin", t("sign_in"), "primary", !S.online)}`;

const want = (): HaLook => { const most = F.most.trim() ? ckParseAmount(F.most, decimals()) : null; return { kind: F.kind, most: most ? { amount: most, currency: C.pack().currency } : null, rooms: F.rooms, has: F.has }; };
const fits = (): PhHome[] => ADS.list(P, want());
/** What a wish asks for, in the person's own words of the page. */
const wantWords = (w: HaLook): string => [...(w.kind ? [t(HM_KIND[w.kind]!)] : []), ...(w.rooms ? [`${t("hms_least")}: ${w.rooms}`] : []), ...(w.most ? [t("hms_month", { amount: C.money(w.most.amount, w.most.currency) })] : []), ...(w.has ?? []).map((x) => t(HM_HAS[x]))].join(" · ") || t("cc_any");
/** The homes that fit, each in the middle of its neighbourhood's square; or a person's own viewings at their exact place until they end. */
function onMap(): PmShow | null {
  const h = fits().filter((x) => x.near); if (!h.length) return null;
  return { label: t("hms_map"), act: "spot", offer: { near: true }, items: h.map((x) => ({ id: x.id, at: [x.near!.lat, x.near!.lon] as const, text: money(x.monthly), name: `${name(x)}, ${t("hms_month", { amount: money(x.monthly) })}, ${x.hood}`, on: F.only.includes(x.id) })) };
}
function myMap(): PmShow | null { const v = S.me ? P.mine(S.me).filter((x) => x.spot) : []; return v.length ? { label: t("hms_mine"), act: "go", items: v.map((x) => ({ id: x.view, at: [x.spot!.lat, x.spot!.lon] as const, text: C.clock(x.from * 1000), name: `${x.where}, ${when(x.from)}`, on: false })) } : null; }
const MAPS = { list: new PageMap((k, v) => t(k, v), "hmsMap", onMap), mine: new PageMap((k, v) => t(k, v), "hmsMine", myMap) };
function list(): string {
  const most = F.most.trim() ? ckParseAmount(F.most, decimals()) : null, all = fits(), rows = F.only.length ? all.filter((h) => F.only.includes(h.id)) : all;
  const kinds = P.kinds(), pick = `<label class="mfield" for="kind"><span>${esc(t("acl_col_journal_kind"))}</span><select id="kind"><option value="" data-place="first">${esc(t("cc_any"))}</option>${kinds.map((k) => `<option value="${k}"${F.kind === k ? " selected" : ""}>${esc(t(HM_KIND[k]!))}</option>`).join("")}</select></label>`;
  if (!kinds.length) return `<p role="status">${esc(t("hms_empty"))}</p>`;
  return `<div class="mcard">${pick}<label class="mfield" for="most"><span>${esc(t("hms_most"))}</span><input id="most" inputmode="decimal" autocomplete="off" value="${esc(F.most)}" placeholder="${esc(t("of_grid_eg", { x: "1000" }))}"></label>${F.most.trim() && most === null ? note("fd_type_again") : ""}
    <details class="hm-more"${F.open || F.rooms || F.has.length ? " open" : ""}><summary>${esc(t("hms_more"))}</summary><label class="mfield" for="rooms"><span>${esc(t("hms_least"))}</span><select id="rooms" data-order="fixed" data-why="numbered">${[0, 1, 2, 3, 4, 5].map((n) => `<option value="${n}"${F.rooms === n ? " selected" : ""}>${n ? String(n) : esc(t("cc_any"))}</option>`).join("")}</select></label><div class="hm-ticks">${LOOK.has.map((x) => `<label class="tick"><input type="checkbox" data-has="${x}"${F.has.includes(x) ? " checked" : ""}><span>${esc(t(HM_HAS[x]))}</span></label>`).join("")}</div>${note("hms_more_rule")}</details></div>
    ${onMap() ? btn("map", t(F.map ? "hms_hide_map" : "hms_show_map")) : ""}${F.map && onMap() ? `<section aria-labelledby="h_map"><h3 id="h_map">${esc(t("hms_map"))}</h3>${note("hms_map_rule")}${MAPS.list.html()}</section>` : ""}${F.only.length ? `<p role="status">${esc(t("hms_here", { n: rows.length }))}</p>${btn("all", t("hms_all"))}` : ""}
    ${rows.length ? rows.map((h) => card(h.id, name(h), `${cover(h)}<p class="big">${esc(t("hms_month", { amount: money(h.monthly) }))}</p><p dir="auto">${esc(h.hood)}</p><p class="note">${esc(t("hms_free", { day: date(h.from) }))}</p>${btn(`one:${h.id}`, t("bo_open"))}`)).join("") : `<p role="status">${esc(t("hms_none"))}</p>`}${card("wish", t("hms_wish"), `<p>${esc(wantWords(want()))}</p>${note("hms_wish_note", { n: LOOK.wish_days })}${S.me ? btn("wish", t("hms_wish_do"), "secondary", !S.online) : signIn()}`)}`;
}
const cover = (h: PhHome): string => { const p = ADS.look(P, h.id).pictures[0]; return p ? pictureHtml(p.src, p.words, "4 / 3") : ""; };
/** Every picture of a home, one at a time, each with its words. */
function gallery(h: PhHome): string {
  const l = ADS.look(P, h.id).pictures, i = Math.min(F.pic, l.length - 1), p = l[i]; if (!p) return "";
  return `<section class="mcard" aria-label="${esc(t("hms_pictures"))}">${pictureHtml(p.src, p.words, "4 / 3")}<p dir="auto">${esc(p.words)}</p>${l.length > 1 ? `<div class="days hm-pics">${l.map((x, n) => `<button class="secondary" data-act="pic:${n}" aria-pressed="${n === i}" aria-label="${esc(x.words)}">${n + 1}</button>`).join("")}</div>` : ""}</section>`;
}
function having(h: PhHome): string { const f = ADS.look(P, h.id).facts; return card("has", t("hms_has"), f ? `${ul([...(f.rooms !== null ? [row(t("sch_rooms"), "", tag(String(f.rooms)))] : []), ...(f.floor !== null ? [row(t("prp_floor"), "", tag(String(f.floor)))] : []), ...f.has.map((x) => row(t(HM_HAS[x]), "", tag(t("acl_yes"))))])}${note("hms_not_said")}` : note("hms_not_said")); }
function added(h: PhHome): string { const u = P.links.adverts.find((a) => a.id === h.id)?.unit, x = H.applied.filter((y) => y.unit === u && y.person === S.me).at(-1), e = x && ADS.added(S.me, x.id); return e ? `${e.from ? `<p>${esc(t("prp_when_in"))}: ${esc(date(e.from))}</p>` : ""}${e.note ? `<p dir="auto">${esc(e.note)}</p>` : ""}` : ""; }
function applying(h: PhHome): string {
  const asks = P.asks(h.id), mine = S.me ? P.applied(S.me, h.id) : null; if (!asks && !mine) return note("hms_closed");
  if (mine) return `<p role="status">${esc(t(mine.state === "taken" ? "hms_yes" : mine.state === "refused" ? "hms_no" : "hms_applied"))}</p>${mine.state === "open" && mine.missing.length ? `<p>${esc(t("prp_missing", { list: mine.missing.map((m) => t(HM_ASK[m]!)).join(", ") }))}</p>` : ""}${added(h)}${mine.state === "open" ? note("hms_person") : ""}`;
  return `<p>${esc(t("hms_asks"))}</p>${asks!.map((a) => `<label class="tick"><input type="checkbox" data-tick="${a}"${F.tick[a] ? " checked" : ""}><span>${esc(t(HM_ASK[a]!))}</span></label>`).join("")}${note("hms_ticks")}<label class="mfield" for="aday"><span>${esc(t("prp_when_in"))}</span><input id="aday" inputmode="numeric" autocomplete="off" value="${esc(F.day)}" placeholder="${esc(t("of_grid_eg", { x: h.from }))}"></label><label class="mfield" for="anote"><span>${esc(t("hms_note"))}</span><textarea id="anote" data-draft="homes:note" rows="3" maxlength="${LOOK.note_most}" placeholder="${esc(t("of_grid_eg", { x: t("hms_note_eg") }))}">${esc(F.note)}</textarea></label>${note("hms_note_rule")}${note("hms_contact")}${note("hms_person")}${S.me ? btn("apply", t("hms_send"), "primary", !S.online) : btn("signin", t("sign_in"), "secondary", !S.online)}`;
}
function one(): string {
  const h = P.home(S.ad); if (!h) return `<p role="status">${esc(t("hms_gone"))}</p>${btn("view:list", t("hms_all"))}`;
  const own = S.me ? P.mine(S.me).find((v) => v.ad === h.id) : undefined, times = P.times(h.id);
  return `${gallery(h)}${card("cost", t("hms_month", { amount: money(h.monthly) }), `${note("hms_all_in")}${ul([row(t("prp_rent_each_month"), "", tag(money(h.rent))), ...h.costs.map((x) => row(x.name, "", tag(money(x.amount))))])}`)}
    ${card("what", h.hood || t("prp_hood"), `${ul([row(t("prp_rent_deposit"), "", tag(money(h.deposit))), row(t("hms_free", { day: date(h.from) }), "")])}<p dir="auto">${esc(h.words)}</p>${note("prp_advert_rule")}`)}
    ${having(h)}
    ${own ? card("own", t("hms_booked"), `<p>${esc(when(own.from))}</p><p><strong dir="auto">${esc(own.where)}</strong></p>${note("hms_address")}${btn(`cancel:${own.view}`, t("hms_cancel"), "secondary", !S.online)}`) : card("see", t("hms_times"), times.length ? `<div class="days">${times.map((x) => (S.me ? btn(`book:${x.id}`, when(x.from), "secondary", !S.online) : tag(when(x.from)))).join("")}</div>${S.me ? "" : signIn()}` : note("hms_no_times"))}
    ${card("apply", t("hms_apply"), applying(h))}
    ${alertSafe()}${card("report", t("hms_report"), S.me ? (P.reports.some((r) => r.ad === h.id && r.person === S.me) ? `<p role="status">${esc(t("hms_reported"))}</p>` : `<label class="mfield" for="why"><span>${esc(t("mk_f_wrong"))}</span><select id="why">${PROPERTY.links.homes.reports.map((r) => `<option value="${r}"${F.why === r ? " selected" : ""}>${esc(t(HM_BAD[r]))}</option>`).join("")}</select></label>${btn("report", t("mk_report"), "secondary", !S.online)}`) : note("hms_sign_in"))}${offline()}`;
}
const alertSafe = (): string => noticeHtml(t, { level: "info", text: t("hms_safe") });
function mine(): string {
  if (!S.me) return `<div class="mcard">${signIn()}</div>`; const v = P.mine(S.me), w = wishing(); if (!v.length) return `${w}<p>${esc(t("hms_no_mine"))}</p>${btn("view:list", t("hms_all"), "primary")}`;
  return `${w}${note("hms_address")}${v.map((x) => card(x.view, x.where, `<p>${esc(when(x.from))}</p><div class="days">${x.ad ? btn(`one:${x.ad}`, t("bo_open")) : ""}${btn(`cancel:${x.view}`, t("hms_cancel"), "secondary", !S.online)}</div>`)).join("")}${myMap() ? MAPS.mine.html() : ""}${offline()}`;
}
/** What a person is looking for, seen only by them, and the homes that came up for it. */
function wishing(): string {
  const news = NEWS.filter((n) => n.person === S.me).flatMap((n) => { const h = P.home(n.ad); return h ? [card(`n${n.ad}`, t("hms_new"), `<p>${esc(name(h))} · ${esc(t("hms_month", { amount: money(h.monthly) }))}</p>${btn(`one:${n.ad}`, t("bo_open"), "primary")}`)] : []; }).join(""), l = ADS.mine(S.me);
  return `${news}${l.length ? card("wishes", t("hms_wishes"), ul(l.map((w) => row(wantWords(w), `${t("gl_f_until")}: ${date(w.until)}`, btn(`nowish:${w.id}`, t("ag_stop")))))) : ""}`;
}
const HMS_TABS: readonly [View, string, string][] = [["list", "hms_all", "ui-home"], ["mine", "hms_mine", "ui-user"]];
const PATH: Record<View, string> = { list: "/harbour.homes/homes", one: "/harbour.homes/homes?step=home", mine: "/harbour.homes/homes?step=viewings" };

const DM = new DeviceMode(DEVICES, "rider-phone");
const DEV = wireDevice(DM, { t, icon, screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => { if (TRAIL?.canBack()) TRAIL.back(); }, redraw: () => draw(), rtl: () => document.getElementById("screen")?.getAttribute("dir") === "rtl" });
const WAIT = new PageWait();
let TRAIL: ScreenTrail<Partial<typeof S>> | null = null, REFIT: () => void = () => undefined;
const turnNow = (): void => turnDevice(DEVICES, { rig: $("#rig"), body: document.querySelector(".phone"), screens: [$("#screen")], turn: S.turn, width: 400, sidewaysWidth: 800, shape: { width: 390, height: 844, device: "phone" } }, REFIT);
function draw(): void {
  const el = $("#screen"); if (!el) return; const keep = el.querySelector(".rbody")?.scrollTop ?? 0;
  DEV.draw(el); el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  const body = S.view === "one" ? one() : S.view === "mine" ? mine() : list(), seen = S.view === "one" ? P.home(S.ad) : null, title = S.view === "mine" ? t("hms_mine") : seen ? name(seen) : t("hms_all");
  el.innerHTML = `<header class="rtop"><strong>${esc(t("hms_title"))}</strong><span class="net${S.online ? "" : " off"}">${esc(t(S.online ? "online" : "offline"))}</span></header><div class="rbody" data-wait-area data-shape="list"><h2>${esc(title)}</h2>${says()}${body}<p class="note">${esc(t("hms_sample"))}</p></div>
    <nav class="mtabs" style="grid-template-columns:repeat(${HMS_TABS.length},1fr)" aria-label="${esc(t("hms_title"))}" data-order="fixed" data-why="most_used">${HMS_TABS.map(([v, k, i]) => `<button data-act="view:${v}" aria-current="${S.view === v ? "page" : "false"}">${icon(i)}<span>${esc(t(k))}</span></button>`).join("")}</nav>`;
  const b = el.querySelector<HTMLElement>(".rbody"); if (b) b.scrollTop = keep;
  const ad = document.getElementById("address"); if (ad) ad.textContent = `https://shop.lynkomni.com${PATH[S.view]}`;
  wireNotices(el); pageWaiting(WAIT, S, el, t, draw); TRAIL?.seen();
}
const top = (): void => { const b = document.querySelector("#screen .rbody"); if (b) b.scrollTop = 0; };
function act(a: string): void {
  const [k = "", v = ""] = a.split(":"); NOTE = null;
  const said = (r: LetRes, word: string): void => { NOTE = { ok: r.ok, text: t(r.ok ? word : HM_WHY[r.why ?? ""] ?? "hms_gone", { n: r.why === "limit" ? LOOK.wishes_most : PROPERTY.links.homes.views_most }) }; top(); };
  if (k === "view") { S.view = v as View; top(); }
  else if (k === "spot") { const ids = v.split("+"), same = ids.join() === F.only.join(); MAPS.list.pressed(ids); F.only = same ? [] : ids; }
  else if (k === "go") { const x = P.mine(S.me).find((y) => v.split("+").includes(y.view)); if (x?.ad) { S.view = "one"; S.ad = x.ad; top(); } }
  else if (k === "map") { F.map = !F.map; F.only = []; MAPS.list.forget(); }
  else if (k === "all") { F.only = []; MAPS.list.forget(); }
  else if (k === "one") { S.view = "one"; S.ad = v; F.tick = {}; F.pic = 0; top(); }
  else if (k === "pic") F.pic = Number(v);
  else if (!S.online) { /* nothing is booked, sent or reported with no internet */ }
  else if (k === "signin") S.me = "Zoe";
  else if (k === "wish") { const r = ADS.wish(S.me || null, want()); if (r.why === "already") NOTE = { ok: true, text: t("hms_wish_ok") }; else said(r, "hms_wish_ok"); for (const w of ADS.mine(S.me)) if (w.id === r.id) w.told = ADS.list(P, w).map((x) => x.id); }
  else if (k === "nowish") { if (S.me) said(ADS.endWish(S.me, v), "hms_wish_off"); }
  else if (k === "book") said(P.book(S.me || null, S.ad, v), "hms_booked");
  else if (k === "cancel") said(P.back(S.me, v), "hms_cancelled");
  else if (k === "apply") { const day = F.day.trim(); if (day && (!letDayOk(day) || day < TODAY())) NOTE = { ok: false, text: t("prp_check_what_you_typed") }; else { const r = P.apply(S.me || null, S.ad, Object.keys(F.tick).filter((x) => F.tick[x])); if (r.id && (day || F.note.trim())) ADS.addTo(S.me, r.id, { from: day, note: F.note }); if (r.ok) { F.day = ""; F.note = ""; } said(r, "hms_applied"); } }
  else if (k === "report") said(P.report(S.me || null, S.ad, F.why as PhReport), "hms_reported");
  draw();
}
const STATES = ["list", "map", "one", "signedout", "booked", "mine", "applied", "accepted", "refused", "nofit", "empty", "choices", "wish", "news"];
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "firstopen", "country", "dark", "lang", "turn"], S, W, C) + DEV.control() + hardwareNoneHtml(t);
  stateButtons($("#stateButtons"), STATES, (k) => { seed(k); S.view = ["list", "map", "nofit", "empty", "choices"].includes(k) ? "list" : k === "mine" || k === "wish" || k === "news" ? "mine" : "one"; top(); draw(); });
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; mwCountry(() => (C.pack().sample ? "" : C.pack().code)); seed(); panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (!b || b.hasAttribute("disabled")) return; if (!DEV.act(b.dataset["act"] ?? "")) act(b.dataset["act"] ?? ""); });
  document.addEventListener("keydown", (e) => { DEV.key(e); });
  document.addEventListener("input", (e) => { const i = e.target as HTMLInputElement; if (i.id === "most") F.most = plain(i.value).slice(0, 14); else if (i.id === "aday") F.day = plain(i.value).slice(0, 10); else if (i.id === "anote") F.note = plain(i.value).slice(0, LOOK.note_most); });
  document.addEventListener("change", (e) => { const i = e.target as HTMLInputElement; if (["kind", "most", "rooms"].includes(i.id) || i.dataset["has"]) { F.only = []; MAPS.list.forget(); }
    if (i.id === "rooms") F.rooms = Number(i.value); else if (i.dataset["has"]) { const x = i.dataset["has"] as HaHas; F.has = i.checked ? [...F.has, x] : F.has.filter((y) => y !== x); F.open = true; } else if (i.id === "kind") F.kind = i.value; else if (i.id === "why") F.why = i.value; else if (i.dataset["tick"]) F.tick[i.dataset["tick"]] = i.checked; if (["kind", "most", "rooms"].includes(i.id) || i.dataset["has"]) draw(); });
  $("#panel").addEventListener("change", (e) => { const c = e.target as HTMLSelectElement & HTMLInputElement; if (DEV.change(c)) { panel(); draw(); return; } if (panelChange(c, S, DATA)) panel(); if (c.dataset["ctl"] === "lang" || c.dataset["ctl"] === "country") { seed(); if (S.view === "one") S.view = "list"; } if (c.dataset["ctl"] === "turn") turnNow(); draw(); });
  REFIT = fitRig($("#rig"), 400); turnNow();
  TRAIL = deviceTrail(HISTORY_RULES, { where: () => ({ id: S.view === "one" ? `one-${S.ad}` : S.view, path: PATH[S.view] }), state: S, keys: ["view", "ad"], draw: () => { NOTE = null; draw(); }, scroll: () => document.querySelector<HTMLElement>("#screen .rbody"), device: "phone" });
}
main();
watchNames(document.body, () => t);

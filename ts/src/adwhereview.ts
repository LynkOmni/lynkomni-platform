/** Where an ad shows, drawn inside its form (ADS piece 2): one box for a place, a postcode, a distance or a whole pasted list; the shop's own delivery
 *  area and branches; the size each platform says, following every choice; and audiences kept under a name. Rules: ts/src/adwhere.ts and
 *  services/ad_audiences.py. Words adp_wh_. */
import type { AdoLook } from "./adoutview.js";
import { adHints, adMisses, adTurn } from "./adchoices.js";
import type { AdWay, AdWhyNot } from "./adchoices.js";
import { adChoiceNoteHtml } from "./adchoicesview.js";
import { AD_PLACE_KM, AD_PLACE_NEAR, AdSizer, adDigits, adFindPlace, adFold, adInside, adPasted, adPlaceLine, adPutPlace, adSizeSays, adWhereWho } from "./adwhere.js";
import type { AdPasteBad, AdPlace, AdPlaceName, AdSized, AdWhereWho } from "./adwhere.js";
import { adPeopleWho } from "./adwhoview.js";
import { adSubject } from "./adwhoview.js";
import type { AdPeopleSet } from "./adwhoview.js";
import { AD_TOWNS } from "./adtowns.generated.js";
import type { LocPlace } from "./location.js";

/** What an audience is: where it shows and who sees it. */
export interface AdSeen { spots: AdPlace[]; adults: boolean; list: string; crowd: AdPeopleSet }
export interface AdAudience { id: string; name: string; seen: AdSeen; shared: boolean }
export interface AdTouch { id: string; name: string; stops: string[] }
export interface AdWhereHost {
  countries: () => string[]; names: () => readonly AdPlaceName[]; area: () => { name: string; cc: string; points: readonly LocPlace[] } | null; shops: () => readonly AdPlaceName[]; sample: () => boolean;
  get: () => AdSeen & { aud: string }; set: (x: Partial<AdSeen & { aud: string }>) => void; platforms: () => string[]; goal: () => string; name: (platform: string) => string; who: () => Record<string, unknown>; /** false: this platform cannot keep to what was chosen */ keeps: (platform: string) => boolean; may: () => boolean;
  size: (who: Record<string, unknown>, platforms: readonly string[], done: (x: AdSized) => void) => void; /** of a hundred people in this audience, how many are also in a kept one, as each platform says */ both?: (who: Record<string, unknown>, other: AdSeen, platforms: readonly string[], done: (x: Readonly<Record<string, number | null>>) => void) => void; touches: (id: string, seen: AdSeen) => AdTouch[]; change: (id: string, seen: AdSeen) => void; log: (type: string, payload: Record<string, unknown>) => void;
}
const awvSubject = (t: AdoLook["t"], k: string): string => { const w = adSubject(k); return w ? t(w) : k; };
const AWV_FIELDS = ["countries", "regions", "cities", "postcodes", "pin", "places_out"], AWV_ROWS = 30, AWV_KIND = { region: "regions", city: "cities", postcode: "postcodes", pin: "pin" } as const;
let awvTowns: AdPlaceName[] | null = null;
/** LynkMap's larger towns; every other place is found in the cloud (LynkMap's full search). */
export const adTowns = (): AdPlaceName[] => (awvTowns ??= (JSON.parse(AD_TOWNS) as [string, number, number, ...string[]][]).map(([cc, lat, lon, ...names]) => ({ id: `${cc}|${names[0]!}`, kind: "city", cc, names, at: [lat * 1000, lon * 1000] })));
export const adLand = (cc: string): AdPlace => ({ kind: "country", cc, name: cc, id: cc, at: null, km: null, out: false });
/** One row of "who sees it" in words: its places with their distances, and what is left out. */
export function adPlacesText(L: AdoLook, who: Partial<AdWhereWho>): string {
  const km = (n: number): string => new Intl.NumberFormat(L.locale, { style: "unit", unit: "kilometer" }).format(n), one = (x: { cc?: string; name?: string; place?: string; km?: number | null; kind?: string }): string => (x.kind === "country" ? L.country(x.cc!) : `${x.place ?? x.name ?? ""}${x.km ? `, ${km(x.km)}` : ""}`), near = (Array.isArray(who.near) ? who.near : who.near ? [who.near] : []) as { place?: string }[];
  const parts = [...(who.regions ?? []), ...(who.cities ?? []), ...(who.postcodes ?? []), ...near], some = parts.slice(0, 5).map(one), more = parts.length > 5 ? [L.t("adp_b_places", { n: new Intl.NumberFormat(L.locale).format(parts.length) })] : [];
  return [...(who.countries ?? []).map((c) => L.country(c)), ...some, ...more, ...(who.places_out?.length ? [`${L.t("adp_wh_out")}: ${who.places_out.slice(0, 5).map(one).join(", ")}`] : [])].join(" · ");
}

export class AdWherePage {
  text = ""; out = false; all = false; naming = false; name = ""; share = false; kept: AdAudience[] = []; asks: AdTouch[] | null = null; private with_ = ""; private over: Record<string, number | null> = {}; bad: AdPasteBad[] = []; private n = 0; private share_: number | null = null; private look: AdoLook | null = null;
  readonly sizer: AdSizer;
  constructor(private h: AdWhereHost) { this.sizer = new AdSizer((k, done) => { const [who, ps] = JSON.parse(k) as [Record<string, unknown>, string[]]; h.size(who, ps, done); }, () => { const d = typeof document === "undefined" ? null : document.getElementById("adoSize"); if (d && this.look) d.innerHTML = this.sizes(this.look); }); }
  fresh(): void { this.text = this.name = ""; this.out = this.all = this.naming = this.share = false; this.asks = null; this.bad = []; this.share_ = null; this.sizer.was = null; this.with_ = ""; this.over = {}; }
  /** A place by its name, without touching what is still being typed. */
  addOne(name: string): void { const was = this.text; this.text = name; this.add(); this.text = [this.text, was].filter(Boolean).join("\n"); }
  /** The line for the place box when this name is known, or null. */
  line(name: string): string | null { const L = this.look, land = this.h.countries().find((c) => L && adFold(L.country(c)) === adFold(name)); if (land) return land; const n = adFold(name) ? adFindPlace(this.index(), name).find((x) => x[1] === "same")?.[0] : undefined; return n === undefined ? null : name.trim(); }
  private lands(): string[] { return [...new Set(this.h.get().spots.filter((p) => !p.out).map((p) => p.cc))]; }
  private index(): AdPlaceName[] { const c = this.h.countries(); return [...this.h.names(), ...adTowns()].filter((p) => c.includes(p.cc)); }
  private put(p: AdPlace): void { this.h.set({ spots: adPutPlace(this.h.get().spots, p) }); }
  /** The countries already chosen come first; a line that fits nothing there is looked for in every country ads can show in. */
  private read(text: string): [AdPlace[], AdPasteBad[]] {
    const ix = this.index(), lands = this.lands(), open = this.h.countries(), good: AdPlace[] = [], bad: AdPasteBad[] = [];
    text.split(/\r\n|\r|\n/).forEach((line, i) => { let [g, b] = adPasted(line, ix, lands, open); if (b[0] && ["unknown", "meant"].includes(b[0][2]) && lands.length) { const [g2, b2] = adPasted(line, ix, open, open); if (g2.length || b[0][2] === "unknown") [g, b] = [g2, b2]; } for (const p of g) { if (good.some((q) => q.id === p.id && q.kind === p.kind)) bad.push([i + 1, line.trim(), "twice", []]); else good.push(p); } for (const x of b) bad.push([i + 1, x[1], x[2], x[3]]); });
    return [good, bad];
  }
  add(): void {
    const [good, bad] = this.read(this.text); for (const p of good) this.put(this.out ? { ...p, out: true } : p); this.bad = bad.filter((b) => b[2] !== "twice"); this.text = this.bad.map((b) => b[1]).join("\n"); if (good.length) this.h.log("adplaces.added", { places: good.length, waiting: this.bad.length });
  }
  why(t: AdoLook["t"], b: AdPasteBad): string { return b[2] === "km" ? `${b[1]}: ${t("adp_e_near", { a: AD_PLACE_KM[0], b: AD_PLACE_KM[1] })}` : t(b[2] === "country" ? "adp_wh_e_land" : b[2] === "which" ? "adp_wh_e_which" : "adp_wh_e_none", { name: b[1] }); }
  /** The place meant for a line that waits; its distance and its minus sign stay. */
  private pick(id: string, line: string): void {
    const p = this.index().find((x) => x.id === id); if (!p) return; const l = adPlaceLine(line), pin = l.km !== null || p.kind === "pin", km = l.km !== null && l.km >= AD_PLACE_KM[0] && l.km <= AD_PLACE_KM[1] ? l.km : AD_PLACE_NEAR;
    this.put({ kind: pin ? "pin" : p.kind, cc: p.cc, name: p.names[0]!, id: p.id, at: p.at, km: pin ? km : null, out: l.out || this.out }); this.bad = this.bad.filter((b) => b[1] !== line.trim()); this.text = this.text.split("\n").filter((x) => x.trim() !== line.trim()).join("\n");
  }
  private last(): string { return this.text.split(/\r\n|\r|\n/).filter((x) => x.trim()).pop() ?? ""; }
  private choices(L: AdoLook, ids: readonly string[], line: string): string { const ix = new Map(this.index().map((p) => [p.id, p])); return ids.length ? `<div class="sv-chips">${ids.map((id) => { const p = ix.get(id)!; return `<button type="button" class="${L.btn.secondary}" data-act="adp:o_pl_pick:${L.esc(encodeURIComponent(id))}~${L.esc(encodeURIComponent(line))}"><bdi data-names="off">${L.esc(p.names[0]!)}</bdi> · ${L.esc(L.country(p.cc))}${this.h.sample() && !id.includes("|") ? ` · ${L.esc(L.t("adp_sample"))}` : ""}</button>`; }).join("")}</div>` : ""; }
  private found(L: AdoLook): string { const line = this.last(), q = adPlaceLine(line).name; if (this.bad.length || [...q].length < 2) return ""; const near = adFindPlace(this.index(), q, this.lands(), 4).map((x) => x[0]), far = adFindPlace(this.index(), q, [], 6).map((x) => x[0]); return this.choices(L, [...new Set([...near, ...far])].slice(0, 6), line); }
  private sizes(L: AdoLook): string {
    const { t, esc } = L, now = this.sizer.now, num = (n: number): string => new Intl.NumberFormat(L.locale).format(n), rows = Object.entries(now ?? {}).filter(([, x]) => x.people);
    if (!rows.length) return `<p class="sv-note">${esc(t("adp_wh_none"))}</p>`;
    return `<ul class="sv-rows">${Object.entries(now!).map(([p, x]) => { const say = adSizeSays(x.people, x.seen ?? null), was = this.sizer.was?.[p], two = (n: readonly [number, number], f: (v: number) => string): string => `${f(n[0])} – ${f(n[1])}`, sub = [say ? t(`adp_wh_${say}`) : "", was?.people && x.people && String(was.people) !== String(x.people) ? t("adp_c_was", { n: two(was.people, num) }) : "", x.each ? `${t("adp_se_each", { n: two(x.each, L.money) })}${was?.each && String(was.each) !== String(x.each) ? ` (${t("adp_c_was", { n: two(was.each, L.money) })})` : ""}` : "", x.like ? `${t("adp_wh_like")}: ${["age", "gender", "interests"].flatMap((k) => (x.like![k] ?? []).slice(0, 2)).map(([k, n]) => `${awvSubject(t, k)} ${new Intl.NumberFormat(L.locale, { style: "percent" }).format(n / 100)}`).join(", ")}` : "", this.over[p] === undefined ? "" : `${t("adp_wh_over")} (${this.kept.find((a) => a.id === this.with_)?.name ?? ""}): ${this.over[p] === null ? t("adp_wh_none") : new Intl.NumberFormat(L.locale, { style: "percent" }).format(this.over[p]! / 100)}`].filter(Boolean); return `<li><span class="sv-main"><span class="sv-nm">${esc(this.h.name(p))}</span>${sub.map((s) => `<span class="sv-sub">${esc(s)}</span>`).join("")}</span><span>${x.people ? `<bdi>${num(x.people[0])} – ${num(x.people[1])}</bdi>` : esc(t("adp_wh_none"))}</span></li>`; }).join("")}</ul>`;
  }
  /** How each platform takes the places chosen: the weakest word counts. */
  note(L: AdoLook): string {
    const who = this.h.who(), goal = this.h.goal(), ways: Record<string, [AdWay, AdWhyNot]> = {}, has = AWV_FIELDS.slice(1).some((f) => who[f === "pin" ? "near" : f]); if (!has) return "";
    for (const p of this.h.platforms()) { const no = adMisses(p, who, goal).find(([c]) => AWV_FIELDS.includes(c)); ways[p] = no ? ["no", no[1]] : adHints(p, who).some((c) => AWV_FIELDS.includes(c)) ? ["hint", ""] : ["exact", ""]; }
    const all = (who["countries"] as string[]).length, few = this.h.platforms().flatMap((p) => { const own = ways[p]![0] === "no" ? null : adTurn(p, who, goal); if (!own?.[0] || !own[1].some(([c]) => AWV_FIELDS.includes(c))) return []; const on = own[0].countries; return [`<p class="sv-note">${L.esc(L.t("adp_se_part", { name: this.h.name(p), n: on.length < all ? on.map((c) => L.country(c)).join(", ") : L.t("adp_b_places", { n: new Intl.NumberFormat(L.locale).format(["regions", "cities", "postcodes", "near"].reduce((s, f) => s + ((own[0]![f] as unknown[] | undefined)?.length ?? 0), 0)) }) }))}</p>`]; });
    return adChoiceNoteHtml(L, ways, (k) => (k === "lynkomni" ? "LynkOmni" : this.h.name(k))) + few.join("");
  }
  /** After any choice: the size is asked for again, and only the last answer counts. */
  follow(): void { this.sizer.want(JSON.stringify([this.h.who(), this.h.platforms().filter((p) => p !== "lynkomni" && this.h.keeps(p))])); }
  redraw(): void { if (typeof document === "undefined" || !this.look) return; this.follow(); const d = document.getElementById("adoSize"), n = document.getElementById("adoCh_where"); if (d) d.innerHTML = this.sizes(this.look); if (n) n.innerHTML = this.note(this.look); }

  html(L: AdoLook, can: Readonly<Record<string, unknown>>): string {
    this.look = L; this.follow(); const { t, esc } = L, { spots, aud } = this.h.get(), num = (n: number): string => new Intl.NumberFormat(L.locale).format(n), lands = this.lands(), free = this.h.countries().filter((c) => !lands.includes(c) || !spots.some((p) => p.kind === "country" && p.cc === c));
    const btn = (act: string, word: string, on?: boolean): string => `<button type="button" class="${L.btn.secondary}"${on === undefined ? "" : ` aria-pressed="${on}"`} data-act="adp:${act}">${esc(t(word))}</button>`, parts = Object.values(AWV_KIND).some((k) => can[k]) || spots.some((p) => p.kind !== "country"), list = spots.filter((p) => !p.id.startsWith("area:")), shown = this.all ? list : list.slice(0, AWV_ROWS);
    const own = spots.filter((p) => p.id.startsWith("area:")), whole = own[0] ? `<li><span class="sv-main"><span class="sv-nm">${esc(t("adp_wh_area"))}</span><span class="sv-sub">${esc(`${L.country(own[0].cc)} · ${t("adp_b_places", { n: num(own.length) })}`)}</span></span><span class="sv-btns"><button type="button" class="${L.btn.secondary}" data-act="adp:o_pl_off:area" aria-label="${esc(t("adp_take", { name: t("adp_wh_area") }))}">${esc(t("adp_c_remove"))}</button></span></li>` : "";
    const rows = whole + shown.map((p) => { const n = spots.indexOf(p), name = p.kind === "country" ? L.country(p.cc) : p.name; return `<li><span class="sv-main"><span class="sv-nm">${p.kind === "country" ? esc(name) : `<bdi data-names="off">${esc(name)}</bdi>`}</span><span class="sv-sub">${esc([p.kind === "country" ? "" : L.country(p.cc), p.out ? t("adp_wh_out") : ""].filter(Boolean).join(" · "))}</span></span>${p.at ? `<label class="sv-field ad-km" for="adoKm${n}"><span>${esc(t("adp_km"))}</span><input class="text" id="adoKm${n}" data-in="adp:o_pl_km_${n}" inputmode="numeric" placeholder="10" value="${p.km ?? ""}" autocomplete="off"></label>` : ""}<span class="sv-btns">${parts ? btn(`o_pl_turn:${n}`, p.out ? "adp_wh_on" : "adp_wh_leave") : ""}<button type="button" class="${L.btn.secondary}" data-act="adp:o_pl_off:${n}" aria-label="${esc(t("adp_take", { name }))}">${esc(t("adp_c_remove"))}</button></span></li>`; }).join("");
    const mine = this.kept.find((a) => a.id === aud), moved = mine && JSON.stringify(mine.seen) !== JSON.stringify(this.now()), saved = !this.h.may() ? "" : this.asks ? `<div role="group" aria-label="${esc(t("adp_wh_touch"))}"><p>${esc(t("adp_wh_touch"))}</p><ul class="sv-rows">${this.asks.map((x) => `<li><span class="sv-main"><span class="sv-nm" dir="auto" data-names="off">${esc(x.name)}</span>${x.stops.length ? `<span class="sv-sub">${esc(t("adp_wh_stops", { name: x.stops.map(this.h.name).join(", ") }))}</span>` : ""}</span></li>`).join("")}</ul><p class="sv-btns">${btn("o_pl_yes", "adp_wh_yes")}${btn("o_pl_no", "adp_wh_no")}</p></div>`
      : this.naming ? `<label class="sv-field" for="adoAudName"><span>${esc(t("adp_name"))}</span><input class="text" id="adoAudName" data-in="adp:o_pl_name" placeholder="${esc(t("adp_x_town"))}" value="${esc(this.name)}" autocomplete="off"></label><label class="ad-tick" for="adoAudShare"><input type="checkbox" id="adoAudShare" data-act="adp:o_pl_share"${this.share ? " checked" : ""}><span class="sv-main"><span class="sv-nm">${esc(t("adp_wh_team"))}</span></span></label><p class="sv-btns">${btn("o_pl_keep", "adp_save")}${btn("o_pl_no", "adp_wh_no")}</p>` : `<p class="sv-btns">${moved ? btn("o_pl_change", "adp_wh_change") : ""}${btn("o_pl_new", "adp_wh_save")}</p>`;
    return `<h3>${esc(t("adp_wh_title"))}</h3>${this.kept.length ? `<label class="sv-field" for="adoAud"><span>${esc(t("adp_wh_saved"))}</span><select id="adoAud" data-in="adp:o_pl_aud"><option value="">${esc(t("adp_wh_own"))}</option>${this.kept.map((a) => `<option value="${esc(a.id)}"${a.id === aud ? " selected" : ""}>${esc(a.name)}</option>`).join("")}</select></label>` : ""}
      ${rows ? `<ul class="sv-rows ad-places">${rows}</ul>` : `<p class="sv-note">${esc(t("adp_wh_e_empty"))}</p>`}${list.length > AWV_ROWS ? `<p class="sv-btns"><span>${esc(t("adp_b_places", { n: num(list.length) }))}</span>${btn("o_pl_all", "adp_b_more", this.all)}</p>` : ""}${this.share_ === null ? "" : `<p class="sv-note">${esc(t("adp_wh_area_ok", { n: num(this.share_) }))}</p>`}
      ${free.length ? `<label class="sv-field" for="adoCountry"><span>${esc(t("adp_add"))}</span><select id="adoCountry" data-in="adp:o_pl_land"><option value="">${esc(t("adp_add"))}</option>${free.map((c): [string, string] => [c, L.country(c)]).sort((a, b) => a[1].localeCompare(b[1], L.locale)).map(([c, n]) => `<option value="${c}">${esc(n)}</option>`).join("")}</select></label>` : ""}
      ${parts ? `<label class="sv-field" for="adoPlace"><span>${esc(t("adp_wh_box"))}</span><textarea id="adoPlace" rows="2" data-in="adp:o_pl_text" data-draft="adp:o_pl_text" placeholder="${esc(t("adp_x_town"))}, 10 km">${esc(this.text)}</textarea></label><p class="sv-note">${esc(t("adp_wh_hint"))}</p>${this.bad.map((b) => this.choices(L, b[3], b[1])).join("")}<div id="adoFound" aria-live="polite">${this.found(L)}</div><div class="sv-chips" role="group" aria-label="${esc(t("adp_wh_title"))}">${btn("o_pl_out:0", "adp_wh_on", !this.out)}${btn("o_pl_out:1", "adp_wh_leave", this.out)}</div><p class="sv-btns">${btn("o_pl_put", "adp_wh_put")}${this.h.area() ? btn("o_pl_area", "adp_wh_area") : ""}${this.h.shops().length ? btn("o_pl_shops", "adp_wh_shops") : ""}</p>` : ""}<div id="adoCh_where" aria-live="polite">${this.note(L)}</div>${this.h.platforms().some((p) => p !== "lynkomni") ? `<h3>${esc(t("adp_wh_size"))}</h3><div id="adoSize" aria-live="polite">${this.sizes(L)}</div>${this.h.both && this.kept.some((a) => a.id !== aud) ? `<label class="sv-field" for="adoWith"><span>${esc(t("adp_wh_over"))}</span><select id="adoWith" data-in="adp:o_pl_with"><option value="">${esc(t("adp_se_one"))}</option>${this.kept.filter((a) => a.id !== aud).map((a) => `<option value="${esc(a.id)}"${a.id === this.with_ ? " selected" : ""}>${esc(a.name)}</option>`).join("")}</select></label>` : ""}` : ""}${saved}`;
  }
  private now(): AdSeen { const { spots, adults, list, crowd } = this.h.get(); return { spots: spots.map((p) => ({ ...p })), adults, list, crowd: structuredClone(crowd) }; }

  input(w: string, v: string): "redraw" | "typed" {
    if (w === "o_pl_land") { if (v) this.put(adLand(v)); return "redraw"; }
    if (w === "o_pl_with") { this.with_ = v; this.over = {}; const a = this.kept.find((x) => x.id === v); if (a) this.h.both!(this.h.who(), a.seen, this.h.platforms().filter((p) => p !== "lynkomni" && this.h.keeps(p)), (x) => { if (this.with_ === v) { this.over = { ...x }; this.redraw(); } }); return "redraw"; }
    if (w === "o_pl_aud") { const a = this.kept.find((x) => x.id === v); this.h.set(a ? { ...a.seen, spots: a.seen.spots.map((p) => ({ ...p })), crowd: structuredClone(a.seen.crowd), aud: a.id } : { aud: "" }); this.asks = null; return "redraw"; }
    if (w === "o_pl_name") { this.name = v; return "typed"; }
    if (w === "o_pl_text") { this.text = v; this.bad = []; const f = typeof document === "undefined" ? null : document.getElementById("adoFound"); if (f && this.look) f.innerHTML = this.found(this.look); return "typed"; }
    if (w.startsWith("o_pl_km_")) {
      const n = Number(w.slice(8)), { spots } = this.h.get(), p = spots[n]; if (!p?.at) return "typed"; const s = adDigits(v).trim(), was = this.index().find((x) => x.id === p.id)?.kind ?? "pin";
      this.h.set({ spots: spots.map((x, i) => (i !== n ? x : s === "" && was !== "pin" ? { ...x, kind: was, km: null } : { ...x, kind: "pin", km: /^\d{1,4}$/.test(s) ? Number(s) : 0 })) }); this.share_ = null; return "typed";
    }
    return "typed";
  }
  /** Returns what to say, or null when nothing needs saying. */
  act(w: string, v: string, t: AdoLook["t"]): { ok?: string; wrong?: { field: string; text: string }[] } {
    const { spots } = this.h.get(), n = Number(v);
    if (w === "o_pl_put") { this.add(); return this.bad.length ? { wrong: this.bad.map((b) => ({ field: "adoPlace", text: this.why(t, b) })) } : {}; }
    if (w === "o_pl_pick") { const [id, line] = v.split("~").map(decodeURIComponent); this.pick(id!, line ?? ""); return {}; }
    if (w === "o_pl_out") { this.out = v === "1"; return {}; } if (w === "o_pl_all") { this.all = !this.all; return {}; } if (w === "o_pl_share") { this.share = !this.share; return {}; }
    if (w === "o_pl_turn" && spots[n]) { const p = { ...spots[n]!, out: !spots[n]!.out }; this.h.set({ spots: p.out ? spots.map((x, i) => (i === n ? p : x)) : adPutPlace(spots.filter((_, i) => i !== n), p) }); return {}; }
    if (w === "o_pl_off") { this.h.set({ spots: v === "area" ? spots.filter((p) => !p.id.startsWith("area:")) : spots.filter((_, i) => i !== n) }); if (!this.h.get().spots.some((p) => p.id.startsWith("area:"))) this.share_ = null; return {}; }
    if (w === "o_pl_area") { const a = this.h.area()!, [got, share] = adInside(a.points), num = (i: number): string => (got.length > 1 ? `${a.name} ${i + 1}` : a.name); this.h.set({ spots: got.reduce((s, [lat, lon, km], i) => adPutPlace(s, { kind: "pin", cc: a.cc, name: num(i), id: `area:${i}`, at: [lat, lon], km, out: false }), spots.filter((p) => !p.id.startsWith("area:"))) }); this.share_ = share; return {}; }
    if (w === "o_pl_shops") { for (const s of this.h.shops()) this.put({ kind: "pin", cc: s.cc, name: s.names[0]!, id: s.id, at: s.at, km: AD_PLACE_NEAR, out: false }); return {}; }
    if (w === "o_pl_new") { this.naming = true; this.name = ""; this.share = false; return {}; } if (w === "o_pl_no") { this.naming = false; this.asks = null; return {}; }
    if (w === "o_pl_keep") {
      if (!this.name.trim()) return { wrong: [{ field: "adoAudName", text: t("adp_e_name") }] }; if (this.kept.some((a) => adFold(a.name) === adFold(this.name))) return { wrong: [{ field: "adoAudName", text: t("adp_wh_e_twice") }] };
      const id = `aud${++this.n}`; this.kept.push({ id, name: this.name.trim(), seen: this.now(), shared: this.share }); this.h.set({ aud: id }); this.naming = false; this.h.log("adaudience.saved", { audience: id, shared: this.share }); return { ok: "adp_ok_kept" };
    }
    if (w === "o_pl_change" || w === "o_pl_yes") {
      const { aud } = this.h.get(), a = this.kept.find((x) => x.id === aud); if (!a) return {}; const seen = this.now(), rows = this.h.touches(aud, seen); if (w === "o_pl_change" && rows.length) { this.asks = rows; return {}; }
      if (this.asks && JSON.stringify(rows) !== JSON.stringify(this.asks)) { this.asks = rows; return {}; }                 // another ad started meanwhile: it is named first too
      a.seen = seen; this.asks = null; this.h.change(aud, seen); this.h.log("adaudience.changed", { audience: aud, campaigns: rows.length }); return { ok: "adp_ok_kept" };
    }
    return {};
  }
  /** The audience a group was made from, while it still says the same. */
  same(seen: Partial<AdSeen> & Pick<AdSeen, "spots" | "adults" | "crowd">, aud: string): string { const a = this.kept.find((x) => x.id === aud); return a && JSON.stringify(a.seen) === JSON.stringify({ spots: seen.spots, adults: seen.adults, list: seen.list ?? "", crowd: seen.crowd }) ? aud : ""; }
}
export function adSeenWho(x: Pick<AdSeen, "spots" | "adults" | "crowd"> & { list?: string }): AdWhereWho & { adults?: boolean; lists?: string[] } {
  const lists = [...(x.list ? [x.list] : []), ...x.crowd.leave.filter((i) => i !== x.list)], who = adPeopleWho(x.crowd); return { ...adWhereWho(x.spots), ...(x.adults && !who["age"] ? { adults: true } : {}), ...(lists.length ? { lists } : {}), ...who };
}

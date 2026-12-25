/** The parts of LynkMap a person opens when they need them (MAP): sharing where I am, meeting in the middle, my history, measuring, shared
 *  taxis, road news from phone to phone, lists, maps for no internet, a business's own place, a hidden home, and what the map learned from
 *  many vehicles. Every rule comes from the engine (maplive, mapwork, mapsave); other people, vehicles and lines here are samples and
 *  say so. Words: web/map (mp_). */
import { MAP_REG } from "./map.generated.js";
import { MpHistory } from "./maplive.js";
import type { LiveMap, MpSpot } from "./maplive.js";
import { mpFlow, mpNewRoads, mpPass, mpSay, mpUsual } from "./mapwork.js";
import type { MpRide, MpWord } from "./mapwork.js";
import type { MpNet, MpReportKind } from "./mapnet.js";
import { mpAreaM2, mpLengthM } from "./mapgeo.js";
import { msCut, msDays, msMiddle, msOld } from "./mapsave.js";
import type { MsArea, MsBox } from "./mapsave.js";
import { locDistanceM } from "./location.js";
import type { LocPlace } from "./location.js";

type Named = { name: string; at: LocPlace };
export interface MxHost {
  t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; locale: () => string; now: () => number; live: LiveMap; km: (m: number) => string; long: (s: number) => string; pace: (mms: number) => string; money: (at: LocPlace) => string; about?: (minor: number, currency: string) => { text: string; rate: string } | null; clock: (t: number) => string;
  btn: (act: string, text: string, o?: { main?: boolean; on?: boolean; id?: string }) => string; field: (id: string, label: string, hint: string) => string; select: (id: string, label: string, list: readonly (readonly [string, string])[], value: string) => string; typed: Record<string, string>;
  me: () => LocPlace | null; /** Asks for the position first, as My position does. */ find: () => void; seconds: (a: LocPlace, b: LocPlace) => number | null; net: () => MpNet; road: (p: LocPlace) => string; roadName: (id: string) => string; box: () => MsBox; look: (at: LocPlace, zoom: number) => void; mark: (s: string) => string; keep: (k: "areas" | "mine", v: string) => void; kept: (k: "areas" | "mine") => string | null; places: readonly Named[];
}
const SHARE_S = [900, 3600, 28_800] as const, AREA_MAX = 30_000, FRIENDS = ["Amina", "Paul"] as const;
type List = { name: string; ids: string[] };
export class MapMore {
  measuring = false; points: LocPlace[] = []; private said: Record<string, string> = {}; private share_id = ""; private meeting = ""; private yes = new Set<string>(); private fair: { at: Named; s: number } | null = null; readonly history = new MpHistory(); private heard: MpWord[] = []; private dropped = false; private lists: List[] = []; private saved: MsArea[] = []; private learned: Record<string, "yes" | "no"> = {}; private gate: LocPlace[] | null = null;
  constructor(private h: MxHost) {
    try { this.saved = (JSON.parse(h.kept("areas") ?? "[]") as MsArea[]).filter((a) => typeof a.text === "string"); } catch { this.saved = []; }
    try { const m = JSON.parse(h.kept("mine") ?? "null") as { p: { n: string; a: LocPlace; l: string }[]; l: { n: string; p: string[] }[] } | null; for (const x of m?.p ?? []) h.live.add({ kind: "home", name: x.n, at: x.a, landmark: x.l, by: "me" }); this.lists = (m?.l ?? []).map((l) => ({ name: l.n, ids: l.p.flatMap((n) => h.live.places.find((p) => p.name === n && p.by === "me")?.id ?? []) })); } catch { this.lists = []; }
  }
  private X = (k: string, v?: Record<string, string | number>): string => this.h.esc(this.h.t(k, v));
  private num = (n: number): string => new Intl.NumberFormat(this.h.locale()).format(n);
  private day = (t: number): string => new Intl.DateTimeFormat(this.h.locale(), { dateStyle: "medium", timeStyle: "short" }).format(new Date(t * 1000));
  private row = (b: string, small: string, act = ""): string => `<div class="mp-line"><span><b>${this.h.esc(b)}</b><small>${this.h.esc(small)}</small></span>${act}</div>`;
  private note = (k: string): string => (this.said[k] ? `<p role="status" class="mp-said">${this.h.esc(this.said[k]!)}</p>` : "");
  private box(id: string, title: string, body: string, open = false): string { return `<details id="${id}"${open ? " open" : ""}><summary>${this.X(title)}</summary>${body}</details>`; }
  /** The person's own places and lists, kept on this device only. */
  mine(): void { const own = this.h.live.places.filter((p) => p.by === "me" && p.kind === "home"); this.h.keep("mine", JSON.stringify({ p: own.map((p) => ({ n: p.name, a: p.at, l: p.landmark ?? "" })), l: this.lists.map((l) => ({ n: l.name, p: l.ids.flatMap((i) => this.h.live.place(i)?.name ?? []) })) })); }
  /** A new position of the person: only what they are sharing right now hears of it. */
  moved(at: LocPlace): void { if (this.share_id && !this.h.live.iAm(this.share_id, "me", at).ok) this.share_id = ""; }
  arrived(place: string, at: LocPlace): void { this.history.keep({ t: this.h.now(), place, at }); }

  html(): string {
    const L = this.h.live, now = this.h.now(), on = this.share_id ? L.whereIs(this.share_id) : null; if (this.share_id && !on) this.share_id = "";
    const share = `<p class="mp-sub">${this.X("mp_s_me_s")}</p>${this.note("share")}${on ? `<p role="status"><b>${this.X("mp_s_on", { time: this.h.clock(on.ends) })}</b></p><div class="mp-row">${this.h.btn("x-unshare", this.h.t("mp_stop"), { main: true })}</div>` : `<div class="mp-row">${SHARE_S.map((s) => this.h.btn(`x-share:${s}`, this.h.long(s))).join("")}</div>`}`;
    const meet = !this.meeting ? `<div class="mp-row">${this.h.btn("x-meet", this.h.t("mp_t_ask", { names: this.list(FRIENDS) }), { main: true })}</div>` : `${FRIENDS.map((f) => this.row(f, this.yes.has(f) ? "✓" : "", this.yes.has(f) ? "" : this.h.btn(`x-yes:${f}`, this.h.t("mp_t_say", { name: f })))).join("")}${this.fair ? `<p role="status" class="mp-said">${this.X("mp_t_at", { place: this.fair.at.name, time: this.h.long(this.fair.s) })}</p>` : ""}<div class="mp-row">${this.h.btn("x-nomeet", this.h.t("mp_stop"))}</div>`;
    const H = this.history, hist = `<p class="mp-sub">${this.X("mp_y_s")}</p><div class="mp-row">${this.h.btn("x-keep", this.h.t("mp_y_on"), { on: H.on })}${H.items.length ? this.h.btn("x-forget:all", this.h.t("mp_y_all")) : ""}</div>${H.items.length ? [...H.items].reverse().map((x) => this.row(x.place, this.day(x.t), this.h.btn(`x-forget:${x.t}`, this.h.t("mp_k_remove")))).join("") : ""}`;
    const P = this.points, measure = `<div class="mp-row">${this.h.btn("x-measure", this.h.t("mp_x_h"), { on: this.measuring })}${P.length ? this.h.btn("x-undo", this.h.t("mp_k_undo")) + this.h.btn("x-clear", this.h.t("mp_k_cancel")) : ""}</div>${this.measuring ? `<p class="mp-sub">${this.X("mp_x_s")}</p>` : ""}${P.length > 1 ? `<p role="status" class="mp-said">${this.h.esc(this.h.km(mpLengthM(P)))}${P.length > 2 ? `<br>${this.h.esc(this.square(mpAreaM2(P)))}` : ""}</p>` : ""}`;
    const areas = `<div class="mp-row">${this.h.btn("x-area", this.h.t("mp_o_save"), { main: true })}</div>${this.note("area")}${this.saved.map((a, i) => this.row(a.name, `${this.h.t("mp_o_row", { n: this.num(a.roads), date: this.day(a.saved) })}${msOld(a, now) ? ` ${this.h.t("mp_o_old", { n: this.num(msDays(a, now)) })}` : ""}`, `${this.h.btn(`x-see:${i}`, this.h.t("mp_v_show"))}${this.h.btn(`x-drop:${i}`, this.h.t("mp_k_remove"))}`)).join("")}`;
    const lists = `${this.lists.map((l, i) => `<h3>${this.h.esc(l.name)}</h3>${l.ids.map((id) => L.place(id)).filter((p): p is MpSpot => !!p).map((p) => `<button type="button" class="mp-opt" data-act="map:mine:${p.id}"><span>${this.h.esc(p.name)}<small>${this.h.esc(p.landmark ?? "")}</small></span></button>`).join("")}<div class="mp-row">${this.h.btn(`x-nolist:${i}`, this.h.t("mp_k_remove"))}</div>`).join("")}${this.h.field("list", this.h.t("mp_e_new"), this.h.t("mp_e_new_x"))}<div class="mp-row">${this.h.btn("x-list", this.h.t("mp_k_bring"), { main: true })}</div>${this.note("list")}`;
    return this.box("mpShareMe", "mp_s_me", share, !!on || !!this.said["share"]) + this.box("mpMeet", "mp_t_meet", meet, !!this.meeting) + this.box("mpLists", "mp_e_h", lists) + this.box("mpSaved", "mp_o_h", areas, !!this.said["area"]) + this.box("mpHist", "mp_y_h", hist) + this.box("mpMeasure", "mp_x_h", measure, this.measuring) + this.box("mpTaxi", "mp_b_h", this.taxis()) + this.box("mpMesh", "mp_d_h", this.mesh(), !!this.heard.length);
  }
  private list = (k: readonly string[]): string => new Intl.ListFormat(this.h.locale(), { type: "conjunction" }).format(k);
  private square = (m2: number): string => (m2 < 100_000 ? `${this.num(Math.round(m2))} m²` : `${new Intl.NumberFormat(this.h.locale(), { maximumFractionDigits: 2 }).format(m2 / 1e6)} km²`);
  /** Sample lines with six sample riders each: the usual fare and wait are the middle ones, by the same rule real rides will follow. */
  private taxis(): string {
    const S = this.h.places, c = this.h.money(S[2]!.at); if (!c) return ""; const lines = [["1", 0, 2, 5000, 240], ["2", 2, 3, 3000, 180], ["3", 1, 2, 4000, 300]] as const, d = new Intl.NumberFormat(this.h.locale(), { style: "currency", currency: c }), digits = d.resolvedOptions().maximumFractionDigits ?? 2;
    return `<p class="mp-sub">${this.X("mp_b_s")}</p>${lines.map(([id, a, b, fare, wait]) => { const rides: MpRide[] = [-2, -1, 0, 0, 1, 2].map((k, i) => ({ line: id, from: S[a]!.name, to: S[b]!.name, fare: fare + k * 500, currency: c, wait_s: wait + k * 30, ride_s: 900, by: `r${i}` })), u = mpUsual(rides, id, S[a]!.name, S[b]!.name, c)!; return this.row(this.h.t("mp_ab", { a: S[a]!.name, b: S[b]!.name }), this.h.t("mp_b_fare", { price: d.format(u.fare / 10 ** digits), time: this.h.long(u.wait_s) }) + ((m) => (m ? ` ${m.text}` : ""))(this.h.about?.(u.fare, c) ?? null)); }).join("")}${((m) => (m ? `<p class="mp-sub">${this.h.esc(m.rate)}</p>` : ""))(this.h.about?.(1_000, c) ?? null)}`;
  }
  /** Two sample messages: a true one is kept and warns; one changed on its way is dropped. */
  private mesh(): string { return `<p class="mp-sub">${this.X("mp_d_s")}</p><div class="mp-row">${this.h.btn("x-hear", this.h.t("mp_d_try"))}</div>${this.heard.map((w) => `<p class="mp-said">${this.X("mp_d_got", { what: this.h.t(`mp_r_${w.kind}`), road: this.h.roadName(w.road), time: this.h.long(this.h.now() - w.t), n: this.num(w.hops) })}</p>`).join("")}`; }
  private hear(): void {
    const now = this.h.now(), sign = (key: string) => (s: string): string => this.h.mark(`${key}|${s}`), check = (key: string, body: string, sig: string): boolean => sign(key)(body) === sig, kind: MpReportKind = "flood", road = this.h.road(this.h.places[0]!.at), good = { ...mpSay(road, kind, now - 720, "k1", sign("k1")), hops: 1 }, bad = { ...mpSay(road, kind, now - 720, "k2", sign("k2")), t: now - 60 };
    const g = mpPass(this.heard, good, now, check); if (g.keep) { this.heard.push(g.keep); this.h.live.report({ road, kind, by: "mesh", t: g.keep.t }); } this.dropped = mpPass(this.heard, bad, now, check).why === "changed";
  }

  /** On a place's own card: lists, a business's own place, a hidden home. */
  place(mine: MpSpot | undefined): string {
    if (!mine) return `<details id="mpClaim"${this.said["claim"] ? " open" : ""}><summary>${this.X("mp_g_claim")}</summary>${this.note("claim")}<div class="mp-row">${this.h.btn("x-claim", this.h.t("mp_g_claim"))}</div></details>`;
    return `${this.lists.length ? `<div class="mp-row">${this.lists.map((l, i) => this.h.btn(`x-in:${i}:${mine.id}`, l.name, { on: l.ids.includes(mine.id) })).join("")}</div>` : ""}<div class="mp-row">${this.h.btn(`x-hide:${mine.id}`, this.h.t("mp_g_hide"), { on: this.h.live.hidden.has(mine.id) })}</div>${this.h.live.hidden.has(mine.id) ? `<p class="mp-sub" role="status">${this.X("mp_g_hidden")}</p>` : ""}`;
  }
  /** What many sample vehicles taught the map, for a person to check. */
  learn(shop: MpSpot | undefined): string {
    const S = this.h.places, now = this.h.now(), a = S[0]!.at, road = this.h.road(S[2]!.at), line = Array.from({ length: 12 }, (_, i): LocPlace => [a[0] - 14_000 - i * 700, a[1] - 9_000]), vans = Array.from({ length: 6 }, (_, i) => `v${i}`), found = mpNewRoads(vans.map((vehicle) => ({ vehicle, line })), [])[0]!, flow = mpFlow(vans.map((vehicle, i) => ({ road, vehicle, t: now - 60 * i, mms: 5_000 + i * 400 })), road, now)!;
    const ask = (k: string): string => (this.learned[k] ? `<span class="mp-sub">${this.X(this.learned[k] === "yes" ? "mp_k_did_add" : "mp_k_did_remove")}</span>` : `<div class="mp-row">${this.h.btn(`x-learn:${k}:yes`, this.h.t("mp_c_yes"), { main: true })}${this.h.btn(`x-learn:${k}:no`, this.h.t("mp_c_no"))}</div>`);
    if (shop && !this.gate) this.gate = Array.from({ length: 6 }, (_, i): LocPlace => [shop.at[0] + 300 + (i % 3) * 20, shop.at[1] + 250 + (i % 2) * 20]);
    return `<p>${this.X("mp_k_road", { n: this.num(found.vehicles), km: this.h.km(mpLengthM(found.line)) })}</p>${ask("road")}${shop ? `<p>${this.X("mp_k_gate", { n: this.num(this.gate!.length), name: shop.name })}</p>${ask("gate")}` : ""}<p>${this.X("mp_k_speed", { road: this.h.roadName(road), speed: this.h.pace(flow.mms), n: this.num(flow.vehicles) })}</p>`;
  }
  private agree(): void { const L = this.h.live, S = this.h.places, from: Record<string, LocPlace> = { me: this.h.me() ?? S[0]!.at, [FRIENDS[0]]: S[1]!.at, [FRIENDS[1]]: S[3]!.at }, spots = S.map((s, i) => ({ id: String(i), seconds: Object.fromEntries(Object.entries(from).flatMap(([p, at]) => { const x = locDistanceM(at, s.at) < 60 ? 0 : this.h.seconds(at, s.at); return x === null ? [] : [[p, x]]; })) })), r = L.meetAt(this.meeting, spots); this.fair = r.ok ? { at: S[Number(r.id)]!, s: r.longest_s! } : null; if (this.fair) this.h.look(this.fair.at.at, 14); }
  tap(p: LocPlace): boolean { if (!this.measuring) return false; this.points.push(p); return true; }
  act(k: string, v: string, w: string): void {
    const L = this.h.live, now = this.h.now(); this.said = {};
    if (k === "share") { const at = this.h.me(); if (!at) { this.h.find(); return; } const r = L.shareMe("me", Number(v)); if (r.ok) { this.share_id = r.id!; L.iAm(r.id!, "me", at); } } else if (k === "unshare") { L.stopMe(this.share_id, "me"); this.share_id = ""; this.said["share"] = this.h.t("mp_s_stopped"); }
    else if (k === "meet") { const r = L.meet("me", FRIENDS, 3600); this.meeting = r.ok ? r.id! : ""; this.yes.clear(); this.fair = null; } else if (k === "yes") { L.meetYes(this.meeting, v, true); this.yes.add(v); if (this.yes.size === FRIENDS.length) this.agree(); } else if (k === "nomeet") { this.meeting = ""; this.fair = null; }
    else if (k === "keep") { this.history.on = !this.history.on; } else if (k === "forget") this.history.forget(v === "all" ? "all" : { t: Number(v) });
    else if (k === "measure") { this.measuring = !this.measuring; } else if (k === "undo") this.points.pop(); else if (k === "clear") { this.points = []; this.measuring = false; }
    else if (k === "area") { const b = this.h.box(), mid = msMiddle(b), near = [...this.h.places].sort((p, q) => locDistanceM(p.at, mid) - locDistanceM(q.at, mid))[0]!, r = msCut(this.h.net(), b, near.name, now, AREA_MAX - this.saved.reduce((s, a) => s + a.text.length, 0)); if (typeof r === "string") this.said["area"] = this.h.t(r === "empty" ? "mp_o_empty" : "mp_o_big"); else { this.saved.push(r); this.h.keep("areas", JSON.stringify(this.saved)); this.said["area"] = this.h.t("mp_k_saved_area"); } }
    else if (k === "see") { const a = this.saved[Number(v)]; if (a) this.h.look(msMiddle(a.box), 14.5); } else if (k === "drop") { this.saved.splice(Number(v), 1); this.h.keep("areas", JSON.stringify(this.saved)); }
    else if (k === "list") { const n = (this.h.typed["list"] ?? "").trim().slice(0, MAP_REG.places.name_max); if (n && !this.lists.some((l) => l.name === n)) { this.lists.push({ name: n, ids: [] }); delete this.h.typed["list"]; this.mine(); } else this.said["list"] = this.h.t(n ? "mp_name_used" : "mp_k_e_person"); } else if (k === "nolist") { this.lists.splice(Number(v), 1); this.mine(); } else if (k === "in") { const l = this.lists[Number(v)]; if (l) { l.ids = l.ids.includes(w) ? l.ids.filter((x) => x !== w) : [...l.ids, w]; this.mine(); } }
    else if (k === "hear") this.hear(); else if (k === "claim") this.said["claim"] = this.h.t("mp_g_wait"); else if (k === "hide") { if (L.hidden.has(v)) L.hidden.delete(v); else L.hide(v, "blur_home", "me"); }
    else if (k === "learn") { this.learned[v] = w as "yes" | "no"; if (v === "gate" && this.gate) { const p = L.places.find((x) => x.kind === "shop"); if (p) L.learnGate(p.id, this.gate, w === "yes"); } }
  }
  get areas(): readonly MsArea[] { return this.saved; }
}

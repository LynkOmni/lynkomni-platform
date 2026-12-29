/** The parts of LynkMap a person opens when they need them (MAP): sharing where I am, meeting in the middle, my history, measuring, shared
 *  taxis, road news from phone to phone, lists, maps for no internet, a business's own place, a hidden home, and what the map learned from
 *  many vehicles. Every rule comes from the engine (maplive, mapwork, mapsave); other people, vehicles and lines here are samples and
 *  say so. Words: web/map (mp_). */
import { MAP_REG } from "./map.generated.js";
import { MpHistory } from "./maplive.js";
import type { LiveMap, MpHours, MpSpot } from "./maplive.js";
import { mdyPlan } from "./mapdays.js";
import type { MdyPlan } from "./mapdays.js";
import { mpFlow } from "./maptraffic.js";
import { mpIn, mpNewRoads, mpOut, mpPass, mpSay, mpUsual } from "./mapwork.js";
import type { MpFileKind, MpRide, MpRow, MpWord } from "./mapwork.js";
import type { MpNet, MpReportKind } from "./mapnet.js";
import { mpLengthM } from "./mapgeo.js";
import type { MsArea, MsBox } from "./mapsave.js";
import { mstParked } from "./mapstops.js";
import type { MstParked } from "./mapstops.js";
import { MapTools } from "./maptools.js";
import { locDistanceM } from "./location.js";
import type { LocPlace } from "./location.js";

import { MapPeople } from "./mappeople.js";
import type { MpPerson } from "./mappeople.js";

type Named = { name: string; at: LocPlace };
export interface MxHost {
  /** The hours known for a place, its own or the business's there. */ hours: (p: MpSpot) => readonly MpHours[] | null; /** The weekday where the map stands, 0 is Sunday. */ today: () => number; weekday: (n: number) => string; clock_min: (m: number) => string; /** Opens a day's places as stops, in their order. */ route: (stops: readonly Named[]) => void; print: (text: string) => void;
  t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; locale: () => string; now: () => number; live: LiveMap; km: (m: number) => string; long: (s: number) => string; pace: (mms: number) => string; money: (at: LocPlace) => string; about?: (minor: number, currency: string) => { text: string; rate: string } | null; clock: (t: number) => string;
  btn: (act: string, text: string, o?: { main?: boolean; on?: boolean; id?: string }) => string; field: (id: string, label: string, hint: string) => string; select: (id: string, label: string, list: readonly (readonly [string, string])[], value: string) => string; typed: Record<string, string>;
  me: () => LocPlace | null; /** Asks for the position first, as My position does. */ find: () => void; seconds: (a: LocPlace, b: LocPlace) => number | null; net: () => MpNet; road: (p: LocPlace) => string; roadName: (id: string) => string; box: () => MsBox; look: (at: LocPlace, zoom: number) => void; mark: (s: string) => string; link: (code: string) => string; keep: (k: "areas" | "mine", v: string) => void; kept: (k: "areas" | "mine") => string | null; places: readonly Named[]; /** The people who share where they are with this person. */ people?: () => Promise<readonly MpPerson[]>; show?: (pts: readonly LocPlace[]) => void; again?: () => void;
}
const SHARE_S = [900, 3600, 28_800] as const, FRIENDS = ["Amina", "Paul"] as const;
type List = { name: string; ids: string[]; /** Its sign on the map. */ sign?: string; hidden?: boolean; notes?: Record<string, string>; /** Open to anyone with its link until it ends. */ share?: { code: string; ends: number; add: boolean }; votes?: Record<string, string[]>; guests?: { name: string; at: LocPlace; by: string }[] };
/** The signs a list can have on the map. */
const SIGNS = ["★", "♥", "●", "◆", "▲", "✚"] as const;
export type MxRole = "home" | "work";
export class MapMore {
  readonly people: MapPeople; readonly tools: MapTools; private said: Record<string, string> = {}; private share_id = ""; private share_link = ""; readonly seers = new Set<string>(); private meeting = ""; private yes = new Set<string>(); private fair: { at: Named; s: number } | null = null; readonly history = new MpHistory(); private heard: MpWord[] = []; private dropped = false; private lists: List[] = []; private learned: Record<string, "yes" | "no"> = {}; private gate: LocPlace[] | null = null; private car: MstParked | null = null;
  constructor(private h: MxHost) {
    this.tools = new MapTools(h); this.people = new MapPeople({ t: (k, v) => h.t(k, v), esc: h.esc, now: h.now, long: h.long, day: (t) => this.day(t), btn: h.btn, people: () => (h.people ? h.people() : Promise.resolve([])), show: (p) => h.show?.(p), again: () => h.again?.(), keep: () => this.mine() });
    try { const m = JSON.parse(h.kept("mine") ?? "null") as { p: { n: string; a: LocPlace; l: string }[]; l: { n: string; p: string[]; g?: string; h?: boolean; o?: Record<string, string> }[]; c?: MstParked; r?: Partial<Record<MxRole, string>>; /** Names taken off this map. */ x?: string[] } | null; this.roles = { ...(m?.r ?? {}) }; for (const n of m?.x ?? []) this.people.off.add(n); this.car = m?.c ?? null; for (const x of m?.p ?? []) h.live.add({ kind: "home", name: x.n, at: x.a, landmark: x.l, by: "me" }); this.lists = (m?.l ?? []).map((l) => ({ name: l.n, ids: l.p.flatMap((n) => h.live.places.find((p) => p.name === n && p.by === "me")?.id ?? []), ...(l.g ? { sign: l.g } : {}), ...(l.h ? { hidden: true } : {}), notes: Object.fromEntries(Object.entries(l.o ?? {}).flatMap(([n, x]) => { const id = h.live.places.find((p) => p.name === n && p.by === "me")?.id; return id ? [[id, x]] : []; })) })); } catch { this.lists = []; }
  }
  private X = (k: string, v?: Record<string, string | number>): string => this.h.esc(this.h.t(k, v));
  private num = (n: number): string => new Intl.NumberFormat(this.h.locale()).format(n);
  private day = (t: number): string => new Intl.DateTimeFormat(this.h.locale(), { dateStyle: "medium", timeStyle: "short" }).format(new Date(t * 1000));
  private row = (b: string, small: string, act = ""): string => `<div class="mp-line"><span><b>${this.h.esc(b)}</b><small>${this.h.esc(small)}</small></span>${act}</div>`;
  private note = (k: string): string => (this.said[k] ? `<p role="status" class="mp-said">${this.h.esc(this.said[k]!)}</p>` : "");
  private box(id: string, title: string, body: string, open = false): string { return `<details id="${id}"${open ? " open" : ""}><summary>${this.X(title)}</summary>${body}</details>`; }
  /** The person's own places and lists, kept on this device only. */
  mine(): void { const own = this.h.live.places.filter((p) => p.by === "me" && p.kind === "home"); this.h.keep("mine", JSON.stringify({ p: own.map((p) => ({ n: p.name, a: p.at, l: p.landmark ?? "" })), l: this.lists.map((l) => ({ n: l.name, p: l.ids.flatMap((i) => this.h.live.place(i)?.name ?? []), ...(l.sign ? { g: l.sign } : {}), ...(l.hidden ? { h: true } : {}), ...(l.notes && Object.keys(l.notes).length ? { o: Object.fromEntries(Object.entries(l.notes).flatMap(([i, x]) => { const p = this.h.live.place(i); return p ? [[p.name, x]] : []; })) } : {}) })), ...(Object.keys(this.roles).length ? { r: this.roles } : {}), ...(this.parked ? { c: this.parked } : {}), ...(this.people.off.size ? { x: [...this.people.off] } : {}) })); }
  /** Where the person said the car is. */
  get parked(): MstParked | null { return mstParked(this.car, this.h.now()); }
  park(at: LocPlace | null, note = "", ends: number | null = null): void { this.car = at ? { at, note: note.trim().slice(0, MAP_REG.places.name_max), t: this.h.now(), ...(ends ? { ends } : {}) } : null; this.mine(); }
  // ---- home and work: two of the person's own places, one tap away
  roles: Partial<Record<MxRole, string>> = {}; private editing = -1; private fixing = 0;
  role(k: MxRole): MpSpot | null { const n = this.roles[k]; return (n && this.h.live.places.find((p) => p.name === n && p.by === "me")) || null; }
  setRole(k: MxRole, id: string): void { const p = this.h.live.place(id); if (!p) return; if (this.roles[k] === p.name) delete this.roles[k]; else this.roles[k] = p.name; this.mine(); }
  /** What stands on the map for an own place: the sign of its list; null when every list it is in is hidden. */
  shown(id: string): string | null { const L = this.lists.filter((l) => l.ids.includes(id)), seen = L.filter((l) => !l.hidden); return L.length && !seen.length ? null : (seen.find((l) => l.sign)?.sign ?? ""); }
  give(name: string, text: string): void { const a = document.createElement("a"), url = URL.createObjectURL(new Blob([text], { type: name.endsWith(".csv") ? "text/csv" : "text/plain" })); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 10_000); }
  /** Places from a file, added to the person's own; names already there stay as they are. */
  private brought: { rows: MpRow[]; bad: number } | null = null;
  ownFile(text: string, file: string): void { const kind = (/\.(csv|kml|gpx|geojson|json)$/i.exec(file)?.[1]?.toLowerCase().replace(/^json$/, "geojson") ?? "csv") as MpFileKind, r = mpIn(kind, text); this.said = {}; if (r.why) { this.brought = null; this.said["bring"] = this.h.t(`mp_k_e_${r.why}`); } else this.brought = { rows: r.rows, bad: r.bad.length }; }
  private bringHtml(): string { const B = this.brought; return `<label class="mp-file"><span>${this.X("mp_k_choose")}</span><input type="file" id="mp-own-file" data-map-own accept=".csv,.kml,.gpx,.geojson,.json"></label>${this.note("bring")}${B ? `<p role="status">${this.X("mp_k_found", { n: this.num(B.rows.length), bad: this.num(B.bad) })}</p>${B.rows.length ? `<div class="mp-row">${this.h.btn("x-bring", this.h.t("mp_k_bring"), { main: true })}</div>` : ""}` : ""}`; }
  // ---- which places of a list are open at a day and an hour the person chooses
  private when: { list: number; day: number; hour: number } | null = null;
  private openThen(p: MpSpot): "open" | "closed" | "unknown" { const W = this.when!, h = this.h.hours(p); if (!h) return "unknown"; const m = W.hour * 60; return h.some((x) => (x.day === W.day && x.open <= m && m < x.close) || (x.day === (W.day + 6) % 7 && x.open <= m + 1440 && m + 1440 < x.close)) ? "open" : "closed"; }
  private whenHtml(all: readonly MpSpot[], i: number): string {
    if (all.length < 1) return ""; const W = this.when; if (W?.list !== i) return `<div class="mp-row">${this.h.btn(`x-lopen:${i}`, this.h.t("mp_lo_h"))}</div>`;
    const rank = { open: 0, unknown: 1, closed: 2 }, rows = all.map((p) => ({ p, o: this.openThen(p) })).sort((a, b) => rank[a.o] - rank[b.o]);
    return `<div class="mp-two">${this.h.select("x-lday", this.h.t("mp_dy_day"), [0, 1, 2, 3, 4, 5, 6].map((d): [string, string] => [String((this.h.today() + d) % 7), this.h.weekday((this.h.today() + d) % 7)]), String(W.day))}${this.h.select("x-lhour", this.h.t("mp_dy_hour"), Array.from({ length: 24 }, (_, k): [string, string] => [String(k), this.h.clock_min(k * 60)]), String(W.hour))}</div><div role="status" id="mpThen${i}">${rows.map((x) => this.row(x.p.name, this.h.t(x.o === "open" ? "mp_lo_open" : x.o === "closed" ? "mp_lo_closed" : "mp_h_unknown"))).join("")}</div>`;
  }
  choose(id: string, value: string): boolean { if (!this.when) return false; if (id === "x-lday") this.when.day = Number(value); else if (id === "x-lhour") this.when.hour = Number(value); else return false; return true; }
  private listHtml(l: List, i: number): string {
    const E = this.editing === i, L = this.h.live, all = l.ids.map((id) => L.place(id)).filter((p): p is MpSpot => !!p);
    return `<h3>${this.h.esc(`${l.sign ? `${l.sign} ` : ""}${l.name}`)}</h3>${all.map((p, j) => `<div class="mp-line"><button type="button" class="mp-opt" data-act="map:mine:${p.id}"><span>${this.h.esc(p.name)}<small>${this.h.esc([l.notes?.[p.id], p.landmark].filter(Boolean).join(" · "))}</small></span></button>${this.open(l) ? this.heart(l, i, p.id, p.name) : ""}${E ? `<span class="mp-acts">${j ? `<button type="button" data-act="map:x-lup:${i}:${p.id}" aria-label="${this.X("mp_sp_up", { place: p.name })}">↑</button>` : ""}</span>${this.h.field(`note-${p.id}`, `${this.h.t("mp_l_note")}: ${p.name}`, this.h.t("mp_mark_x"))}` : ""}</div>`).join("")}${(l.guests ?? []).map((g) => `<div class="mp-line"><span><b>${this.h.esc(g.name)}</b><small>${this.h.esc(g.by)}</small></span>${this.open(l) ? this.heart(l, i, `g-${g.name}`, g.name) : ""}</div>`).join("")}${this.open(l) ? `${this.h.link(l.share!.code)}<p class="mp-sub">${this.X("mp_ca_lopen", { date: this.day(l.share!.ends) })}</p><div class="mp-row">${this.h.btn(`x-ladd:${i}`, this.h.t("mp_ca_ladd"), { on: l.share!.add })}</div>` : ""}${E ? `${this.h.field("lname", this.h.t("mp_name"), this.h.t("mp_e_new_x"))}<p class="mp-sub">${this.X("mp_l_sign")}</p><div class="mp-row">${SIGNS.map((s) => this.h.btn(`x-lsign:${i}:${s}`, s, { on: l.sign === s })).join("")}</div>` : ""}<div class="mp-row">${E ? this.h.btn(`x-lsave:${i}`, this.h.t("mp_k_save_area"), { main: true }) : this.h.btn(`x-ledit:${i}`, this.h.t("mp_l_edit"))}${this.h.btn(`x-lshare:${i}`, this.h.t("mp_ca_lshare"), { on: this.open(l) })}${this.h.btn(`x-lhide:${i}`, this.h.t("mp_l_hide"), { on: !!l.hidden })}${all.length ? this.h.btn(`x-lout:${i}`, this.h.t("mp_k_out")) : ""}${this.h.btn(`x-nolist:${i}`, this.h.t("mp_k_remove"))}</div>${this.whenHtml(all, i)}${this.daysHtml(l, i)}`;
  }
  /** Keeps what somebody shared: a whole list under its name, or one place. False when the name is there already. */
  keepShared(list: string, places: readonly { name: string; at: LocPlace; landmark: string }[]): boolean {
    if (list ? this.lists.some((l) => l.name === list) : this.h.live.places.some((p) => p.name === places[0]?.name)) return false; const L = this.h.live, ids = places.flatMap((x) => { const had = L.places.find((p) => p.name === x.name); if (had) return [had.id]; const r = L.add({ kind: "home", name: x.name, at: x.at, landmark: x.landmark, by: "me" }); return r.ok ? [r.id!] : []; });
    if (list) this.lists.push({ name: list, ids }); this.mine(); return ids.length > 0;
  }
  // ---- a list planned over days (mapdays.ts); nothing of it is kept
  private planned: { list: number; plan: MdyPlan } | null = null;
  private daysHtml(l: List, i: number): string {
    if (l.ids.length < 2) return ""; const T = this.h.typed, P = this.planned?.list === i ? this.planned.plan : null, name = (id: string): string => this.h.live.place(id)?.name ?? "", first = this.h.today(), D = MAP_REG.trip_days;
    return `<details id="mpDays${i}"${P ? " open" : ""}><summary>${this.X("mp_dp_h")}</summary><p class="mp-sub">${this.X("mp_dp_note", { from: this.h.clock_min(D.from_min), to: this.h.clock_min(D.to_min) })}</p>${this.h.select("dp-days", this.h.t("mp_dp_days"), Array.from({ length: D.most }, (_, n): [string, string] => [String(n + 1), this.num(n + 1)]), T["dp-days"] ?? "2")}${this.h.select("dp-first", this.h.t("mp_dy_first"), Array.from({ length: 7 }, (_, n): [string, string] => [String((first + n) % 7), this.h.weekday((first + n) % 7)]), T["dp-first"] ?? String(first))}${this.h.select("dp-stay", this.h.t("mp_dp_stay"), D.stay_min.map((m): [string, string] => [String(m), this.h.long(m * 60)]), T["dp-stay"] ?? "60")}<div class="mp-row">${this.h.btn(`x-days:${i}`, this.h.t("mp_dp_go"), { main: true })}</div>${P ? `<div role="status">${P.days.map((d, n) => (d.stops.length ? `<h4>${this.X("mp_dp_day", { n: this.num(n + 1), day: this.h.weekday(d.day) })}</h4><ol class="mp-steps" data-order="fixed" data-why="steps">${d.stops.map((s) => `<li><span>${this.h.esc(name(s.id))}${s.way_s > 59 ? `<small>${this.h.esc(this.h.long(s.way_s))}</small>` : ""}</span><b>${this.h.esc(`${this.h.clock_min(s.from)} – ${this.h.clock_min(s.to % 1440)}`)}</b></li>`).join("")}</ol><div class="mp-row">${this.h.btn(`x-dayway:${n}`, this.h.t("mp_dp_go_day"))}</div>` : "")).join("")}${P.left.map((x) => `<p class="mp-sub">${this.X(x.why === "shut" ? "mp_dp_shut" : "mp_dp_full", { name: name(x.id) })}</p>`).join("")}</div><div class="mp-row">${this.h.btn("x-daysout", this.h.t("mp_k_out"))}${this.h.btn("x-daysprint", this.h.t("mp_dt_print"))}</div>` : ""}</details>`;
  }
  private daysText(): string { const P = this.planned; if (!P) return ""; return [this.lists[P.list]?.name ?? "", ...P.plan.days.flatMap((d, n) => (d.stops.length ? ["", this.h.t("mp_dp_day", { n: this.num(n + 1), day: this.h.weekday(d.day) }), ...d.stops.map((s) => `${this.h.clock_min(s.from)} – ${this.h.clock_min(s.to % 1440)}  ${this.h.live.place(s.id)?.name ?? ""}`)] : []))].join("\n"); }
  private daysAct(k: string, v: string): boolean {
    const T = this.h.typed, P = this.planned, at = (id: string): LocPlace | undefined => this.h.live.place(id)?.at;
    if (k === "days") { const i = Number(v), l = this.lists[i]; if (l) this.planned = { list: i, plan: mdyPlan(l.ids.flatMap((id) => { const p = this.h.live.place(id); return p ? [{ id, hours: this.h.hours(p) }] : []; }), { days: Math.min(MAP_REG.trip_days.most, Math.max(1, Number(T["dp-days"] ?? 2))), first: Number(T["dp-first"] ?? this.h.today()), stay_min: Number(T["dp-stay"] ?? 60) }, (a, b) => { const x = at(a), y = at(b); return x && y ? this.h.seconds(x, y) : null; }) }; }
    else if (k === "dayway" && P) this.h.route((P.plan.days[Number(v)]?.stops ?? []).flatMap((s) => { const p = this.h.live.place(s.id); return p ? [{ name: p.name, at: p.at }] : []; }));
    else if (k === "daysout" && P) this.give("lynkmap-days.txt", this.daysText()); else if (k === "daysprint" && P) this.h.print(this.daysText()); else return false; return true;
  }
  private open(l: List): boolean { return !!l.share && l.share.ends > this.h.now(); }
  /** One vote for each person and place; who voted is seen by everyone in the list. */
  private heart(l: List, i: number, id: string, name: string): string { const v = l.votes?.[id] ?? []; return `<button type="button" data-act="map:x-lvote:${i}:${id}" aria-pressed="${v.includes("me")}" aria-label="${this.X("mp_ca_vote")}: ${this.h.esc(name)}">♥ ${this.num(v.length)}</button>`; }
  /** Friends in this list are samples: one votes, and one adds a place when others may add. */
  private friends(l: List): void { const first = l.ids[0], g = this.h.places[3]; if (first) { l.votes = { ...(l.votes ?? {}) }; l.votes[first] = [...new Set([...(l.votes[first] ?? []), FRIENDS[0]])]; } if (l.share?.add && g && !(l.guests ?? []).some((x) => x.name === g.name)) l.guests = [...(l.guests ?? []), { name: g.name, at: g.at, by: FRIENDS[1] }]; }
  private listAct(k: string, i: number, w: string): boolean {
    const l = this.lists[i]; if (!l) return false; const T = this.h.typed;
    if (k === "ledit") { this.editing = i; T["lname"] = l.name; for (const id of l.ids) T[`note-${id}`] = l.notes?.[id] ?? ""; } else if (k === "lhide") l.hidden = !l.hidden; else if (k === "lsign") { if (l.sign === w) delete l.sign; else l.sign = w; }
    else if (k === "lshare") { if (this.open(l)) { delete l.share; delete l.votes; } else { l.share = { code: this.h.mark(`${l.name}|${this.h.now()}|${Math.random()}`), ends: this.h.now() + MAP_REG.address.share_default_days * 86_400, add: false }; this.friends(l); } return true; }
    else if (k === "ladd" && l.share) { l.share.add = !l.share.add; this.friends(l); return true; } else if (k === "lvote" && this.open(l)) { const v = l.votes?.[w] ?? []; l.votes = { ...(l.votes ?? {}), [w]: v.includes("me") ? v.filter((x) => x !== "me") : [...v, "me"] }; return true; }
    else if (k === "lup") { const j = l.ids.indexOf(w); if (j > 0) [l.ids[j - 1], l.ids[j]] = [l.ids[j]!, l.ids[j - 1]!]; }
    else if (k === "lsave") { const n = (T["lname"] ?? "").trim().slice(0, MAP_REG.places.name_max); if (!n || this.lists.some((x, j) => j !== i && x.name === n)) { this.said["list"] = this.h.t(n ? "mp_name_used" : "mp_k_e_person"); return true; } l.name = n; l.notes = Object.fromEntries(l.ids.flatMap((id) => { const x = (T[`note-${id}`] ?? "").trim().slice(0, MAP_REG.places.note_max); return x ? [[id, x]] : []; })); this.editing = -1; }
    else if (k === "lout") this.give("lynkmap-list.csv", mpOut("csv", l.ids.flatMap((id) => { const p = this.h.live.place(id); return p ? [{ name: p.name, at: p.at, note: l.notes?.[id] ?? p.landmark ?? "" }] : []; }))); else return false;
    this.mine(); return true;
  }
  /** A new position of the person: only what they are sharing right now hears of it. */
  moved(at: LocPlace): void { if (this.share_id && !this.h.live.iAm(this.share_id, "me", at).ok) this.share_id = ""; }
  arrived(place: string, at: LocPlace): void { this.history.keep({ t: this.h.now(), place, at }); }

  /** Who may see where I am: the people I choose, never everybody. */
  whoHtml(): string { return `<p class="mp-sub">${this.X("mp_sm_who")}</p><div class="mp-row">${FRIENDS.map((f) => this.h.btn(`x-seer:${f}`, f, { on: this.seers.has(f) })).join("")}</div>`; }
  onlyHtml(code: string): string { return `<p class="mp-sub">${this.X("mp_sm_only", { names: this.list([...this.seers]) })}</p>${this.h.link(code)}`; }
  html(): string {
    const L = this.h.live, now = this.h.now(), on = this.share_id ? L.whereIs(this.share_id) : null; if (this.share_id && !on) this.share_id = "";
    const share = `<p class="mp-sub">${this.X("mp_s_me_s")}</p>${this.note("share")}${on ? `<p role="status"><b>${this.X("mp_s_on", { time: this.h.clock(on.ends) })}</b></p>${this.onlyHtml(this.share_link)}<div class="mp-row">${this.h.btn("x-unshare", this.h.t("mp_stop"), { main: true })}</div>` : `${this.whoHtml()}<div class="mp-row">${SHARE_S.map((s) => this.h.btn(`x-share:${s}`, this.h.long(s))).join("")}</div>`}`;
    const meet = !this.meeting ? `<div class="mp-row">${this.h.btn("x-meet", this.h.t("mp_t_ask", { names: this.list(FRIENDS) }), { main: true })}</div>` : `${FRIENDS.map((f) => this.row(f, this.yes.has(f) ? "✓" : "", this.yes.has(f) ? "" : this.h.btn(`x-yes:${f}`, this.h.t("mp_t_say", { name: f })))).join("")}${this.fair ? `<p role="status" class="mp-said">${this.X("mp_t_at", { place: this.fair.at.name, time: this.h.long(this.fair.s) })}</p>` : ""}<div class="mp-row">${this.h.btn("x-nomeet", this.h.t("mp_stop"))}</div>`;
    const H = this.history, hist = `<p class="mp-sub">${this.X("mp_y_s")}</p><div class="mp-row">${this.h.btn("x-keep", this.h.t("mp_y_on"), { on: H.on })}${H.items.length ? this.h.btn("x-forget:all", this.h.t("mp_y_all")) : ""}</div>${H.items.length ? [...H.items].reverse().map((x) => (this.fixing === x.t ? `${this.h.field("was", this.h.t("mp_name"), this.h.t("mp_name_x"))}<div class="mp-row">${this.h.btn(`x-was:${x.t}`, this.h.t("mp_k_save_area"), { main: true })}</div>` : this.row(x.place, this.day(x.t), `<span class="mp-acts">${this.h.btn(`x-wasnt:${x.t}`, this.h.t("mp_l_edit"))}${this.h.btn(`x-forget:${x.t}`, this.h.t("mp_k_remove"))}</span>`))).join("") + `<div class="mp-row">${this.h.btn("x-hout", this.h.t("mp_k_out"))}</div>` : ""}`;
    const measure = this.tools.measureHtml(), areas = this.tools.areasHtml();
    const lists = `${this.lists.map((l, i) => this.listHtml(l, i)).join("")}${this.h.field("list", this.h.t("mp_e_new"), this.h.t("mp_e_new_x"))}<div class="mp-row">${this.h.btn("x-list", this.h.t("mp_k_bring"), { main: true })}</div>${this.note("list")}`;
    return this.box("mpShareMe", "mp_s_me", share, !!on || !!this.said["share"]) + this.box("mpPeople", "mp_pe_h", this.people.html(), !!this.people.state) + this.box("mpMeet", "mp_t_meet", meet, !!this.meeting) + this.box("mpLists", "mp_e_h", lists) + this.box("mpSaved", "mp_o_h", areas, this.tools.told) + this.box("mpBring", "mp_k_in", this.bringHtml(), !!this.brought || !!this.said["bring"]) + this.box("mpHist", "mp_y_h", hist) + this.box("mpMeasure", "mp_x_h", measure, this.tools.measuring) + this.box("mpTaxi", "mp_b_h", this.taxis()) + this.box("mpMesh", "mp_d_h", this.mesh(), !!this.heard.length);
  }
  private list = (k: readonly string[]): string => new Intl.ListFormat(this.h.locale(), { type: "conjunction" }).format(k);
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
    return `<div class="mp-row">${this.h.btn(`role-home:${mine.id}`, this.h.t("mp_my_home"), { on: this.roles.home === mine.name })}${this.h.btn(`role-work:${mine.id}`, this.h.t("mp_my_work"), { on: this.roles.work === mine.name })}</div>${this.lists.length ? `<div class="mp-row">${this.lists.map((l, i) => this.h.btn(`x-in:${i}:${mine.id}`, l.name, { on: l.ids.includes(mine.id) })).join("")}</div>` : ""}<div class="mp-row">${this.h.btn(`x-hide:${mine.id}`, this.h.t("mp_g_hide"), { on: this.h.live.hidden.has(mine.id) })}</div>${this.h.live.hidden.has(mine.id) ? `<p class="mp-sub" role="status">${this.X("mp_g_hidden")}</p>` : ""}`;
  }
  /** What many sample vehicles taught the map, for a person to check. */
  learn(shop: MpSpot | undefined): string {
    const S = this.h.places, now = this.h.now(), a = S[0]!.at, road = this.h.road(S[2]!.at), line = Array.from({ length: 12 }, (_, i): LocPlace => [a[0] - 14_000 - i * 700, a[1] - 9_000]), vans = Array.from({ length: 6 }, (_, i) => `v${i}`), found = mpNewRoads(vans.map((vehicle) => ({ vehicle, line })), [])[0]!, flow = mpFlow(vans.map((vehicle, i) => ({ road, vehicle, t: now - 60 * i, mms: 5_000 + i * 400 })), road, now)!;
    const ask = (k: string): string => (this.learned[k] ? `<span class="mp-sub">${this.X(this.learned[k] === "yes" ? "mp_k_did_add" : "mp_k_did_remove")}</span>` : `<div class="mp-row">${this.h.btn(`x-learn:${k}:yes`, this.h.t("mp_c_yes"), { main: true })}${this.h.btn(`x-learn:${k}:no`, this.h.t("mp_c_no"))}</div>`);
    if (shop && !this.gate) this.gate = Array.from({ length: 6 }, (_, i): LocPlace => [shop.at[0] + 300 + (i % 3) * 20, shop.at[1] + 250 + (i % 2) * 20]);
    return `<p>${this.X("mp_k_road", { n: this.num(found.vehicles), km: this.h.km(mpLengthM(found.line)) })}</p>${ask("road")}${shop ? `<p>${this.X("mp_k_gate", { n: this.num(this.gate!.length), name: shop.name })}</p>${ask("gate")}` : ""}<p>${this.X("mp_k_speed", { road: this.h.roadName(road), speed: this.h.pace(flow.mms), n: this.num(flow.vehicles) })}</p>`;
  }
  private agree(): void { const L = this.h.live, S = this.h.places, from: Record<string, LocPlace> = { me: this.h.me() ?? S[0]!.at, [FRIENDS[0]]: S[1]!.at, [FRIENDS[1]]: S[3]!.at }, spots = S.map((s, i) => ({ id: String(i), seconds: Object.fromEntries(Object.entries(from).flatMap(([p, at]) => { const x = locDistanceM(at, s.at) < 60 ? 0 : this.h.seconds(at, s.at); return x === null ? [] : [[p, x]]; })) })), r = L.meetAt(this.meeting, spots); this.fair = r.ok ? { at: S[Number(r.id)]!, s: r.longest_s! } : null; if (this.fair) this.h.look(this.fair.at.at, 14); }
  tap(p: LocPlace): boolean { return this.tools.tap(p); }
  act(k: string, v: string, w: string): void {
    const L = this.h.live, now = this.h.now(); this.said = {}; this.tools.quiet(); if (this.tools.act(k, v) || this.daysAct(k, v) || this.people.act(k, v)) return; if (k === "lopen") { this.when = { list: Number(v), day: this.h.today(), hour: 12 }; return; }
    if (k === "seer") { if (!this.seers.delete(v)) this.seers.add(v); } else if (k === "share") { if (!this.seers.size) { this.said["share"] = this.h.t("mp_sm_need"); return; } const at = this.h.me(); if (!at) { this.h.find(); return; } const r = L.shareMe("me", Number(v), null, [...this.seers]); if (r.ok) { this.share_id = r.id!; this.share_link = this.h.mark(`me|${now}|${Math.random()}`); L.iAm(r.id!, "me", at); } } else if (k === "unshare") { L.stopMe(this.share_id, "me"); this.share_id = ""; this.said["share"] = this.h.t("mp_s_stopped"); }
    else if (k === "meet") { const r = L.meet("me", FRIENDS, 3600); this.meeting = r.ok ? r.id! : ""; this.yes.clear(); this.fair = null; } else if (k === "yes") { L.meetYes(this.meeting, v, true); this.yes.add(v); if (this.yes.size === FRIENDS.length) this.agree(); } else if (k === "nomeet") { this.meeting = ""; this.fair = null; }
    else if (k === "keep") { this.history.on = !this.history.on; } else if (k === "forget") this.history.forget(v === "all" ? "all" : { t: Number(v) });
    else if (k === "list") { const n = (this.h.typed["list"] ?? "").trim().slice(0, MAP_REG.places.name_max); if (n && !this.lists.some((l) => l.name === n)) { this.lists.push({ name: n, ids: [] }); delete this.h.typed["list"]; this.mine(); } else this.said["list"] = this.h.t(n ? "mp_name_used" : "mp_k_e_person"); } else if (k === "nolist") { this.editing = -1; this.lists.splice(Number(v), 1); this.mine(); } else if (k === "in") { const l = this.lists[Number(v)]; if (l) { l.ids = l.ids.includes(w) ? l.ids.filter((x) => x !== w) : [...l.ids, w]; this.mine(); } }
    else if (k[0] === "l" && this.listAct(k, Number(v), w)) { /* a list was changed */ }
    else if (k === "wasnt") { const x = this.history.items.find((i) => i.t === Number(v)); this.fixing = Number(v); this.h.typed["was"] = x?.place ?? ""; } else if (k === "was") { if (this.history.fix(Number(v), this.h.typed["was"] ?? "")) this.fixing = 0; }
    else if (k === "hout") this.give("lynkmap-history.csv", mpOut("csv", this.history.items.map((x) => ({ name: x.place, at: x.at, note: new Date(x.t * 1000).toISOString() }))));
    else if (k === "bring" && this.brought) { let n = 0; for (const r of this.brought.rows) if (L.add({ kind: "home", name: r.name, at: r.at, landmark: r.note, by: "me" }).ok) n++; this.brought = null; this.said["bring"] = this.h.t("mp_k_brought", { n: this.num(n) }); this.mine(); }
    else if (k === "hear") this.hear(); else if (k === "claim") this.said["claim"] = this.h.t("mp_g_wait"); else if (k === "hide") { if (L.hidden.has(v)) L.hidden.delete(v); else L.hide(v, "blur_home", "me"); }
    else if (k === "learn") { this.learned[v] = w as "yes" | "no"; if (v === "gate" && this.gate) { const p = L.places.find((x) => x.kind === "shop"); if (p) L.learnGate(p.id, this.gate, w === "yes"); } }
  }
  get points(): readonly LocPlace[] { return this.tools.points; }
  get measuring(): boolean { return this.tools.measuring; }
  get areas(): readonly MsArea[] { return this.tools.saved; }
}

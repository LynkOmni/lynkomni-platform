/** LynkAttend on LynkMap (catalog/map-places.v1.json attend-map; core/attend_place.py is the reference, contract/vectors/attendplace.v1.json):
 *  the door of each place of work on the map, and whether a door device stands at it. The device's own position is read by a tap, through
 *  LynkOmni's own card first, used once for the answer and forgotten: only the answer is kept or sent. The answer is a question to look at,
 *  never an accusation, and it never stops anyone from checking in. It works without the internet. */
import { mwTown } from "./mapworld.js";
import { mwDevice } from "./mapwhere.js";
import type { MwDoor } from "./mapwhere.js";
import { PlaceBook } from "./placebook.js";
import { PlaceMap } from "./placemap.js";
import type { PlShow } from "./placemap.js";
import type { PlaceFix } from "./permissions.js";
import { noticeHtml } from "./errorbox.js";
import { locDistanceM } from "./location.js";
import type { LocPlace } from "./location.js";

type Tf = (k: string, v?: Record<string, string | number>) => string;
export const APL_LEAST_M = 15, APL_MOST_M = 500, APL_START_M = 50, APL_ROUGH_M = 100;
export type AplSays = "there" | "away" | "unsure";
const aplEsc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** Why a door cannot be put on the map, or null. */
export function aplProblem(at: readonly number[] | null, radius: number | null): "place" | "radius" | null {
  if (!at || at.length !== 2 || !at.every((x) => Number.isInteger(x)) || Math.abs(at[0]!) > 90_000_000 || Math.abs(at[1]!) > 180_000_000) return "place";
  return radius === null || !Number.isInteger(radius) || radius < APL_LEAST_M || radius > APL_MOST_M ? "radius" : null;
}
/** A rough reading never says away unless it is away even at its best. */
export function aplSays(door: LocPlace, radius: number, at: LocPlace, acc: number): AplSays {
  if (aplProblem(door, radius) || aplProblem(at, APL_LEAST_M) || !Number.isInteger(acc) || acc < 0) return "unsure";
  const d = locDistanceM(door, at); return d - acc > radius ? "away" : d <= radius && acc <= APL_ROUGH_M ? "there" : "unsure";
}
/** One reading of where this device is, by a tap; null when the person said no or the device gave none. The reading stops at once. */
export async function aplRead(door: MwDoor, waitMs = 15_000): Promise<PlaceFix | null> {
  if (await door.need() !== "use") return null;
  return new Promise((done) => { let stop: (() => void) | null = null, over = false; const end = (f: PlaceFix | null): void => { if (over) return; over = true; clearTimeout(timer); done(f); stop?.(); }, timer = setTimeout(() => end(null), waitMs); stop = door.watch((f) => end(f), () => end(null)); if (over) stop(); });
}

export interface AplDoor { place: string; radius: number; by: string }
export interface AplDevice { id: string; name: string }
export interface AplHost { t: Tf; ns: string; slot: string; places: PlaceBook; root: () => HTMLElement | null; draw: () => void; may: () => boolean; who: () => string; now: () => number; clock: (ms: number) => string
  /** The door devices the manager added, and which of them is the one in the hand. */ devices: () => readonly AplDevice[]; mine: () => string; door?: () => MwDoor; /** The answer alone goes to the cloud. */ send?: (device: string, says: AplSays) => void }
export class AttendPlace {
  doors: AplDoor[] = []; readonly said = new Map<string, { says: AplSays; at: number }>(); busy = false; private f = { name: "", radius: "" }; private map: PlaceMap; private told: { ok: boolean; text: string } | null = null;
  constructor(private h: AplHost) { this.map = new PlaceMap(h.t, h.ns, h.slot, () => h.places, () => this.what()); }
  private e = (k: string, v?: Record<string, string | number>): string => aplEsc(this.h.t(k, v));
  private what(): PlShow | null {
    if (!this.doors.length) return null; const at = (p: string): LocPlace | null => this.h.places.get(p)?.at ?? null;
    return { title: "wm_title_at", rule: "wm_rule_at", near: true, marks: this.doors.map((d) => ({ key: d.place, place: d.place, text: d.place.slice(0, 12), name: d.place })),
      zones: this.doors.flatMap((d) => { const p = at(d.place); return p ? [{ zone: { shape: "circle" as const, lat: p[0], lon: p[1], radius_m: d.radius } }] : []; }),
      card: (place) => { const d = this.doors.find((x) => x.place === place); return d ? `<p><strong data-names="off" dir="auto">${aplEsc(place)}</strong></p><p>${this.e("wm_radius")}: ${d.radius}</p>` : ""; } };
  }
  set(place: string, radius: number | null): { ok: boolean; why?: string } {
    const p = place.trim(); if (!p) return { ok: false, why: "wm_why_place" }; if (aplProblem([0, 0], radius)) return { ok: false, why: "wm_why_radius" };
    this.doors = [...this.doors.filter((d) => d.place !== p), { place: p, radius: radius!, by: this.h.who() }]; return { ok: true };
  }
  sample(rows: readonly (readonly [string, LocPlace, number])[]): void { for (const [p, at, r] of rows) { this.h.places.set(p, at, this.h.who()); this.set(p, r); } }
  /** The nearest door decides: a device may serve any door of the business. */
  answer(fix: { at: LocPlace; acc_m: number }): AplSays | null {
    const l = this.doors.flatMap((d) => { const p = this.h.places.get(d.place)?.at; return p ? [aplSays(p, d.radius, fix.at, Math.round(fix.acc_m))] : []; }); return !l.length ? null : l.includes("there") ? "there" : l.includes("unsure") ? "unsure" : "away";
  }
  html(): string {
    const { ns, slot: s } = this.h, may = this.h.may(), mine = this.h.mine(), list = this.h.devices(), off = may ? "" : ` disabled data-why="${this.e("fd_ask_manager")}"`;
    const says = (id: string): string => { const x = this.said.get(id); return x ? `${this.e(`wm_at_s_${x.says}`)} · ${aplEsc(this.h.clock(x.at))}` : this.e("wm_at_s_none"); };
    const x = this.told, n = x ? noticeHtml(this.h.t, x.ok ? { level: "success", text: x.text } : { level: "warning", text: x.text }) : "";
    return `<div class="atp" data-item="att_place">${n}${this.map.html()}<section class="of-form"><h2>${this.e("wm_set_hr")}</h2><div class="acl-form"><label class="of-field" for="${s}P"><span>${this.e("fcm_col_place")}</span><input id="${s}P" data-in="${ns}:sname" autocomplete="off" value="${aplEsc(this.f.name)}" placeholder="${this.e("of_grid_eg", { x: "Riverside" })}"${off}></label><label class="of-field" for="${s}R"><span>${this.e("wm_radius")}</span><input id="${s}R" data-in="${ns}:sradius" inputmode="numeric" autocomplete="off" value="${aplEsc(this.f.radius || String(APL_START_M))}" placeholder="${this.e("of_grid_eg", { x: String(APL_START_M) })}"${off}></label></div>
      <div class="acl-acts"><button type="button" class="primary" data-act="${ns}:site"${off}>${this.e("acl_save")}</button><button type="button" class="ghost" data-act="${ns}:here"${off}${this.busy ? " aria-busy=\"true\"" : ""}>${this.e("wm_at_here")}</button></div></section>
      <section class="of-form"><h2>${this.e("ppl_at_door_devices")}</h2>${this.doors.length ? "" : `<p class="note">${this.e("wm_rule_at")}</p>`}<ul class="list">${list.map((d) => `<li><strong data-names="off" dir="auto">${aplEsc(d.name)}</strong><br>${says(d.id)}</li>`).join("")}</ul>${list.some((d) => d.id === mine) ? `<div class="acl-acts"><button type="button" class="ghost" data-act="${ns}:check"${this.busy ? " aria-busy=\"true\"" : ""}>${this.e("wm_at_check")}</button></div>` : ""}</section></div>`;
  }
  /** What the last press or reading told; it stands until the next one. */
  tell(): { ok: boolean; text: string } | null { return this.told; }
  private async read(then: (f: PlaceFix) => { ok: boolean; text: string }): Promise<void> {
    if (this.busy) return; this.busy = true; this.h.draw(); const f = await aplRead(this.h.door?.() ?? mwDevice(this.h.root, () => this.h.t)); this.busy = false; this.told = f ? then(f) : { ok: false, text: this.h.t("wm_at_failed") }; this.h.draw();
  }
  check(): Promise<void> {
    const id = this.h.mine(), name = this.h.devices().find((d) => d.id === id)?.name ?? "";
    return this.read((f) => { const a = this.answer(f as { at: LocPlace; acc_m: number }); if (!a) return { ok: false, text: this.h.t("wm_at_none") }; this.said.set(id, { says: a, at: this.h.now() }); this.h.send?.(id, a); return { ok: a === "there", text: a === "unsure" ? this.h.t("wm_at_failed") : `${name}: ${this.h.t(`wm_at_s_${a}`)}` }; });
  }
  private here(): Promise<void> {
    return this.read((f) => { if (f.acc_m > APL_ROUGH_M) return { ok: false, text: this.h.t("wm_at_failed") }; const r = this.save(); if (!r.ok) return r; this.h.places.set(r.place, f.at as LocPlace, this.h.who()); return r; });
  }
  private save(): { ok: boolean; text: string; place: string } {
    const place = this.f.name.trim(), n = Number(this.f.radius.trim() || APL_START_M), r = this.set(place, n); if (r.ok) this.f = { name: "", radius: "" };
    return { ok: r.ok, place, text: r.ok ? this.h.t("wf_ok_saved") : this.h.t(r.why!, { from: APL_LEAST_M, to: APL_MOST_M }) };
  }
  /** Takes a press of its own; false when it is not for this page. */
  act(a: string): boolean { if (!a.startsWith(`${this.h.ns}:`)) return false; if (!this.busy) this.told = null; const r = this.press(a); if (r?.note) this.told = r.note; return true; }
  private press(a: string): { note: { ok: boolean; text: string } | null } | null {
    const { ns } = this.h; if (a === `${ns}:check`) { void this.check(); return { note: null }; }
    if (a !== `${ns}:site` && a !== `${ns}:here`) return this.h.may() || !a.startsWith(`${ns}:mplaced`) ? this.map.act(a, this.h.who()) : { note: null };
    if (!this.h.may()) return { note: { ok: false, text: this.h.t("fd_ask_manager") } };
    if (a === `${ns}:here`) { if (!this.f.name.trim()) return { note: { ok: false, text: this.h.t("wm_why_place") } }; void this.here(); return { note: null }; }
    const r = this.save(); return { note: { ok: r.ok, text: r.text } };
  }
  input(a: string, v: string): boolean { const { ns } = this.h; if (a === `${ns}:sname`) this.f.name = v; else if (a === `${ns}:sradius`) this.f.radius = v; else return this.map.input(a, v); return true; }
}
export const aplBook = (): PlaceBook => new PlaceBook(undefined, mwTown);

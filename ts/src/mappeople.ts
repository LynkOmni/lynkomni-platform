/** Who shows this person where they are, in one place (MAP; the leader's options, 29 December 2026): each name with how old the position is and
 *  when the sharing ends, all of them on the map, and one press to take somebody off this map without telling them anything. Nothing is
 *  followed: the position is asked for when the person looks, and a sharing that has ended is gone from the list.
 *  The cloud is services/map_cloud.py shows_me. Words: web/map (mp_pe_, mp_op_). */
import type { LocPlace } from "./location.js";

export interface MpPerson { id: string; name: string; at: LocPlace | null; t: number; ends: number }
export interface MpeHost { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; now: () => number; long: (s: number) => string; day: (t: number) => string; btn: (act: string, text: string, o?: { main?: boolean; on?: boolean }) => string;
  /** The people who share with this person now; throws without internet. */ people: () => Promise<readonly MpPerson[]>; show: (pts: readonly LocPlace[]) => void; again: () => void; /** The names taken off this map are kept with the person's own places. */ keep: () => void }
export class MapPeople {
  list: readonly MpPerson[] = []; state: "" | "wait" | "offline" | "here" = ""; readonly off = new Set<string>();
  constructor(private h: MpeHost) {}
  private X = (k: string, v?: Record<string, string | number>): string => this.h.esc(this.h.t(k, v));
  private get now(): readonly MpPerson[] { const t = this.h.now(); return this.list.filter((p) => p.ends > t); }
  async look(): Promise<void> { this.state = "wait"; this.h.again(); try { this.list = await this.h.people(); this.state = "here"; const at = this.pins().map((p) => p.at); if (at.length) this.h.show(at); } catch { this.state = "offline"; } this.h.again(); }
  /** On the map: everybody who is not taken off it and whose position is known. */
  pins(): { id: string; at: LocPlace; name: string }[] { return this.state === "here" ? this.now.flatMap((p) => (p.at && !this.off.has(p.name) ? [{ id: `w-${p.id}`, at: p.at, name: p.name }] : [])) : []; }
  html(): string {
    const row = (p: MpPerson): string => { const off = this.off.has(p.name); return `<div class="mp-line"><span><b>${this.h.esc(p.name)}</b><small>${p.at ? this.X("mp_op_seen", { time: this.h.long(Math.max(0, this.h.now() - p.t)) }) : this.X("mp_pe_none_yet")}</small><small>${this.X("mp_op_until", { time: this.h.day(p.ends) })}</small></span><span class="mp-acts">${p.at && !off ? this.h.btn(`x-peat:${p.id}`, this.h.t("mp_pe_show")) : ""}${this.h.btn(`x-peoff:${p.id}`, this.h.t(off ? "mp_pe_back" : "mp_pe_off"))}</span></div>`; };
    const all = this.now, says = this.state === "wait" ? `<div data-wait-area data-shape="list" role="status">${this.X("loading")}</div>` : this.state === "offline" ? `<p role="status" class="mp-said">${this.X("mp_op_offline")}</p>` : this.state === "here" && !all.length ? `<p role="status" class="mp-sub">${this.X("mp_pe_nobody")}</p>` : all.map(row).join("");
    return `<p class="mp-sub">${this.X("mp_pe_s")}</p>${says}<div class="mp-row">${this.h.btn("x-people", this.h.t(this.state === "here" ? "mp_op_look" : "mp_pe_see"), { main: this.state !== "here" })}</div>`;
  }
  act(k: string, v: string): boolean {
    if (k === "people") void this.look(); else if (k === "peat") { const p = this.now.find((x) => x.id === v); if (p?.at) this.h.show([p.at]); }
    else if (k === "peoff") { const p = this.list.find((x) => x.id === v); if (p) { if (!this.off.delete(p.name)) this.off.add(p.name); this.h.keep(); } } else return false;
    return true;
  }
}

/** The rooms people meet in: how many they hold, where they are, who has them next, and giving one back. */
import { esc } from "./app.js"; import { Holding } from "./holding.js"; import type { View } from "./laws.js"; import type { Word } from "./words.js"; import type { Room } from "../src/meet.js"; import { dayOf, longDay, timeText } from "./dates.js";
interface Next { home: string; uid: string; start: number; end: number; name: string }
export abstract class Rooming extends Holding {
  private rooms: Room[] | null = null; private next: Next[] | null = null;
  protected override lawLines(): [string, string, Word, string][] { return this.run!.has["rooms"] && this.may("boxes") && !this.run!.only.length ? [...super.lawLines(), ["rooms", "locate", "mt_rooms", this.t("mt_rooms_row")]] : super.lawLines(); }
  protected override lawOpens(v: View): void {
    super.lawOpens(v); if (v !== "rooms" && v !== "room") return; const id = v === "room" ? this.at : ""; if (v === "rooms") this.rooms = null; this.next = null;
    void this.gets<{ rooms: Room[]; next: Next[] }>("run.rooms", id ? { id } : {}, (x) => { this.rooms = x.rooms; this.next = x.next; const r = x.rooms.find((y) => y.id === id); if (r) this.v = { mt_name: r.name, mt_seats: r.seats ? String(r.seats) : "", mt_where: r.where, mt_has: r.has }; });
  }
  protected override lawAct(a: string, v: string): boolean {
    switch (a) {
      case "room": this.to("room", v); return true; case "room_new": this.to("room"); this.root.querySelector<HTMLElement>("#mt_name")?.focus(); return true;
      case "room_go": { const name = (this.v["mt_name"] ?? "").trim(), s = (this.v["mt_seats"] ?? "").trim(), seats = Number(s || 0); if (!name) { this.need("mt_name", "tl_need_name"); return true; } if (!Number.isInteger(seats) || seats < 0 || seats > 100_000) { this.need("mt_seats", "x_seats_wrong"); return true; } void this.go(a, "run.rooms.save", { ...(this.at ? { id: this.at } : {}), room: { name, seats, where: this.v["mt_where"] ?? "", has: this.v["mt_has"] ?? "" } }, "mt_name", () => this.to("rooms", "", { level: "success", text: this.t("tl_kept") })); return true; }
      default: return super.lawAct(a, v);
    }
  }
  protected override lawDrop(kind: string, id: string): boolean {
    if (kind === "room") { void this.go("drop", "run.rooms.drop", { id }, "", (x: { count: number }) => this.to("rooms", "", { level: "success", text: this.t(x.count ? "mt_gone_n" : "tl_gone", { n: x.count }) })); return true; }
    if (kind === "roomuse") { const u = this.next!.find((x) => `${x.home} ${x.uid}` === id)!; void this.go("drop", "run.rooms.free", { id: this.at, mailbox: u.home, uid: u.uid }, "", () => { this.next = this.next!.filter((x) => x.uid !== u.uid || x.home !== u.home); this.note = { level: "success", text: this.t("mt_freed", { x: esc(u.name) }) }; this.draw(); }); return true; }
    return super.lawDrop(kind, id);
  }
  protected override lawBody(): string | null {
    const t = this.t, loading = this.note?.level === "error" ? "" : `<p class="hint" role="status">${t("sx_loading")}</p>`, l = this.rooms; if (this.view !== "rooms" && this.view !== "room") return super.lawBody(); if (!l) return loading;
    if (this.view === "rooms") return `<p class="hint">${t("mt_rooms_how")}</p>${l.length ? `<ul class="lines" data-order="alpha">${l.map((r) => this.item("locate", esc(r.name), [r.seats ? t(r.seats === 1 ? "mt_one_seat" : "mt_n_seats", { n: r.seats }) : "", esc(r.where)].filter(Boolean).join(", "), "room", r.id)).join("")}</ul>` : this.none("mt_no_rooms")}<p class="adds"><button type="button" class="btn main" data-act="room_new">${this.i("plus")}${t("mt_room_new")}</button></p>`;
    const r = l.find((x) => x.id === this.at), days = new Map<string, Next[]>(); for (const n of (this.next ?? []).slice(0, 12)) { const k = longDay(dayOf(n.start)); days.set(k, [...days.get(k) ?? [], n]); }
    return `${this.line("mt_name", t("mt_name"), t("mt_name_hint"), 'maxlength="100"')}${this.line("mt_seats", t("mt_seats"), "8", 'inputmode="numeric" maxlength="6"')}${this.line("mt_where", t("mt_where"), t("mt_where_hint"))}${this.line("mt_has", t("mt_has"), t("mt_has_hint"), 'maxlength="300"')}<div class="feet">${r ? this.bin("room", r.id, r.name) : ""}<span class="gap"></span>${this.btn("room_go", t("sx_save"), true)}</div>${!r ? "" : `<h3>${t("mt_next")}</h3>${days.size ? [...days].map(([d, n]) => `<h4>${esc(d)}</h4><ul class="lines" data-order="fixed" data-why="time_size">${n.map((x) => `<li>${this.i("clock")}<span class="goto"><b>${t("ca_from_to", { a: timeText(x.start), b: timeText(x.end) })}</b><small>${esc(x.name)}</small></span>${this.bin("roomuse", `${x.home} ${x.uid}`, x.name, "mt_free_it")}</li>`).join("")}</ul>`).join("") : this.none("mt_next_none")}`}`;
  }
}

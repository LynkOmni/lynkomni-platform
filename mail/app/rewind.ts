/** The time machine of one mailbox: which day, what would change, and one press. Looking never changes anything, and every time back can be taken back. */
import { esc, type Bag } from "./app.js"; import type { Answer, Ask, Box } from "./door.js"; import type { Notice } from "../../ts/src/errorbox.js";
import type { Back, Change } from "../src/past.js"; import { deviceKeys } from "./gate.js"; import { Sheet } from "./sheet.js"; import type { Word } from "./words.js";

interface Seen { days: number; list: { start: number; changed: number; lost: number }[]; backs: Back[]; going: boolean }
export interface RewindHost { done(): void; changed(): void }
const QUARTER = 900_000, two = (n: number): string => String(n).padStart(2, "0"), n = (x: number): string => x.toLocaleString();
const dayOf = (at: number): string => { const d = new Date(at); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; }, hourOf = (at: number): string => { const d = new Date(at); return `${two(d.getHours())}:${two(d.getMinutes())}`; };
/** The first moment of the last days where the reader is, newest first. A day is not always 24 hours long. */
export const mornings = (now: number, count: number): number[] => { const d = new Date(now); return Array.from({ length: count }, (_x, i) => new Date(d.getFullYear(), d.getMonth(), d.getDate() - i).getTime()); };

export class Rewind extends Sheet {
  private view: "home" | "look" = "home"; private seen: Seen | null = null; private at = 0; private look: Change | null = null; private late = 0; private open = true;
  constructor(root: HTMLElement, bag: Bag, ask: Ask, private box: Box, private host: RewindHost) { super(root, bag, ask, deviceKeys()); this.listen(); this.draw(); void this.load(); }
  private async load(): Promise<void> {
    const a = await this.ask("past", { box: this.box.id, days: mornings(Date.now(), 31) }); if (!this.open || !this.root.isConnected) return;
    if (a.error) this.note ??= this.wrong(a, ""); else { const was = this.seen?.going, l = a.v as Seen, last = l.backs[0]; this.seen = l; if (was && !l.going && last) { this.note = { level: "success", text: this.t(last.undoes ? "bk_undone" : "bk_done") }; this.host.changed(); } }
    if (this.view === "home") this.draw(); clearTimeout(this.late); if (this.seen?.going) this.late = setTimeout(() => void this.load(), 1000) as unknown as number;
  }
  protected override wrong(a: Answer, field: string): Notice { const how: Partial<Record<string, Word>> = { past_far: "bk_how_far", past_going: "bk_how_going", undo_late: "bk_how_late", past_off: "bk_how_late" }, h = how[a.error ?? ""], w = super.wrong(a, a.error === "past_far" ? "bk_day" : field); return h ? { ...w, how: this.t(h, { n: this.seen?.days ?? "" }) } : w; }
  /** Day and time in words: "Sunday 27 December, 09:00". */
  private moment(at: number, clock = true): string { const d = new Date(at), same = d.getFullYear() === new Date().getFullYear(), day = d.toLocaleDateString([], { weekday: "long", day: "numeric", month: "long", ...(same ? {} : { year: "numeric" }) }); return clock ? `${day}, ${d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}` : day; }
  private to(v: "home" | "look"): void { this.view = v; this.note = null; this.draw(); const s = this.root.querySelector(".in"); if (s) s.scrollTop = 0; }
  private set(at: number): void { this.at = at; this.v["bk_day"] = dayOf(at); this.v["bk_time"] = hourOf(at); }
  /** The day and time as they stand in the two fields, on the quarter of an hour before it: that is how fine the time machine is. */
  private typed(): number | null { const d = /^(\d{4})-(\d\d)-(\d\d)$/.exec(this.v["bk_day"] ?? ""), h = /^(\d\d):(\d\d)/.exec(this.v["bk_time"] || "00:00"); if (!d || !h) return null; return Math.floor(new Date(Number(d[1]), Number(d[2]) - 1, Number(d[3]), Number(h[1]), Number(h[2])).getTime() / QUARTER) * QUARTER; }
  private async would(act: string): Promise<void> {
    const at = this.typed(); if (at === null || at >= Date.now()) { this.need("bk_day", at === null ? "bk_no_day" : "bk_later_day"); return; }
    await this.go(act, "past.look", { box: this.box.id, at }, "bk_day", (c: Change) => { this.set(at); this.look = c; this.view = "look"; });   // what is shown and what the button does are always the same day if (this.view === "look" && !this.note) { const s = this.root.querySelector(".in"); if (s) s.scrollTop = 0; this.root.querySelector<HTMLElement>(".would")?.focus(); }
  }
  protected override need(field: string, w: Word): void { super.need(field, w); this.note = { ...this.note!, how: this.t("bk_how_pick") }; this.draw(); this.root.querySelector<HTMLElement>(`#${field}`)?.focus(); }
  protected act(a: string, v: string): void {
    if (a !== "undo") this.sure = ""; switch (a) {
      case "shut": this.open = false; clearTimeout(this.late); this.v = {}; this.host.done(); return; case "to": this.to("home"); void this.load(); return; case "keep": this.draw(); return;
      case "day": this.v["bk_day"] = dayOf(Number(v)); this.v["bk_time"] = hourOf(Number(v)); void this.would(`day${v}`); return; case "see": void this.would("see"); return;
      case "put": void this.go("put", "past.back", { box: this.box.id, at: this.at }, "", async () => { this.view = "home"; if (this.seen) this.seen = { ...this.seen, going: true }; await this.load(); }); return;
      case "ask_undo": this.sure = v; this.draw(); this.root.querySelector<HTMLElement>("[data-act=undo]")?.focus(); return;
      case "undo": void this.go("undo", "past.undo", { box: this.box.id, id: v }, "", async () => { this.sure = ""; if (this.seen) this.seen = { ...this.seen, going: true }; await this.load(); }); return;
    }
  }
  protected get mark(): string { return `bk-${this.view}`; } protected head(): string { return this.t("bk_title"); } protected before(): string | null { return this.view === "look" ? "home" : null; } protected top(): string { return `<p class="whose">${esc(this.box.email)}</p>`; }

  private when(say: Word, foot: string, act: string, main: boolean): string {
    const s = this.seen!, old = dayOf(Date.now() - s.days * 86_400_000); return `<div class="pair">${this.line("bk_day", this.t("bk_day"), "", `type="date" min="${old}" max="${dayOf(Date.now())}"`)}${this.line("bk_time", this.t("bk_time"), "", `type="time" step="900"`)}</div><p class="adds">${this.btn(act, `${this.i("clock")}${this.t(say)}`, main)}</p>${foot}`;
  }
  private back(b: Back): string {
    const t = this.t, on = b.state === "going", all = b.moved + b.again, sure = this.sure === b.id;
    return `<li class="moved"><div class="goto"><b>${b.undoes ? t("bk_taken") : t("bk_to", { t: this.moment(b.day) })}</b><small>${this.moment(b.began)}</small><small role="status">${on ? `<span class="spin" aria-hidden="true"></span> ${t("bk_working", { n: n(all) })}` : t(all === 1 ? "bk_one_back" : "bk_n_back", { n: n(all) })}</small>${b.undoes || on || b.undone || this.seen!.going ? "" : sure ? `<p>${t("bk_undo_sure")}</p><span class="asks"><button type="button" class="btn" data-act="keep">${t("cancel")}</button><button type="button" class="btn main" data-act="undo" data-v="${b.id}">${t("bk_undo")}</button></span>` : `<span class="asks"><button type="button" class="btn plain" data-act="ask_undo" data-v="${b.id}">${t("bk_undo")}</button></span>`}</div>${on || b.undone ? `<span class="chip soft">${t(on ? "bk_s_going" : "bk_s_undone")}</span>` : `<span class="chip good">${t("bk_s_done")}</span>`}</li>`;
  }
  protected body(): string {
    const t = this.t, s = this.seen; if (!s) return this.note ? "" : `<p class="hint" role="status">${t("sx_loading")}</p>`;
    if (this.view === "look") {
      const c = this.look!, li = (icon: string, w: string, small = ""): string => `<li>${this.i(icon)}<div class="goto"><b>${w}</b>${small ? `<small>${small}</small>` : ""}</div></li>`, some = (k: number, one: Word, many: Word): string => t(k === 1 ? one : many, { n: n(k) }), none = !(c.moved + c.marks + c.tags + c.again + c.names.length);
      const move = [c.out ? some(c.out, "bk_one_out", "bk_n_out") : "", c.into ? some(c.into, "bk_one_into", "bk_n_into") : ""].filter(Boolean).join(" ");
      return `<h3 class="would" tabindex="-1">${t("bk_as", { t: this.moment(this.at) })}</h3>${none ? this.none("bk_nothing") : `<ul class="lines" data-order="fixed" data-why="most_used">${c.again ? li("trash", some(c.again, "bk_one_again", "bk_n_again")) : ""}${c.moved ? li("sync", some(c.moved, "bk_one_moved", "bk_n_moved"), move) : ""}${c.marks ? li("star", some(c.marks, "bk_one_marks", "bk_n_marks")) : ""}${c.tags ? li("label", some(c.tags, "bk_one_tags", "bk_n_tags")) : ""}${c.names.length ? li("folder", t(c.names.length === 1 ? "bk_one_name" : "bk_n_names"), c.names.map((x) => `<bdi>${esc(x)}</bdi>`).join(", ")) : ""}</ul>`}<p class="note">${this.i("info")}<span>${c.later ? some(c.later, "bk_one_later", "bk_n_later") + " " : ""}${t("bk_safe")}</span></p><div class="two">${none ? "" : this.btn("put", t("bk_put"), true)}<button type="button" class="btn" data-act="to" data-v="home">${t("cancel")}</button></div><h3>${t("bk_other")}</h3>${this.when("bk_look", "", "see", none)}`;
    }
    const days = s.list.filter((d) => d.changed || d.lost), today = mornings(Date.now(), 2), name = (d: number): string => d === today[0] ? t("bk_today") : d === today[1] ? t("bk_yesterday") : this.moment(d, false), sub = (d: Seen["list"][number]): string => [d.lost ? t(d.lost === 1 ? "bk_one_lost" : "bk_n_lost", { n: n(d.lost) }) : "", d.changed ? t(d.changed === 1 ? "bk_one_changed" : "bk_n_changed", { n: n(d.changed) }) : ""].filter(Boolean).join(", ");
    return `<p class="hint">${t("bk_say")}</p>${s.going ? "" : `<h3>${t("bk_before")}</h3>${days.length ? `<ul class="lines" data-order="fixed" data-why="time_size">${days.slice(0, 14).map((d) => this.row(this.busy === `day${d.start}` ? `<span class="spin" aria-hidden="true"></span>` : this.i("clock"), name(d.start), sub(d), "day", String(d.start), this.i("chevron-right"))).join("")}</ul>` : this.none("bk_quiet")}<h3>${t("bk_other")}</h3>${this.when("bk_look", `<p class="hint">${t(s.days >= 365 ? "bk_year" : "bk_days", { n: s.days })}</p>`, "see", false)}`}${s.backs.length ? `<h3>${t("bk_past")}</h3><ul class="lines moves" data-order="fixed" data-why="time_size">${s.backs.map((b) => this.back(b)).join("")}</ul>` : ""}`;
  }
}

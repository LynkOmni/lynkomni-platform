/** The person's own check in and check out on My work (LynkAttend, catalog/phone-clock.v1.json; services: people/phone_clock.py). It shows only where
 *  the business switched it on. Their place is asked once per press through the one permission gate, becomes a word at once
 *  (ts/src/phoneclock.ts) and is never kept here; the cloud judges the same press again. Without internet the press waits as queued. */
import { PHONE_CLOCK } from "./phoneclock.generated.js";
import { pkSays, type PkArea, type PkFix } from "./phoneclock.js";
import type { PlaceFix } from "./permissions.js";
import { noticeHtml } from "./errorbox.js";

type PkT = (k: string, v?: Record<string, string | number>) => string;
export interface MyClockLook {
  t: PkT; online: () => boolean; now: () => number; time: (s: number) => string; draw: () => void; prefix: string;
  chip: (s: "queued" | "sent" | "accepted") => string;
  /** The positions of this press, or the reason there are none (the person said no, or the phone's location is off). */
  find: () => Promise<{ fixes: PkFix[] } | { why: string }>;
}
const pkEsc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

export class MyClock {
  since: number | null = null; note: { level: "error" | "success"; text: string } | null = null; busy = false; state: "queued" | "accepted" | null = null;
  constructor(private readonly c: MyClockLook, public area: PkArea | null, public agreed = false) {}
  html(): string {
    if (!this.area) return ""; const t = this.c.t, b = (act: string, word: string, cls: string): string => `<button type="button" class="${cls}" data-act="${pkEsc(this.c.prefix + act)}"${this.busy ? " disabled aria-disabled=\"true\" data-why=\"shown\"" : ""}><span>${pkEsc(t(word))}</span></button>`;
    const told = this.note ? noticeHtml(t, this.note.level === "error" ? { level: "error", text: this.note.text, fix: { label: t("fd_try_again"), act: this.c.prefix + (this.since === null ? "in" : "out") } } : { level: "success", text: this.note.text }) : "";
    return `<section class="card rw-card pk-card"><h2>${pkEsc(t("pk_title"))}</h2>${told}${this.since !== null ? `<p role="status"><strong>${pkEsc(t("pk_in_since", { time: this.c.time(this.since) }))}</strong> ${this.state ? this.c.chip(this.state) : ""}</p>` : ""}<p class="note">${pkEsc(t("pk_note"))}</p>${this.busy ? `<p role="status">${pkEsc(t("loading"))}</p>` : ""}
      <div class="actions">${this.since === null ? b("in", "ppl_check_in", "primary") : b("out", "ppl_at_check_out", "primary")}${this.agreed && this.since === null ? b("stop", "pk_stop", "link") : ""}</div></section>`;
  }
  act(a: string): boolean {
    if (!a.startsWith(this.c.prefix)) return false; const k = a.slice(this.c.prefix.length); if (this.busy || !this.area) return true; this.note = null;
    if (k === "stop") { this.agreed = false; return true; }
    if (k === "in" || k === "out") void this.press(k);
    return true;
  }
  /** Pressing is the person's yes, with the note above the button; it lasts until they stop it. */
  private async press(dir: "in" | "out"): Promise<void> {
    this.agreed = true; this.busy = true; const got = await this.c.find(); this.busy = false; const at = this.c.now();
    if ("why" in got) this.note = { level: "error", text: got.why };
    else {
      const says = pkSays(this.area!, got.fixes, at);
      if (says !== "here") this.note = { level: "error", text: this.c.t(says === "outside" ? "pk_outside" : says === "made_up" ? "pk_made_up" : "pk_not_sure") };
      else { this.state = this.c.online() ? "accepted" : "queued"; if (dir === "in") this.since = at; else { this.since = null; this.note = { level: "success", text: this.c.t("pk_out", { time: this.c.time(at) }) }; } }
    }
    this.c.draw();
  }
}

/** Collects the positions of one press: a phone that lies still reports once and then stays quiet, so it is asked again every few seconds until there
 *  are enough, or the time is over. */
export function pkFind(watch: (on: (f: PlaceFix) => void, bad: (e: 1 | 2 | 3) => void) => () => void, wait: (ms: number) => Promise<void>, most = 6): Promise<PkFix[] | { bad: 1 | 2 | 3 }> {
  return (async () => {
    const got: PkFix[] = [];
    for (let n = 0; n < most && got.length < PHONE_CLOCK.fixes_needed; n++) {
      let error: 1 | 2 | 3 | null = null, one: PlaceFix | null = null; const stop = watch((f) => { one = f; }, (e) => { error = e; });
      await wait((PHONE_CLOCK.fix_apart_s + 2) * 1000); stop();
      const f = one as PlaceFix | null; if (f && (!got.length || f.t - got[got.length - 1]!.t >= PHONE_CLOCK.fix_apart_s)) got.push({ t: f.t, lat: f.at[0], lon: f.at[1], acc_m: f.acc_m });
      if (error === 1) return { bad: 1 as const };
    }
    return got;
  })();
}

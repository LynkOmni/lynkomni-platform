/** Plays the sounds of an email where they stand: voice messages, and voices kept by a phone. One at a time, at the speed the person likes, and only when it is pressed. */
import { esc } from "./app.js";
import { soundOf } from "../src/smart.js";
import type { Word } from "./words.js";
export interface SoundsHost { t: (w: Word, x?: Record<string, string | number>) => string; i: (n: string) => string; root(): HTMLElement; load(href: string): Promise<Uint8Array | null> }
export const clock = (s: number): string => { const n = Math.max(0, Math.round(Number.isFinite(s) ? s : 0)), h = Math.floor(n / 3600), m = Math.floor(n / 60) % 60, two = (x: number): string => String(x).padStart(2, "0"); return `${h ? `${h}:${two(m)}` : m}:${two(n % 60)}`; };
const RATES = [1, 1.5, 2, 0.75];
interface One { a: HTMLAudioElement; url: string }

export class Sounds {
  private had = new Map<string, One>(); private busy = ""; private bad = new Set<string>(); private rate = 1;
  constructor(private h: SoundsHost) {}
  private name(r: number): string { return `${r.toLocaleString(document.documentElement.lang || undefined)}×`; }
  /** `href` names the sound; `x` is what stands behind it, such as a button to save it. */
  html(href: string, name: string, x = ""): string {
    const { t, i } = this.h, o = this.had.get(href), on = !!o && !o.a.paused, all = o?.a.duration ?? 0, at = o?.a.currentTime ?? 0, w: Word = on ? "vo_pause" : "vo_play";
    return `<div class="sound ${this.busy === href ? "busy" : ""}" data-sound="${esc(href)}" role="group" aria-label="${esc(name)}"><button type="button" class="ib play" data-act="so_play" aria-label="${t(w)}" title="${t(w)}" ${this.busy === href ? "disabled" : ""}>${i(on ? "pause" : "play")}</button><span class="barname"><b>${esc(name)}</b><input type="range" min="0" max="1000" step="1" value="${all ? Math.round(at / all * 1000) : 0}" data-act="so_at" aria-label="${t("vo_where")}" aria-valuetext="${clock(at)}" ${o ? "" : "disabled"}></span><span class="tm" dir="ltr">${o ? `${clock(at)} / ${clock(all)}` : ""}</span><button type="button" class="ib rate" data-act="so_rate" aria-label="${t("vo_rate", { x: this.name(this.rate) })}" title="${t("vo_rate", { x: this.name(this.rate) })}"><b dir="ltr">${this.name(this.rate)}</b></button>${x}${this.bad.has(href) ? `<p class="hint" role="status">${t("vo_cant")}</p>` : ""}</div>`;
  }
  private el(href: string): HTMLElement | null { return [...this.h.root().querySelectorAll<HTMLElement>("[data-sound]")].find((e) => e.dataset["sound"] === href) ?? null; }
  /** Only what changed is written again, so a finger on the bar and the focus stay where they are. */
  private paint(href: string): void {
    const e = this.el(href), o = this.had.get(href); if (!e) { if (o && !o.a.paused) o.a.pause(); return; } const on = !!o && !o.a.paused, b = e.querySelector<HTMLButtonElement>(".play")!, r = e.querySelector<HTMLInputElement>("input")!, w = this.h.t(on ? "vo_pause" : "vo_play"), all = o?.a.duration ?? 0, at = o?.a.currentTime ?? 0; if (b.getAttribute("aria-label") !== w || b.disabled !== (this.busy === href)) { b.setAttribute("aria-label", w); b.title = w; b.innerHTML = this.h.i(on ? "pause" : "play"); b.disabled = this.busy === href; }
    e.classList.toggle("busy", this.busy === href); r.disabled = !o; if (o && Number.isFinite(all) && all) { if (!r.matches(":active")) r.value = String(Math.round(at / all * 1000)); r.setAttribute("aria-valuetext", clock(at)); e.querySelector(".tm")!.textContent = `${clock(at)} / ${clock(all)}`; }
    if (this.bad.has(href) && !e.querySelector(".hint")) e.insertAdjacentHTML("beforeend", `<p class="hint" role="status">${this.h.t("vo_cant")}</p>`);
  }
  private async play(href: string): Promise<void> {
    let o = this.had.get(href); if (o && !o.a.paused) { o.a.pause(); return; } if (!o) {
      if (this.busy) return; this.busy = href; this.bad.delete(href); this.el(href)?.querySelector(".hint")?.remove(); this.paint(href); const b = await this.h.load(href).catch(() => null), type = b ? soundOf(b) : ""; this.busy = ""; if (!b || !type) { this.bad.add(href); this.paint(href); return; }
      const url = URL.createObjectURL(new Blob([b as Uint8Array<ArrayBuffer>], { type })), a = new Audio(url); o = { a, url }; this.had.set(href, o); for (const n of ["timeupdate", "play", "pause", "loadedmetadata", "ended", "seeked"]) a.addEventListener(n, () => this.paint(href)); a.addEventListener("error", () => { this.drop(href); this.bad.add(href); this.paint(href); });
      a.addEventListener("loadedmetadata", () => { if (a.duration === Infinity) { a.addEventListener("seeked", () => { a.currentTime = 0; }, { once: true }); a.currentTime = 1e7; } }, { once: true });          // some recorders write no length: looking for the end finds it
    }
    for (const [k, x] of this.had) if (k !== href) x.a.pause(); o.a.playbackRate = this.rate; try { await o.a.play(); } catch { if (!o.a.error) { this.paint(href); return; } this.bad.add(href); } this.paint(href);
  }
  drop(href: string): void { const o = this.had.get(href); if (!o) return; o.a.pause(); this.had.delete(href); URL.revokeObjectURL(o.url); }
  /** Another email is open: what was playing stops, and its bytes are let go. */
  leave(): void { for (const k of [...this.had.keys()]) if (!this.el(k)) this.drop(k); }
  act(a: string, el: HTMLElement): boolean {
    if (!a.startsWith("so_")) return false; const href = el.closest<HTMLElement>("[data-sound]")?.dataset["sound"] ?? ""; if (a === "so_play") void this.play(href); else if (a === "so_rate") { this.rate = RATES[(RATES.indexOf(this.rate) + 1) % RATES.length]!; for (const o of this.had.values()) o.a.playbackRate = this.rate; for (const b of this.h.root().querySelectorAll<HTMLElement>(".sound .rate")) { const w = this.h.t("vo_rate", { x: this.name(this.rate) }); b.setAttribute("aria-label", w); b.title = w; b.querySelector("b")!.textContent = this.name(this.rate); } } return true;
  }
  /** The bar was moved. */
  moved(i: HTMLInputElement): boolean { if (i.dataset["act"] !== "so_at") return false; const o = this.had.get(i.closest<HTMLElement>("[data-sound]")?.dataset["sound"] ?? ""); if (o && Number.isFinite(o.a.duration)) o.a.currentTime = Number(i.value) / 1000 * o.a.duration; return true; }
}

/** One voice as a sound file that every device can play: 16 bits, one channel. */
export function wavOf(s: Float32Array, rate: number): Uint8Array {
  const b = new Uint8Array(44 + s.length * 2), v = new DataView(b.buffer), w = (o: number, x: string): void => { for (let i = 0; i < x.length; i++) b[o + i] = x.charCodeAt(i); }; w(0, "RIFF"); v.setUint32(4, 36 + s.length * 2, true); w(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, "data"); v.setUint32(40, s.length * 2, true);
  for (let i = 0; i < s.length; i++) { const x = Math.max(-1, Math.min(1, s[i]!)); v.setInt16(44 + i * 2, Math.round(x < 0 ? x * 0x8000 : x * 0x7fff), true); } return b;
}

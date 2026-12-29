/** Choosing the part of a photo that shows: pulled with a finger or the mouse, or set with three sliders, which every keyboard and screen reader can use. */
import type { Word } from "./words.js";
export class Crop {
  private src = ""; private w = 0; private h = 0; private zoom = 100; private x = 50; private y = 50; private from: { x: number; y: number; px: number; py: number } | null = null; get on(): boolean { return !!this.src; }
  /** False when this is no picture the browser can open. */
  async open(f: File): Promise<boolean> { const src = await new Promise<string>((r) => { const x = new FileReader(); x.onload = () => r(String(x.result)); x.onerror = () => r(""); x.readAsDataURL(f); }), i = new Image(); if (!src) return false; const ok = await new Promise<boolean>((r) => { i.onload = () => r(true); i.onerror = () => r(false); i.src = src; }); if (!ok || !i.naturalWidth) return false; this.src = src; this.w = i.naturalWidth; this.h = i.naturalHeight; this.zoom = 100; this.x = this.y = 50; return true; }
  shut(): void { this.src = ""; }
  /** The picture's size against the frame, in percent: its shorter side always fills the frame. */
  private look(): string { const side = Math.min(this.w, this.h); return `background-size:${(this.w / side * this.zoom).toFixed(2)}% ${(this.h / side * this.zoom).toFixed(2)}%;background-position:${this.x.toFixed(2)}% ${this.y.toFixed(2)}%`; }
  html(t: (w: Word) => string): string { const s = (k: "zoom" | "x" | "y", w: Word, min: number, max: number): string => `<label class="choice"><span>${t(w)}</span><input type="range" min="${min}" max="${max}" step="1" value="${Math.round(this[k])}" data-crop="${k}"></label>`; return `<div class="crop"><div class="frame" aria-hidden="true" style="background-image:url('${this.src}');${this.look()}"></div><p class="hint">${t("cr_say")}</p>${s("zoom", "cr_size", 100, 400)}${s("x", "cr_side", 0, 100)}${s("y", "cr_high", 0, 100)}</div>`; }
  /** Follows the sliders and the finger without drawing the page again. */
  wire(root: HTMLElement): void {
    const show = (): void => { const f = root.querySelector<HTMLElement>(".crop .frame"); if (!f) return; const side = Math.min(this.w, this.h); f.style.backgroundSize = `${this.w / side * this.zoom}% ${this.h / side * this.zoom}%`; f.style.backgroundPosition = `${this.x}% ${this.y}%`; for (const i of root.querySelectorAll<HTMLInputElement>("[data-crop]")) i.value = String(Math.round(this[i.dataset["crop"] as "x"])); };
    root.addEventListener("input", (e) => { const i = e.target as HTMLInputElement, k = i.dataset?.["crop"] as "x" | undefined; if (k) { this[k] = Number(i.value); show(); } });
    root.addEventListener("pointerdown", (e) => { const f = (e.target as HTMLElement).closest?.<HTMLElement>(".crop .frame"); if (!f) return; e.preventDefault(); f.setPointerCapture?.(e.pointerId); this.from = { x: this.x, y: this.y, px: e.clientX, py: e.clientY }; });
    root.addEventListener("pointermove", (e) => { const s = this.from, f = root.querySelector<HTMLElement>(".crop .frame"); if (!s || !f) return; const box = f.clientWidth, side = Math.min(this.w, this.h), over = (n: number): number => n / side * this.zoom / 100 * box - box, go = (was: number, d: number, o: number): number => o > 0 ? Math.max(0, Math.min(100, was - d / o * 100)) : was; this.x = go(s.x, e.clientX - s.px, over(this.w)); this.y = go(s.y, e.clientY - s.py, over(this.h)); show(); });
    for (const n of ["pointerup", "pointercancel"]) root.addEventListener(n, () => { this.from = null; });
  }
  /** Where the frame lies on the picture, in its own dots. */
  part(): { x: number; y: number; side: number } { const side = Math.min(this.w, this.h) * 100 / this.zoom; return { x: (this.w - side) * this.x / 100, y: (this.h - side) * this.y / 100, side }; }
  /** The chosen part as a square, small enough for every list it stands in. */
  async cut(most = 512): Promise<string> { const i = new Image(); await new Promise<void>((r) => { i.onload = () => r(); i.onerror = () => r(); i.src = this.src; }); const p = this.part(), c = document.createElement("canvas"); c.width = c.height = Math.max(1, Math.min(most, Math.round(p.side))); const g = c.getContext("2d"); if (!g) return ""; g.drawImage(i, p.x, p.y, p.side, p.side, 0, 0, c.width, c.height); return c.toDataURL(/^data:image\/(png|webp|gif)/.test(this.src) ? "image/png" : "image/jpeg", 0.9).split(",")[1] ?? ""; }
}

/** The logo maker of the website's free tools: a shop's name, a shape and a colour become a simple logo, drawn on the person's own device
 *  with LynkOmni's own typefaces and saved with an empty background, once for light and once for dark pages. Nothing is sent or kept. */
import { contrastX100 } from "./branding.js";
import { noticeHtml } from "./errorbox.js";
import { pictureHtml } from "./placeholder.js";
type T = (k: string, v?: Record<string, string | number>) => string;
const lgEsc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
export const LOGO_SHAPES = ["circle", "square", "shield", "drop", "none"] as const;
export type LogoShape = (typeof LOGO_SHAPES)[number];
export const LOGO_READABLE = 300;                       // 3 to 1, whole hundredths: the least for large text and pictures (WCAG 2.2 AA)
type LogoRgb = [number, number, number];
export function logoColour(typed: string): LogoRgb | null { const m = /^#?([0-9a-f]{6})$/i.exec(typed.trim()); return m ? [0, 2, 4].map((i) => parseInt(m[1]!.slice(i, i + 2), 16)) as LogoRgb : null; }
/** The same colour made lighter, step by step, until it reads on black: the logo for dark pages. */
export function logoOnDark(c: LogoRgb): LogoRgb { let x = c; for (let i = 0; i < 20 && contrastX100(x, [18, 18, 22]) < LOGO_READABLE + 150; i++) x = x.map((v) => Math.min(255, v + Math.ceil((255 - v) * .15))) as LogoRgb; return x; }
/** The letters in the sign when none are typed: the first letter of the first two words, whole signs of any script. */
export const logoLetters = (name: string): string => { const seg = (w: string): string => [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(w)][0]?.segment ?? ""; const ws = name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map(seg); return (/^\p{Script=Arabic}/u.test(ws[0] ?? "") ? ws.slice(0, 1) : ws).join("").toLocaleUpperCase(); };
const logoCss = (c: LogoRgb): string => `rgb(${c.join(", ")})`;
function shapePath(g: CanvasRenderingContext2D, s: LogoShape, x: number, y: number, d: number): void {
  g.beginPath();
  if (s === "circle") g.arc(x + d / 2, y + d / 2, d / 2, 0, Math.PI * 2);
  else if (s === "square") g.roundRect(x, y, d, d, d * .22);
  else if (s === "shield") { g.moveTo(x + d * .08, y + d * .08); g.quadraticCurveTo(x + d * .5, y - d * .02, x + d * .92, y + d * .08); g.lineTo(x + d * .92, y + d * .5); g.quadraticCurveTo(x + d * .9, y + d * .82, x + d * .5, y + d); g.quadraticCurveTo(x + d * .1, y + d * .82, x + d * .08, y + d * .5); g.closePath(); }
  else if (s === "drop") { g.moveTo(x + d * .5, y); g.bezierCurveTo(x + d * .72, y + d * .28, x + d * .9, y + d * .44, x + d * .9, y + d * .62); g.arc(x + d * .5, y + d * .6, d * .4, 0, Math.PI); g.bezierCurveTo(x + d * .1, y + d * .44, x + d * .28, y + d * .28, x + d * .5, y); g.closePath(); }
}
export class LogoMaker {
  v: { name: string; letters: string; colour: string; shape: LogoShape; where: "above" | "beside" } = { name: "", letters: "", colour: "#0F766E", shape: "circle", where: "beside" };   /* a person's own colour, not LynkOmni's */
  constructor(private root: () => HTMLElement) {}
  /** One picture with an empty background; `w` pixels at most on its long side. */
  draw(dark: boolean, max = 1200): { src: string; w: number; h: number } | null {
    const v = this.v, base = logoColour(v.colour), name = v.name.trim().slice(0, 40); if (!base || !name || typeof document === "undefined") return null;
    const own = dark ? logoOnDark(base) : base, font = getComputedStyle(this.root()).getPropertyValue("--font-heading") || "sans-serif", rtl = /^[\p{Script=Arabic}\p{Script=Hebrew}]/u.test(name);
    const c = document.createElement("canvas"), g = c.getContext("2d"); if (!g) return null;
    const size = 100, d = v.shape === "none" ? 0 : 190, gap = d ? 36 : 0, pad = 12; g.font = `700 ${size}px ${font}`; g.direction = rtl ? "rtl" : "ltr";
    const tw = Math.ceil(g.measureText(name).width), up = v.where === "above", w = pad * 2 + (up ? Math.max(d, tw) : d + gap + tw), h = pad * 2 + (up ? d + gap + size * 1.35 : Math.max(d, size * 1.35)), k = Math.min(3, max / w);
    c.width = Math.round(w * k); c.height = Math.round(h * k); g.scale(k, k);
    const sx = up ? (w - d) / 2 : rtl ? w - pad - d : pad, sy = up ? pad : (h - d) / 2;
    if (d) {
      g.fillStyle = logoCss(own); shapePath(g, v.shape, sx, sy, d); g.fill(); const letters = [...(v.letters.trim() || logoLetters(name))].slice(0, 3).join("");
      g.fillStyle = contrastX100(own, [255, 255, 255]) >= LOGO_READABLE ? "white" : "black"; g.textAlign = "center"; g.textBaseline = "middle"; let s = 96; do { g.font = `700 ${s}px ${font}`; s -= 4; } while (g.measureText(letters).width > d * .62 && s > 24); g.fillText(letters, sx + d / 2, sy + d * (v.shape === "drop" ? .62 : .53));
    }
    g.font = `700 ${size}px ${font}`; g.direction = rtl ? "rtl" : "ltr"; g.textBaseline = "middle"; g.textAlign = up ? "center" : rtl ? "right" : "left"; g.fillStyle = dark ? "white" : logoCss([24, 24, 27]);
    g.fillText(name, up ? w / 2 : rtl ? sx - gap : sx + d + gap, up ? pad + d + gap + size * .7 : h / 2 + size * .04);
    return { src: c.toDataURL("image/png"), w: c.width, h: c.height };
  }
  /** What the boxes give, alone, so typing never redraws them. */
  out(t: T): string {
    const v = this.v, c = logoColour(v.colour); if (!v.name.trim()) return "";
    if (!c) return noticeHtml(t, { level: "error", field: "wsLogo_colour", text: `${t("ws_lg_colour")}: ${t("ws_tl_bad")}`, how: t("ws_lg_colour_how", { example: "0F766E" }) });
    const say = contrastX100(c, [255, 255, 255]) < LOGO_READABLE ? noticeHtml(t, { level: "warning", text: t("ws_lg_pale"), fix: { label: t("ws_lg_colour"), focus: "wsLogo_colour" } }) : "";
    const file = v.name.trim().replace(/[^\p{L}\p{N}]+/gu, "-").slice(0, 40) || "logo";
    return `${say}<div class="ws-logos">${([["light", false], ["dark", true]] as const).map(([id, dark]) => { const p = this.draw(dark); return p ? `<figure class="ws-logo ws-logo-${id}"><div class="ws-logopic">${pictureHtml(p.src, v.name.trim(), `${p.w} / ${p.h}`)}</div><a class="ws-ghost" download="${lgEsc(file)}-${id}.png" href="${p.src}">${lgEsc(t(`ws_lg_${id}`))}</a></figure>` : ""; }).join("")}</div>`;
  }
  set(k: string, value: string): void { const v = this.v; if (k === "name") v.name = value.slice(0, 40); else if (k === "letters") v.letters = value; else if (k === "colour") v.colour = value; else if (k === "shape" && (LOGO_SHAPES as readonly string[]).includes(value)) v.shape = value as LogoShape; else if (k === "where") v.where = value === "above" ? "above" : "beside"; }
  html(t: T): string {
    const v = this.v, box = (k: "name" | "letters" | "colour", hint: string, dir: string): string => `<label class="field" for="wsLogo_${k}"><span>${lgEsc(t(`ws_lg_${k}`))}</span><input type="text" id="wsLogo_${k}" data-in="site:logo:${k}" value="${lgEsc(v[k])}" placeholder="${lgEsc(hint)}" autocomplete="off" dir="${dir}"></label>`;
    const pick = (k: "shape" | "where", rows: readonly string[]): string => `<label class="field" for="wsLogo_${k}"><span>${lgEsc(t(`ws_lg_${k}`))}</span><select id="wsLogo_${k}" data-logo="${k}">${rows.map((x) => `<option value="${x}"${v[k] === x ? " selected" : ""}>${lgEsc(t(`ws_lg_${x}`))}</option>`).join("")}</select></label>`;
    return `<div class="ws-tlfields">${box("name", t("ws_tp_eg_shop"), "auto")}${box("letters", logoLetters(t("ws_tp_eg_shop")), "auto")}${box("colour", "0F766E", "ltr")}${pick("shape", LOGO_SHAPES)}${pick("where", ["above", "beside"])}</div><div id="wsLogoOut" role="status">${this.out(t)}</div>`;
  }
}

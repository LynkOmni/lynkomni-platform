/** Makes a barcode as a picture, on the device: a product number (EAN-13, UPC-A or EAN-8, the last figure worked out when it is left out)
 *  or, for anything else of a keyboard, Code 128. ts/src/barread.ts reads the product ones back. */
import { barCheck } from "./barread.js";

export const BAR_MAX = 32;
const BM_L = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"];
const BM_FIRST = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"];
const BM_128 = ("212222222122222221121223121322131222122213122312132212221213221312231212112232122132122231113222123122123221223211221132221231213212223112312131311222321122321221312212322112322211212123212321232121111323131123131321112313132113132311211313231113231311112133112331132131113123113321133121313121211331231131213113213311213131311123311321331121312113312311332111314111221411431111111224111422121124121421141122141221112214112412122114122411142112142211241211221114413111241112134111111242121142121241114212124112124211411212421112421211212141214121412121111143111341131141114113114311411113411311113141114131311141411131211412211214211232".match(/.{6}/g) ?? []);
const bmFlip = (s: string): string => [...s].map((c) => (c === "1" ? "0" : "1")).join("");
export interface Bar { text: string; kind: "product" | "text"; bars: string }
const bmLast = (n: string): string => { for (let d = 0; d < 10; d++) if (barCheck(n + d)) return n + d; return n; };
/** The dark and light of a product number, one character for each step. */
function bmProduct(n: string): string {
  const L = (c: string): string => BM_L[Number(c)]!, R = (c: string): string => bmFlip(L(c)), G = (c: string): string => [...R(c)].reverse().join("");
  if (n.length === 8) return `101${[...n.slice(0, 4)].map(L).join("")}01010${[...n.slice(4)].map(R).join("")}101`;
  const x = n.padStart(13, "0"), way = BM_FIRST[Number(x[0])]!;
  return `101${[...x.slice(1, 7)].map((c, i) => (way[i] === "L" ? L(c) : G(c))).join("")}01010${[...x.slice(7)].map(R).join("")}101`;
}
/** Null when a sign is not on every scanner's list, or the text is empty or too long; "check" when a whole product number's last figure is wrong. */
export function barMake(typed: string): Bar | "check" | null {
  const text = typed.normalize("NFKC").trim(); if (!text || text.length > BAR_MAX || !/^[ -~]+$/.test(text)) return null;
  const n = text.replace(/[ -]/g, "");
  if (/^\d+$/.test(n)) {
    if (n.length === 7 || n.length === 11 || n.length === 12) { if (n.length === 12 && barCheck(n)) return { text: n, kind: "product", bars: bmProduct(n) }; const full = bmLast(n); return { text: full, kind: "product", bars: bmProduct(full) }; }
    if (n.length === 8 || n.length === 13) return barCheck(n) ? { text: n, kind: "product", bars: bmProduct(n) } : "check";
  }
  const codes = [...text].map((c) => c.charCodeAt(0) - 32), sum = codes.reduce((s, c, i) => s + c * (i + 1), 104) % 103;
  const widths = [104, ...codes, sum].map((c) => BM_128[c]!).join("") + "2331112";
  return { text, kind: "text", bars: [...widths].map((w, i) => (i % 2 ? "0" : "1").repeat(Number(w))).join("") };
}
/** The barcode as a drawing with its quiet edges and its text under it; always dark on white, so scanners read it in every theme. */
export function barSvg(b: Bar, alt: string, esc: (s: string) => string): string {
  const quiet = 11, w = b.bars.length + quiet * 2, runs = [...b.bars.matchAll(/1+/g)].map((m) => `M${quiet + m.index} 6h${m[0].length}v50h-${m[0].length}z`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} 74" role="img" aria-label="${esc(alt)}"><path fill="white" d="M0 0h${w}v74H0z"/><path fill="black" shape-rendering="crispEdges" d="${runs}"/><text x="${w / 2}" y="69" text-anchor="middle" font-family="monospace" font-size="${Math.min(11, Math.floor((w - 8) / (b.text.length * 0.62)))}" fill="black">${esc(b.text)}</text></svg>`;
}

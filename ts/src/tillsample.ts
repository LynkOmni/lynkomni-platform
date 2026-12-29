/** The previews' sample points programme: a point for every whole 1 (100 minor units) paid, and two rewards that take a part off. */
import { LiveRewards } from "./rewardslive.js";
import { sampleOther, sampleQuote } from "./samplefx.js";
import type { TvHost } from "./tillshop.js";
export const TC_REWARD_OFF: Readonly<Record<string, number>> = { small: 500, large: 1500 };
export function tcRewards(): LiveRewards { const R = new LiveRewards(); R.setProgramme("owner", { points: { every: 100, give: 1 }, rewards: [{ id: "small", name: "small", cost: 50 }, { id: "large", name: "large", cost: 120 }] }); return R; }
/** The other currency the sample drawer takes, at the one placeholder table's rate; none where no rate is known. */
export function tcForeign(own: string, decimals: number, write: (n: number) => string): ReturnType<NonNullable<TvHost["foreign"]>> {
  const c = sampleOther(own), q = sampleQuote(c, own); return q ? [{ currency: c, num: q * 10 ** decimals, den: 10_000 * 100, decimals: 2, rate: `1 ${c} = ${write(Math.floor((q * 10 ** decimals) / 10_000))}` }] : [];
}
/** Bottles and crates the sample shop takes back. */
export const TC_EMPTIES: ReturnType<NonNullable<TvHost["empties"]>> = [{ id: "bottle", word: "tp_empties_bottle", amount: 25 }, { id: "crate", word: "tp_empties_crate", amount: 300 }];
/** A made-up picture of a bowl of soup for a sample device, drawn here: never a photo, never from the web. small: one the picture rules refuse. */
export function tsPicture(small: boolean, done: (b: Blob) => void): void {
  const n = small ? 120 : 1200, c = document.createElement("canvas"); c.width = n; c.height = n; const g = c.getContext("2d"); if (!g) return; const u = n / 100;
  const wood = g.createLinearGradient(0, 0, n, n); wood.addColorStop(0, "rgb(198 170 138)"); wood.addColorStop(1, "rgb(140 108 80)"); g.fillStyle = wood; g.fillRect(0, 0, n, n);
  const round = (x: number, y: number, r: number, a: string, b: string): void => { const f = g.createRadialGradient((x - r / 3) * u, (y - r / 3) * u, r * u * 0.1, x * u, y * u, r * u); f.addColorStop(0, a); f.addColorStop(1, b); g.fillStyle = f; g.beginPath(); g.arc(x * u, y * u, r * u, 0, Math.PI * 2); g.fill(); };
  round(53, 55, 42, "rgb(110 84 62)", "rgb(132 102 76)"); round(50, 50, 40, "rgb(250 248 242)", "rgb(206 202 192)"); round(50, 50, 31, "rgb(232 128 60)", "rgb(188 80 34)");
  for (const [x, y, r] of [[40, 42, 6], [58, 38, 5], [62, 56, 7], [44, 62, 5]] as const) round(x, y, r, "rgb(250 206 120)", "rgb(222 160 70)"); round(52, 50, 4, "rgb(126 176 84)", "rgb(74 128 52)");
  c.toBlob((b) => { if (b) done(b); }, "image/png");
}
/** The review panel's own step: a picture is put on an item, or one the rules refuse. */
export function tpPictureState(part: { act: (a: string) => boolean; pics: { file: (sku: string, f: Blob, name: string) => void } | null }, sku: string, small: boolean): void { part.act("tp:open:item"); part.act(`tp:itemof:${sku}`); tsPicture(small, (b) => part.pics?.file(sku, b, "soup.png")); }

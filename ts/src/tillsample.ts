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

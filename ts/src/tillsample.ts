/** The previews' sample points programme: a point for every whole 1 (100 minor units) paid, and two rewards that take a part off. */
import { LiveRewards } from "./rewardslive.js";
export const TC_REWARD_OFF: Readonly<Record<string, number>> = { small: 500, large: 1500 };
export function tcRewards(): LiveRewards { const R = new LiveRewards(); R.setProgramme("owner", { points: { every: 100, give: 1 }, rewards: [{ id: "small", name: "small", cost: 50 }, { id: "large", name: "large", cost: 120 }] }); return R; }

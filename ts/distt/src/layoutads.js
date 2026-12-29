/** Ads and offers around a layout (LL piece 10: E8, E9, E10, and plans day by day; owner locked 26 December 2026; section 8; blueprint 64.12.12): the port of
 *  core/layout_ads.py, held against contract/vectors/layout-ads.v1.json (`python3 tools/layout_ads_vectors.py` after a change). Whole minor units; each amount is rounded once
 *  and its parts add up to it exactly. */
import { roundDiv } from "./books.js";
import { LAYOUT_MONEY } from "./layoutmoney.generated.js";
import { LmBad } from "./layoutmoney.js";
export const LA_ADS = LAYOUT_MONEY.ads;
const layAdWhole = (...l) => { if (!l.every((n) => Number.isSafeInteger(n) && n >= 0))
    throw new LmBad("number"); };
/** Whether an ad or an offer may stand beside this layout: never at a children's party, a school, a hospital, or on a protected step. */
export function laMayShow(earning, kind, m = {}) {
    if (m.step || m.lite || m.country_on === false || LA_ADS.never_kinds.includes(kind) || m.answers?.[LA_ADS.never_when[kind] ?? ""])
        return false;
    if (m.category && LA_ADS.adult_only.includes(m.category) && !m.allowed?.includes(m.category))
        return false;
    return earning === "E9" ? (m.tier ?? "free") === "free" : earning === "E10" ? !!m.hosting : true;
}
export function laScreens(seen, cpm, hall_bp = LA_ADS.hall_bp) { layAdWhole(seen, cpm, hall_bp); if (hall_bp > 10000)
    throw new LmBad("number"); const pays = roundDiv(seen * cpm, 1000), hall = roundDiv(pays * hall_bp, 10000); return { pays, hall, ours: pays - hall }; }
export function laClicks(n, each) { layAdWhole(n, each); return { pays: n * each, hall: 0, ours: n * each }; }
/** The brand's money for the sellers is never LynkOmni's; only the fee beside it is. */
export function laOffers(used, value, fee_bp) { layAdWhole(used, value, fee_bp); const sellers = used * value, ours = roundDiv(sellers * fee_bp, 10000); return { pays: sellers + ours, sellers, ours }; }
export function laByDay(amount, days) { layAdWhole(amount, days); if (!days)
    throw new LmBad("number"); let was = 0; return Array.from({ length: days }, (_, i) => { const now = Math.floor((amount * (i + 1)) / days), n = now - was; was = now; return n; }); }

/** One monthly LynkOmni bill for a seller (LL piece 7, channel 2; owner locked 26 December 2026; earnings doc part 7): the port of core/seller_bill.py, held against
 *  contract/vectors/seller-bill.v1.json (`python3 tools/seller_bill_vectors.py` after a change). One bill for every source: a line names its own, and nobody builds a second one. */
import { LAYOUT_MONEY } from "./layoutmoney.generated.js";
const SBILL = LAYOUT_MONEY.bill, SB_DAY = 86400;
export class SbBad extends Error {
}
const sbSum = (b, s) => b.lines.reduce((a, x) => a + (x.state === s ? x.amount : 0), 0);
/** The end of a month: under the least amount nobody gets a bill, and all of it waits for the next month. */
export function sbClose(lines, least) { if (lines.some((x) => !Number.isSafeInteger(x.amount)) || new Set(lines.map((x) => x.ref)).size !== lines.length)
    throw new SbBad("number"); const total = lines.reduce((a, x) => a + x.amount, 0); return { total, bill: lines.length > 0 && total >= Math.max(1, least) }; }
export const sbBill = (seller, month, cur, lines, at) => ({ seller, month, cur, lines: lines.map((x) => ({ ...x, state: "ok", why: "" })), at, paid: 0, answers: {}, told: [] });
/** What is to be paid now: a disputed line waits, and the rest is paid meanwhile. */
export const sbDue = (b) => Math.max(0, sbSum(b, "ok") - b.paid);
export const sbWaits = (b) => sbSum(b, "disputed");
export function sbDispute(b, ref, why) { const x = b.lines.find((y) => y.ref === ref); if (!x || x.state !== "ok" || !why.trim())
    throw new SbBad("none"); if (b.paid >= sbSum(b, "ok"))
    throw new SbBad("paid"); return { ...b, lines: b.lines.map((y) => (y === x ? { ...y, state: "disputed", why: why.trim().slice(0, 200) } : y)) }; }
/** A person at LynkOmni decides. A line that stays starts its days again. */
export function sbSettle(b, ref, stays, at) { const x = b.lines.find((y) => y.ref === ref && y.state === "disputed"); if (!x)
    throw new SbBad("none"); return { ...b, lines: b.lines.map((y) => (y === x ? { ...y, state: stays ? "ok" : "gone" } : y)), at: stays ? Math.max(b.at, at) : b.at, told: stays ? [] : b.told }; }
export function sbPaid(b, answer, amount) { if (Object.hasOwn(b.answers, answer))
    return b; if (!amount || amount !== sbDue(b))
    throw new SbBad("amount"); return { ...b, paid: b.paid + amount, answers: { ...b.answers, [answer]: amount } }; }
export function sbState(b, now) { if (!sbDue(b))
    return sbWaits(b) ? "disputed" : "paid"; const d = Math.floor((now - b.at) / SB_DAY); return d <= SBILL.grace_days ? "open" : d <= SBILL.stop_days ? "late" : "stopped"; }
export function sbRemind(b, now) { if (!sbDue(b))
    return 0; const d = Math.floor((now - b.at) / SB_DAY); return Math.max(0, ...SBILL.reminders.filter((x) => x <= d && !b.told.includes(x))); }

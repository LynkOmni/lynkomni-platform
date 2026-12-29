/** A person's shopping trip and gifts on their own device: the port of core/wallet.py (catalog/wallet.v1.json; SERVICES UPDATE 67.2). The
 *  cloud (services/wallet.py) keeps the truth: codes, balances, the draw for a look at the bag and what the payment partner answered. */
import { WALLET } from "./wallet.generated.js";
export const wlStaffItem = (x) => (x.price === null ? "no_price" : x.age ? "age" : x.unit && x.unit !== "each" ? "weigh" : null);
export function wlTrip(lines) {
    const ok = lines.filter((x) => x.cleared || !x.staff);
    return { total: ok.reduce((n, x) => n + Math.floor(((x.price ?? 0) * x.qty + 500) / 1000), 0), items: lines.reduce((n, x) => n + Math.ceil(x.qty / 1000), 0), waits: lines.filter((x) => x.staff && !x.cleared).map((x) => x.code) };
}
export const wlStillWaiting = (need, have) => Math.max(0, need - have);
/** A shelf code in one form: a shorter barcode is written with its leading noughts. */
const wlSame = (a, b) => a.replace(/^0+/, "") === b.replace(/^0+/, "") && /[1-9]/.test(a);
export class LiveTrip {
    shop;
    items;
    lines = [];
    state = "shopping";
    exit = "";
    look = false;
    constructor(shop, items) {
        this.shop = shop;
        this.items = items;
    }
    sum() { return wlTrip(this.lines); }
    find(code) { return this.items().find((x) => wlSame(x.code, code.trim())); }
    /** Puts an item in the bag, or sets how many (0 takes it out). */
    scan(code, qty) {
        const K = WALLET.scan_pay, x = this.find(code);
        if (this.state !== "shopping")
            return "state";
        if (!x)
            return "unknown";
        const old = this.lines.find((l) => l.code === x.code), n = qty ?? (!old ? 1000 : old.cleared && old.staff === "weigh" ? old.qty : old.qty + 1000);
        if (!Number.isSafeInteger(n) || n < 0 || n > K.most_each_milli || (n % 1000 && n !== old?.qty))
            return "number";
        if (n && !old && this.lines.length >= K.most_lines)
            return "full";
        if (n && old && n === old.qty)
            return "ok";
        const staff = wlStaffItem(x), line = { code: x.code, name: x.name, price: x.price, qty: n, staff, cleared: false, unit: x.unit ?? null };
        if (!n)
            this.lines = this.lines.filter((l) => l !== old);
        else if (old)
            this.lines[this.lines.indexOf(old)] = line;
        else
            this.lines.push(line);
        return "ok";
    }
    /** The shop's staff checked an age or weighed something; only the cloud brings this, never the shopper's own tap. */
    staffOk(code, weight) {
        const l = this.lines.find((x) => x.code === code);
        if (!l || l.price === null || !l.staff || this.state !== "shopping")
            return false;
        if (l.staff === "weigh") {
            if (!weight || !Number.isSafeInteger(weight) || weight > WALLET.scan_pay.most_each_milli)
                return false;
            l.qty = weight;
        }
        l.cleared = true;
        return true;
    }
    /** Before paying: a price that changed is put right and asked again, never charged. */
    ready() {
        if (this.state !== "shopping")
            return "state";
        if (!this.lines.length)
            return "empty";
        let moved = false;
        for (const l of this.lines) {
            const x = this.find(l.code);
            if (x && x.price !== l.price) {
                l.price = x.price;
                moved = true;
            }
        }
        return this.sum().waits.length ? "staff" : moved ? "changed" : "ok";
    }
    paid(exit, look) { if (this.state !== "paying" && this.state !== "cash")
        return false; this.state = "paid"; this.exit = exit; this.look = look; return true; }
}

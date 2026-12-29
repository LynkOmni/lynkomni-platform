/** The Report this ad desk (ADS UPDATE, master blueprint 79.10; build section 6): the TypeScript port of core/ad_desk.py, checked on every
 *  step of contract/vectors/ad-desk.v1.json. Reports from several different shops pause an advert, one never does; a person decides, never
 *  whoever approved it; the advertiser learns the rule and why, never who reported; an appeal is answered by a different person.
 *  Times are minutes since 1970. An action returns "" when it was done, otherwise a short code of why not. */
import { ADS } from "./ads.generated.js";
const AR = ADS.review;
const adkHas = (list, x) => list.includes(x);
export class AdDesk {
    ads = new Map();
    stops = [];
    /** An advert a person approved: it shows from now on. */
    add(id, advertiser, approver) {
        this.ads.set(id, { id, advertiser, approver, state: "showing", reasons: {}, shops: [], first: null, due: null, urgent: false, rule: "", why: "", by: "", decided: null, appeal: null, heard: [] });
    }
    report(ad, shop, reason, at) {
        const a = this.ads.get(ad);
        if (!a || a.state === "stopped" || a.state === "change")
            return "missing";
        if (!adkHas(AR.reasons, reason))
            return "reason";
        if (a.shops.includes(shop))
            return "twice";
        if (!a.shops.length) {
            a.first = at;
            a.due = at + AR.hours.normal * 60;
            a.urgent = false;
        }
        a.shops.push(shop);
        a.reasons[reason] = (a.reasons[reason] ?? 0) + 1;
        if (adkHas(AR.urgent, reason) && !a.urgent) {
            a.urgent = true;
            a.due = Math.min(a.due, at + AR.hours.urgent * 60);
        }
        if (a.shops.length >= ADS.reports_before_pause)
            a.state = "paused";
        return "";
    }
    shows(ad) { return this.ads.get(ad)?.state === "showing"; }
    /** What waits for a person: reported adverts and appeals, urgent first, then the soonest due. */
    waiting() {
        return [...this.ads.values()].filter((a) => a.shops.length > 0 || a.state === "resent" || (a.appeal !== null && a.appeal.answer === null))
            .sort((a, b) => Number(b.urgent) - Number(a.urgent) || a.due - b.due || (a.id < b.id ? -1 : 1)).map((a) => a.id);
    }
    decide(who, ad, outcome, rule, why, at) {
        const a = this.ads.get(ad);
        if (!a || !(a.shops.length || a.state === "resent"))
            return "missing";
        if (!adkHas(AR.outcomes, outcome))
            return "outcome";
        if (who === a.approver)
            return "own";
        if (adkHas(AR.needs_rule, outcome) && !adkHas(AR.reasons, rule))
            return "rule";
        if (!why.trim())
            return "why";
        a.heard = [...new Set([...a.heard, ...a.shops])].sort();
        Object.assign(a, { state: outcome === "back" ? "showing" : outcome === "change" ? "change" : "stopped", rule: outcome === "back" ? "" : rule, why: why.trim(), by: who, decided: at, reasons: {}, shops: [], first: null, due: null, urgent: false, appeal: null });
        if (outcome === "stop")
            this.stops.push({ ad, advertiser: a.advertiser, at });
        return "";
    }
    /** The advertiser sends the changed advert: it stays off until a person has looked. */
    resend(ad, at) {
        const a = this.ads.get(ad);
        if (!a || a.state !== "change")
            return "missing";
        a.state = "resent";
        a.first = at;
        a.due = at + AR.hours.normal * 60;
        return "";
    }
    appeal(ad, at) {
        const a = this.ads.get(ad);
        if (!a || a.state !== "stopped")
            return "missing";
        if (a.appeal)
            return "twice";
        if (at >= a.decided + AR.appeal_days * 1440)
            return "late";
        a.appeal = { answer: null, by: "", why: "" };
        a.due = at + AR.hours.normal * 60;
        return "";
    }
    answer(who, ad, answer, why, _at) {
        const a = this.ads.get(ad);
        if (!a || !a.appeal || a.appeal.answer !== null)
            return "missing";
        if (!adkHas(AR.appeal_answers, answer))
            return "outcome";
        if (who === a.by || who === a.approver)
            return "own";
        if (!why.trim())
            return "why";
        a.appeal = { answer, by: who, why: why.trim() };
        a.due = null;
        if (answer === "restored") {
            a.state = "showing";
            a.rule = "";
            this.stops = this.stops.filter((x) => x.ad !== ad);
        }
        return "";
    }
    stoppedLately(advertiser, at) { return this.stops.filter((x) => x.advertiser === advertiser && at - x.at < AR.look_again.days * 1440).length; }
    /** Marked for a person to look at; never switched off by itself. */
    lookAt(advertiser, at) { return this.stoppedLately(advertiser, at) >= AR.look_again.stops; }
    /** What the advertiser reads: never who reported or who decided. */
    toldAdvertiser(ad) {
        const a = this.ads.get(ad);
        return { state: a.state, rule: a.rule, why: a.appeal?.why || (a.state === "change" || a.state === "stopped" ? a.why : ""), may_appeal: a.state === "stopped" && !a.appeal };
    }
    /** What a shop that reported reads once a person decided; "" while nobody has, or when it never reported. */
    toldShop(ad, shop) { const a = this.ads.get(ad); return a.heard.includes(shop) && a.decided !== null && !a.shops.includes(shop) ? a.state : ""; }
}

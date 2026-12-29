/** LynkGrow's delivery through live channels (enterprise step 11, Johnny's GRW-03; catalog/campaigns.v1.json delivery): every message a
 *  campaign sends goes to the signed email or text partner of the business's country (provider ledger campaign_email and
 *  campaign_text; in-app messages are LynkOmni's own), once, under its own number, with a spare partner when the first refuses it for
 *  now. An answer that never came is looked up before anything is tried again, so nobody is messaged twice. Only the partner's signed
 *  notice, checked in the cloud (services/campaign_partners.py is the Python reference), confirms or fails a message; bounces,
 *  complaints and withdrawals go straight into the campaign engine (ts/src/growlive.ts). */
import { CAMPAIGNS } from "./campaigns.generated.js";
const GD = CAMPAIGNS.delivery;
/** SANDBOX: accepts everything and reports nothing by itself; a test or the labelled sample says what the partner answers. */
export class SandboxSendPartner {
    name;
    got = [];
    answers = [];
    constructor(name) {
        this.name = name;
    }
    /** An unknown answer is a lost reply: "unknown" keeps the message (it arrived), "lost" does not. */
    lost = false;
    send(m) { const a = this.answers.shift() ?? "accepted"; if ((a === "accepted" || (a === "unknown" && !this.lost)) && !this.has(m.id))
        this.got.push({ ...m }); return a; }
    has(id) { return this.got.some((x) => x.id === id); }
}
export class GrowDelivery {
    partners;
    now;
    on;
    count = 0;
    items = [];
    byId = new Map();
    seen = new Set();
    G = null;
    pace = new Map();
    /** partners: each channel's main partner, then its spare. on: the channel is signed in the business's country (in-app always is). */
    constructor(partners, now, on) {
        this.partners = partners;
        this.now = now;
        this.on = on;
    }
    ready(ch) { return GD.channels[ch] === null || this.on(ch); }
    send(m) {
        if (this.byId.has(m.id))
            return;
        const i = { ...m, state: "queued", partner: "", tries: 0, due: this.now(), at: this.now(), why: "" };
        this.count++;
        this.items.push(i);
        this.byId.set(m.id, i);
    }
    item = (id) => this.byId.get(id);
    settle(i, state, why = "") { if (state === "failed" && !i.test)
        this.G?.undelivered(i.id); i.state = state; i.why = why; i.to = ""; i.at = this.now(); }
    room(ch) {
        const m = this.now(), p = this.pace.get(ch);
        if (!p || p.minute !== m) {
            this.pace.set(ch, { minute: m, n: 1 });
            return true;
        }
        if (p.n >= GD.per_minute[ch])
            return false;
        p.n++;
        return true;
    }
    /** Hands on what is due, at the channel's pace; returns how many were tried. Run every minute. */
    pump() {
        let n = 0;
        for (const i of this.items) {
            if ((i.state !== "queued" && i.state !== "sent") || i.due > this.now())
                continue;
            if (!this.ready(i.channel))
                continue;
            // a paused campaign holds what has not gone yet; a closed one takes it back
            const camp = i.test ? undefined : this.G?.campaign(this.G.sendOf(i.id)?.campaign ?? "");
            if (camp?.state === "paused" && i.state === "queued")
                continue;
            if (camp?.state === "closed" && i.state === "queued") {
                this.settle(i, "failed", "closed");
                continue;
            }
            const list = this.partners[i.channel];
            if (i.state === "sent") { // no answer came: look it up at the same partner, never at the spare
                const p = list.find((x) => x.name === i.partner);
                if (p?.has(i.id)) {
                    i.state = "accepted";
                    i.to = "";
                    i.at = this.now();
                    continue;
                }
                i.state = "queued";
                if (GD.retry_minutes[i.tries - 1] === undefined) {
                    this.settle(i, "failed", "later");
                    continue;
                }
            }
            // withdrawn, bounced or complained while it waited: it never goes (a cap was already counted when it was sent on)
            if (!i.test) {
                const why = this.G?.why(i.key, i.channel) ?? null;
                if (why && why !== "cap") {
                    this.settle(i, "failed", why);
                    continue;
                }
            }
            if (!this.room(i.channel))
                continue;
            n++;
            i.tries++;
            for (const p of list) {
                i.partner = p.name;
                const a = p.send({ id: i.id, channel: i.channel, to: i.to, message: i.message, test: i.test });
                if (a === "accepted") {
                    i.state = "accepted";
                    i.to = "";
                    i.at = this.now();
                    break;
                }
                if (a === "unknown") {
                    i.state = "sent";
                    i.at = this.now();
                    i.due = this.now() + GD.lookup_minutes;
                    break;
                }
                if (a === "never") {
                    this.settle(i, "failed", "hard_bounce");
                    if (!i.test)
                        this.G?.bounce(i.id, true);
                    break;
                }
                i.why = "later"; // refused for now: the spare next
            }
            if (i.state === "queued") {
                const w = GD.retry_minutes[i.tries - 1];
                if (w === undefined)
                    this.settle(i, "failed", "later");
                else
                    i.due = this.now() + w;
            }
        }
        return n;
    }
    /** CLOUD ONLY: a partner's notice whose signature was checked. The same notice twice changes nothing; one from a partner that does not
     *  hold the message is refused; a late "delivered" never undoes a failure. */
    notice(partner, noticeId, id, kind) {
        const i = this.byId.get(id), once = `${partner}|${noticeId}`;
        if (!i || i.partner !== partner || i.state === "queued")
            return { ok: false, why: "unknown" };
        if (this.seen.has(once))
            return { ok: true, why: "again" };
        this.seen.add(once);
        const G = i.test ? null : this.G, camp = G?.sendOf(id)?.campaign ?? "";
        if (kind === "delivered") {
            if (i.state !== "failed" && i.state !== "confirmed")
                this.settle(i, "confirmed");
        }
        else if (kind === "hard_bounce") {
            this.settle(i, "failed", "hard_bounce");
            G?.bounce(id, true);
        }
        else if (kind === "soft_bounce") {
            this.settle(i, "failed", "soft_bounces");
            G?.bounce(id, false);
        }
        else {
            if (i.state !== "failed" && i.state !== "confirmed")
                this.settle(i, "confirmed"); // it was opened, answered or refused by a person, so it arrived
            if (kind === "complaint")
                G?.complaint(id);
            else if (kind === "unsubscribed")
                G?.unsubscribe(i.key, i.channel, camp);
            else
                G?.event(i.key, kind, camp);
        }
        return { ok: true };
    }
    /** Where the messages of one campaign stand, tests left out. */
    states(campaign) {
        const out = Object.fromEntries(GD.states.map((s) => [s, 0])), mine = new Set((this.G?.sends ?? []).filter((s) => s.campaign === campaign && !s.test).map((s) => s.id));
        for (const i of this.items)
            if (mine.has(i.id))
                out[i.state]++;
        return out;
    }
}

import { tgrCardProblem, tgrKeeps, tgrMay, tgrPayKey, tgrView } from "./peopletogether.js";
import { PEOPLE_CHATS } from "./peoplechats.generated.js";
import { pzAnswer, pzB64, pzBundle, pzBytes, pzOpen, pzOpenGroup, pzSafety, pzSeal, pzSealGroup, pzSelf, pzSender, pzShare, pzStart, pzTake } from "./peoplecrypto.js";
const PHR = PEOPLE_CHATS, PH_DAY = 1440;
/** The one rule of who reaches whom, the same as core/people_chats.py reach. */
export function phReach(a) {
    const R = PHR.reach;
    if (a.blocked)
        return ["quiet", "blocked"];
    if (a.child && !a.approved)
        return ["quiet", "child"];
    if (a.friends)
        return ["pass", ""];
    if (a.since_no !== null && a.since_no < R.asks_again_after_days)
        return ["quiet", "said_no"];
    return a.waiting >= R.messages_before_yes ? ["no", "wait_for_yes"] : a.new_today >= R.new_people_a_day ? ["no", "too_many_new"] : ["ask", ""];
}
export class PhPost {
    users = new Map();
    friends = new Set();
    blocks = new Set();
    waits = new Map();
    nos = new Map();
    asked = new Map();
    boxes = [];
    reports = [];
    groups = new Map();
    n = 0;
    both = (a, b) => [a, b].sort().join(" ");
    person(user, child = false, approved = []) { if (!this.users.has(user))
        this.users.set(user, { child, approved: new Set(approved), devs: new Map() }); }
    approve(child, who) { this.users.get(child)?.approved.add(who); }
    publish(user, k, once) { const u = this.users.get(user); if (!u)
        return { ok: false, why: "person" }; if (!u.devs.has(k.id) && u.devs.size >= PHR.messages.devices)
        return { ok: false, why: "devices" }; u.devs.set(k.id, { k: { ...k, keys: { ...k.keys, opk: null } }, once }); return { ok: true }; }
    drop(user, device) { this.users.get(user)?.devs.delete(device); this.boxes = this.boxes.filter((b) => b.user !== user || b.device !== device); }
    /** The devices of a person as everyone may see them; with take, each hands out one of its one-time keys. */
    devices(user, take = false) { return [...(this.users.get(user)?.devs.values() ?? [])].map((d) => ({ ...d.k, keys: { ...d.k.keys, opk: take ? d.once.shift() ?? null : null } })); }
    exists(user) { return this.users.has(user); }
    judge(from, to, at) {
        const u = this.users.get(to), no = this.nos.get(`${from}>${to}`);
        return phReach({ blocked: this.blocks.has(`${to}>${from}`), friends: this.friends.has(this.both(from, to)), child: u.child, approved: u.approved.has(from), waiting: this.waits.get(`${from}>${to}`) ?? 0, new_today: this.asked.get(`${from}|${Math.floor(at / PH_DAY)}`) ?? 0, since_no: no === undefined ? null : Math.floor((at - no) / PH_DAY) });
    }
    drop1(user, device, e) { this.boxes.push({ user, device, e: { ...e, n: ++this.n } }); }
    /** Sealed messages for a person's devices (or the writer's own others). The writer is told only what the rule lets them know. */
    put(from, device, to, seals, at, group = null) {
        if (!this.users.has(to))
            return { ok: false, why: "person" };
        let what = "message";
        if (from !== to && !(group && this.groups.get(group)?.has(from) && this.groups.get(group)?.has(to))) {
            const [go, why] = this.judge(from, to, at);
            if (go === "no")
                return { ok: false, why };
            if (go === "quiet") {
                if (why !== "blocked")
                    this.waits.set(`${from}>${to}`, 1);
                return { ok: true };
            }
            if (go === "ask") {
                what = "request";
                const d = `${from}|${Math.floor(at / PH_DAY)}`;
                this.waits.set(`${from}>${to}`, 1);
                this.asked.set(d, (this.asked.get(d) ?? 0) + 1);
            }
        }
        for (const s of seals)
            this.drop1(to, s.device, { from, device, at, what, group: null, seal: s.seal, gseal: null });
        return { ok: true };
    }
    numbers = new Map();
    unlisted = new Set();
    /** A person's number, as the account knows it; never shown to anybody. */
    number(user, phone) { this.numbers.set(phone, user); }
    byPhone(user, on) { if (on)
        this.unlisted.delete(user);
    else
        this.unlisted.add(user); }
    /** Asks whoever has this number. The answer is always the same, so a number never tells who is behind it. */
    askNumber(from, device, phone, at) {
        const d = `${from}|${Math.floor(at / PH_DAY)}`, n = this.asked.get(d) ?? 0;
        if (n >= PHR.reach.new_people_a_day)
            return { ok: false, why: "too_many_new" };
        const to = this.numbers.get(phone), u = to === undefined ? undefined : this.users.get(to);
        if (to !== undefined && u && to !== from && !u.child && !this.unlisted.has(to) && this.judge(from, to, at)[0] === "ask") {
            this.waits.set(`${from}>${to}`, 1);
            for (const x of u.devs.keys())
                this.drop1(to, x, { from, device, at, what: "ask", group: null, seal: null, gseal: null });
        }
        this.asked.set(d, n + 1);
        return { ok: true };
    }
    putGroup(from, device, group, to, gseal, at) { const g = this.groups.get(group); if (!g?.has(from))
        return { ok: false, why: "group" }; for (const u of to)
        if (g.has(u))
            for (const d of this.users.get(u).devs.keys())
                if (u !== from || d !== device)
                    this.drop1(u, d, { from, device, at, what: "group", group, seal: null, gseal }); return { ok: true }; }
    /** The reader's yes or no. A no is never told; the writer may ask again after a while. */
    answer(me, from, yes, at) { const k = `${from}>${me}`; if (!this.waits.has(k))
        return { ok: false, why: "nothing" }; this.waits.delete(k); if (yes)
        this.friends.add(this.both(me, from));
    else
        this.nos.set(k, at); return { ok: true }; }
    block(me, who, on) { if (on) {
        this.blocks.add(`${me}>${who}`);
        this.boxes = this.boxes.filter((b) => b.user !== me || b.e.from !== who || b.e.what === "group");
    }
    else
        this.blocks.delete(`${me}>${who}`); }
    /** Into a group. With a child in it everybody else must be somebody a parent approved; whoever may not is told no more than that it ended. */
    enter(group, user) { const g = this.groups.get(group) ?? this.groups.set(group, new Set()).get(group), all = [...g, user], fits = (kid) => !this.users.get(kid)?.child || all.every((x) => x === kid || this.users.get(kid).approved.has(x)); if (!all.every(fits))
        return { ok: false, why: "ended" }; g.add(user); return { ok: true }; }
    exit(group, user) { this.groups.get(group)?.delete(user); }
    /** Hands over what waits and keeps nothing of it. */
    take(user, device) { const mine = this.boxes.filter((b) => b.user === user && b.device === device); this.boxes = this.boxes.filter((b) => b.user !== user || b.device !== device); return mine.map((b) => b.e); }
    tidy(at) { const n = this.boxes.length; this.boxes = this.boxes.filter((b) => at - b.e.at < PHR.messages.waits_days * PH_DAY); return n - this.boxes.length; }
    report(r) { const desk = PHR.report.reasons[r.reason]; if (!desk || r.texts.length > PHR.report.messages_max)
        return { ok: false, why: "reason" }; this.reports.push({ ...r, desk }); return { ok: true }; }
}
export class PhDevice {
    user;
    id;
    self;
    post;
    now;
    /** Set when the person switched chatting nearby on (ts/src/peoplenear.ts). */
    near = null;
    chats = new Map();
    online = true;
    showSeen = true;
    sessions = new Map();
    known = new Map();
    mine = new Map();
    theirs = new Map();
    early = [];
    queue = [];
    loose = new Map();
    turn = Promise.resolve();
    c = 0;
    constructor(user, id, self, post, now) {
        this.user = user;
        this.id = id;
        this.self = self;
        this.post = post;
        this.now = now;
    }
    /** The first device of a person, or another one that an older device signs for. */
    static async open(user, id, post, now, older = null) {
        const d = new PhDevice(user, id, await pzSelf(PHR.crypto.first_keys > 20 ? 20 : PHR.crypto.first_keys), post, now);
        if (!older && post.devices(user).length)
            return null;
        const k = pzBundle(d.self, null), vouch = older ? await older.vouch(user, id, k) : null;
        if (older && !vouch)
            return null;
        const r = post.publish(user, { id, keys: k, by: older?.id ?? null, vouch }, [...d.self.once].map(([n, p]) => ({ id: n, pub: p.pub })));
        if (!r.ok)
            return null;
        if (older) {
            await older.alone(() => older.copy("", { k: "start", chats: [...older.chats.values()].filter((c) => c.state === "open").map((c) => ({ id: c.id, kind: c.kind, name: c.name, days: c.days, blocked: c.blocked, marks: [...c.marks] })) }));
            await d.receive();
        } // whom one may write to comes along, sealed; old words do not
        return d;
    }
    static claim = (user, id, k) => new TextEncoder().encode(`lynkomni people-v1 device|${user}|${id}|${k.ik}|${k.sign}`);
    async vouch(user, id, k) { return user === this.user ? pzB64(new Uint8Array(await globalThis.crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, this.self.signer, PhDevice.claim(user, id, k)))) : null; }
    /** One thing after the other on a device, so no key is ever used twice. */
    alone(f) { const p = this.turn.then(f, f); this.turn = p.catch(() => undefined); return p; }
    fresh = () => `${this.id}-${this.now()}-${++this.c}`;
    chat(id, kind, name, state) { return this.chats.get(id) ?? this.chats.set(id, { id, kind, name, state, lines: [], days: 0, members: [], invited: new Map(), marks: new Map(), blocked: false, muted: false }).get(id); }
    line(c, by, kind, text, id = this.fresh(), at = this.now(), state = "accepted") { const l = { id, by, kind, text, at, state, got: [], seen: [], gone: c.days && kind === "text" ? at + c.days * PH_DAY : null, back: false }; c.lines.push(l); this.settle(c, l); return l; }
    /** Puts a line where it belongs by its time, and one device's own lines in the order that device wrote them. */
    settle(c, l) { const no = (x) => { const p = x.id.split("-"), n = Number(p.pop()); p.pop(); return [p.join("-"), n]; }, [dev, n] = no(l), a = c.lines; let to = a.length - 1; for (let i = to - 1; i >= 0 && a[i].at >= l.at; i--) {
        const p = a[i], [d, m] = no(p);
        if (p.at > l.at || (p.by === l.by && d === dev && m > n))
            to = i;
    } if (to < a.length - 1) {
        a.pop();
        a.splice(to, 0, l);
    } }
    /** The devices of a person this device trusts: the first set as it was met, afterwards only those an already trusted device signed for. */
    async trusted(user, take = false) {
        const all = this.post.devices(user, take), was = this.known.get(user), k = new Map(was ?? []), ok = [];
        let left = all, grew = true;
        if (!was && all.length) {
            const root = all.find((d) => d.by === null);
            if (root)
                k.set(root.id, { ik: root.keys.ik, sign: root.keys.sign });
        }
        while (grew) {
            grew = false;
            for (const d of [...left]) {
                const have = k.get(d.id), by = d.by ? k.get(d.by) : undefined;
                if (!have && by && d.vouch && (await this.signed(by.sign, d.vouch, PhDevice.claim(user, d.id, d.keys)))) {
                    k.set(d.id, { ik: d.keys.ik, sign: d.keys.sign });
                    if (was && user !== this.user) {
                        const c = this.chats.get(user);
                        if (c)
                            this.line(c, user, "new_device", "");
                    }
                }
                const t = k.get(d.id);
                if (t && t.ik === d.keys.ik && t.sign === d.keys.sign) {
                    ok.push(d);
                    left = left.filter((x) => x !== d);
                    grew = true;
                }
            }
        }
        if (k.size)
            this.known.set(user, k);
        return ok;
    }
    async signed(pub, sig, data) { try {
        const k = await globalThis.crypto.subtle.importKey("raw", pzBytes(pub), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
        return await globalThis.crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, k, pzBytes(sig), data);
    }
    catch {
        return false;
    } }
    async seals(to, w) {
        const out = [], text = JSON.stringify(w), devs = await this.trusted(to), need = devs.filter((d) => !this.sessions.get(`${to}/${d.id}`)?.length), fresh = need.length ? await this.trusted(to, true) : [];
        for (const d of devs) {
            if (to === this.user && d.id === this.id)
                continue;
            const key = `${to}/${d.id}`;
            let s = this.sessions.get(key)?.[0];
            if (!s) {
                const b = fresh.find((x) => x.id === d.id), made = b ? await pzStart(this.self, b.keys) : null;
                if (!made)
                    continue;
                s = made;
                this.sessions.set(key, [s]);
            }
            out.push({ device: d.id, seal: await pzSeal(s, text) });
        }
        return out;
    }
    /** Seals for every device of a person and for this person's own other devices. */
    async say(to, w, group = null, copy = true) { const s = await this.seals(to, w); if (!s.length)
        return { ok: false, why: "person" }; const r = this.post.put(this.user, this.id, to, s, this.now(), group); if (r.ok && copy)
        await this.copy(to, w); return r; }
    async copy(to, w) { const s = await this.seals(this.user, { k: "own", to, word: w }); if (s.length)
        this.post.put(this.user, this.id, this.user, s, this.now()); }
    // ---- writing --------------------------------------------------------------------------------------------------------------------------
    /** Writes to a person by @username. Somebody new gets one short request and answers yes or no first. */
    write(to, text) {
        return this.alone(async () => {
            const t = text.trim(), had = this.chats.get(to);
            if (!t)
                return { ok: false, why: "empty" };
            if (to === this.user || !this.post.exists(to))
                return { ok: false, why: "person" };
            if (had?.kind === "group")
                return this.writeGroup(had, t);
            if (had?.blocked)
                return { ok: false, why: "blocked" };
            if (had?.state === "asks_me")
                return { ok: false, why: "answer_first" };
            if (had?.state === "asked")
                return { ok: false, why: "wait_for_yes" };
            if (t.length > (had?.state === "open" ? PHR.messages.text_chars : PHR.reach.first_message_chars))
                return { ok: false, why: "long" };
            const c = this.chat(to, "person", to, "asked"), l = this.line(c, this.user, "text", t, undefined, undefined, "queued");
            return this.go(c, l);
        });
    }
    /** Asks by phone number. Nothing is said about whether anybody is there; a yes simply opens the chat. */
    askNumber(phone) { return this.alone(async () => { if (!this.online)
        return { ok: false, why: "offline" }; const r = this.post.askNumber(this.user, this.id, phone, this.now()); if (r.ok)
        this.numbersAsked = this.now(); return r; }); }
    numbersAsked = null;
    writeIn(group, text) { return this.alone(async () => { const c = this.chats.get(group), t = text.trim(); return !c || c.kind !== "group" || c.state !== "open" ? { ok: false, why: "group" } : !t ? { ok: false, why: "empty" } : this.writeGroup(c, t); }); }
    async writeGroup(c, t) { return t.length > PHR.messages.text_chars ? { ok: false, why: "long" } : this.go(c, this.line(c, this.user, "text", t, undefined, undefined, "queued")); }
    async go(c, l) {
        const g = c.kind === "group" ? { group: c.id } : {}, w = l.card ? { k: "card", id: l.id, card: l.card, ...g } : { k: "text", id: l.id, text: l.text, days: c.days, ...g };
        if (!this.online) {
            this.queue.push({ chat: c.id, id: l.id });
            await this.nearby(c, w);
            return { ok: true, id: l.id };
        }
        const r = c.kind === "group" ? await this.toGroup(c, w) : await this.say(c.id, w);
        if (l.state === "queued")
            l.state = r.ok ? "sent" : "failed";
        if (!r.ok && c.state === "asked" && c.lines.length === 1)
            this.chats.delete(c.id);
        return { ...r, id: l.id };
    }
    /** Back on the internet: everything written meanwhile goes, in its order, each once. */
    back() { return this.alone(async () => { this.online = true; const q = this.queue; this.queue = []; let n = 0; for (const x of q) {
        const c = this.chats.get(x.chat), l = c?.lines.find((y) => y.id === x.id);
        if (c && l && x.deed) {
            if ((await this.pass(c, l.id, x.deed)).ok)
                n += 1;
        }
        else if (c && l && !l.back && l.state !== "failed" && (await this.go(c, l)).ok)
            n += 1;
    } return n; }); }
    /** The answer to a request. A no is never told to the other side. */
    answer(from, yes) { return this.alone(async () => { const c = this.chats.get(from); if (c?.state !== "asks_me")
        return { ok: false, why: "nothing" }; const r = this.post.answer(this.user, from, yes, this.now()); if (!yes)
        this.chats.delete(from);
    else if (r.ok) {
        c.state = "open";
        await this.say(from, { k: "yes" });
        await this.receipts(c, "got", c.lines.map((l) => l.id));
    } return r; }); }
    // ---- doing things together (ts/src/peopletogether.ts) ---------------------------------------------------------------------------------
    everyone = (c) => (c.kind === "group" ? c.members.map((m) => m.who) : [this.user, c.id]);
    /** Puts a card in an open chat, sealed like a message. What moves money or orders never waits offline. */
    put(chat, x, id = this.fresh()) {
        return this.alone(async () => {
            const c = this.chats.get(chat);
            if (!c || c.state !== "open" || c.blocked)
                return { ok: false, why: "chat" };
            if (!this.online && PHR.doing.online_only.includes(x.kind))
                return { ok: false, why: "offline" };
            const card = { ...x, what: x.what.trim(), id, by: this.user }, bad = tgrCardProblem(card, this.everyone(c));
            if (bad)
                return { ok: false, why: bad };
            const l = this.line(c, this.user, "card", card.what, id, undefined, "queued");
            l.card = card;
            l.deeds = [];
            l.gone = null;
            return this.go(c, l);
        });
    }
    /** Does something on a card; the card's own rules say who may do what. */
    doOn(chat, card, d, door) {
        return this.alone(async () => {
            const c = this.chats.get(chat), l = c?.lines.find((x) => x.id === card);
            if (!c || c.state !== "open" || c.blocked || !l?.card)
                return { ok: false, why: "chat" };
            const all = this.everyone(c), bad = tgrMay(tgrView(l.card, l.deeds, all, door), this.user, d, all);
            if (bad)
                return { ok: false, why: bad };
            if (!this.online && (d.do === "paid" || d.do === "ordered" || d.do === "booked"))
                return { ok: false, why: "offline" };
            const deed = { ...d, id: this.fresh(), who: this.user, n: 1 + Math.max(0, ...l.deeds.filter((x) => x.who === this.user).map((x) => x.n)) };
            l.deeds.push(deed);
            if (!this.online) {
                this.queue.push({ chat, id: card, deed });
                await this.nearby(c, { k: "deed", card, deed, ...(c.kind === "group" ? { group: c.id } : {}) });
                return { ok: true, id: deed.id };
            }
            return { ...(await this.pass(c, card, deed)), id: deed.id };
        });
    }
    /** Sends money to one person: the partner first, then the card that shows it. Everything is checked before anything is paid. */
    async sendMoney(chat, x, door) {
        const c = this.chats.get(chat);
        if (!c || c.state !== "open" || c.blocked)
            return { ok: false, why: "chat" };
        if (!this.online)
            return { ok: false, why: "offline" };
        const id = this.fresh(), bad = tgrCardProblem({ ...x, kind: "money", ref: "-", id, by: this.user }, this.everyone(c));
        if (bad)
            return { ok: false, why: bad };
        const r = await door.pay({ key: id, card: id, from: this.user, to: x.to, minor: x.total, currency: x.currency });
        return r.ok && r.ref ? this.put(chat, { ...x, kind: "money", ref: r.ref }, id) : { ok: false, why: r.why ?? "refused" };
    }
    /** Pays this person's part of a split through the payment partner: one key for one part, so pressing twice is one payment. */
    async payPart(chat, card, door) {
        const c = this.chats.get(chat), l = c?.lines.find((x) => x.id === card);
        if (!c || !l?.card || l.card.kind !== "split")
            return { ok: false, why: "chat" };
        if (!this.online)
            return { ok: false, why: "offline" };
        const p = tgrView(l.card, l.deeds, this.everyone(c), door).parts.find((x) => x.who === this.user);
        if (!p || p.owes - p.waiting <= 0 || l.card.by === this.user)
            return { ok: false, why: "nothing" };
        const r = await door.pay({ key: tgrPayKey(card, this.user, p.paid + p.waiting, p.owes - p.waiting), card, from: this.user, to: l.card.by, minor: p.owes - p.waiting, currency: l.card.currency });
        if (!r.ok || !r.ref)
            return { ok: false, why: r.why ?? "refused" };
        return l.deeds.some((d) => d.do === "paid" && d.ref === r.ref) ? { ok: true } : this.doOn(chat, card, { do: "paid", ref: r.ref }, door);
    }
    pass(c, card, deed) { const w = { k: "deed", card, deed, ...(c.kind === "group" ? { group: c.id } : {}) }; return c.kind === "group" ? this.toGroup(c, w) : this.say(c.id, w); }
    took(c, by, id, card, at, state) {
        if (c.lines.some((l) => l.id === id) || card?.id !== id || card.by !== by || tgrCardProblem(card, [...this.everyone(c), ...Object.keys(card.shares ?? {}).filter((w) => this.post.exists(w))]))
            return null;
        const l = this.line(c, by, "card", card.what, id, at, state);
        l.gone = null;
        l.card = card;
        l.deeds = (this.loose.get(id) ?? []).filter((d) => tgrKeeps(card, d));
        this.loose.delete(id);
        return l;
    }
    did(c, by, card, d) { if (d?.who !== by)
        return; const l = c.lines.find((x) => x.id === card); if (!l) {
        const w = this.loose.get(card) ?? [];
        if (w.length < 200 && this.loose.size < 200)
            this.loose.set(card, [...w, d]);
        return;
    } if (l.card && tgrKeeps(l.card, d) && !l.deeds.some((x) => x.id === d.id))
        l.deeds.push(d); }
    // ---- nearby, without internet (piece 5) -----------------------------------------------------------------------------------------------
    /** Puts what waits also on its way from phone to phone, for the devices this one already knows; it still counts as waiting. */
    async nearby(c, w) { if (!this.near || c.state !== "open")
        return; const g = c.kind === "group" ? await pzSealGroup(await this.key(c.id), c.id, JSON.stringify(w)) : null; for (const who of c.kind === "group" ? c.members.map((m) => m.who) : [c.id])
        if (who !== this.user)
            await this.hand(who, w, g ? { group: c.id, gseal: g } : null); }
    async hand(who, w, g) {
        for (const [device, k] of this.known.get(who) ?? []) {
            const s = this.sessions.get(`${who}/${device}`)?.[0];
            if (!g && !s)
                continue;
            const e = { n: 0, from: this.user, device: this.id, at: this.now(), what: g ? "group" : "message", group: g?.group ?? null, seal: g ? null : await pzSeal(s, JSON.stringify(w)), gseal: g?.gseal ?? null };
            await this.near.put(k.ik, JSON.stringify(e), this.now());
        }
    }
    /** Opens what came by other phones for this device; what arrived is told back the same way, and the writer's message then counts as arrived. */
    hear() {
        return this.alone(async () => {
            const news = [], got = new Map();
            if (!this.near)
                return news;
            for (const t of await this.near.mine(this.self.ik, this.now())) {
                let e;
                try {
                    e = JSON.parse(t);
                }
                catch {
                    continue;
                }
                if (!e || typeof e.from !== "string" || !Number.isSafeInteger(e.at) || e.at > this.now() + 10 || e.from !== this.user && !this.known.has(e.from))
                    continue;
                const c = this.chats.get(e.group ?? e.from);
                if (c?.state !== "open")
                    continue;
                await this.one(e, news, got, true);
            }
            for (const [chat, ids] of got) {
                const c = this.chats.get(chat);
                if (!c || c.state !== "open")
                    continue;
                for (const by of new Set(c.lines.filter((l) => ids.includes(l.id)).map((l) => l.by)))
                    if (by !== this.user)
                        await this.hand(by, { k: "got", ids: ids.filter((i) => c.lines.find((l) => l.id === i)?.by === by), ...(c.kind === "group" ? { group: c.id } : {}) }, null);
            }
            return news;
        });
    }
    async receipts(c, k, ids) { if (!ids.length)
        return; if (c.kind === "person")
        await this.say(c.id, { k, ids }, null, false);
    else
        for (const by of new Set(c.lines.filter((l) => ids.includes(l.id)).map((l) => l.by)))
            if (by !== this.user)
                await this.say(by, { k, ids: ids.filter((i) => c.lines.find((l) => l.id === i)?.by === by), group: c.id }, c.id, false); }
    read(chat) { return this.alone(async () => { const c = this.chats.get(chat); if (!c || c.state !== "open")
        return 0; const l = c.lines.filter((x) => x.by !== this.user && (x.kind === "text" || x.kind === "card") && !x.seen.includes(this.user)); for (const x of l)
        x.seen.push(this.user); if (this.showSeen && l.length)
        await this.receipts(c, "seen", l.map((x) => x.id)); return l.length; }); }
    /** Takes an own message back on every device, for a short time; the other side sees that one was taken back. */
    takeBack(chat, id) { return this.alone(async () => { const c = this.chats.get(chat), l = c?.lines.find((x) => x.id === id); if (!c || !l || l.by !== this.user || l.kind !== "text" || l.back)
        return { ok: false, why: "message" }; if (this.now() - l.at > PHR.messages.take_back_minutes)
        return { ok: false, why: "late" }; const was = l.state; l.back = true; l.text = ""; const w = { k: "back", id, ...(c.kind === "group" ? { group: chat } : {}) }; return was === "queued" ? { ok: true } : c.kind === "group" ? this.toGroup(c, w) : this.say(chat, w); }); }
    /** How long new messages of a chat stay, on every device of everyone in it; 0 keeps them. */
    keepFor(chat, days) { return this.alone(async () => { const c = this.chats.get(chat); if (!c || c.state !== "open")
        return { ok: false, why: "chat" }; if (!PHR.messages.disappear_days.includes(days))
        return { ok: false, why: "days" }; c.days = days; const w = { k: "days", days, ...(c.kind === "group" ? { group: chat } : {}) }; return c.kind === "group" ? this.toGroup(c, w) : this.say(chat, w); }); }
    tidy() { let n = 0; for (const c of this.chats.values()) {
        const k = c.lines.filter((l) => l.gone === null || l.gone > this.now());
        n += c.lines.length - k.length;
        c.lines = k;
    } return n; }
    block(who, on) { const c = this.chats.get(who); this.post.block(this.user, who, on); if (c) {
        c.blocked = on;
        if (on && c.state === "asks_me")
            this.chats.delete(who);
    } return { ok: true }; }
    /** Only the messages the person picked are sent to the desk, opened by their own hand; the other side is never told. */
    report(chat, about, reason, ids) { const c = this.chats.get(chat), picked = c?.lines.filter((l) => ids.includes(l.id) && l.by === about && l.kind === "text" && !l.back) ?? []; if (!c || about === this.user)
        return { ok: false, why: "person" }; const r = this.post.report({ from: this.user, about, reason, texts: picked.map((l) => l.text), at: this.now() }); if (r.ok && PHR.report.blocks)
        this.block(about, true); return r; }
    /** Sixty digits to compare with the other person, face to face or on a call. */
    safety(who) { return this.alone(async () => { await this.trusted(who); await this.trusted(this.user); const keys = (u) => [...(this.known.get(u)?.values() ?? [])].map((k) => k.ik); return pzSafety({ name: this.user, keys: keys(this.user) }, { name: who, keys: keys(who) }); }); }
    // ---- groups ---------------------------------------------------------------------------------------------------------------------------
    mark(c, who, in_, admin, at) { this.merge(c, [[who, { v: (c.marks.get(who)?.v ?? 0) + 1, in: in_, admin: in_ && admin, at }]]); }
    /** Joins what another device knows about who is in. Whoever goes out takes their keys along, and a new key is made. */
    merge(c, marks) {
        const was = new Set(c.members.map((m) => m.who));
        for (const [who, m] of marks) {
            const h = c.marks.get(who);
            if (typeof who !== "string" || !m || !Number.isSafeInteger(m.v) || !Number.isSafeInteger(m.at))
                continue;
            if (!h || m.v > h.v || (m.v === h.v && (h.in && !m.in || h.in === m.in && (h.admin && !m.admin || h.admin === m.admin && m.at < h.at))))
                c.marks.set(who, { v: m.v, in: !!m.in, admin: !!m.in && !!m.admin, at: m.at });
        }
        const all = [...c.marks].filter(([, m]) => m.in).sort((a, b) => a[1].at - b[1].at || Number(b[1].admin) - Number(a[1].admin) || (a[0] < b[0] ? -1 : 1));
        c.members = all.map(([who, m]) => ({ who, admin: m.admin }));
        if (all.length && !all.some(([, m]) => m.admin))
            c.members[0].admin = true;
        const out = [...was].filter((w) => !c.members.some((m) => m.who === w));
        if (out.length)
            this.mine.delete(c.id);
        for (const w of out)
            for (const k of [...this.theirs.keys()])
                if (k.startsWith(`${c.id}|${w}|`))
                    this.theirs.delete(k);
        return out;
    }
    /** Makes a member an admin too, or takes it back; only an admin can, and never the last one. */
    makeAdmin(group, who, on) { return this.alone(async () => { const c = this.chats.get(group), m = c?.members.find((x) => x.who === who); if (!c || c.state !== "open" || !this.admin(c, this.user) || !m || m.admin === on || (!on && c.members.filter((x) => x.admin).length < 2))
        return { ok: false, why: "admin" }; for (const x of c.members)
        if (x.admin && !c.marks.get(x.who).admin)
            this.mark(c, x.who, true, true, c.marks.get(x.who).at); this.mark(c, who, true, on, c.marks.get(who).at); await this.list(c); return { ok: true }; }); }
    admin = (c, who) => c.members.some((m) => m.who === who && m.admin);
    group(name) { return this.alone(async () => { const t = name.trim(); if (!t)
        return { ok: false, why: "empty" }; const id = `gr-${pzB64(globalThis.crypto.getRandomValues(new Uint8Array(12))).replace(/[+/=]/g, "x")}`, c = this.chat(id, "group", t, "open"); this.merge(c, [[this.user, { v: 1, in: true, admin: true, at: this.now() }]]); this.post.enter(id, this.user); await this.copy(id, { k: "invite", group: id, name: t, marks: [...c.marks] }); return { ok: true, id }; }); }
    invite(group, who) {
        return this.alone(async () => {
            const c = this.chats.get(group);
            if (!c || c.state !== "open" || !this.admin(c, this.user))
                return { ok: false, why: "admin" };
            if (c.members.some((m) => m.who === who))
                return { ok: false, why: "here" };
            if (this.chats.get(who)?.state !== "open")
                return { ok: false, why: "contact" };
            if (c.members.length + c.invited.size >= PHR.groups.people)
                return { ok: false, why: "full" };
            c.invited.set(who, this.now());
            await this.toGroup(c, { k: "invited", group, who });
            return this.say(who, { k: "invite", group, name: c.name, marks: [...c.marks] });
        });
    }
    /** Joins with a yes, or lets the invitation go; nobody is ever in a group without having said yes. */
    join(group, yes) { return this.alone(async () => { const c = this.chats.get(group); if (c?.state !== "invites_me")
        return { ok: false, why: "nothing" }; if (!yes) {
        this.chats.delete(group);
        return { ok: true };
    } if (this.now() - (c.invited.get(this.user) ?? 0) > PHR.groups.invite_days * PH_DAY) {
        this.chats.delete(group);
        return { ok: false, why: "ended" };
    } const in_ = this.post.enter(group, this.user); if (!in_.ok) {
        this.chats.delete(group);
        return in_;
    } c.state = "open"; this.mark(c, this.user, true, false, this.now()); c.invited.delete(this.user); this.line(c, this.user, "joined", ""); const k = await this.key(group); for (const m of c.members)
        if (m.who !== this.user)
            await this.say(m.who, { k: "joined", group, share: pzShare(k) }, group, false); await this.copy(group, { k: "joined", group, share: pzShare(k) }); return { ok: true }; }); }
    leave(group) { return this.alone(async () => { const c = this.chats.get(group); if (c?.kind !== "group" || c.state !== "open")
        return { ok: false, why: "group" }; for (const m of c.members)
        if (m.who !== this.user)
            await this.say(m.who, { k: "left", group }, group, false); await this.copy(group, { k: "left", group }); this.gone(c, this.user, "left"); this.post.exit(group, this.user); return { ok: true }; }); }
    remove(group, who) { return this.alone(async () => { const c = this.chats.get(group); if (!c || !this.admin(c, this.user) || who === this.user || !c.members.some((m) => m.who === who))
        return { ok: false, why: "admin" }; for (const m of c.members)
        if (m.who !== this.user)
            await this.say(m.who, { k: "removed", group, who }, group, false); await this.copy(group, { k: "removed", group, who }); this.gone(c, who, "removed"); this.post.exit(group, who); return { ok: true }; }); }
    /** Somebody is out: a new key for everything from now on, and a group never stays without an admin. */
    gone(c, who, kind, at = this.now()) { if (!c.members.some((m) => m.who === who))
        return; this.mark(c, who, false, false, at); if (who === this.user)
        c.state = "left"; this.line(c, who, kind, ""); }
    async key(group) { return this.mine.get(group) ?? this.mine.set(group, await pzSender()).get(group); }
    given = new Map();
    /** Who is in, said by an admin to everyone in, sealed: people invited on the same day learn of each other, and the post office has no say. */
    async list(c) { await this.toGroup(c, { k: "members", group: c.id, marks: [...c.marks], invited: [...c.invited] }); }
    async toGroup(c, w) {
        const k = await this.key(c.id), had = this.given.get(k.id) ?? this.given.set(k.id, new Set()).get(k.id);
        for (const m of c.members) {
            const devs = (await this.trusted(m.who)).map((d) => `${m.who}/${d.id}`).filter((x) => x !== `${this.user}/${this.id}`);
            if (devs.every((d) => had.has(d)))
                continue;
            const s = await this.seals(m.who, { k: "share", group: c.id, share: pzShare(k) });
            if (s.length)
                this.post.put(this.user, this.id, m.who, s, this.now(), c.id);
            for (const d of devs)
                had.add(d);
        }
        return this.post.putGroup(this.user, this.id, c.id, c.members.map((m) => m.who), await pzSealGroup(k, c.id, JSON.stringify(w)), this.now());
    }
    // ---- reading --------------------------------------------------------------------------------------------------------------------------
    /** Opens what waits. What cannot be opened is left out quietly; a group message whose key is still on its way waits for it. */
    receive() {
        return this.alone(async () => {
            if (!this.online)
                return [];
            const news = [], got = new Map();
            let todo = [...this.early, ...this.post.take(this.user, this.id).map((e) => ({ e, tries: 0 }))];
            this.early = [];
            for (let again = true; again;) {
                again = false;
                const later = [];
                for (const x of todo) {
                    const r = await this.one(x.e, news, got);
                    if (r === "later")
                        later.push(x);
                    else if (r === "key")
                        again = true;
                }
                todo = later;
                if (!later.length)
                    again = false;
            }
            this.early = todo.map((x) => ({ e: x.e, tries: x.tries + 1 })).filter((x) => x.tries < 20);
            for (const [chat, ids] of got) {
                const c = this.chats.get(chat);
                if (c?.state === "open")
                    await this.receipts(c, "got", ids);
            }
            return news;
        });
    }
    async one(e, news, got, near = false) {
        if (e.gseal && e.group) {
            const c = this.chats.get(e.group), k = this.theirs.get(`${e.group}|${e.from}|${e.device}|${e.gseal.key}`);
            if (!c || c.state !== "open")
                return c?.state === "invites_me" ? "later" : "";
            if (!k || !c.members.some((m) => m.who === e.from))
                return "later";
            const t = await pzOpenGroup(k, e.group, e.gseal);
            return t === null ? "" : this.word(e, JSON.parse(t), news, got, e.group);
        }
        if (e.what === "ask") {
            if (!this.chats.has(e.from))
                this.chat(e.from, "person", e.from, "asks_me");
            return "";
        }
        if (!e.seal)
            return "";
        const at = this.known.get(e.from)?.get(e.device), dev = near ? (at ? { keys: at } : undefined) : (await this.trusted(e.from)).find((d) => d.id === e.device);
        if (!dev)
            return "";
        const key = `${e.from}/${e.device}`, all = this.sessions.get(key) ?? [];
        let text = null;
        for (const s of all)
            if (s.peer === dev.keys.ik && (text = await pzOpen(s, e.seal)) !== null) {
                this.sessions.set(key, [s, ...all.filter((x) => x !== s)]);
                break;
            }
        if (text === null && e.seal.first && e.seal.first.ik === dev.keys.ik) {
            const a = await pzAnswer(this.self, e.seal);
            if (a) {
                text = a.text;
                this.sessions.set(key, [a.session, ...all].slice(0, 5));
            }
        }
        if (text === null)
            return "";
        const w = JSON.parse(text);
        return w.k === "own" ? (e.from === this.user ? this.own(w.to, w.word, e.at) : "") : this.word(e, w, news, got, null);
    }
    async word(e, w, news, got, via) {
        const from = e.from, group = "group" in w ? w.group : undefined, c = this.chats.get(group ?? from), member = !!group && !!c?.members.some((m) => m.who === from);
        if ((w.k === "text" || w.k === "back" || w.k === "days" || w.k === "invited" || w.k === "card" || w.k === "deed") && (group ?? null) !== via)
            return ""; // what belongs to a group comes sealed to the group, and nothing else does
        if (from === this.user && w.k !== "share" && w.k !== "joined")
            return via && c ? this.own(via, w, e.at) : "";
        switch (w.k) {
            case "text": {
                if (c?.blocked)
                    return "";
                if (group && !member)
                    return "";
                const chat = c ?? this.chat(from, "person", from, "asks_me");
                if (chat.lines.some((l) => l.id === w.id) || (!group && chat.state === "asks_me" && chat.lines.length >= PHR.reach.messages_before_yes))
                    return "";
                if (chat.state === "asked")
                    chat.state = "open";
                const l = this.line(chat, from, "text", String(w.text).slice(0, PHR.messages.text_chars), w.id, e.at);
                if (w.days)
                    l.gone = e.at + w.days * PH_DAY;
                const hidden = !!group && this.chats.get(from)?.blocked;
                if (hidden) {
                    chat.lines.splice(chat.lines.indexOf(l), 1);
                    return "";
                }
                news.push({ chat: chat.id, line: l });
                (got.get(chat.id) ?? got.set(chat.id, []).get(chat.id)).push(l.id);
                return "";
            }
            case "card": {
                if (!c || c.state !== "open" || c.blocked || (group && (!member || this.chats.get(from)?.blocked)))
                    return "";
                const l = this.took(c, from, w.id, w.card, e.at, "accepted");
                if (l) {
                    news.push({ chat: c.id, line: l });
                    (got.get(c.id) ?? got.set(c.id, []).get(c.id)).push(l.id);
                }
                return "";
            }
            case "deed":
                if (c && !c.blocked && (!group || member))
                    this.did(c, from, w.card, w.deed);
                return "";
            case "yes":
                if (c?.state === "asked")
                    c.state = "open";
                else if (!c && this.numbersAsked !== null && this.now() - this.numbersAsked <= PHR.reach.request_days * PH_DAY)
                    this.chat(from, "person", from, "open");
                return "";
            case "got":
            case "seen":
                if (c && (!group || member))
                    for (const l of c.lines)
                        if (l.by === this.user && w.ids.includes(l.id)) {
                            const list = w.k === "got" ? l.got : l.seen;
                            if (!list.includes(from))
                                list.push(from);
                            if (!l.got.includes(from))
                                l.got.push(from);
                            const others = c.kind === "group" ? c.members.filter((m) => m.who !== this.user) : [{ who: c.id }];
                            if (l.state !== "failed")
                                l.state = others.every((m) => l.seen.includes(m.who)) ? "confirmed" : others.every((m) => l.got.includes(m.who)) ? "accepted" : l.state;
                        }
                return "";
            case "back": {
                const l = c?.lines.find((x) => x.id === w.id && x.by === from && x.kind === "text");
                if (l && e.at - l.at <= PHR.messages.take_back_minutes) {
                    l.back = true;
                    l.text = "";
                }
                return "";
            }
            case "days":
                if (c && PHR.messages.disappear_days.includes(w.days))
                    c.days = w.days;
                return "";
            case "invite": {
                const p = this.chats.get(from);
                if (p?.state !== "open" || p.blocked || this.chats.has(w.group) && this.chats.get(w.group).state === "open" || !Array.isArray(w.marks))
                    return "";
                this.chats.delete(w.group);
                const g = this.chat(w.group, "group", String(w.name).slice(0, 80), "invites_me");
                this.merge(g, w.marks);
                if (!this.admin(g, from)) {
                    this.chats.delete(w.group);
                    return "";
                }
                g.invited.set(this.user, e.at);
                return "";
            }
            case "invited":
                if (c && this.admin(c, from)) {
                    c.invited.set(w.who, e.at);
                    this.line(c, from, "invited", w.who, undefined, e.at);
                }
                return "";
            case "joined": {
                if (!c || c.state !== "open")
                    return "";
                const at = c.invited.get(from), own = from === this.user;
                if (!own && !member) {
                    if (at === undefined || e.at - at > PHR.groups.invite_days * PH_DAY)
                        return "";
                    c.invited.delete(from);
                    this.mark(c, from, true, false, e.at);
                    this.line(c, from, "joined", "", undefined, e.at);
                }
                const s = pzTake(w.share);
                if (s)
                    this.theirs.set(`${c.id}|${from}|${e.device}|${s.id}`, s);
                if (!own) {
                    if (this.admin(c, this.user))
                        await this.list(c);
                }
                return "key";
            }
            case "members":
                if (c && c.state === "open" && this.admin(c, from) && Array.isArray(w.marks) && w.marks.length <= PHR.groups.people * 20) {
                    const out = this.merge(c, w.marks);
                    for (const x of out)
                        this.line(c, x, "removed", "", undefined, e.at);
                    if (out.includes(this.user))
                        c.state = "left";
                    for (const [who, at] of w.invited)
                        if (!c.members.some((m) => m.who === who))
                            c.invited.set(who, at);
                    return "key";
                }
                return "";
            case "share": {
                if (!c)
                    return "";
                const s = pzTake(w.share);
                if (!s)
                    return "";
                const key = `${c.id}|${from}|${e.device}|${s.id}`;
                if (!this.theirs.has(key))
                    this.theirs.set(key, s);
                return "key";
            }
            case "left":
                if (c && member)
                    this.gone(c, from, "left");
                return "";
            case "removed":
                if (c && this.admin(c, from)) {
                    this.gone(c, w.who, "removed");
                }
                return "";
            default: return "";
        }
    }
    /** What this person did on another of their own devices. */
    async own(to, w, at) {
        const c = this.chats.get(to);
        if (w.k === "invite" && w.marks.length === 1 && w.marks[0][0] === this.user) {
            this.merge(this.chat(w.group, "group", w.name, "open"), w.marks);
            return "";
        }
        if (w.k === "text") {
            const chat = c ?? this.chat(to, "person", to, "asked");
            if (!chat.lines.some((l) => l.id === w.id)) {
                const l = this.line(chat, this.user, "text", w.text, w.id, at, "sent");
                if (w.days)
                    l.gone = at + w.days * PH_DAY;
            }
        }
        else if (w.k === "card") {
            if (c)
                this.took(c, this.user, w.id, w.card, at, "sent");
        }
        else if (w.k === "deed") {
            if (c)
                this.did(c, this.user, w.card, w.deed);
        }
        else if (w.k === "start") {
            for (const x of w.chats)
                if (!this.chats.has(x.id)) {
                    const n = this.chat(x.id, x.kind, x.name, "open");
                    n.days = x.days;
                    n.blocked = x.blocked;
                    this.merge(n, x.marks);
                }
        }
        else if (w.k === "yes") {
            if (c)
                c.state = "open";
        }
        else if (w.k === "back") {
            const l = c?.lines.find((x) => x.id === w.id && x.by === this.user);
            if (l) {
                l.back = true;
                l.text = "";
            }
        }
        else if (w.k === "days") {
            if (c)
                c.days = w.days;
        }
        else if (w.k === "invited")
            c?.invited.set(w.who, at);
        else if (w.k === "left") {
            if (c)
                this.gone(c, this.user, "left");
        }
        else if (w.k === "removed") {
            if (c)
                this.gone(c, w.who, "removed");
        }
        return "";
    }
}

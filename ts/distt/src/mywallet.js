/** Gift cards, store credit, orders waiting for goods, and scan and pay yourself (SERVICES UPDATE 67.2, build section 7;
 *  account.lynkomni.com/wallet and /shopping). Rules: ts/src/walletlive.ts; the cloud keeps the truth (services/wallet.py). Words: web/wallet
 *  (prefix wl_); acts and typing carry the host's prefix; styles web/shell/rewards.css. */
import { copyFieldHtml } from "./copyfield.js";
import { personNameHtml } from "./personname.js";
import { noticeHtml } from "./errorbox.js";
import { rwEsc, rwLang, rwSay } from "./myrewards.js";
import { WALLET } from "./wallet.generated.js";
import { LiveTrip, wlStillWaiting } from "./walletlive.js";
export const WL_GIFT = "https://account.lynkomni.com/wallet#";
/** The sample: two gift cards, store credit, two orders and one shop with a few things on its shelf. `unit` is one step of money in the page's currency. */
export const wlSample = (unit) => ({
    cards: [{ id: "c1", shop: "rw_s_shop", held: 25 * unit, number: "K7M2 QX4H 9TRB" }, { id: "c2", shop: "rw_s_homeshop", held: 40 * unit, number: "P3WD 6FJN 2VCA" }], credit: [{ shop: "rw_s_shop", held: 8 * unit }],
    orders: [{ id: "o1", shop: "rw_s_homeshop", what: "rw_s_kettle", need: 2000, have: 1000, ready: false }, { id: "o2", shop: "rw_s_homeshop", what: "wl_s_lamp", need: 1000, have: 1000, ready: true }],
    shops: [{ id: "corner", name: "wl_s_corner", items: [{ code: "4006381333931", name: "wl_s_milk", price: 2 * unit }, { code: "5901234123457", name: "wl_s_bread", price: 3 * unit }, { code: "4000417025005", name: "wl_s_apples", price: 4 * unit, unit: "kg" }, { code: "7622210449283", name: "wl_s_knife", price: 12 * unit, age: true }] }],
    gifts: [{ code: "SAMPLE-GIFT", shop: "rw_s_shop", held: 15 * unit, number: "H8TC 4NYE 7QKM", words: "wl_s_words", from: { name: "Amina B.", username: "amina.b", checked: true } }]
});
const WL_WHY = { unknown: ["wl_why_unknown", "wl_fix_unknown"], full: ["wl_why_full", "wl_fix_full"], number: ["wl_why_number", "wl_fix_number"], empty: ["wl_why_empty", "wl_fix_empty"], staff: ["wl_why_staff", "wl_fix_staff"], changed: ["wl_why_changed", "wl_fix_changed"], offline: ["rw_why_offline", "fd_go_online"], gift: ["wl_why_gift", "wl_fix_gift"], long: ["wl_why_long", "wl_fix_long"] };
export class MyWallet {
    c;
    cloud;
    d;
    trip = null;
    gift = null;
    note = null;
    sure = "";
    open = "";
    how = "";
    code = "";
    link = {};
    f = {};
    sayFrom = false;
    constructor(c, cloud, d) {
        this.c = c;
        this.cloud = cloud;
        this.d = d;
    }
    t = (k, v) => this.c.t(k, v);
    say = (s) => (/^wl_s_\w+$/.test(s) ? this.t(s) : rwSay(this.c.t, s));
    btn(act, word, cls = "secondary", name = "", off = "") { return `<button type="button" class="${cls}" data-act="${rwEsc(this.c.prefix + act)}"${name ? ` aria-label="${rwEsc(`${this.t(word)}: ${name}`)}"` : ""}${off ? ` disabled data-why="${rwEsc(off)}"` : ""}><span>${rwEsc(this.t(word))}</span></button>`; }
    bad(at, why) { const w = WL_WHY[why]; this.note = { at, ok: false, text: this.t(w[0]), how: this.t(w[1]) }; }
    good(at, word, v) { this.note = { at, ok: true, text: this.t(word, v) }; }
    told(at) { const n = this.note; return !n || n.at !== at ? "" : n.ok ? noticeHtml(this.t, { level: "success", text: n.text }) : noticeHtml(this.t, { level: "error", text: n.text, how: n.how ?? "" }); }
    qty(milli, unit) { const n = new Intl.NumberFormat(rwLang(this.c.lang()), { maximumFractionDigits: 3 }).format(milli / 1000); return unit === "kg" ? new Intl.NumberFormat(rwLang(this.c.lang()), { style: "unit", unit: "kilogram", maximumFractionDigits: 3 }).format(milli / 1000) : n; }
    field(key, word, eg, more = "") { const id = `wl-${key.replace(/\W/g, "-")}`; return `<label class="field" for="${id}"><span>${rwEsc(this.t(word))}</span><input id="${id}" autocomplete="off" data-in="${rwEsc(this.c.prefix + key)}" value="${rwEsc(this.f[key] ?? "")}" placeholder="${rwEsc(eg.startsWith("wl_") ? this.t(eg) : eg)}"${more}></label>`; }
    // ---- the wallet's cards
    walletHtml() { return `${this.giftsHtml()}${this.ordersHtml()}<div class="card rw-card"><h2>${rwEsc(this.t("wl_self"))}</h2><p>${rwEsc(this.t("wl_self_why"))}</p><div class="actions">${this.btn("shopping", this.trip && this.trip.state !== "out" ? "wl_go_on" : "wl_begin", "primary")}</div></div>`; }
    giftsHtml() {
        const g = this.gift, D = this.d;
        const got = !g ? "" : `<div class="rw-gift"><strong>${rwEsc(this.t("wl_gift_for_you"))}</strong>${g.from ? `<p>${rwEsc(this.t("who_from"))}</p>${personNameHtml(g.from, this.t, this.c.icon("ui-check"))}` : ""}<p class="rw-big">${rwEsc(this.c.money(g.held))}</p><p>${rwEsc(this.say(g.shop))}</p>${g.words ? `<p data-names="off"><q>${rwEsc(this.say(g.words))}</q></p>` : ""}<div class="actions">${this.btn("keep", "wl_keep", "primary")}${this.btn("notnow", "wl_not_now")}</div></div>`;
        const cards = D.cards.map((x) => {
            const shop = this.say(x.shop), way = this.link[x.id], on = this.open === x.id ? this.how : "";
            const more = way || x.sent ? `<p class="note">${rwEsc(this.t("wl_on_its_way", { n: WALLET.gift.open_days }))}</p>${way ? `${copyFieldHtml(this.t, { name: this.t("wl_copy"), value: way })}` : ""}<div class="actions">${this.btn(`back:${x.id}`, "wl_take_back", "secondary", shop)}</div>`
                : on === "show" ? `<p class="rw-big wl-code"><bdi>${rwEsc(this.code)}</bdi></p><p class="note">${rwEsc(this.t("wl_show_why"))}</p><div class="actions">${this.btn("shut", "wl_close")}</div>`
                    : on === "send" ? `${this.field(`words:${x.id}`, "wl_f_words", "wl_eg_words", ` maxlength="${WALLET.gift.words_most}" data-draft="wl-words"`)}${this.cloud.me ? `<label class="kd-switch"><input type="checkbox" data-act="${rwEsc(this.c.prefix)}from"${this.sayFrom ? " checked" : ""}><span>${rwEsc(this.t("wl_say_from"))}</span></label>${this.sayFrom ? personNameHtml(this.cloud.me(), this.t, this.c.icon("ui-check")) : ""}` : ""}<p class="note">${rwEsc(this.t("wl_send_why"))}</p><div class="actions">${this.btn(`make:${x.id}`, "wl_make", "primary", shop)}${this.btn("shut", "wl_close")}</div>`
                        : `<div class="actions">${x.held > 0 ? this.btn(`show:${x.id}`, "wl_show", "secondary", shop) + this.btn(`send:${x.id}`, "wl_send", "secondary", shop) : ""}</div>`;
            return `<li class="wl-item"><strong>${rwEsc(shop)}</strong><span class="wl-held">${rwEsc(this.c.money(x.held))}</span><bdi class="rw-code note">${rwEsc(x.number)}</bdi><div class="wl-more">${this.told(x.id)}${more}</div></li>`;
        }).join("");
        const credit = D.credit.map((x) => `<li><strong>${rwEsc(this.t("wl_credit_at", { shop: this.say(x.shop) }))}</strong><span class="wl-held">${rwEsc(this.c.money(x.held))}</span></li>`).join("");
        return `<div class="card rw-card"><h2>${rwEsc(this.t("wl_gifts"))}</h2>${this.told("gifts")}${got}${cards || credit ? `<ul class="rw-list" role="list" data-order="fixed" data-why="time_size">${cards}${credit}</ul>` : `<p>${rwEsc(this.t("wl_gifts_none"))}</p>`}<details class="rw-more"${this.f["gift"] ? " open" : ""}><summary>${rwEsc(this.t("wl_have"))}</summary>${this.field("gift", "wl_f_gift", "wl_eg_gift", ' dir="ltr" autocapitalize="off" spellcheck="false"')}<div class="actions">${this.btn("look", "wl_open")}${this.btn("sample", "wl_sample_gift")}</div></details></div>`;
    }
    ordersHtml() {
        const rows = this.d.orders.map((x) => {
            const n = wlStillWaiting(x.need, x.have) / 1000, name = this.say(x.what), ask = this.sure === x.id;
            return `<li><strong>${rwEsc(name)}</strong><span class="note">${rwEsc(this.say(x.shop))} · ${rwEsc(x.ready ? this.t("wl_ready") : this.t("wl_to_come", { n, all: x.need / 1000 }))}</span>${x.ready ? "" : ask ? `<div class="rw-sure">${noticeHtml(this.t, { level: "warning", text: this.t("wl_cancel_sure") })}<div class="actions">${this.btn(`drop:${x.id}`, "wl_cancel", "secondary", name)}${this.btn("stay", "rw_kept_keep")}</div></div>` : this.btn(`drop:${x.id}`, "wl_cancel", "secondary", name)}</li>`;
        }).join("");
        return `<div class="card rw-card"><h2>${rwEsc(this.t("wl_waiting"))}</h2>${this.told("orders")}${rows ? `<ul class="rw-list" role="list" data-order="fixed" data-why="time_size">${rows}</ul>` : `<p>${rwEsc(this.t("wl_waiting_none"))}</p>`}</div>`;
    }
    // ---- scan and pay yourself
    shoppingHtml() {
        const T = this.trip, shops = this.d.shops;
        if (!T)
            return `<div class="rw wl-trip"><div class="card rw-card"><h2>${rwEsc(this.t("wl_where"))}</h2><p>${rwEsc(this.t("wl_where_why"))}</p>${this.told("trip")}<ul class="rw-list" role="list" data-order="alpha">${shops.map((s) => `<li><strong>${rwEsc(this.say(s.name))}</strong>${this.btn(`begin:${s.id}`, "wl_begin", "primary", this.say(s.name))}</li>`).join("")}</ul></div></div>`;
        const shop = this.say(shops.find((s) => s.id === T.shop)?.name ?? ""), sum = T.sum(), head = `<h2>${rwEsc(shop)}</h2>`;
        if (T.state === "out")
            return `<div class="rw wl-trip"><div class="card rw-card">${head}${noticeHtml(this.t, { level: "success", text: this.t("wl_out") })}<div class="actions">${this.btn("new", "wl_again", "primary")}</div></div></div>`;
        if (T.state === "paid")
            return `<div class="rw wl-trip"><div class="card rw-card">${head}${noticeHtml(this.t, { level: "success", text: this.t("wl_paid") })}<p>${rwEsc(this.t("wl_exit_why"))}</p><p class="rw-big wl-code"><bdi>${rwEsc(T.exit)}</bdi></p>${T.look ? noticeHtml(this.t, { level: "info", text: this.t("wl_look") }) : ""}<div class="actions">${this.btn("left", "wl_left", "primary")}</div></div></div>`;
        if (T.state === "cash")
            return `<div class="rw wl-trip"><div class="card rw-card">${head}<p class="rw-big">${rwEsc(this.c.money(sum.total))}</p>${noticeHtml(this.t, { level: "info", text: this.t("wl_cash_go") })}<div class="actions">${this.btn("backbag", "wl_back_bag")}</div></div></div>`;
        const row = (l) => {
            const name = this.say(l.name), waits = l.staff && !l.cleared, price = l.price === null ? "" : this.c.money(l.price);
            const step = (act, sign, word, off = "") => `<button type="button" class="secondary" data-act="${rwEsc(`${this.c.prefix}${act}:${l.code}`)}" aria-label="${rwEsc(`${this.t(word)}: ${name}`)}"${off ? ` disabled data-why="${rwEsc(off)}"` : ""}><span aria-hidden="true">${sign}</span></button>`;
            const steps = l.staff === "weigh" ? (l.cleared ? `<strong>${rwEsc(this.qty(l.qty, l.unit))}</strong>` : "") : `<span class="wl-steps">${step("less", "−", "wl_less")}<output>${rwEsc(this.qty(l.qty))}</output>${step("more", "+", "wl_more", l.qty >= WALLET.scan_pay.most_each_milli ? this.t("wl_why_number") : "")}</span>`;
            return `<li><strong>${rwEsc(name)}</strong><span class="note wl-price">${rwEsc(l.unit ? this.t("wl_per_kg", { price }) : price)}</span>${steps}${this.btn(`out:${l.code}`, "wl_remove", "secondary", name)}${waits ? `<p class="wl-wait">${this.c.icon("ui-info")}<span>${rwEsc(this.t(l.staff === "age" ? "wl_wait_age" : l.staff === "weigh" ? "wl_wait_weigh" : "wl_wait_price"))}</span></p>` : ""}</li>`;
        };
        const cam = this.cloud.camera?.(), eye = !cam ? "" : cam.state === "on" ? `<video id="${rwEsc(cam.video)}" class="wl-cam" muted playsinline aria-label="${rwEsc(this.t("wl_cam"))}"></video>${this.btn("camera", "wl_cam_off")}` : `${this.btn("camera", "wl_cam", "primary")}${cam.state === "none" ? noticeHtml(this.t, { level: "info", text: this.t("wl_cam_none") }) : ""}`;
        const shelf = shops.find((s) => s.id === T.shop)?.items ?? [];
        return `<div class="rw wl-trip"><div class="card rw-card">${head}${this.told("trip")}<h3>${rwEsc(this.t("wl_scan"))}</h3>${eye}${this.field("item", "wl_f_item", "4006381333931", ' inputmode="numeric" dir="ltr"')}<div class="actions">${this.btn("add", "wl_add")}</div><h3>${rwEsc(this.t("wl_shelf"))}</h3><ul class="wl-shelf" role="list" data-order="alpha">${shelf.map((x) => `<li>${`<button type="button" class="secondary" data-act="${rwEsc(`${this.c.prefix}more:${x.code}`)}"><span>${rwEsc(this.say(x.name))}</span></button>`}</li>`).join("")}</ul></div>
      <div class="card rw-card"><h3>${rwEsc(this.t("wl_bag"))}</h3>${T.lines.length ? `<ul class="rw-list wl-bag" role="list" data-order="fixed" data-why="time_size">${T.lines.map(row).join("")}</ul>` : `<p>${rwEsc(this.t("wl_bag_empty"))}</p>`}<p class="wl-total"><span>${rwEsc(this.t("wl_total"))}</span><strong>${rwEsc(this.c.money(sum.total))}</strong></p>${this.told("pay")}<div class="actions">${this.btn("pay", "wl_pay", "primary")}${this.btn("cash", "wl_cash")}</div>${this.sure === "trip" ? `${noticeHtml(this.t, { level: "warning", text: this.t("wl_end_sure") })}<div class="actions">${this.btn("end", "wl_end")}${this.btn("stay", "wl_go_on")}</div>` : `<div class="actions">${this.btn("end", "wl_end")}</div>`}</div></div>`;
    }
    /** A code read by the camera, or typed. */
    read(text) { this.note = null; this.put(text.trim()); }
    put(code, n) {
        const T = this.trip;
        if (!T)
            return;
        const r = T.scan(code, n);
        if (r !== "ok") {
            if (r !== "state")
                this.bad("trip", r);
            return;
        }
        this.f["item"] = "";
        const l = T.lines.find((x) => T.find(code)?.code === x.code);
        if (l && l.staff && l.staff !== "no_price" && !l.cleared)
            this.cloud.later(() => { if (this.trip === T && T.lines.includes(l))
                T.staffOk(l.code, l.staff === "weigh" ? 750 : undefined); });
    }
    /** The host's pay step ended: yes, no, or the person went back. */
    answered(ok) { const T = this.trip; if (!T || T.state !== "paying")
        return; if (ok)
        T.paid(this.cloud.code(), this.cloud.look());
    else
        T.state = "shopping"; }
    openGift(code) { const c = code.trim().replace(WL_GIFT, ""), g = this.d.gifts.find((x) => x.code === c); this.note = null; if (!g) {
        this.bad("gifts", "gift");
        return false;
    } this.gift = g; this.f["gift"] = ""; return true; }
    startAt(id) { const s = this.d.shops.find((x) => x.id === id); if (s && (!this.trip || this.trip.state === "out"))
        this.trip = new LiveTrip(s.id, () => s.items); }
    /** One of each sample item in the bag, as the staff find it before they weigh and check. */
    sampleBag() { const s = this.d.shops[0]; if (!s)
        return; this.startAt(s.id); for (const x of s.items)
        this.trip?.scan(x.code); }
    act(a) {
        if (!a.startsWith(this.c.prefix))
            return false;
        const [k = "", id = ""] = a.slice(this.c.prefix.length).split(":"), was = this.sure, T = this.trip, D = this.d, card = D.cards.find((x) => x.id === id);
        this.note = null;
        this.sure = "";
        const net = ["show", "make", "back", "look", "keep", "drop", "begin", "pay", "add", "more", "left"].includes(k) && !this.c.online();
        if (net) {
            this.bad(card ? id : T || k === "begin" ? (k === "pay" ? "pay" : "trip") : k === "drop" ? "orders" : "gifts", "offline");
            return true;
        }
        switch (k) {
            case "show":
                if (card) {
                    this.open = id;
                    this.how = "show";
                    this.code = this.cloud.code();
                }
                break;
            case "send":
                if (card) {
                    this.open = id;
                    this.how = "send";
                }
                break;
            case "shut":
                this.open = this.how = this.code = "";
                break;
            case "make":
                if (card) {
                    const w = (this.f[`words:${id}`] ?? "").trim();
                    if ([...w].length > WALLET.gift.words_most) {
                        this.bad(id, "long");
                        break;
                    }
                    this.link[id] = WL_GIFT + this.cloud.gift();
                    card.sent = "1";
                    this.open = this.how = "";
                    delete this.f[`words:${id}`];
                    this.good(id, "wl_made");
                }
                break;
            case "from":
                this.sayFrom = !this.sayFrom;
                break;
            case "back":
                if (card) {
                    delete this.link[id];
                    delete card.sent;
                    this.good(id, "wl_yours");
                }
                break;
            case "look":
                this.openGift(this.f["gift"] ?? "");
                break;
            case "sample":
                if (D.gifts[0])
                    this.openGift(D.gifts[0].code);
                break;
            case "notnow":
                this.gift = null;
                break;
            case "keep": {
                const g = this.gift;
                if (g) {
                    D.cards.push({ id: `g${D.cards.length + 1}`, shop: g.shop, held: g.held, number: g.number });
                    D.gifts = D.gifts.filter((x) => x !== g);
                    this.gift = null;
                    this.good("gifts", "wl_kept");
                }
                break;
            }
            case "drop":
                if (was !== id)
                    this.sure = id;
                else {
                    D.orders = D.orders.filter((x) => x.id !== id || x.ready);
                    this.good("orders", "wl_cancelled");
                }
                break;
            case "stay": break;
            case "shopping": return "shopping";
            case "begin":
                this.startAt(id);
                break;
            case "new":
                this.trip = null;
                break;
            case "camera":
                this.cloud.camera?.().toggle();
                break;
            case "add": {
                const c = (this.f["item"] ?? "").trim();
                if (c)
                    this.put(c);
                else
                    this.bad("trip", "unknown");
                break;
            }
            case "more":
                this.put(id);
                break;
            case "less": {
                const l = T?.lines.find((x) => x.code === id);
                if (l)
                    this.put(id, l.qty - 1000);
                break;
            }
            case "out":
                this.put(id, 0);
                break;
            case "pay":
            case "cash": {
                const r = T?.ready();
                if (!T || r === "state")
                    break;
                if (r !== "ok") {
                    this.bad("pay", r);
                    break;
                }
                if (k === "cash") {
                    T.state = "cash";
                    this.cloud.later(() => { T.paid(this.cloud.code(), this.cloud.look()); });
                    break;
                }
                T.state = "paying";
                if (!T.sum().total) {
                    this.answered(true);
                    break;
                }
                this.cloud.pay(T.sum().total, this.d.shops.find((s) => s.id === T.shop).name);
                return "pay";
            }
            case "backbag":
                if (T?.state === "cash")
                    T.state = "shopping";
                break;
            case "left":
                if (T?.state === "paid")
                    T.state = "out";
                break;
            case "end":
                if (was !== "trip")
                    this.sure = "trip";
                else
                    this.trip = null;
                break;
        }
        return true;
    }
    input(key, value) { if (!key.startsWith(this.c.prefix))
        return false; this.f[key.slice(this.c.prefix.length)] = value; return true; }
}

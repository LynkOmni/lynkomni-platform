/** "My messages" in full (part 3; catalog/chat-world.v1.json 31, 33 and 54): search over one's own chats, a folder and labels, quick words, and a
 *  lock. It adds to ts/src/cwsale.ts and uses only ts/src/chatown.ts. A locked chat shows neither its name nor its words, here or in a list; the
 *  PIN check itself is the device's (a labelled sample on this page). Words live in web/office (prefix cw_). */
import { CHAT_WORLD } from "./chatworld.generated.js";
import { localTime } from "./chatdeal.js";
import { OwnChats } from "./chatown.js";
import { CwSale } from "./cwsale.js";
import { cwEsc } from "./cwview.js";
const CW_QUICK = { thanks: "cw_q_thanks", good: "cw_q_good", yes: "acl_yes", no: "acl_no", sorry: "cw_q_sorry" };
const CW_KIND_WORD = { photo: "pt_pk_photo", video: "cw_k_video", voice: "cw_k_voice", bill: "bu_f_bill" };
export class CwKeep extends CwSale {
    mineOf = new OwnChats();
    covers = false;
    /** On this page a covered chat gives no name and a hidden one is not there. */
    chats() { const all = super.chats(); return this.covers ? all.flatMap(([id, n]) => { const s = this.mineOf.shows(id, this.c.now()); return s === "nothing" ? [] : [[id, s === "covered" ? this.t("of_hidden") : n]]; }) : all; }
    more(page) {
        if (page !== "cht_mine")
            return super.more(page);
        this.covers = true;
        try {
            return this.keptPage();
        }
        finally {
            this.covers = false;
        }
    }
    keptPage() {
        const O = this.mineOf, now = this.c.now(), names = this.chats(), hid = super.chats().find(([id]) => O.shows(id, now) === "nothing")?.[0], openHid = hid ? `<div class="acl-acts">${this.btn(`unlock:${hid}`, "cw_lock_open")}</div>` : "";
        if (!names.length)
            return super.more("cht_mine") + (openHid ? this.section("cw_keep", openHid) : "");
        const conv = names.some(([id]) => id === this.f["mconv"]) ? this.f["mconv"] : names[0][0];
        this.f["mconv"] = conv;
        const covered = !O.may(conv, now), page = covered ? `${this.top("cht_mine")}<div class="acl-form">${this.select("mconv", "cc_console", names)}</div>${this.section("cw_keep", `<p role="status"><strong>${cwEsc(this.t("cw_locked"))}</strong></p><div class="acl-acts">${this.btn(`unlock:${conv}`, "cw_lock_open", "primary")}</div>`)}` : super.more("cht_mine");
        return page + this.searchPart(names) + (covered ? "" : this.quickPart(conv) + this.keepPart(conv, openHid));
    }
    searchPart(names) {
        const q = (this.f["seekdone"] ?? "").trim(), I = this.c.inbox(), zone = Intl.DateTimeFormat().resolvedOptions().timeZone, name = new Map(names), msgs = names.flatMap(([id]) => I.of(id).filter((m) => m.kind === "public").map((m) => ({ id: m.id, conv: id, text: m.text, at: m.at, kind: "text" })));
        const hits = q ? this.mineOf.find(msgs, q, this.c.lang(), zone, this.c.now(), Object.fromEntries(Object.entries(CW_KIND_WORD).map(([k, w]) => [k, this.t(w)]))) : [];
        const rows = hits.map((h) => [cwEsc(name.get(h.msg.conv)), cwEsc(h.msg.text), `<span dir="ltr">${cwEsc(localTime(h.msg.at, zone).day)}</span>`]);
        return this.section("cw_search", `<div class="acl-form">${this.field("seekword", "cw_search", this.t("cw_search_eg"))}</div><div class="acl-acts">${this.btn("seekmine", "sk_find_go", "primary")}</div>${q ? (rows.length ? this.table(["cc_console", "gw_fld_message", "gl_col_when"], rows) : this.none()) : ""}`, "cw_search_rule");
    }
    quickPart(conv) {
        const got = this.c.inbox().of(conv).filter((m) => m.kind === "public" && m.fromCustomer).slice(-5).reverse();
        if (!got.length)
            return "";
        const rows = got.map((m) => { const w = this.mineOf.words.get(m.id); return [cwEsc(m.text), w ? cwEsc(this.t(CW_QUICK[w])) : ""]; });
        return this.section("cw_quick", `${this.table(["gw_fld_message", "cw_quick"], rows)}<div class="acl-form">${this.select("qmsg", "gw_fld_message", got.map((m) => [m.id, m.text.length > 40 ? `${[...m.text].slice(0, 40).join("")}…` : m.text]))}${this.select("qword", "cw_quick", CHAT_WORLD.deal.own.quick_words.map((w) => [w, this.t(CW_QUICK[w])]))}</div><div class="acl-acts">${this.btn(`quick:${conv}`, "cw_put")}</div>`, "cw_quick_rule");
    }
    keepPart(conv, openHid) {
        const O = this.mineOf, line = (w, xs) => (xs.length ? `<p><strong>${cwEsc(this.t(w))}: ${cwEsc(xs.join(", "))}</strong></p>` : ""), lock = O.isLocked(conv) ? this.btn(`free:${conv}`, "cw_lock_off") : `${this.btn(`lock:${conv}`, "cw_lock_it")}${this.btn(`lock:${conv}:hide`, "cw_lock_hide")}`;
        return this.section("cw_keep", `${line("cw_folder", O.of("folders", conv))}${line("cw_label", O.of("labels", conv))}<div class="acl-form">${this.select("keepin", "of_col_type", [["folders", this.t("cw_folder")], ["labels", this.t("cw_label")]])}${this.field("keepname", "crl_f_name", this.t("bu_f_bill"))}</div><div class="acl-acts">${this.btn(`keep:${conv}`, "cw_put", "primary")}${lock}</div>${openHid}`);
    }
    act(a) {
        const [, , k = "", v = "", w = ""] = a.split(":");
        if (!a.startsWith("of:cw:") || !["seekmine", "quick", "keep", "lock", "unlock", "free"].includes(k))
            return super.act(a);
        this.note = null;
        const O = this.mineOf, f = this.f, now = this.c.now();
        if (k === "seekmine") {
            f["seekdone"] = (f["seekword"] ?? "").trim();
            if (!f["seekdone"])
                this.said({ ok: false, why: "empty" }, "");
            return true;
        }
        if (k === "quick") {
            const got = this.c.inbox().of(v).filter((m) => m.kind === "public" && m.fromCustomer).slice(-5).reverse(), id = got.find((m) => m.id === f["qmsg"])?.id ?? got[0]?.id;
            this.said(id ? O.quick(id, (f["qword"] ?? "thanks")) : { ok: false, why: "missing" }, "fw_ok_saved");
            return true;
        }
        if (k === "keep") {
            const r = O.put(f["keepin"] === "labels" ? "labels" : "folders", [...(f["keepname"] ?? "").trim()].slice(0, CHAT_WORLD.deal.own.name_max).join(""), v);
            if (this.said(r.why === "full" ? { ok: false, why: "state" } : r, "fw_ok_saved"))
                f["keepname"] = "";
            return true;
        }
        if (k === "lock") {
            O.lock(v, w === "hide");
            f["seekdone"] = "";
            this.said({ ok: true }, "fw_ok_saved");
            return true;
        }
        if (k === "unlock") {
            if (this.said(O.open(v, true, now), "fw_ok_saved"))
                f["mconv"] = v;
            return true;
        }
        this.said(O.free(v, now), "fw_ok_saved");
        return true;
    }
}

/** LynkChat's page "Calls" (part 3; catalog/chat-world.v1.json 21 to 24, 26 and 37): a practice call that goes on after the line drops, a
 *  recording only with everyone's yes, captions in the reader's own language with the original beside them, a picture both sides mark, a sign
 *  language interpreter, a voice message with its words, and a call back. It adds to ts/src/cwkeep.ts and uses only ts/src/chatteam.ts
 *  CallDesk and ts/src/chatspeech.ts. No call leaves the page: real calls and their words go through the licensed partners (ledger
 *  svc_call_partner and chat_speech), and until one is signed the page says so. */
import { CallDesk } from "./chatteam.js";
import { Interpreters, LiveCaptions, VoiceNotes } from "./chatspeech.js";
import { CHAT_WORLD } from "./chatworld.generated.js";
import { CwKeep } from "./cwkeep.js";
import { cwEsc } from "./cwview.js";
import { deviceVoice } from "./readaloud.js";
const CW_US = "me", CW_CALLER = "customer", CW_CALL_ACTS = ["callnow", "calldrop", "callon", "callend", "callyes", "callrec", "callvm", "callback", "callvideo", "capon", "capnext", "callmark", "helpask", "helpyes", "helpno", "vmwrite", "vmread"], CW_BACK_IN = [30, 60, 180], CW_HELPER = "interpreter";
/** What the sample customer says on the practice call, in French, or in Swahili for a reader of French (sample words, never translated here; the
 *  page's own words give the reader's language). */
const CW_SAYS = {
    fr: { part: "Pouvez-vous venir", full: "Pouvez-vous venir dimanche ? La pièce coûte 25.", lost: "Le tuyau … près de la …" },
    sw: { part: "Je, mnaweza kuja", full: "Je, mnaweza kuja Jumapili? Kipuri kinagharimu 25.", lost: "Bomba … karibu na …" },
};
export class CwCall extends CwKeep {
    calls = new CallDesk("max");
    sayAt = 0;
    recorded = [];
    kept = [];
    marks = 0;
    reading = "";
    speaker = deviceVoice();
    turn = (text, _from, to) => (Object.values(CW_SAYS).some((x) => x.full === text) && to === this.c.lang() ? this.t("cw_sp_s1") : null);
    caps = new LiveCaptions(this.turn);
    notes = new VoiceNotes(this.turn);
    signers = new Interpreters(this.calls);
    says() { const lang = this.c.lang().startsWith("fr") ? "sw" : "fr"; return { lang, ...CW_SAYS[lang] }; }
    /** One line with its state in words and the original under a translation. */
    spoken(x, who) { const say = x.note === "live" ? "cw_sp_live" : x.note === "unclear" ? "cw_sp_unclear" : x.note === "original" ? "cw_sp_orig" : ""; return `<p><strong>${cwEsc(who)}</strong>: <span dir="auto" lang="${cwEsc(x.lang)}">${cwEsc(x.text)}</span>${say ? `<br><span class="note">${cwEsc(this.t(say))}</span>` : ""}${x.original ? `<br><span class="note">${cwEsc(this.langName(x.from))}: <bdi lang="${cwEsc(x.from)}">${cwEsc(x.original)}</bdi></span>` : ""}</p>`; }
    live() { return [...this.calls.calls.values()].find((c) => c.ended === null); }
    more(page) { return page === "cht_calls" ? this.callsPage() : super.more(page); }
    callsPage() {
        const names = this.chats(), now = this.c.now(), head = `${this.top("cht_calls")}<p class="of-sample">${this.c.icon("ui-info")}<span>${cwEsc(this.t("cw_cl_soon"))}</span></p>`;
        if (!names.length)
            return `${head}${this.section("cc_conversations", this.none())}`;
        const c = this.live(), name = (id) => names.find(([x]) => x === id)?.[1] ?? this.t("of_customer"), conv = names.some(([id]) => id === this.f["callconv"]) ? this.f["callconv"] : names[0][0];
        const back = CW_BACK_IN.map((n) => [String(n), this.t("sk_minutes", { n })]);
        const start = `<div class="acl-form">${this.select("callconv", "cc_console", names)}${this.select("callback", "cw_cl_back", back)}</div><div class="acl-acts">${this.btn(`callnow:${conv}`, "cw_cl_start", "primary")}${this.btn(`callvideo:${conv}`, "cw_sp_video")}${this.btn(`callvm:${conv}`, "cw_cl_vm")}${this.btn(`callback:${conv}`, "cw_cl_back")}</div>`;
        const kept = [...this.calls.voicemails.map((v) => ({ at: v.at, row: [cwEsc(name(v.conv)), `<strong>${cwEsc(this.t("cw_k_voice"))}</strong> <span dir="ltr">0:${String(v.seconds).padStart(2, "0")}</span><br>${this.written(v.id, name(v.conv))}`] })), ...this.calls.backs.filter((b) => !b.done).map((b) => ({ at: b.at, row: [cwEsc(name(b.conv)), cwEsc(this.t("cw_cl_backs", { n: Math.max(0, b.at - now) }))] })),
            ...[...this.calls.calls.values()].filter((x) => x.ended !== null).map((x) => ({ at: x.ended, row: [cwEsc(name(x.conv)), `${cwEsc(this.t("ag_ch_voice"))}: ${cwEsc(this.t("sd_minutes", { n: this.calls.minutes(x.id, now) }))}`] }))];
        return `${head}${c ? this.onCall(c, name(c.conv), now) : this.section("cw_cl_start", start)}${this.section("of_page_cht_calls", kept.length ? this.table(["cc_console", "of_col_what"], kept.map((k) => k.row)) : this.none())}`;
    }
    written(id, who) { const n = this.notes.see(id, this.c.lang()); return n ? `${this.spoken(n, who)}${n.aloud ? `<div class="acl-acts">${this.btn(`vmread:${id}`, this.reading === id ? "ra_stop" : "ra_read")}</div>` : ""}` : `<span class="note">${cwEsc(this.t("cw_cl_vm_wait"))}</span><div class="acl-acts">${this.btn(`vmwrite:${id}`, "cw_sp_write")}</div>`; }
    /** The picture the customer shows, with nine places; each side's marks are numbered on it, never on another one. */
    picture(c) {
        const at = (by) => (c.pictures.get("p1") ?? []).filter((x) => x.by === by).map((x) => x.line), ours = at(CW_US), theirs = at(CW_CALLER), rows = [0, 1, 2], dot = (n, us) => { const i = Number(n) - 1, x = 20 + (i % 3) * 40, y = 20 + Math.floor(i / 3) * 40; return us ? `<circle cx="${x}" cy="${y}" r="14" fill="none" stroke="currentColor" stroke-width="3"/>` : `<rect x="${x - 17}" y="${y - 17}" width="34" height="34" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="5 4"/>`; };
        const art = `<svg viewBox="0 0 120 120" width="200" height="200" role="img" aria-label="${cwEsc(this.t("cw_sp_pic"))}"><rect x="8" y="8" width="104" height="104" rx="8" fill="none" stroke="currentColor" stroke-width="2" opacity=".5"/><path d="M8 30H112M60 48a26 26 0 1 0 .1 0M96 19h6" fill="none" stroke="currentColor" stroke-width="2" opacity=".5"/>${rows.flatMap((y) => rows.map((x) => `<text x="${20 + x * 40}" y="${24 + y * 40}" font-size="10" text-anchor="middle" fill="currentColor">${y * 3 + x + 1}</text>`)).join("")}${theirs.map((n) => dot(n, false)).join("")}${ours.map((n) => dot(n, true)).join("")}</svg>`;
        const spots = Array.from({ length: CHAT_WORLD.team.speech.picture_spots }, (_, i) => [String(i + 1), String(i + 1)]);
        return this.section("cw_sp_pic", `${art}<p>${cwEsc(this.t("cw_sp_marks", { ours: ours.join(", ") || "0", theirs: theirs.join(", ") || "0" }))}</p><div class="acl-form">${this.select("callspot", "cw_sp_spot", spots)}</div><div class="acl-acts">${this.btn("callmark", "cw_sp_mark", "primary")}</div>`);
    }
    words(c, who) {
        const on = this.caps.wants(CW_US), h = [...this.signers.all.values()].filter((x) => x.call === c.id).at(-1), nm = (id) => (id === CW_US ? this.c.business() : who);
        const help = !h || h.state === "none" ? this.btn("helpask", "cw_sp_sign") : h.state === "offered" ? `<p>${cwEsc(this.t("cw_sp_offer", { money: this.c.money(h.price) }))}</p><div class="acl-acts">${this.btn("helpyes", "acl_yes", "primary")}${this.btn("helpno", "acl_no")}</div>` : `<p>${cwEsc(this.t("cw_sp_here"))}</p>`;
        return this.section("cw_sp_title", `${on ? this.caps.see(CW_US, this.c.lang()).map((x) => this.spoken(x, nm(x.who))).join("") : ""}<div class="acl-acts">${this.btn("capon", on ? "cw_sp_off" : "cw_sp_on", on ? "secondary" : "primary")}${on && this.sayAt < 4 ? this.btn("capnext", "cw_sp_next", "primary") : ""}</div>${help}`);
    }
    onCall(c, who, now) {
        const dropped = c.brokeAt !== null, rec = c.recording.at(-1)?.to === null, left = dropped ? Math.max(0, CHAT_WORLD.team.call_break_minutes - (now - c.brokeAt)) : 0, people = [[CW_US, this.c.business()], [CW_CALLER, who], ...(c.people.has(CW_HELPER) ? [[CW_HELPER, this.t("cw_sp_int")]] : [])];
        const state = dropped ? this.t("cw_cl_dropped", { n: left }) : this.t("cw_cl_now", { n: this.calls.minutes(c.id, now) }), word = (k, name) => `<button class="secondary" data-act="of:cw:callyes:${k}">${cwEsc(this.t("cw_cl_yes", { name }))}</button>`;
        const said = people.filter(([k]) => c.yes.has(k)).map(([, n]) => `<p>${this.c.icon("ui-check")} <span>${cwEsc(this.t("cw_cl_yes", { name: n }))}</span></p>`).join("");
        const acts = dropped ? this.btn("callon", "cw_cl_on", "primary") : `${rec ? this.btn("callrec:stop", "ag_stop", "primary") : people.filter(([k]) => !c.yes.has(k)).map(([k, n]) => word(k, n)).join("") + this.btn("callrec", "cw_cl_record", "primary")}${this.btn("calldrop", "cw_cl_drop")}`;
        return `<section class="of-form"><h2>${cwEsc(who)}</h2><p role="status"><strong>${cwEsc(state)}</strong></p>${rec ? `<p><strong>${cwEsc(this.t("cw_cl_rec"))}</strong></p>` : ""}${said}<div class="acl-acts">${acts}${this.btn("callend", "cw_cl_end")}</div></section>${dropped ? "" : `${c.pictures.size ? this.picture(c) : ""}${this.words(c, who)}`}`;
    }
    act(a) {
        const [, , k = "", v = ""] = a.split(":");
        if (!a.startsWith("of:cw:") || !CW_CALL_ACTS.includes(k))
            return super.act(a);
        this.note = null;
        const D = this.calls, now = this.c.now(), c = this.live(), tell = (word) => { this.note = { ok: false, text: this.t(word) }; return true; };
        if (k === "vmwrite") {
            const s = this.says();
            this.notes.wrote(v, s.full, s.lang, 9200);
            return true;
        }
        if (k === "vmread") {
            const n = this.notes.see(v, this.c.lang());
            const on = this.reading === v;
            this.speaker.stop();
            this.reading = "";
            if (on || !n?.aloud)
                return true;
            if (!this.speaker.speak(n.aloud, this.c.lang(), () => { this.reading = ""; }))
                return tell("ra_none");
            this.reading = v;
            return true;
        }
        if (k === "callnow" || k === "callvideo") {
            if (c)
                return true;
            this.caps = new LiveCaptions(this.turn);
            this.sayAt = 0;
            this.recorded = [];
            this.said(D.call(v, k === "callnow" ? "call" : "video", [{ id: CW_US, device: "computer", lang: this.c.lang() }, { id: CW_CALLER, device: "phone", lang: this.c.inbox().conv(v)?.lang ?? "en" }], now), "fw_ok_saved");
            this.note = null;
            const n = this.live();
            if (n && k === "callvideo")
                D.draw(n.id, "p1", CW_CALLER, 1, "5");
            return true;
        }
        if (k === "callvm") {
            const r = D.voicemail(v, 24, now);
            if (r.ok)
                this.notes.leave({ id: r.id, conv: v, by: CW_CALLER, seconds: 24, voice: r.id, at: now });
            this.said(r, "fw_ok_saved");
            return true;
        }
        if (k === "callback") {
            const n = Number(this.f["callback"] ?? CW_BACK_IN[0]);
            this.said(D.callBack(v, now + (CW_BACK_IN.includes(n) ? n : CW_BACK_IN[0]), now), "fw_ok_saved");
            return true;
        }
        if (!c)
            return tell("sd_why_state");
        const stop = () => { const x = this.recorded.at(-1); if (x && x.to === null && c.recording.at(-1)?.to !== null)
            x.to = this.sayAt + 1; }, help = [...this.signers.all.values()].filter((x) => x.call === c.id).at(-1);
        if (k === "capon")
            this.caps.want(CW_US, !this.caps.wants(CW_US));
        else if (k === "capnext") {
            const s = this.says(), n = ++this.sayAt, w = { who: CW_CALLER, lang: s.lang, at: n };
            if (n === 1)
                this.caps.heard({ ...w, n: 1, rev: 1, text: s.part, final: false, sure: 7000 });
            else if (n === 2)
                this.caps.heard({ ...w, n: 1, rev: 2, text: s.full, final: true, sure: 9400 });
            else if (n === 3)
                this.caps.heard({ ...w, who: CW_US, lang: this.c.lang(), n: 1, rev: 1, text: this.t("cw_sc_way"), final: true, sure: 9600 });
            else
                this.caps.heard({ ...w, n: 2, rev: 1, text: s.lost, final: true, sure: 4100 });
        }
        else if (k === "callmark")
            D.draw(c.id, "p1", CW_US, ++this.marks, this.f["callspot"] ?? "1");
        else if (k === "helpask") {
            const h = this.signers.ask(c.id, "sign");
            if (h.ok)
                this.signers.answer(h.id, { who: CW_HELPER, price: 1500, currency: this.c.currency() });
        }
        else if (k === "helpyes" || k === "helpno") {
            if (help && this.signers.agree(help.id, k === "helpyes") && k === "helpyes")
                this.signers.came(help.id, now);
        }
        else if (k === "calldrop")
            D.broke(c.id, CW_CALLER, now);
        else if (k === "callon") {
            if (!D.back(c.id, CW_CALLER, now).ok)
                return tell("cw_why_ended");
        }
        else if (k === "callyes")
            D.sayYes(c.id, c.people.has(v) ? v : CW_CALLER, true, now);
        else if (k === "callrec") {
            if (v === "stop")
                D.sayYes(c.id, CW_US, false, now);
            else if (!D.record(c.id, now).ok)
                return tell("cw_cl_need");
            else
                this.recorded.push({ from: this.sayAt + 1, to: null });
        }
        else {
            D.end(c.id, now);
            this.kept = this.caps.end(this.recorded, this.sayAt + 1);
            if (this.kept.length)
                this.note = { ok: true, text: this.t("cw_sp_kept", { count: this.kept.length }) };
        }
        stop();
        return true;
    }
}

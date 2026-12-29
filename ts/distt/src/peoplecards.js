/** The cards friends share in a chat (LynkChat for people, piece 4): what each looks like and what can be done on it, worked out by
 *  ts/src/peopletogether.ts. Drawn only here, for ts/src/peopleview.ts. Words: web/people (prefix pp_). */
import { tgrEven } from "./peopletogether.js";
const pkBtn = (o, a, word, cls = "secondary", v) => `<button type="button" class="${cls}" data-act="${o.esc(o.act(a))}"><span>${o.esc(o.t(word, v))}</span></button>`;
export const pkField = (o, key, word, hint, mode = "text", id = `pp-${key.replace(/[^\w-]/g, "-")}`) => `<label class="field" for="${o.esc(id)}"><span>${o.esc(o.t(word))}</span><input id="${o.esc(id)}" inputmode="${mode}"${mode === "text" ? ` maxlength="120" data-count="off"` : ""} autocomplete="off" data-in="${o.esc(`${o.input}${key}`)}" value="${o.esc(o.f[key] ?? "")}" placeholder="${o.esc(hint)}"></label>`;
export function pkCardHtml(v, me, open, ask, o) {
    const c = v.card, id = c.id, t = o.t, cur = c.currency ?? "", m = (n) => o.money(n, cur), own = c.by === me, live = open && !v.stopped, line = (s, cls = "") => `<li class="${cls}"><span dir="auto">${s}</span></li>`, rows = [], acts = [];
    if (c.kind === "split") {
        rows.push(line(o.esc(t("pp_c_total", { amount: m(v.total) })), "pp-sum"));
        for (const p of v.parts) {
            const name = o.name(p.who);
            rows.push(line(o.esc(p.owes <= 0 ? t("pp_c_paid", { name }) : p.waiting >= p.owes ? t("pp_c_way", { name }) : t("pp_c_open", { name, amount: m(p.owes) })) + (p.here ? "" : ` <span class="note">${o.esc(t("pp_c_gone", { name }))}</span>`)));
        }
        if (v.done)
            rows.push(line(o.esc(t("pp_c_done")), "pp-good"));
        const mine = v.parts.find((p) => p.who === me), due = mine && !own ? mine.owes - mine.waiting : 0;
        if (live && due > 0)
            acts.push(ask === id ? `<p class="pp-ask-line">${o.esc(t("pp_c_sure", { amount: m(due), name: o.name(c.by) }))}</p>${pkBtn(o, `paynow:${id}`, "pp_c_pay", "primary", { amount: m(due) })}${pkBtn(o, "shut", "ch_cancel")}` : pkBtn(o, `pay:${id}`, "pp_c_pay", "primary", { amount: m(due) }));
        if (live && own) {
            for (const p of v.parts)
                if (p.who !== me && p.owes > 0 && !p.waiting)
                    acts.push(pkBtn(o, `cash:${id}:${p.who}`, "pp_c_cash", "secondary", { name: o.name(p.who) }));
            if (v.parts.some((p) => !p.here && p.owes > 0))
                acts.push(pkBtn(o, `again:${id}`, "pp_c_again"));
        }
    }
    else if (c.kind === "money")
        rows.push(line(o.esc(t("pp_c_sent", { from: o.name(c.by), name: o.name(c.to ?? ""), amount: m(v.total) })), "pp-sum"));
    else if (c.kind === "parcel") {
        rows.push(`<li><span dir="ltr">${o.esc(v.ref)}</span></li>`);
        if (v.step)
            rows.push(line(o.esc(o.step(v.step))));
    }
    else if (c.kind === "order") {
        for (const i of v.items)
            rows.push(line(o.esc(`${o.name(i.who)}: ${i.count} × ${i.name}, ${m(i.each * i.count)}`)));
        if (v.fee)
            rows.push(line(o.esc(t("pp_c_fee", { amount: m(v.fee) }))));
        if (v.items.length)
            rows.push(line(o.esc(t("pp_c_total", { amount: m(v.total) })), "pp-sum"));
        for (const i of v.late)
            rows.push(line(o.esc(t("pp_c_late", { what: `${o.name(i.who)}, ${i.name}` })), "note"));
        if (live && !v.closed)
            acts.push(`<div class="pp-item">${pkField(o, `iname:${id}`, "pp_d_item", o.t("wl_s_bread"))}${pkField(o, `iprice:${id}`, "pp_d_amount", o.money(450, cur), "decimal")}${pkField(o, `icount:${id}`, "pp_d_count", "1", "numeric")}</div>${pkBtn(o, `item:${id}`, "pp_d_add")}`);
        if (live && own && !v.closed && v.items.length)
            acts.push(pkBtn(o, `close:${id}`, "pp_c_close", "primary"));
        if (live && own && v.closed && !v.ref)
            acts.push(pkBtn(o, `place:${id}`, "pp_c_place", "primary"));
        if (live && own && v.ref)
            acts.push(pkBtn(o, `bill:${id}`, "pp_c_split"));
    }
    else {
        if (c.day)
            rows.push(line(o.esc(o.day(c.day))));
        const who = (word, x) => { if (x.length)
            rows.push(line(o.esc(t(word, { names: o.names(x.map(o.name)) })))); };
        if (v.booked.length) {
            who("pp_c_booked", v.booked);
            who("pp_c_dropped", v.dropped);
            rows.push(line(o.esc(t("pp_c_total", { amount: m(v.total) })), "pp-sum"));
        }
        else {
            who("pp_c_coming", v.yes);
            who("pp_c_not", v.no);
            who("pp_c_silent", v.silent);
        }
        if (live && !v.yes.includes(me))
            acts.push(pkBtn(o, `in:${id}`, "pp_c_in", "primary"));
        if (live && !v.no.includes(me))
            acts.push(pkBtn(o, `out:${id}`, "pp_c_out"));
        if (live && own && !v.ref && v.yes.length)
            acts.push(pkBtn(o, `book:${id}`, "pp_c_book", "secondary", { count: v.yes.length }));
        if (live && own && v.ref)
            acts.push(pkBtn(o, `bill:${id}`, "pp_c_split"));
    }
    if (v.stopped)
        rows.push(line(o.esc(t("pp_c_stopped")), "note"));
    if (live && own && c.kind !== "money" && c.kind !== "parcel" && !v.ref && !v.parts.some((p) => p.who !== me && (p.paid || p.waiting)))
        acts.push(pkBtn(o, `stop:${id}`, "pp_c_stop"));
    return `<article class="pp-card" aria-label="${o.esc(c.what)}"><header><span class="note">${o.esc(o.name(c.by))} · ${o.esc(t(`pp_d_${c.kind}`))}</span><h3 dir="auto">${o.esc(c.what)}</h3>${v.state ? o.chip(v.state) : ""}</header>${rows.length ? `<ul class="pp-lines" role="list" data-order="fixed" data-why="steps">${rows.join("")}</ul>` : ""}${o.practice ? `<p class="note">${o.esc(t("pp_c_practice"))}</p>` : ""}${acts.length ? `<div class="actions">${acts.join("")}</div>` : ""}</article>`;
}
/** Who shares what once somebody who has not paid has left: their open part goes, in even parts, to those still here; nobody drops below what they paid. */
export function pkAgain(v) {
    const gone = v.parts.filter((p) => !p.here && p.owes > 0), here = v.parts.filter((p) => p.here).map((p) => p.who), more = tgrEven(gone.reduce((n, p) => n + p.owes, 0), here);
    if (!gone.length || !more)
        return null;
    return Object.fromEntries(v.parts.flatMap((p) => { const n = p.here ? p.share + (more[p.who] ?? 0) : p.paid; return n ? [[p.who, n]] : []; }));
}
/** The practice partners: a payment is on its way first and confirmed at the next look; nothing leaves the page. */
export function pkPractice(unit) {
    const keys = new Map(), all = new Map(), known = new Set();
    let n = 0;
    const next = (k) => { const r = `${k}-${++n}`; known.add(r); return r; };
    return { payment: (r) => all.get(r) ?? null, pay: async (x) => { const had = keys.get(x.key); if (had)
            return { ok: true, ref: had }; const ref = next("pay"); keys.set(x.key, ref); all.set(ref, { state: "confirmed", from: x.from, to: x.to, minor: x.minor, currency: x.currency, card: x.card }); return { ok: true, ref }; }, parcel: () => null, order: (r) => (known.has(r) ? { state: "confirmed" } : null), booking: (r) => (known.has(r) ? { state: "confirmed" } : null), place: async () => ({ ref: next("order"), fee: 2 * unit }), book: async (v) => ({ ref: next("booking"), total: 40 * unit * v.yes.length }) };
}

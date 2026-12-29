/** A dangerous result on any health screen (LIVE ALERTS; ts/src/alertcard.ts): one card on whatever page the person is, answered by the
 *  clinicians and only told to the others. The rules are LiveMed.dangerous and LiveMed.answer (ts/src/medcare.ts). */
import { alertListHtml, alertRead } from "./alertcard.js";
export function medAlertCards(m, h) {
    const orders = new Map(m.orders().map((o) => [o.id, o])), answer = m.can(h.me, "confirm");
    return m.dangerous(h.line).sort((a, b) => b.st.waited - a.st.waited).map((x) => ({ id: x.order, word: "urgent", text: h.text(orders.get(x.order)), st: x.st, minutes: x.st.waited, me: h.me, name: h.name, num: h.num, when: h.when, answer, people: h.people.filter((p) => m.can(p.id, "confirm")), open: h.box?.id === x.order ? { what: h.box.what, text: h.typed, missing: h.box.missing } : null }));
}
/** Somebody who asked for help or has a sign of danger at the check-in screen: a number, never a name, until a person has been there. */
export function medArrivalCards(c, h, may, text, more) {
    return c.calls(h.line).map((a) => ({ id: a.number, word: a.ask === "help" ? "sos" : "urgent", text: text(a), st: a.st, minutes: a.st.waited, me: h.me, name: h.name, num: h.num, when: h.when, answer: may(h.me), people: h.people.filter((p) => may(p.id)), more: more(a), open: h.box?.id === a.number ? { what: h.box.what, text: h.typed, missing: h.box.missing } : null }));
}
/** Somebody on a medicine call said they feel ill (MED-31): the same card, for everybody who may call people. */
export function medCallCards(c, h, text, more) {
    return !c.may(h.me) ? [] : c.ill(h.line).map((b) => ({ id: b.id, word: "urgent", text: text(b), st: b.st, minutes: b.st.waited, me: h.me, name: h.name, num: h.num, when: h.when, answer: true, people: h.people.filter((p) => c.may(p.id)), more: more(b), open: h.box?.id === b.id ? { what: h.box.what, text: h.typed, missing: h.box.missing } : null }));
}
export const medAlertsHtml = (m, h) => alertListHtml(h.t, medAlertCards(m, h), h.num);
export function medAlertAct(m, me, act, typed) {
    const a = alertRead(act);
    if (!a)
        return null;
    if (a.what === "done" || a.what === "pass") {
        if (a.what === "done")
            m.answer(me, a.id, "seen");
        return { box: { id: a.id, what: a.what, missing: false }, wrote: false };
    }
    if (a.what === "shut")
        return { box: null, wrote: false };
    const r = a.what === "to" ? m.answer(me, a.id, "pass", { to: a.to }) : a.what === "save" ? m.answer(me, a.id, "done", { text: typed }) : m.answer(me, a.id, a.what);
    return r.ok ? { box: null, wrote: true } : { box: r.why === "note_missing" ? { id: a.id, what: "done", missing: true } : null, wrote: false };
}
/** A minute passes: the waiting times are drawn again, never while somebody types or has a list open, and whoever uses the keyboard stays on
 *  the same button and the same place of the page. */
export function medMinuteDraw(screen, draw) {
    const f = document.activeElement, inside = !!f && f !== screen && screen.contains(f);
    if ((inside && /^(INPUT|SELECT|TEXTAREA)$/.test(f.tagName)) || screen.querySelector('[aria-expanded="true"]'))
        return false;
    const act = inside ? f.dataset["act"] ?? "" : "", same = () => [...screen.querySelectorAll("[data-act]")].filter((x) => x.dataset["act"] === act), at = act ? same().indexOf(f) : -1, top = screen.querySelector(".rbody")?.scrollTop ?? 0;
    draw();
    const b = screen.querySelector(".rbody");
    if (b && top)
        b.scrollTop = top;
    if (at >= 0)
        (same()[at] ?? same()[0])?.focus({ preventScroll: true });
    return true;
}

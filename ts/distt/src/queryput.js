const CAN = "button:not([disabled]), input, select, textarea, a[href]";
export class QyPut {
    say;
    shown = "";
    said = "";
    /** say: one quiet part of the page that is never drawn again; a part drawn anew is not read out by every screen reader. */
    constructor(say) {
        this.say = say;
    }
    where(el) {
        const a = document.activeElement;
        if (!a || !el.contains(a))
            return null;
        const card = a.closest(".qv-card"), i = a;
        let from = null, to = null;
        try {
            from = i.selectionStart;
            to = i.selectionEnd;
        }
        catch { /* a control without a caret */ }
        return { act: a.dataset["qy"], id: a.id, card: card?.querySelector("h2")?.textContent ?? "", at: card ? [...card.querySelectorAll(CAN)].indexOf(a) : -1, from, to };
    }
    /** The same control; when it is gone, such as a fix that was just approved, the next one of its card; at last the card's title. Never the start of the page. */
    back(el, w) {
        const same = w.act !== undefined ? [...el.querySelectorAll("[data-qy]")].find((x) => x.dataset["qy"] === w.act && !x.hasAttribute("disabled")) : w.id ? el.querySelector(`[id="${w.id}"]`) : null;
        if (same) {
            same.focus({ preventScroll: true });
            if (w.from !== null)
                try {
                    same.setSelectionRange(w.from, w.to);
                }
                catch { /* no caret here */ }
            return;
        }
        const cards = [...el.querySelectorAll(".qv-card")], card = cards.find((x) => x.querySelector("h2")?.textContent === w.card), l = card ? [...card.querySelectorAll(CAN)] : [], next = l[Math.min(w.at, l.length - 1)], title = card?.querySelector("h2") ?? el.querySelector("h1, [role=heading]");
        if (next)
            next.focus({ preventScroll: true });
        else if (title) {
            title.tabIndex = -1;
            title.focus({ preventScroll: true });
        }
    }
    put(el, v) {
        const menu = el.querySelector(".qv-nav")?.scrollLeft ?? 0, fresh = this.shown !== v.page, down = fresh ? 0 : el.querySelector(".qscroll")?.scrollTop ?? 0, w = this.where(el), told = !fresh && !!el.querySelector(".qv-how")?.open, first = !this.shown;
        el.innerHTML = `<div class="qscroll" data-wait-area data-shape="list">${v.draw()}</div>`;
        this.shown = v.page;
        const how = el.querySelector(".qv-how");
        if (how && told)
            how.open = true;
        const nav = el.querySelector(".qv-nav"), now = nav?.querySelector("[aria-current]"), box = el.querySelector(".qscroll");
        if (nav && now) {
            nav.scrollLeft = menu;
            const n = nav.getBoundingClientRect(), x = now.getBoundingClientRect();
            if (x.left < n.left)
                nav.scrollLeft += x.left - n.left - 12;
            else if (x.right > n.right)
                nav.scrollLeft += x.right - n.right + 12;
        }
        if (box)
            box.scrollTop = down;
        if (w)
            this.back(el, w);
        const text = v.note?.text ?? "", what = text || (fresh && !first ? now?.textContent ?? "" : ""), place = this.say();
        if (place && what && (what !== this.said || w))
            place.textContent = what === place.textContent ? `${what}\u00a0` : what;
        this.said = text;
    }
}

/** True when the visitor (or the device's own setting) asks for less movement. */
export function prefersStill() {
    try {
        return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    }
    catch {
        return false;
    }
}
function countUp(el, locale) {
    const end = Number(el.dataset["count"] ?? "0");
    if (!end)
        return;
    const fmt = (n) => { try {
        return new Intl.NumberFormat(locale).format(n);
    }
    catch {
        return String(n);
    } };
    const t0 = performance.now(), ms = 1200;
    const step = (now) => { const k = Math.min(1, (now - t0) / ms); el.textContent = fmt(Math.round(end * (1 - Math.pow(1 - k, 3)))); if (k < 1)
        requestAnimationFrame(step); };
    requestAnimationFrame(step);
}
/** The label that pops up beside a product mark in the network ("Linking everything"): the Lynk name and its plain word, shown while
 *  the mark is pointed at or focused, and on a touch screen after the first tap (the second tap opens the product). One label for
 *  the whole network, placed inside it on the side facing its centre, so it never leaves the network or covers another label. While
 *  it shows, the rings stay still (class ws-tipping). Returns a function that removes every listener. */
export function wireNetTips(root) {
    const offs = [];
    root.querySelectorAll(".ws-net").forEach((net) => {
        const tip = net.querySelector(".ws-ntip");
        if (!tip)
            return;
        let shownFor = null, tapped = null, touch = false; // tapped: shown by a first tap
        const hide = () => { tip.hidden = true; shownFor = null; tapped = null; net.classList.remove("ws-tipping"); };
        const show = (a) => {
            const name = tip.querySelector("strong"), plain = tip.querySelector("span");
            if (name)
                name.textContent = a.dataset["tipName"] ?? "";
            if (plain)
                plain.textContent = a.dataset["tipPlain"] ?? "";
            net.classList.add("ws-tipping");
            tip.hidden = false;
            shownFor = a;
            const n = net.getBoundingClientRect(), m = a.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight, gap = 8, edge = 4;
            const cx = m.left + m.width / 2 - n.left, cy = m.top + m.height / 2 - n.top;
            const below = cy < n.height / 2; // the side facing the centre
            const x = Math.min(Math.max(cx - w / 2, edge), Math.max(edge, n.width - w - edge));
            const y = below ? cy + m.height / 2 + gap : cy - m.height / 2 - gap - h;
            tip.style.left = `${Math.round(x)}px`;
            tip.style.top = `${Math.round(Math.min(Math.max(y, edge), Math.max(edge, n.height - h - edge)))}px`;
            tip.classList.toggle("below", below);
        };
        const linkOf = (e) => e.target.closest(".ws-nlink");
        const on = (type, fn, capture = false) => {
            net.addEventListener(type, fn, capture);
            offs.push(() => net.removeEventListener(type, fn, capture));
        };
        on("pointerdown", (e) => { touch = e.pointerType === "touch" || e.pointerType === "pen"; });
        on("pointerover", (e) => { if (e.pointerType !== "mouse")
            return; const a = linkOf(e); if (a && a !== shownFor)
            show(a); });
        on("pointerleave", (e) => { if (e.pointerType === "mouse")
            hide(); });
        on("focusin", (e) => { const a = linkOf(e); if (a && a !== shownFor) {
            tapped = null;
            show(a);
        } });
        on("focusout", (e) => { if (!net.contains(e.relatedTarget))
            hide(); });
        on("keydown", (e) => { if (e.key === "Escape" && shownFor) {
            e.stopPropagation();
            hide();
        } });
        on("click", (e) => {
            const a = linkOf(e);
            if (!a || !touch)
                return;
            if (tapped !== a) {
                e.preventDefault();
                e.stopPropagation();
                show(a);
                tapped = a;
            } // focus on the press may already show it
        }, true);
        const away = (e) => { if (shownFor && !net.contains(e.target))
            hide(); };
        document.addEventListener("pointerdown", away, true);
        offs.push(() => document.removeEventListener("pointerdown", away, true));
        const scrolled = () => { if (shownFor)
            hide(); };
        document.addEventListener("scroll", scrolled, true);
        offs.push(() => document.removeEventListener("scroll", scrolled, true));
    });
    return () => offs.forEach((off) => off());
}
/** Wires one drawn page. Returns a function that stops everything (call it before the next draw). */
export function wireSiteMotion(h) {
    const still = h.still() || prefersStill();
    h.root.classList.toggle("ws-still", still);
    const items = Array.from(h.root.querySelectorAll(".ws-reveal"));
    let io = null;
    if (still || h.again || typeof IntersectionObserver !== "function")
        items.forEach((el) => el.classList.add("in"));
    else {
        io = new IntersectionObserver((entries) => {
            for (const e of entries)
                if (e.isIntersecting) {
                    const el = e.target;
                    el.classList.add("in");
                    el.querySelectorAll("[data-count]").forEach((c) => countUp(c, h.locale()));
                    io?.unobserve(el);
                }
        }, { root: h.scroller, threshold: 0, rootMargin: "0px 0px -8% 0px" });
        items.forEach((el) => io?.observe(el));
    }
    const timer = !still && h.onDemoTick && h.root.querySelector(".ws-demo.auto") ? window.setInterval(() => {
        const demo = h.root.querySelector(".ws-demo.auto");
        if (document.hidden || !demo || demo.matches(":hover, :focus-within"))
            return;
        h.onDemoTick?.();
    }, 3500) : 0;
    const tips = wireNetTips(h.root);
    return () => { io?.disconnect(); if (timer)
        window.clearInterval(timer); tips(); };
}

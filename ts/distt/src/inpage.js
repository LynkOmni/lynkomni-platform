/** Every demo page keeps its links in the page (section 4 step D2b, found by the fit guard's raw-word walk on CI): a link the
 *  screen handles itself carries data-act, so the browser never follows its href (a real address kept for hosted pages, screen
 *  readers and "open in new tab"); the screen's own click handler still runs. Added to every emulator by web/build.mjs. */
export function keepLinksInPage(doc) {
    doc.addEventListener("click", (e) => {
        const t = e.target;
        const a = t && typeof t.closest === "function" ? t.closest("a[data-act]") : null;
        if (a && !e.ctrlKey && !e.metaKey && !e.shiftKey)
            e.preventDefault();
    }, true);
}
/** A press is never lost (found by GitHub's screen check, 25 December 2026): when the page is drawn again while a mouse button or pen is
 *  down (a message that goes by itself, an answer that arrives), the browser drops the click, because the pressed button was replaced.
 *  The button that stands there now, with the same act, gets it, once. A finger needs no help: its tap is placed when it lifts. */
export function keepPresses(doc) {
    let el = null, owed = null;
    // a button of the page, or a box to tick: its label counts too (a slow machine on GitHub lost such a press, 26 December 2026)
    const act = (n) => n?.closest?.("[data-act]") ?? n?.closest?.("label:has(input[type=checkbox],input[type=radio]),input[type=checkbox],input[type=radio]") ?? null;
    const same = (n) => { const b = n.matches("label") ? n.querySelector("input") : n, d = b.dataset; return [n.tagName, d["act"] ?? "", d["in"] ?? "", d["field"] ?? "", b.id, d["act"] === undefined && b.tagName === "INPUT" ? `${b.name}=${b.value}` : ""].join("|"); };
    doc.addEventListener("pointerdown", (e) => { el = e.isPrimary && e.button === 0 && e.pointerType !== "touch" ? act(e.target) : null; owed = null; }, true);
    doc.addEventListener("pointercancel", () => { el = null; }, true);
    doc.addEventListener("pointerup", (e) => {
        const was = el;
        el = null;
        if (!was || was.isConnected)
            return;
        const now = act(doc.elementFromPoint(e.clientX, e.clientY));
        if (!now || same(now) !== same(was))
            return; // something else stands there now: nothing is pressed for the person
        owed = now;
        setTimeout(() => { const b = owed; owed = null; if (b?.isConnected)
            b.click(); });
    }, true);
    doc.addEventListener("click", (e) => {
        if (!owed)
            return;
        if (owed.contains(e.target))
            owed = null;
        else {
            e.stopImmediatePropagation();
            e.preventDefault();
        }
    }, true);
}
if (typeof document !== "undefined") {
    keepPresses(document);
    keepLinksInPage(document);
}

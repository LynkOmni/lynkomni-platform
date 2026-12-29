import { layoutFor } from "./interfaces.js";
/** The attributes a layout writes on the screen root (styles read only these; screens never measure the window themselves). */
export function layoutAttributes(l) {
    return {
        "data-orientation": l.orientation, "data-nav": l.nav, "data-tabs": String(l.tabs), "data-columns": String(l.columns),
        "data-header": l.header, "data-helper": l.helper, "data-main-button": l.main_button, "data-split": l.split,
        "data-locked": l.locked ? "true" : "false",
    };
}
/** Writes the layout on the root. Returns true only when something changed (the caller announces it once). */
export function applyLayout(root, l) {
    let changed = false;
    for (const [k, v] of Object.entries(layoutAttributes(l))) {
        if (root.getAttribute(k) !== v) {
            root.setAttribute(k, v);
            changed = true;
        }
    }
    return changed;
}
/** The words a screen reader hears after a turn: one message, only when the layout really changed (keys in web/navigation). */
export const turnMessageKey = (before, after) => !before || before.orientation === after.orientation ? null : after.orientation === "sideways" ? "nv_turned_sideways" : "nv_turned_upright";
/** What a turn must never lose that the browser itself may move: every scroll position and the focused control. */
export function keep(boxes, focused) {
    return { scroll: [...boxes].map((b) => [b, b.scrollTop, b.scrollLeft]), focus: focused };
}
export function restoreKept(k, active) {
    for (const [b, top, left] of k.scroll) {
        if (b.scrollTop !== top)
            b.scrollTop = top;
        if (b.scrollLeft !== left)
            b.scrollLeft = left;
    }
    if (k.focus && active !== k.focus)
        k.focus.focus({ preventScroll: true });
}
/** Works out the layout for the window's present shape and applies it; returns the layout and the message to announce (or null). */
export function turn(reg, root, facts, before) {
    const layout = layoutFor(reg, facts);
    const changed = applyLayout(root, layout);
    return { layout, announce: changed ? turnMessageKey(before, layout) : null };
}
/** The shape of a device held upright or turned sideways, from its upright size (TURN UPDATE 76.8): the emulators of a phone or a
 *  tablet use it with layoutFor, so every screen already built is tried in both directions. */
export function turnedShape(turn, upright) {
    return turn === "sideways" ? { ...upright, width: upright.height, height: upright.width } : upright;
}
/** Turns a drawn device (owner, 2026-11-26: every device that can turn offers it): the body gets data-turn for its sideways shape,
 *  the rig gets the width to fit, and the screen gets the layout of its turned shape. Nothing on the screen is redrawn or lost. */
export function turnDevice(reg, o, refit) {
    const side = o.turn === "sideways";
    o.body?.setAttribute("data-turn", side ? "sideways" : "upright");
    if (o.rig)
        o.rig.dataset["width"] = String(side ? o.sidewaysWidth : o.width);
    for (const s of o.screens)
        applyLayout(s, layoutFor(reg, turnedShape(o.turn, { interface: s.dataset["interface"] || "universal", ...o.shape })));
    refit?.();
}

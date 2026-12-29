function ifaceFromDevice(reg, spec) {
    if (typeof spec === "string")
        return spec in reg.interfaces ? spec : null;
    if (!spec || typeof spec !== "object")
        return null;
    const d = reg.devices.find((x) => x.id === spec.device);
    if (!d || (spec.version !== "touch" && spec.version !== "non_touch"))
        return null;
    return d[spec.version];
}
function ifaceReported(f) {
    const os = f.os_class ?? null, w = f.width ?? 0, touch = !!f.touch, fine = !!f.fine, last = f.last_input ?? null;
    if (os === "car")
        return "car.voice";
    if (os === "speaker")
        return "voice.only";
    if (os === "watch")
        return "watch.touch";
    if (os === "tv")
        return "tv.remote";
    if (os === "eink")
        return touch ? "eink.touch" : "eink.buttons";
    if (f.no_apps)
        return "phone.text";
    if (touch) {
        if ((os === "desktop" || w >= 1024) && (fine || f.keyboard))
            return last === "mouse" || last === "keyboard" ? "computer.pointer" : "computer.touch";
        if (os === "phone" || (os === null && w > 0 && w < 600))
            return "phone.touch";
        if (os === "tablet" || w >= 600)
            return "tablet.touch";
        return null;
    }
    if (fine && (f.hover || os === "desktop"))
        return "computer.pointer";
    if (f.remote && os === null && w >= 1024)
        return "tv.remote"; // a TV that does not say so: remote keys on a big screen
    if (f.keyboard && !fine && w > 0 && w < 600)
        return os === "phone" ? "phone.feature" : "phone.keypad";
    return null;
}
export function chooseInterface(reg, facts = {}) {
    const steps = [["override", () => ifaceFromDevice(reg, facts.override)], ["registered", () => ifaceFromDevice(reg, facts.registered)], ["reported", () => ifaceReported(facts)]];
    for (const [rule, pick] of steps) {
        const i = pick();
        if (i)
            return { interface: i, class: reg.interfaces[i].class, rule };
    }
    const s = reg.safe_default;
    return { interface: s, class: reg.interfaces[s].class, rule: "safe_default" };
}
export const safeToSwitch = (task) => task !== "payment" && task !== "count" && task !== "signature";
/** What this browser reports about itself (capabilities only, never its name). Used by apps and emulators. */
export function browserFacts(win) {
    const m = (q) => { try {
        return win.matchMedia(q).matches;
    }
    catch {
        return false;
    } };
    return {
        touch: (win.navigator.maxTouchPoints ?? 0) > 0 || m("(any-pointer: coarse)"),
        coarse: m("(pointer: coarse)"), fine: m("(any-pointer: fine)"), hover: m("(any-hover: hover)"),
        width: win.innerWidth, height: win.innerHeight,
    };
}
/** The layout for a screen's shape (TURN UPDATE, 76). Port of core/interfaces.py layout(); the shared vectors prove both agree.
 *  A lock is obeyed only on a lockable fixed device; a person's own phone follows its own rotation lock (its reported size). */
export function layoutFor(reg, f = {}) {
    const s = reg.shapes;
    const iface = f.interface && f.interface in reg.interfaces ? f.interface : reg.safe_default;
    let w = Math.trunc(f.width ?? 0), h = Math.trunc(f.height ?? 0);
    const locked = (f.lock === "upright" || f.lock === "sideways") && !!f.device && s.lockable.includes(f.device);
    if (locked && (f.lock === "sideways") !== (w > h))
        [w, h] = [h, w];
    const orientation = w > h ? "sideways" : "upright";
    const out = { orientation, locked, nav: "bottom_bar", tabs: 0, columns: 1, header: "normal", helper: "none", main_button: "bottom", split: "none", max_line_ch: s.max_line_ch };
    let cls = reg.interfaces[iface].class;
    if (s.buttons_only.includes(iface))
        return { ...out, nav: "soft_keys" };
    if (cls === "voice")
        return { ...out, nav: "voice" };
    if (cls === "watch")
        return { ...out, nav: "glance" };
    if (cls === "tv")
        return { ...out, nav: "board", columns: w >= s.wide_from_px ? 3 : 2 };
    if (!["phone", "tablet", "computer"].includes(cls) || iface === "universal")
        cls = w >= s.computer_from_px ? "computer" : Math.min(w, h) >= s.tablet_from_px ? "tablet" : "phone";
    if (cls === "phone") {
        if (orientation === "upright")
            Object.assign(out, { nav: "bottom_bar", tabs: w < s.small_phone_below_px ? 4 : 5 });
        else
            Object.assign(out, { nav: "side_rail", header: "small", columns: w >= s.phone_two_columns_from_px ? 2 : 1 });
    }
    else if (cls === "tablet") {
        Object.assign(out, { nav: "rail", columns: orientation === "sideways" ? 2 : 1, helper: orientation === "sideways" ? "open" : "slide_in" });
    }
    else {
        Object.assign(out, { nav: "two_level", columns: w >= s.wide_from_px ? 3 : 2, helper: "open", main_button: "top_end" });
    }
    if (h > 0 && h < s.short_below_px && out.header === "normal")
        out.header = "shrinks";
    if (f.posture === "half_open")
        out.split = "fold";
    return out;
}

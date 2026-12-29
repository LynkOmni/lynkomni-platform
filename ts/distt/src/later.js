// A page's later part (LITE UPDATE 96: every service other than the first screen's loads when it is needed): the office and work
// views and their engines are joined into a second script that runs after the first screen (web/build.mjs later parts). The
// first part reaches them only through here, never by importing them as running code (tests/test_later_parts.py).
const world = () => globalThis.__lynkLate;
/** True once the later part has run. */
export function lateReady() { return world() !== undefined; }
/** One name the later part hands over (a class or a function); asking before it has run is a mistake in the page. */
export function late(name) {
    const w = world();
    if (!w || !(name in w))
        throw new Error(`the later part has not run yet: ${name}`);
    return w[name];
}
/** Asks for the later part now: a hosted page downloads it only when a screen needs it (web/lite/hosted.js); every other page carries it already. */
export function wantLate() { globalThis.__lynkLateGet?.(); }
/** Runs now if the later part has run, otherwise as soon as it has. */
export function whenLate(fn) {
    if (lateReady())
        fn();
    else
        globalThis.addEventListener("lynk-late", () => fn(), { once: true });
}
/** An object made from the later part the first time it is used: the page keeps one name for it and never waits at load. */
export function madeLater(make) {
    let made = null;
    const get = () => (made ??= make());
    return new Proxy({}, {
        get(_t, p) { const o = get(); const v = Reflect.get(o, p, o); return typeof v === "function" ? v.bind(o) : v; },
        set(_t, p, v) { return Reflect.set(get(), p, v); },
    });
}

/** All hardware of a business on one page (DRIVER UPDATE D3 to D5, D8, D26, D33, D42 to D45, D49; blueprint 95), on ts/src/hwrules.ts.
 *  The way to real hardware is the HwBus: LynkDriver on a device, or practice hardware (PracticeBus), which behaves like the real thing,
 *  is always labelled and never prints a real receipt, opens anything or moves money. No event or line holds anything personal: who did
 *  something is only their role. */
import { DRIVERS } from "./drivers.generated.js";
import { roleKind } from "./drivers.js";
import { HARDWARE_REG } from "./hwrules.generated.js";
import { hwAbilities, hwLane, hwMayAllowAgain, hwMayChange, hwMorning, hwSignature, hwWarnings } from "./hwrules.js";
const hwNo = (why) => ({ ok: false, why });
export class LiveHardware {
    bus;
    site;
    now;
    devices = [];
    blocked = [];
    profiles = new Map();
    constructor(bus, site, now) {
        this.bus = bus;
        this.site = site;
        this.now = now;
    }
    /** Find my devices (D3): what is on the cable, the air and the network and not yet here. Blocked hardware is never offered (D33). */
    find() { return this.bus.look().filter((f) => !this.devices.some((d) => d.serial === f.serial) && !this.blocked.some((b) => b.serial === f.serial)); }
    /** The role a found device takes by itself (D42, D43): the first role its kind fills. */
    roleFor(f) { return Object.keys(DRIVERS.roles).find((r) => roleKind(DRIVERS, r) === f.kind) ?? f.kind; }
    /** The person only says where it is; the profile, the test and the state follow by themselves. */
    add(serial, place, who, role, at = this.now()) {
        if (!hwMayChange(who))
            return hwNo("not_allowed");
        if (this.blocked.some((b) => b.serial === serial))
            return hwNo("blocked");
        if (this.devices.some((d) => d.serial === serial))
            return hwNo("already");
        const f = this.find().find((x) => x.serial === serial);
        if (!f)
            return hwNo("not_found");
        if (!HARDWARE_REG.places.includes(place))
            return hwNo("place");
        const r = role ?? this.roleFor(f);
        if (roleKind(DRIVERS, r) !== f.kind)
            return hwNo("wrong_role");
        if (f.settings && !this.profiles.has(f.model))
            this.profiles.set(f.model, { settings: { ...f.settings }, signature: hwSignature(f.settings) }); // D5: learned once, for every next one
        const d = { serial, role: r, kind: f.kind, by: f.by, model: f.model, site: this.site, place, rules: {}, readings: {}, last_seen: at, broken: false, restarts: [], history: [{ at, what: "added", role: who }] };
        this.devices.push(d);
        this.test(serial, who, at);
        return { ok: true, device: d };
    }
    can(d) { return hwAbilities(this.profiles.get(d.model)); }
    /** A test for every device (D4): anyone may run one, because it changes nothing. */
    test(serial, who, at = this.now()) {
        const d = this.get(serial);
        if (!d)
            return false;
        const ok = this.bus.test(serial, HARDWARE_REG.tests[d.role] ?? "press");
        d.broken = !ok;
        if (ok)
            d.last_seen = at;
        d.history.push({ at, what: "tested", role: who });
        return ok;
    }
    get(serial) { return this.devices.find((d) => d.serial === serial); }
    reading(serial, r, at = this.now()) { const d = this.get(serial); if (!d)
        return []; Object.assign(d.readings, r); d.last_seen = at; return this.warnings(d); }
    warnings(d) { return hwWarnings(d.readings, d.last_seen, this.now()); }
    morning() { return hwMorning(this.devices.map((d) => ({ id: d.serial, broken: d.broken, readings: d.readings, last_seen: d.last_seen })), this.now()); }
    byPlace() { return HARDWARE_REG.places.map((place) => ({ place, devices: this.devices.filter((d) => d.place === place && d.site === this.site) })).filter((g) => g.devices.length); }
    move(serial, place, who, at = this.now()) {
        if (!hwMayChange(who))
            return hwNo("not_allowed");
        const d = this.get(serial);
        if (!d)
            return hwNo("not_found");
        if (!HARDWARE_REG.places.includes(place))
            return hwNo("place");
        d.place = place;
        d.history.push({ at, what: "moved", role: who });
        return { ok: true, device: d };
    }
    /** The business moves (D33): everything goes along in one step, with its places, rules and history. */
    moveSite(to, who, at = this.now()) {
        if (!hwMayChange(who))
            return 0;
        const all = this.devices.filter((d) => d.site === this.site);
        for (const d of all) {
            d.site = to;
            d.history.push({ at, what: "moved", role: who });
        }
        this.site = to;
        return all.length;
    }
    /** A new device takes the old one's role, place, rules and history (D43); the old one only leaves, unless it was lost or stolen. */
    replace(oldSerial, newSerial, who, at = this.now()) {
        if (!hwMayChange(who))
            return hwNo("not_allowed");
        const o = this.get(oldSerial);
        if (!o)
            return hwNo("not_found");
        const r = this.add(newSerial, o.place, who, o.role, at);
        if (!r.ok)
            return r;
        r.device.rules = { ...o.rules };
        r.device.history = [...o.history, { at, what: "replaced", role: who }, ...r.device.history];
        this.devices = this.devices.filter((d) => d !== o);
        return r;
    }
    remove(serial, why, who, at = this.now()) {
        if (!hwMayChange(who))
            return hwNo("not_allowed");
        const d = this.get(serial);
        if (!d)
            return hwNo("not_found");
        this.devices = this.devices.filter((x) => x !== d);
        if (HARDWARE_REG.never_again.includes(why)) {
            this.blocked.push({ serial, kind: d.kind, model: d.model, at });
            d.history.push({ at, what: "blocked", role: who });
        }
        return { ok: true, device: d };
    }
    allowAgain(serial, who) {
        if (!hwMayAllowAgain(who))
            return false;
        const n = this.blocked.length;
        this.blocked = this.blocked.filter((b) => b.serial !== serial);
        return this.blocked.length < n;
    }
    /** A device that hangs is restarted by itself and never touches another; after too many restarts its stand-in takes over (D44). */
    hung(serial, at = this.now()) {
        const d = this.get(serial);
        if (!d)
            return null;
        const next = hwLane(d.restarts, at);
        if (next === "restart" && this.bus.restart(serial)) {
            d.restarts.push(at);
            d.last_seen = at;
            d.history.push({ at, what: "restarted", role: "system" });
            return "restart";
        }
        d.broken = true;
        d.history.push({ at, what: "stand_in", role: "system" });
        return "stand_in";
    }
}
/** Practice hardware (D17): one of each everyday kind, for training, demos and tests. */
export class PracticeBus {
    around;
    practice = true;
    fails = new Set();
    constructor(around = PRACTICE_HARDWARE) {
        this.around = around;
    }
    look() { return this.around; }
    test(serial) { return this.around.some((f) => f.serial === serial) && !this.fails.has(serial); }
    restart(serial) { return !this.fails.has(serial); }
}
export const PRACTICE_HARDWARE = [
    { serial: "P-0001", kind: "receipt_printer", by: "usb", model: "practice-80", settings: { cut: true, codes: true, width_mm: 80, scripts: ["Latn"] } },
    { serial: "P-0002", kind: "receipt_printer", by: "network", model: "practice-80", settings: { cut: true, codes: true, width_mm: 80, scripts: ["Latn"] } },
    { serial: "P-0003", kind: "barcode_scanner", by: "bluetooth", model: "practice-scan", settings: { codes: true } },
    { serial: "P-0004", kind: "scale", by: "usb", model: "practice-scale", settings: { step_g: 5 } },
    { serial: "P-0005", kind: "label_printer", by: "bluetooth", model: "unknown", settings: null },
    { serial: "P-0006", kind: "camera", by: "network", model: "practice-cam", settings: { colour: true } },
    { serial: "P-0007", kind: "receipt_printer", by: "bluetooth", model: "practice-58", settings: { width_mm: 58, scripts: ["Latn"] } },
];
/** A shop that is already set up on practice hardware, for the pages an owner can try: one printer low on paper, the rest fine. */
export function practiceShop(now, site = "main") {
    const h = new LiveHardware(new PracticeBus(), site, now), at = now() - 86400 * 3;
    h.add("P-0001", "front", "owner", "receipt_printer", at);
    h.add("P-0003", "front", "owner", undefined, at);
    h.add("P-0002", "kitchen", "owner", "kitchen_printer", at);
    h.reading("P-0001", { paper_percent: 8 });
    h.reading("P-0003", { battery_percent: 72, signal_percent: 80 });
    h.reading("P-0002", { paper_percent: 64 });
    return h;
}

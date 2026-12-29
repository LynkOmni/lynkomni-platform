/** One help page for each kind of hardware (DRIVER UPDATE D77), checked against answers written by hand from the register. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { hardwareArticles } from "../src/hardwarehelp.js";
import { HARDWARE_PAGES } from "../src/hardwarehelp.generated.js";
import { DRIVERS } from "../src/drivers.generated.js";
import { LiveHelp } from "../src/helplive.js";
import { helpAct, helpPageHtml } from "../src/helpview.js";
const t = (k, v = {}) => (v["x"] === undefined ? k : `${k}: ${v["x"]}`);
const all = hardwareArticles(t, "en"), of = (id) => all.find((a) => a.id === `hw_${id}`);
test("every kind of the register has its page, and none is missing a word", () => {
    assert.deepEqual(all.map((a) => a.id), DRIVERS.kinds.map((k) => `hw_${k.id}`));
    for (const a of all) {
        assert.ok(a.title, a.id);
        for (const s of [a.summary, ...a.body]) {
            assert.ok(s.trim(), a.id);
            assert.doesNotMatch(s, /undefined|: $|, ,/, a.id);
        }
    }
});
test("a barcode scanner's page, worked by hand", () => {
    assert.deepEqual(of("barcode_scanner"), { id: "hw_barcode_scanner", title: "emk_hw_scanner", summary: "hp_hk_instead: emk_hws_camera_scanner", body: [
            "hp_hk_ways: USB, Bluetooth", "hp_hk_standards: USB HID, RS-232", "hp_hk_steps", "1. emk_fx_s_power", "2. emk_fx_s_cable", "3. emk_fx_s_clean", "4. emk_fx_s_restart", "5. emk_fx_s_pair", "6. emk_fx_s_charge",
            "emk_fi_what_count_file", "hp_hk_paper: emk_fi_form_stock_count_sheet"
        ] });
});
test("nobody is told to open or switch off what carries power, fuel, law or a way through", () => {
    for (const id of ["gate_controller", "door_access", "turnstile", "relay_board", "backup_power", "pump_controller", "ev_charger", "alarm_panel", "fiscal_device"]) {
        const b = of(id).body;
        assert.ok(b.includes("hp_hk_installer"), id);
        assert.ok(!b.some((x) => x.includes("emk_fx_s_")), id);
    }
});
test("ballots and security keys are never replaced or sent as a file", () => {
    for (const id of ["ballot_scanner", "security_key"]) {
        const p = HARDWARE_PAGES.find((x) => x.id === id);
        assert.deepEqual([p.stand_in, p.file, p.paper, p.steps], [null, null, null, []]);
    }
    assert.equal(of("ballot_scanner").summary, "hp_hr_election_paper_process");
});
test("the pages are found by search, and their long topic opens and closes", () => {
    const H = new LiveHelp({ w: "writer", e: "editor" }, {}), day = "2026-12-24", reader = { account: "", signedIn: false, businessStaff: false, partner: false, staff: false };
    for (const a of all) {
        assert.equal(H.write("w", { ...a, kind: "how_to", service: "", audience: "everyone" }).ok, true);
        H.submit("w", a.id);
        H.approve("e", a.id);
        assert.equal(H.publish("e", a.id, day).ok, true, a.id);
    }
    assert.equal(H.search(reader, "ONVIF RTSP UVC", day, "en")[0]?.id, "hw_camera");
    const L = { t: (k) => k, esc: (s) => s, lang: "en", today: day, date: (d) => d }, st = { reader, q: "", asked: "", open: "", saying: "", stuck: "", online: true, packDay: day, service: "" };
    const rows = () => (helpPageHtml(H, L, st).match(/hp:open:hw_/g) ?? []).length;
    assert.equal(rows(), 0);
    helpAct(H, st, L, "hp:more:hardware");
    assert.equal(rows(), 45);
    helpAct(H, st, L, "hp:open:hw_scale");
    helpAct(H, st, L, "hp:more:hardware");
    assert.deepEqual([rows(), st.open], [0, ""]);
});

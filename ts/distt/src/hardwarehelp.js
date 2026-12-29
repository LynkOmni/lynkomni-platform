/** One help page for each kind of hardware (DRIVER UPDATE D77, build section 6), made only from catalog/drivers.v1.json through
 *  core/drivers.py help_page: how it connects, its open standards by their published names, what takes over when it stops (or the rule
 *  where nothing may), what can be sent instead, its paper form and its guide. Hardware that carries power, fuel, law or a way through is
 *  never opened or switched off by the person. Each page is an ordinary help article, so search, reading aloud, Was this helpful? and
 *  Still stuck work on it. Word names are written out in full, so a page carries exactly the words it shows. */
import { HARDWARE_PAGES } from "./hardwarehelp.generated.js";
const HWP_NAME = { receipt_printer: "emk_hw_receipt_printer", label_printer: "emk_hw_label_printer", barcode_scanner: "emk_hw_scanner", cash_drawer: "emk_hw_cash_drawer", customer_display: "emk_em_pos_customer_display", kitchen_display: "emk_em_pos_kitchen_screen", bump_bar: "emk_hw_bump_bar", scale: "emk_hw_scale", card_reader: "emk_hw_card_reader", nfc_reader: "hp_hw_nfc_reader", fiscal_device: "hp_hw_fiscal_device", camera: "emk_hw_camera", keypad: "hp_hw_keypad", remote: "hp_hw_remote", mesh_relay: "nm_mesh", vehicle_tracker: "hp_hw_vehicle_tracker", obd_plug: "hp_hw_obd_plug", tag: "hp_hw_tag", e_seal: "hp_hw_e_seal", condition_sensor: "hp_hw_condition_sensor", satellite_tracker: "hp_hw_satellite_tracker", fingerprint_reader: "emk_hw_fingerprint_reader", pager_base: "emk_hw_pager", feedback_buttons: "emk_hw_feedback_buttons", speaker: "emk_hw_speaker", number_board: "emk_hw_number_board", utility_meter: "hp_hw_utility_meter", door_access: "hp_hw_door_access", video_recorder: "hp_hw_video_recorder", gate_controller: "hp_hw_gate_controller", relay_board: "hp_hw_relay_board", tag_reader: "hp_hw_tag_reader", plate_camera: "hp_hw_plate_camera", weighbridge: "hp_hw_weighbridge", pump_controller: "hp_hw_pump_controller", tank_gauge: "hp_hw_tank_gauge", ev_charger: "hp_hw_ev_charger", led_sign: "hp_hw_led_sign", alarm_panel: "hp_hw_alarm_panel", backup_power: "hp_hw_backup_power", intercom: "hp_hw_intercom", turnstile: "hp_hw_turnstile", ballot_scanner: "hp_hw_ballot_scanner", security_key: "hp_hw_security_key", cash_acceptor: "hp_hw_cash_acceptor" };
const HWP_STAND = { camera_scanner: "emk_hws_camera_scanner", count_prompt: "emk_hws_count_prompt", dip_reading_entry: "hp_hs_dip_reading_entry", idcn_entry: "emk_hws_idcn_entry", kitchen_ticket: "emk_hws_kitchen_ticket", lynkchat_voice: "hp_hs_lynkchat_voice", manual_pump_mode: "hp_hs_manual_pump_mode", meter_reading_entry: "hp_hs_typed_reading", on_screen_keys: "emk_hws_on_screen_keys", pdf_labels: "emk_hws_pdf_labels", phone_camera: "emk_hws_phone_camera", phone_message: "emk_hws_phone_message", phone_nfc: "hp_hs_phone_nfc", phone_tracker: "hp_hs_phone_tracker", photo_seal: "hp_hs_photo_seal", qr_pass: "hp_hs_qr_pass", recorder_app: "hp_hs_recorder_app", screen_number: "emk_hws_screen_number", screen_rating: "emk_hws_screen_rating", screen_receipt: "emk_hws_screen_receipt", screen_sign: "hp_hs_screen_sign", screen_text: "emk_hws_screen_text", second_screen: "hp_hs_second_screen", tap_to_pay: "emk_hws_tap_to_pay", typed_plate: "hp_hs_typed_plate", typed_reading: "hp_hs_typed_reading", typed_weight: "emk_hws_typed_weight" };
const HWP_FILE = { clip_file: "emk_fi_what_clip_file", clock_export: "emk_fi_what_clock_export", count_file: "emk_fi_what_count_file", paper_log: "emk_fi_what_paper_log", reading_photo: "emk_fi_what_reading_photo", seal_photo: "emk_fi_what_seal_photo", ticket_photo: "emk_fi_what_ticket_photo", trip_file: "emk_fi_what_trip_file" };
const HWP_FORM = { attendance_sheet: "emk_fi_form_attendance_sheet", stock_count_sheet: "emk_fi_form_stock_count_sheet", meter_readings: "emk_fi_form_meter_readings", gate_log: "emk_fi_form_gate_log", visitor_log: "emk_fi_form_visitor_log" };
const HWP_STEP = { power: "emk_fx_s_power", cable: "emk_fx_s_cable", clean: "emk_fx_s_clean", restart: "emk_fx_s_restart", pair: "emk_fx_s_pair", paper: "emk_fx_s_paper", charge: "emk_fx_s_charge" };
/** Connections with a published name stay as they are written everywhere; the others are words. */
const HWP_LINK = { usb: "USB", bluetooth: "Bluetooth", nfc: "NFC", serial: "RS-232", rs485: "RS-485", wiegand: "Wiegand" };
const HWP_LINK_WORD = { network: "emk_way_network", audio_jack: "hp_hk_audio", relay: "hp_hk_relay" };
/** The help pages in the reader's words, as articles: id hw_(kind), title, summary and body. */
export function hardwareArticles(t, lang) {
    let list = (a) => a.join(", ");
    try {
        const f = new Intl.ListFormat(lang, { type: "unit", style: "short" });
        list = (a) => f.format(a);
    }
    catch { /* an older browser joins with commas */ }
    return HARDWARE_PAGES.map((p) => ({ id: `hw_${p.id}`, title: t(HWP_NAME[p.id] ?? ""),
        summary: p.stand_in ? t("hp_hk_instead", { x: t(HWP_STAND[p.stand_in] ?? "") }) : t(`hp_hr_${p.rule ?? ""}`),
        body: [t("hp_hk_ways", { x: list(p.connections.map((c) => HWP_LINK[c] ?? t(HWP_LINK_WORD[c] ?? ""))) }),
            ...(p.standards.length ? [t("hp_hk_standards", { x: list(p.standards) })] : []), ...(p.partner ? [t("hp_hk_partner")] : []),
            ...(p.installer ? [t("hp_hk_installer")] : []), ...(p.steps.length ? [t("hp_hk_steps"), ...p.steps.map((s, i) => `${new Intl.NumberFormat(lang).format(i + 1)}. ${t(HWP_STEP[s] ?? "")}`)] : []),
            ...(p.file ? [t(HWP_FILE[p.file] ?? "")] : []), ...(p.paper ? [t("hp_hk_paper", { x: t(HWP_FORM[p.paper] ?? "") })] : [])] }));
}

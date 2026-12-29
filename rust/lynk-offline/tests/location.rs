//! The location core against the reference's own answers, to the millimetre.
use lynk_offline::location::{self as l, Facts, Fix, Place};
use serde_json::{from_value, json, Value};

fn all() -> Value { serde_json::from_str(include_str!("../../../contract/vectors/location.v1.json")).unwrap() }
fn of<T: serde::de::DeserializeOwned>(v: &Value) -> T { from_value(v.clone()).unwrap() }
fn cases<'a>(v: &'a Value, k: &str) -> &'a [Value] { let x = v[k].as_array().unwrap(); assert!(!x.is_empty()); x }
fn facts(f: &Value) -> Facts { Facts { owned: f["owned"] == true, consent: f["consent"] == true, on_shift: f["on_shift"] == true, share_on: f["share_on"] == true, serving: f["serving"] == true } }
const MAX_STAY: i64 = 600;
const KEEP: i64 = 86_400;

#[test]
fn distances_and_zones() {
    let v = all();
    for c in cases(&v, "distances") { assert_eq!(l::distance_mm(of(&c["a"]), of(&c["b"])), of::<i64>(&c["mm"]), "{c}"); }
    for c in cases(&v, "zones") { assert_eq!(json!(l::zone_problems(&c["zone"])), c["problems"], "{c}"); }
    for c in cases(&v, "inside") { assert_eq!(l::in_zone(of(&c["p"]), &v["zone_list"][of::<usize>(&c["zone"])]), of::<bool>(&c["in"]), "{c}"); }
    let line: Vec<Place> = of(&v["line"]);
    for c in cases(&v, "off_line") { assert_eq!(l::off_line_mm(of(&c["p"]), &line), Some(of(&c["mm"])), "{c}"); }
}

#[test]
fn positions_become_trips() {
    let v = all();
    let now: i64 = of(&v["now"]);
    for c in cases(&v, "refusals") { assert_eq!(json!(l::refuse(Fix::read(&c["fix"]).as_ref(), now, KEEP)), c["why"], "{c}"); }
    for c in cases(&v, "runs") {
        let kind = c["kind"].as_str().unwrap();
        let (kept, refused) = l::join(c["fixes"].as_array().unwrap(), kind, now, KEEP);
        assert_eq!(json!(kept.iter().map(|k| json!([k.fix.device, k.fix.seq, k.state])).collect::<Vec<_>>()), c["states"]);
        assert_eq!(json!(refused.iter().map(|r| json!({"device": r.0, "seq": r.1, "why": r.2})).collect::<Vec<_>>()), c["refused"]);
        assert_eq!(json!(l::trips(&kept, kind)), c["trips"]);
        assert_eq!(json!(l::idling(&kept, kind).iter().map(|i| json!({"start": i.0, "s": i.1})).collect::<Vec<_>>()), c["idling"]);
        assert_eq!(json!(l::zone_moves(&kept, &c["zone"], Some(MAX_STAY)).iter().map(|m| json!({"what": m.0, "t": m.1})).collect::<Vec<_>>()), c["moves"]);
    }
}

#[test]
fn who_may_keep_and_see_and_how_often() {
    let v = all();
    let (t, o) = (|x: &Value| x.as_str().unwrap().to_string(), |x: &Value| of::<Option<i64>>(x));
    for c in cases(&v, "store") { assert_eq!(l::may_store(&t(&c["subject"]), facts(&c["f"])), c["out"], "{c}"); }
    for c in cases(&v, "see") { assert_eq!(l::may_see(&t(&c["viewer"]), &t(&c["subject"]), facts(&c["f"])), c["out"], "{c}"); }
    for c in cases(&v, "report") { assert_eq!(l::report_every(&t(&c["tier"]), of(&c["moving"]), o(&c["battery"]), of(&c["sos"])), of::<i64>(&c["out"]), "{c}"); }
    for c in cases(&v, "battery") { assert_eq!(json!(l::battery_says(o(&c["before"]), of(&c["now"]))), c["out"], "{c}"); }
    for c in cases(&v, "silence") { assert_eq!(l::silence(0, of(&c["every"]), of(&c["gone"]), o(&c["battery"])), c["out"], "{c}"); }
}

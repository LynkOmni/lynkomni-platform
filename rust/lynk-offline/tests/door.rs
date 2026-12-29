//! The door of the phone apps: text in, text out, and never a crash.
use lynk_offline::door::{call, lynk_call, lynk_free};
use serde_json::{json, Value};

const T: i64 = 1_800_000_000;
fn ask(q: Value) -> Value { serde_json::from_str(&call(&q.to_string())).unwrap() }
fn is(q: Value) -> Value { let a = ask(q.clone()); assert_eq!(a["ok"], true, "{q} {a}"); a["is"].clone() }

#[test]
fn a_shift_from_start_to_end() {
    assert_eq!(ask(json!({"do": "track.new", "device": "p", "subject": "child", "kind": "person", "tier": "max"}))["why"], "never");
    let id = is(json!({"do": "track.new", "device": "p", "subject": "worker", "kind": "vehicle", "tier": "pro"}));
    assert_eq!(ask(json!({"do": "track.shift", "id": id, "on": true}))["why"], "no_consent");
    is(json!({"do": "track.agree", "id": id, "yes": true}));
    is(json!({"do": "track.phone", "id": id, "allowed": "always", "open": false}));
    assert_eq!(is(json!({"do": "track.shift", "id": id, "on": true}))["why"], "yes");
    assert_eq!(is(json!({"do": "track.save_now", "id": id})), true);
    assert_eq!(is(json!({"do": "track.read", "id": id, "now": T, "reading": {"t": T, "lat": 1000, "lon": 2000, "acc_m": 5}})), 1);
    let saved = is(json!({"do": "track.save", "id": id}));
    assert_eq!(is(json!({"do": "track.close", "id": id})), true);
    assert_eq!(ask(json!({"do": "track.plan", "id": id}))["why"], "not_open");
    let id = is(json!({"do": "track.open", "saved": saved}));
    assert_eq!(is(json!({"do": "track.next", "id": id, "way": "network"}))[0]["seq"], 1);
    assert_eq!(is(json!({"do": "track.accepted", "id": id, "seqs": [1]})), 0);
    assert_eq!(is(json!({"do": "track.plan", "id": id}))["on"], true);
}

#[test]
fn are_you_ok_goes_on_after_the_app_was_closed() {
    let id = is(json!({"do": "knock.new"}));
    is(json!({"do": "knock.turn", "id": id, "on": true}));
    let read = |t: i64, pull: i64, v: i64| is(json!({"do": "knock.read", "id": id, "reading": {"t": t, "pull": pull, "speed_mms": v}}));
    for t in 1..10 { read(t * 1000, 1000, 20_000); }
    read(10_000, 9000, 20_000);
    assert_eq!((read(12_000, 1000, 0), read(15_000, 1000, 0)), (json!(false), json!(true)));
    let again = is(json!({"do": "knock.open", "saved": is(json!({"do": "knock.save", "id": id}))}));
    assert_eq!(is(json!({"do": "knock.tick", "id": again, "now": 74_999})), json!([]));
    assert_eq!(is(json!({"do": "knock.tick", "id": again, "now": 75_000})), json!([["k1", "help"]]));
    assert_eq!(is(json!({"do": "knock.sent", "id": again, "ask": "k1", "what": "help"})), json!([]));
}

#[test]
fn two_devices_find_each_other() {
    let (key, devices) = ("00".repeat(32), json!({"a": ["bluetooth"], "b": ["bluetooth"]}));
    let tag = is(json!({"do": "mesh.called", "key": key, "device": "b", "now": T}));
    assert_eq!(is(json!({"do": "mesh.who", "tag": tag, "key": key, "devices": ["a", "b"], "now": T})), "b");
    let s = |me: &str| is(json!({"do": "mesh.steps", "me": me, "devices": devices, "near": [["a", "b", ["bluetooth"]]], "open": [], "now": T}))["join"].clone();
    assert_eq!((s("a"), s("b")), (json!([["b", "bluetooth"]]), json!([])));
}

#[test]
fn a_wrong_question_is_answered() {
    let why = |t: &str| serde_json::from_str::<Value>(&call(t)).unwrap()["why"].as_str().unwrap().to_string();
    assert_eq!((why("{"), why("{}"), why(r#"{"do":"track.steal"}"#), why(r#"{"do":"safe_stop"}"#)), ("not_json".into(), "missing_or_wrong:do".into(), "missing_or_wrong:id".into(), "not_known".into()));
    assert_eq!(why(r#"{"do":"location.in_zone","p":[0,0],"zone":{"shape":"polygon","points":[]}}"#), "zone");
    assert_eq!(why(r#"{"do":"mesh.look","open":1}"#), "missing_or_wrong:open");
    for k in ["safe_stop", "payment", "sale", "pin", "ballot"] { assert_eq!(why(&json!({"do": "send.ways", "kind": k, "within": ["network"]}).to_string()), "never_without_a_network"); }
}

#[test]
fn the_same_door_for_ios() {
    let q = std::ffi::CString::new(r#"{"do":"mesh.look","open":false,"joined":false,"battery":50,"charging":false,"help":true}"#).unwrap();
    unsafe {
        let a = lynk_call(q.as_ptr());
        assert_eq!(std::ffi::CStr::from_ptr(a).to_str().unwrap(), r#"{"is":[10,10],"ok":true}"#);
        lynk_free(a);
        lynk_free(lynk_call(std::ptr::null()));
        lynk_free(std::ptr::null_mut());
    }
}

/// Two phones through the door only, the way the apps' radios will use it.
#[test]
fn two_phones_meet_through_the_door() {
    let (a, b) = (is(json!({"do": "device.new", "device": "a"})), is(json!({"do": "device.new", "device": "b"})));
    assert_eq!(ask(json!({"do": "device.hello", "id": a, "way": "lan", "now": T}))["why"], "not_joined");
    assert_eq!(is(json!({"do": "device.public", "id": a}))["box_pub"].as_str().unwrap().len(), 44);
    let bad = json!({"do": "device.join", "id": b, "device": "b", "name": "b", "business": "s", "place": "p", "pass": {"text": "{}", "sig": ""}, "box": "", "sign_pub": "", "seal_pub": ""});
    assert_eq!(ask(bad)["why"], "keys");
    let keys = is(json!({"do": "device.keys", "id": a}));
    assert_eq!(ask(json!({"do": "device.open", "keys": keys, "saved": "{}"}))["why"], "saved");
    assert_eq!(is(json!({"do": "device.close", "id": a})), true);
}

#[test]
fn a_strange_tag_through_the_door() {
    let id = is(json!({"do": "find.new"}));
    let key = "0900000000000000000000000000000000000000000000000000000000000000";
    let heard = |k: i64| is(json!({"do": "find.heard", "id": id, "number": "ab".repeat(16), "key": key, "apart": true, "fix": {"t": T + k * 1000, "lat": k * 5000, "lon": 0, "acc_m": 9}, "battery": null, "now": T + k * 1000}));
    assert_eq!(heard(0), json!({"why": "off", "warned": null}));
    is(json!({"do": "find.turn", "id": id, "on": true}));
    assert_eq!(heard(1)["why"], "travels_with_me");
    assert_eq!(heard(2)["warned"], "ab".repeat(16));
    assert_eq!(is(json!({"do": "find.to_send", "id": id, "now": T + 9000})), json!([]));
    let again = is(json!({"do": "find.open", "saved": is(json!({"do": "find.save", "id": id}))}));
    is(json!({"do": "find.looked_into", "id": again}));
}

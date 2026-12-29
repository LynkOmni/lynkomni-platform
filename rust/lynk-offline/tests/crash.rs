//! "Are you OK?" gives the same answers on the phone as on every screen.
use lynk_offline::crash::{Knock, Read};
use serde_json::{from_value, json, Value};

#[test]
fn a_crash_is_felt_the_same_as_the_reference() {
    let v: Value = serde_json::from_str(include_str!("../../../contract/vectors/crash.v1.json")).unwrap();
    for c in v["cases"].as_array().unwrap() {
        let (mut k, mut link, mut said, mut sent) = (Knock::default(), true, vec![], vec![]);
        for s in c["steps"].as_array().unwrap() {
            let (t, yes) = (s[1].as_i64().unwrap_or(0), s[1] == true);
            match s[0].as_str().unwrap() {
                "link" => link = yes,
                "turn" => k.turn(yes),
                "pause" => said.push(json!(k.pause(t, s[2].as_i64().unwrap()))),
                "read" => { let r: Read = from_value(s[1].clone()).unwrap(); if k.read(r) { said.push(json!(["asks", r.t])); } }
                "answer" => said.push(json!(k.answer(t, s[2] == true))),
                "tick" => k.tick(t),
                _ => said.push(json!(k.fine_after_all(t))),
            }
            // the app was closed and opened again: what it asked is still there
            if s[0] != "read" { let on = k.on; k = from_value(json!(k)).unwrap(); assert_eq!(k.on, on); }
            if link { for (id, what) in k.to_send() { k.sent(&id, what); sent.push(json!([id, what])); } }
        }
        assert_eq!(json!(said), c["said"], "{}", c["name"]);
        assert_eq!(json!(sent), c["sent"], "{}", c["name"]);
        assert_eq!(json!(k.asks), c["asks"], "{}", c["name"]);
    }
}

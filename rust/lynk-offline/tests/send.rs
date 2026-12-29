//! Sending without a network against the reference's own bytes.
use lynk_offline::send as s;
use serde_json::{from_value, json, Value};

fn of<T: serde::de::DeserializeOwned>(v: &Value) -> T { from_value(v.clone()).unwrap() }
fn all() -> Value { serde_json::from_str(include_str!("../../../contract/vectors/location-sending.v1.json")).unwrap() }

#[test]
fn small_messages_are_the_same_to_the_byte() {
    let v = all();
    let key = hex::decode(v["key"].as_str().unwrap()).unwrap();
    for c in v["packs"].as_array().unwrap() {
        let blob = s::pack(&key, c["device"].as_str().unwrap(), c["kind"].as_str().unwrap(), c["points"].as_array().unwrap(), of(&c["battery"])).unwrap();
        assert_eq!(hex::encode(&blob), c["blob"]);
        let got = s::unpack(&blob, &key).unwrap();
        assert_eq!((&got["points"], &got["kind"], &got["battery"]), (&c["read"], &c["kind"], &c["battery"]));
        for i in [0, 9, blob.len() - 1] { let mut bad = blob.clone(); bad[i] ^= 1; assert_eq!(s::unpack(&bad, &key), Err("not from this device")); }
        assert_eq!(s::unpack(&blob[1..], &key), Err("not a location message"));
    }
}

#[test]
fn what_goes_first_and_by_which_way() {
    let v = all();
    for c in v["ways"].as_array().unwrap() { assert_eq!(json!(s::ways(c["kind"].as_str().unwrap(), &of::<Vec<String>>(&c["within"])).unwrap()), c["out"]); }
    for k in v["never"].as_array().unwrap() { assert_eq!(s::ways(k.as_str().unwrap(), &["network".into()]), None); }
    for c in v["let_go"].as_array().unwrap() {
        let mut l = c["list"].as_array().unwrap().clone();
        assert_eq!(json!(s::let_go(&mut l, of(&c["limit"]))), c["gone"]);
        assert_eq!(json!(l.iter().map(|x| x["seq"].clone()).collect::<Vec<_>>()), c["stay"]);
    }
    for c in v["times"].as_array().unwrap() { assert_eq!(s::right_time(of(&c["t"]), c["clock"].as_str().unwrap(), of(&c["sent"]), of(&c["got"]), c["way"].as_str().unwrap()), of::<i64>(&c["out"])); }
}

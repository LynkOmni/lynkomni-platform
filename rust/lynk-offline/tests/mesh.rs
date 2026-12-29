//! LynkMesh's rules against the reference's own answers.
use lynk_offline::mesh::{self as m, Link};
use serde_json::{from_value, json, Value};
use std::collections::{BTreeMap, HashSet};

const NOW: i64 = 1_800_000_000;
fn cases(k: &str) -> Vec<Value> {
    let v: Value = serde_json::from_str(include_str!("../../../contract/vectors/mesh.v1.json")).unwrap();
    let l = v[k].as_array().unwrap().clone();
    assert!(!l.is_empty());
    l
}
fn of<T: serde::de::DeserializeOwned>(v: &Value) -> T { from_value(v.clone()).unwrap() }

#[test]
fn links_and_islands() {
    for c in cases("links") {
        let devices: BTreeMap<String, Vec<String>> = of(&c["devices"]);
        let got = m::plan_links(&devices, &of::<Vec<(String, String, Vec<String>)>>(&c["near"]));
        let want: Vec<Link> = c["links"].as_array().unwrap().iter().map(|l| Link { a: of(&l["a"]), b: of(&l["b"]), way: of(&l["way"]), spare: of(&l["spare"]) }).collect();
        assert_eq!(got, want);
        assert_eq!(json!(m::islands(&devices.keys().cloned().collect::<Vec<_>>(), &got)), c["islands"]);
    }
}

#[test]
fn who_joins_and_what_is_carried() {
    for c in cases("passes") { assert_eq!(json!(m::pass_ok(&c["pass"], "b1", "p1", 3, NOW)), c["why"]); }
    for c in cases("pass_on") { assert_eq!(json!(m::pass_on(&c["packet"], &c["device"], NOW)), c["why"]); }
    for c in cases("fits") { assert_eq!(json!(m::fits(c["packets"].as_array().unwrap(), c["way"].as_str().unwrap(), of(&c["budget"]))), c["ids"]); }
    for c in cases("room") { assert_eq!(json!(m::make_room(c["held"].as_array().unwrap(), of(&c["need"]), of(&c["limit"]))), c["drop"]); }
    for c in cases("upload") { let (net, size, own, used): (String, i64, bool, i64) = of(&c["a"]); assert_eq!(json!(m::upload_ok(&net, size, own, used)), c["ok"]); }
    for c in cases("near") { assert_eq!(m::near(NOW - of::<i64>(&c["ago"]), NOW), c["word"]); }
    for c in cases("guard") { let (sent, wrong, since, now): (i64, i64, Option<i64>, i64) = of(&c["a"]); assert_eq!(m::guard(sent, wrong, since, now), c["word"]); }
}

#[test]
fn records_join_the_same_in_any_order() {
    for c in cases("missing") { assert_eq!(json!(m::missing(&of(&c["have"]), &of(&c["theirs"]))), c["ask"]); }
    for c in cases("records") { assert_eq!(json!(m::record_ok(c["kind"].as_str().unwrap(), &c["value"])), c["why"], "{c}"); }
    for c in cases("views") {
        let mut rs = c["records"].as_array().unwrap().clone();
        assert_eq!(json!(m::view(&rs)), c["view"]);
        rs.reverse();
        rs.push(rs[0].clone());
        assert_eq!(json!(m::view(&rs)), c["view"], "another order and a repeat change nothing");
    }
    for c in cases("keeper") { assert_eq!(json!(m::keeper(c["devices"].as_array().unwrap())), c["id"]); }
}

#[test]
fn files_travel_in_pieces() {
    for c in cases("pieces") { assert_eq!(json!(m::pieces(of(&c["size"]))), c["pieces"]); }
    for c in cases("ask") { assert_eq!(json!(m::ask_pieces(of(&c["total"]), &of::<HashSet<i64>>(&c["held"]), &of(&c["neighbours"]))), c["ask"]); }
}

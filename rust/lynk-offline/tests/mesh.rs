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

fn links(v: &Value) -> Vec<Link> { v.as_array().unwrap().iter().map(|l| Link { a: of(&l["a"]), b: of(&l["b"]), way: of(&l["way"]), spare: of(&l["spare"]) }).collect() }

#[test]
fn links_and_islands() {
    for c in cases("links") {
        let devices: BTreeMap<String, Vec<String>> = of(&c["devices"]);
        let got = m::plan_links(&devices, &of::<Vec<(String, String, Vec<String>)>>(&c["near"]));
        assert_eq!(got, links(&c["links"]));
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

#[test]
fn devices_find_each_other_and_nobody_can_follow_them() {
    let raw = |v: &Value| hex::decode(v.as_str().unwrap()).unwrap();
    for c in cases("called") { assert_eq!(m::called(&raw(&c["key"]), c["device"].as_str().unwrap(), of(&c["at"])), raw(&c["tag"])); }
    for c in cases("who_called") { assert_eq!(json!(m::who_called(&raw(&c["tag"]), &raw(&c["key"]), &of::<Vec<String>>(&c["devices"]), of(&c["at"]))), c["who"], "{c}"); }
    for c in cases("look") { let (open, joined, battery, charging, help): (bool, bool, i64, bool, bool) = of(&c["a"]); assert_eq!(json!(m::look(open, joined, battery, charging, help)), c["out"], "{c}"); }
    for c in cases("wait") { assert_eq!(m::wait_s(of(&c["failed"]), c["device"].as_str().unwrap()), of::<i64>(&c["s"])); }
    for c in cases("steps") {
        let open: Vec<_> = c["open"].as_array().unwrap().iter().map(|k| m::Open { to: of(&k["to"]), way: of(&k["way"]), planned: of(&k["planned"]) }).collect();
        let got = m::steps(c["me"].as_str().unwrap(), &open, &links(&c["plan"]), NOW);
        assert_eq!(json!({"join": got.join, "keep": got.keep, "leave": got.leave}), c["do"]);
    }
}

/// A shop of twelve devices that only hear those near them. Each works alone, from what it hears; together they must become one mesh.
#[test]
fn twelve_devices_join_by_themselves_and_heal_when_one_goes() {
    let ids: Vec<String> = (0..12).map(|i| format!("d{i:02}")).collect();
    let every = vec!["bluetooth".to_string(), "wifi_direct".to_string()];
    let run = |on: &[String]| {
        let devices: BTreeMap<_, _> = on.iter().map(|d| (d.clone(), every.clone())).collect();
        let at = |d: &str| ids.iter().position(|x| x == d).unwrap() as i64;
        let near: Vec<_> = on.iter().flat_map(|a| on.iter().filter(move |b| a < *b).map(move |b| (a.clone(), b.clone()))).filter(|(a, b)| at(b) - at(a) <= 3).map(|(a, b)| (a, b, every.clone())).collect();
        let plan = m::plan_links(&devices, &near);
        let opened: Vec<Link> = on.iter().flat_map(|me| m::steps(me, &[], &plan, NOW).join.into_iter().map(|(b, way)| Link { a: me.clone(), b, way, spare: false })).collect();
        assert_eq!(opened.len(), plan.len(), "each link is opened by one side, once");
        (m::islands(on, &opened).len(), opened)
    };
    assert_eq!(run(&ids).0, 1);
    for gone in 0..12 { let on: Vec<String> = ids.iter().enumerate().filter(|(i, _)| *i != gone).map(|(_, d)| d.clone()).collect(); assert_eq!(run(&on).0, 1, "without {gone}"); }
}

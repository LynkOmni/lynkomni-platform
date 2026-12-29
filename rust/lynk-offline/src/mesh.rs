//! LynkMesh's rules for the phone apps: the port of core/mesh.py, proven by contract/vectors/mesh.v1.json. The rules themselves are read
//! from catalog/mesh.v1.json, built in, so they are never typed twice. No radio and no key is here.
use crate::send::hmac;
use serde_json::{json, Value};
use std::collections::{BTreeMap, BTreeSet, HashMap, HashSet};
use std::sync::LazyLock;

pub static REG: LazyLock<Value> = LazyLock::new(|| serde_json::from_str(include_str!("../../../catalog/mesh.v1.json")).expect("mesh register"));

fn n(v: &Value) -> i64 { v.as_i64().unwrap_or(0) }
fn s(v: &Value) -> &str { v.as_str().unwrap_or("") }
fn list(v: &Value) -> &[Value] { v.as_array().map(Vec::as_slice).unwrap_or(&[]) }
fn words(v: &Value) -> Vec<String> { list(v).iter().map(|x| s(x).to_string()).collect() }
fn way(id: &str) -> &'static Value { list(&REG["ways"]).iter().find(|w| w["id"] == id).unwrap_or(&Value::Null) }
fn rank(id: &str) -> i64 { n(&way(id)["rank"]) }
fn first(kind: &Value) -> i64 { n(&REG["first"][s(kind)]) }

#[derive(Clone, Debug, PartialEq)]
pub struct Link { pub a: String, pub b: String, pub way: String, pub spare: bool }

/// The ways two devices share, best first. A way this version does not know is left out.
pub fn pair_ways(a: &[String], b: &[String]) -> Vec<String> {
    let mut out: Vec<String> = a.iter().filter(|w| b.contains(w) && !way(w).is_null()).cloned().collect::<BTreeSet<_>>().into_iter().collect();
    out.sort_by_key(|w| -rank(w));
    out
}

/// Which links to keep: a tree of the best links first, then a spare for each device that hangs on one. Every device that sees the same
/// picture makes the same plan.
pub fn plan_links(devices: &BTreeMap<String, Vec<String>>, near: &[(String, String, Vec<String>)]) -> Vec<Link> {
    type Edge = (i64, String, String, String);
    fn top(head: &HashMap<String, String>, x: &str) -> String { let mut x = x.to_string(); while head[&x] != x { x = head[&x].clone(); } x }
    fn take(room: &mut HashMap<(String, String), i64>, out: &mut Vec<Link>, e: &Edge, spare: bool) -> bool {
        let (p, q) = ((e.1.clone(), e.3.clone()), (e.2.clone(), e.3.clone()));
        if room[&p] < 1 || room[&q] < 1 { return false; }
        *room.get_mut(&p).unwrap() -= 1;
        *room.get_mut(&q).unwrap() -= 1;
        out.push(Link { a: e.1.clone(), b: e.2.clone(), way: e.3.clone(), spare });
        true
    }
    let mut room: HashMap<(String, String), i64> = devices.iter().flat_map(|(d, ws)| ws.iter().map(move |w| ((d.clone(), w.clone()), n(&way(w)["links"])))).collect();
    let mut edges: Vec<Edge> = vec![];
    for (x, y, ws) in near {
        let (a, b) = if x < y { (x, y) } else { (y, x) };
        let (Some(wa), Some(wb)) = (devices.get(a), devices.get(b)) else { continue };
        for w in pair_ways(&pair_ways(wa, wb), ws) { edges.push((-rank(&w), a.clone(), b.clone(), w)); }
    }
    edges.sort();
    let mut head: HashMap<String, String> = devices.keys().map(|d| (d.clone(), d.clone())).collect();
    let (mut out, mut main, mut has) = (vec![], BTreeSet::new(), HashMap::<String, i64>::new());
    for e in &edges {
        let (p, q) = (top(&head, &e.1), top(&head, &e.2));
        if p != q && take(&mut room, &mut out, e, false) {
            head.insert(p.clone().max(q.clone()), p.min(q));
            main.insert(e.clone());
        }
    }
    for e in &main { for d in [&e.1, &e.2] { *has.entry(d.clone()).or_default() += 1; } }
    let spare = n(&REG["links"]["spare"]);
    for e in edges.iter().filter(|e| !main.contains(*e)) {
        let lonely = [&e.1, &e.2].iter().any(|d| has.get(*d).copied().unwrap_or(0) <= spare);
        if lonely && take(&mut room, &mut out, e, true) { for d in [&e.1, &e.2] { *has.entry(d.clone()).or_default() += 1; } }
    }
    out
}

/// The groups that can reach each other.
pub fn islands(ids: &[String], links: &[Link]) -> Vec<Vec<String>> {
    let (mut left, mut out): (BTreeSet<String>, _) = (ids.iter().cloned().collect(), vec![]);
    while let Some(start) = left.iter().next().cloned() {
        let (mut seen, mut todo) = (BTreeSet::from([start.clone()]), vec![start]);
        while let Some(x) = todo.pop() {
            for k in links { for (p, q) in [(&k.a, &k.b), (&k.b, &k.a)] { if *p == x && seen.insert(q.clone()) { todo.push(q.clone()); } } }
        }
        left.retain(|i| !seen.contains(i));
        out.push(seen.into_iter().collect());
    }
    out
}

/// Why a pass is not good here, or None. Its signature is checked before this.
pub fn pass_ok(p: &Value, business: &str, place: &str, key_set: i64, now: i64) -> Option<&'static str> {
    if p["business"] != business || p["place"] != place { return Some("other_place"); }
    if n(&p["key_set"]) < key_set { return Some("removed"); }
    let (from, until) = (n(&p["from"]), n(&p["until"]));
    if now >= until || until - from > n(&REG["pass"]["days"]) * 86_400 { return Some("ended"); }
    if now < from { return Some("not_yet"); }
    let areas = list(&p["areas"]);
    if !areas.is_empty() && areas.iter().all(|a| list(&REG["areas"]).contains(a)) { None } else { Some("areas") }
}

pub fn live_s(kind: &str) -> i64 { n(&REG["packet"][if kind == "sos" { "sos_live_s" } else { "live_s" }]) }

/// May this device take a packet to carry it? None, or why not.
pub fn pass_on(pk: &Value, dev: &Value, now: i64) -> Option<&'static str> {
    if !list(&REG["speaks"]).contains(&pk["wire"]) { return Some("other_version"); }
    if REG["first"].get(s(&pk["kind"])).is_none() { return Some("kind"); }
    if list(&dev["held"]).contains(&pk["id"]) { return Some("had"); }
    if n(&pk["hops"]) > n(&REG["packet"]["hops"]) { return Some("too_far"); }
    if now - n(&pk["made"]) >= live_s(s(&pk["kind"])) { return Some("too_old"); }
    if pk["kind"] == "sos" { return None; }
    let (stranger, carry) = (pk["business"] != dev["business"], &REG["carry"]);
    if stranger && dev["carry"] != true { return Some("not_carrying"); }
    if n(&dev["battery"]) < n(&carry["battery_low"]) && dev["charging"] != true { return Some("battery"); }
    if stranger && n(&dev["used"]) + n(&pk["size"]) > n(&carry["store_bytes"]) { return Some("full"); }
    None
}

/// Which packets go in this meeting, the most urgent first, then the older, within the bytes there is time for.
pub fn fits(packets: &[Value], by: &str, mut budget: i64) -> Vec<String> {
    let (w, mut order) = (way(by), packets.iter().collect::<Vec<_>>());
    order.sort_by_key(|p| (first(&p["kind"]), n(&p["made"]), s(&p["id"])));
    let mut out = vec![];
    for p in order {
        let size = n(&p["size"]);
        if size > n(&w["packet"]) || (p["kind"] == "file" && w["files"] != true) || size > budget { continue; }
        out.push(s(&p["id"]).to_string());
        budget -= size;
    }
    out
}

/// What to ask a neighbour for: exactly the records not held, never the whole again. (device, from, to)
pub fn missing(have: &BTreeMap<String, i64>, theirs: &BTreeMap<String, i64>) -> Vec<(String, i64, i64)> {
    theirs.iter().filter_map(|(d, &t)| { let h = have.get(d).copied().unwrap_or(0); (t > h).then(|| (d.clone(), h + 1, t)) }).collect()
}

pub fn record_ok(kind: &str, value: &Value) -> Option<&'static str> {
    let k = &REG["records"][kind];
    if k.is_null() { return Some("kind"); }
    if k["join"] == "sum" && !value.as_i64().is_some_and(|v| v.abs() < 1 << 53) { return Some("whole"); }
    if k["join"] == "steps" && !list(&k["steps"]).contains(value) { return Some("step"); }
    None
}

/// The one picture every device draws from the same records, in any order and with repeats.
pub fn view(records: &[Value]) -> Vec<Value> {
    let dev = |r: &Value| s(&r["dev"]).to_string();
    let rows: BTreeMap<(String, i64), &Value> = records.iter().map(|r| ((dev(r), n(&r["n"])), r)).collect();
    let mut groups: BTreeMap<(&str, &str), Vec<&Value>> = BTreeMap::new();
    for r in rows.values() { groups.entry((s(&r["kind"]), s(&r["key"]))).or_default().push(r); }
    let knew = |r: &Value, of: &Value| n(&r["seen"][s(&of["dev"])]) >= n(&of["n"]);
    groups.into_iter().map(|((kind, key), mut rs)| {
        rs.sort_by_key(|r| (n(&r["at"]), dev(r), n(&r["n"])));
        let (k, last) = (&REG["records"][kind], rs[rs.len() - 1]);
        let mut row = json!({"kind": kind, "key": key});
        match s(&k["join"]) {
            "sum" => row["value"] = json!(rs.iter().map(|r| n(&r["value"])).sum::<i64>()),
            "add" => row["value"] = json!(rs.len()),
            "steps" => {
                let at = |r: &Value| list(&k["steps"]).iter().position(|x| *x == r["value"]).unwrap_or(0);
                row["value"] = rs.iter().max_by_key(|r| at(r)).map(|r| r["value"].clone()).unwrap_or(Value::Null);
            }
            _ => {
                row["value"] = last["value"].clone();
                let other: BTreeSet<String> = rs[..rs.len() - 1].iter()
                    .filter(|r| !knew(last, r) && r["value"] != last["value"] && r["dev"] != last["dev"])
                    .filter(|r| !rs.iter().any(|q| q["dev"] != r["dev"] && knew(q, r)))      // one a later writer had seen is settled
                    .map(|r| r["value"].to_string()).collect();
                if !other.is_empty() { row["check"] = json!(other); }
            }
        }
        row
    }).collect()
}

/// Which device keeps everything for the place.
pub fn keeper(devices: &[Value]) -> Option<String> {
    let best = |d: &Value| -words(&d["ways"]).iter().map(|w| rank(w)).max().unwrap_or(0);
    devices.iter().filter(|d| d["on"] == true).min_by_key(|d| (d["mains"] != true, best(d), n(&d["since"]), s(&d["id"]).to_string())).map(|d| s(&d["id"]).to_string())
}

/// May a carrier send this to the cloud now? Its own always; others' within its mobile allowance.
pub fn upload_ok(net: &str, size: i64, own: bool, used_today: i64) -> bool {
    matches!(net, "wifi" | "mobile") && (own || net == "wifi" || used_today + size <= n(&REG["carry"]["mobile_bytes_day"]))
}

/// Which carried packets go when there is no room: strangers' only, the least urgent and oldest first, never a call for help.
pub fn make_room(held: &[Value], need: i64, limit: Option<i64>) -> Option<Vec<String>> {
    let limit = limit.unwrap_or_else(|| n(&REG["carry"]["store_bytes"]));
    let (mut used, mut out) = (held.iter().map(|p| n(&p["size"])).sum::<i64>(), vec![]);
    let mut can: Vec<&Value> = held.iter().filter(|p| p["own"] != true && p["kind"] != "sos").collect();
    can.sort_by_key(|p| (-first(&p["kind"]), n(&p["made"]), s(&p["id"])));
    for p in can {
        if used + need <= limit { break; }
        used -= n(&p["size"]);
        out.push(s(&p["id"]).to_string());
    }
    (used + need <= limit).then_some(out)
}

pub fn near(heard: i64, now: i64) -> &'static str {
    let ago = now - heard;
    if ago < n(&REG["near"]["stale_s"]) { "here" } else if ago < n(&REG["near"]["gone_s"]) { "quiet" } else { "gone" }
}

pub fn guard(sent_last_minute: i64, wrong: i64, left_out_since: Option<i64>, now: i64) -> &'static str {
    let g = &REG["guard"];
    if left_out_since.is_some_and(|t| now - t < n(&g["away_s"])) { "left_out" }
    else if wrong >= n(&g["bad"]) { "leave_out" }
    else if sent_last_minute >= n(&g["per_minute"]) { "wait" } else { "ok" }
}

pub fn pieces(size: i64) -> Option<i64> {
    let (most, one) = (n(&REG["file"]["max_bytes"]), n(&REG["file"]["piece"]));
    (size > 0 && size <= most).then(|| (size + one - 1) / one)
}

/// Shares the pieces still missing over the neighbours who have them: the rarest first, each neighbour as evenly as can be.
pub fn ask_pieces(total: i64, held: &HashSet<i64>, neighbours: &BTreeMap<String, HashSet<i64>>) -> Vec<(i64, String)> {
    let who = |i: i64| neighbours.iter().filter(move |(_, h)| h.contains(&i)).map(|(d, _)| d.as_str()).collect::<Vec<_>>();
    let mut want: Vec<i64> = (0..total).filter(|i| !held.contains(i)).collect();
    want.sort_by_key(|&i| (who(i).len(), i));
    let (mut load, mut out) = (HashMap::<&str, i64>::new(), vec![]);
    for i in want {
        let Some(d) = who(i).into_iter().min_by_key(|d| (load.get(d).copied().unwrap_or(0), *d)) else { continue };
        *load.entry(d).or_default() += 1;
        out.push((i, d.to_string()));
    }
    out.sort();
    out
}

// ---- finding each other: the app's radios call out, listen and join as this says; the place's key comes with the pass
/// What a device calls out now: it says nothing to a stranger and changes with the window.
pub fn called(key: &[u8], device: &str, now: i64) -> Vec<u8> {
    let f = &REG["find"];
    hmac(key, format!("lynk-mesh|{device}|{}", now.div_euclid(n(&f["window_s"]))).as_bytes())[..n(&f["tag_bytes"]) as usize].to_vec()
}
/// Which device of this place it is, or None for a stranger. The window before and after count too: clocks differ a little.
pub fn who_called(heard: &[u8], key: &[u8], devices: &[String], now: i64) -> Option<String> {
    let (w, mut all) = (n(&REG["find"]["window_s"]), devices.to_vec());
    all.sort();
    all.into_iter().find(|d| [now, now - w, now + w].iter().any(|&at| { let c = called(key, d, at); c.len() == heard.len() && c.iter().zip(heard).fold(0, |x, (a, b)| x | (a ^ b)) == 0 }))
}
/// (seconds to look, in every seconds)
pub fn look(app_open: bool, joined: bool, battery: i64, charging: bool, help_waits: bool) -> (i64, i64) {
    let k = if help_waits { "help" } else if battery < n(&REG["carry"]["battery_low"]) && !charging { "low_battery" }
        else { match (app_open || charging, joined) { (true, true) => "open_joined", (true, false) => "open_alone", (false, true) => "away_joined", (false, false) => "away_alone" } };
    let r = &REG["find"]["look"][k];
    (n(&r[0]), n(&r[1]))
}
/// How long to wait before calling a neighbour again that did not answer: longer each time, and not the same for every device.
pub fn wait_s(failed: u32, device: &str) -> i64 {
    let w = &REG["find"]["wait_s"];
    let s = n(&w[1]).min(n(&w[0]) << failed.min(10));
    s + device.bytes().map(i64::from).sum::<i64>() % (s / 2 + 1)
}

#[derive(Clone, Debug, PartialEq)]
pub struct Open { pub to: String, pub way: String, pub planned: i64 }
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Steps { pub join: Vec<(String, String)>, pub keep: Vec<(String, String)>, pub leave: Vec<(String, String)> }

/// What this device does now: the links it opens itself, those that stay, and those it lets go.
pub fn steps(me: &str, open: &[Open], plan: &[Link], now: i64) -> Steps {
    let mine: BTreeSet<(String, String)> = plan.iter().filter_map(|k| if k.a == me { Some((k.b.clone(), k.way.clone())) } else if k.b == me { Some((k.a.clone(), k.way.clone())) } else { None }).collect();
    let has: BTreeSet<(String, String)> = open.iter().map(|k| (k.to.clone(), k.way.clone())).collect();
    let mut leave: Vec<_> = open.iter().map(|k| ((k.to.clone(), k.way.clone()), k.planned)).filter(|(k, at)| !mine.contains(k) && now - at >= n(&REG["find"]["settle_s"])).map(|(k, _)| k).collect();
    leave.sort();
    Steps { join: mine.difference(&has).filter(|k| me < k.0.as_str()).cloned().collect(), keep: mine.intersection(&has).cloned().collect(), leave }
}

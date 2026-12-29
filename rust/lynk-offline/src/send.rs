//! How a phone gets its record to the cloud when there is no network: the port of core/location_send.py, proven to the byte by
//! contract/vectors/location-sending.v1.json. It never seals (that is the sealing library's work) and never sends.
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::sync::LazyLock;

pub static SEND: LazyLock<Value> = LazyLock::new(|| serde_json::from_str(include_str!("../../../catalog/location-sending.v1.json")).expect("sending register"));
const NO_PLACE: i64 = 65_535;
const HEAD: usize = 10;
const POINT: usize = 20;
const OLDER: usize = 15;

fn n(v: &Value) -> i64 { v.as_i64().unwrap_or(0) }
fn list(v: &Value) -> &[Value] { v.as_array().map(Vec::as_slice).unwrap_or(&[]) }
fn kind_at(kind: &str) -> Option<usize> { list(&SEND["kinds"]).iter().position(|k| k == kind) }

/// Eight bytes that name the device to the cloud and to nobody else.
pub fn tag(device: &str) -> [u8; 8] { Sha256::digest(format!("lynk-loc|{device}"))[..8].try_into().unwrap() }

/// HMAC-SHA-256 (RFC 2104), cut to eight bytes: the device's own check mark.
pub fn check(key: &[u8], body: &[u8]) -> [u8; 8] {
    let mut k = [0u8; 64];
    if key.len() > 64 { k[..32].copy_from_slice(&Sha256::digest(key)); } else { k[..key.len()].copy_from_slice(key); }
    let inner = Sha256::new().chain_update(k.map(|b| b ^ 0x36)).chain_update(body).finalize();
    Sha256::new().chain_update(k.map(|b| b ^ 0x5c)).chain_update(inner).finalize()[..8].try_into().unwrap()
}

/// The ways to use now for this kind, among those within reach. None: this never travels without a network.
pub fn ways(kind: &str, within: &[String]) -> Option<Vec<String>> {
    kind_at(kind)?;
    let mut can: Vec<String> = list(&SEND["ways"]).iter().filter(|w| within.iter().any(|x| w["id"] == x.as_str()) && list(&w["kinds"]).iter().any(|k| k == kind))
        .map(|w| w["id"].as_str().unwrap_or("").to_string()).collect();
    if kind != "sos" { can.truncate(1); }
    Some(can)
}

/// Makes room on a full device: how many were let go. Calls for help and alerts always stay.
pub fn let_go(waiting: &mut Vec<Value>, limit: Option<usize>) -> usize {
    let limit = limit.unwrap_or(n(&SEND["queue"]["waiting_max"]) as usize);
    let was = waiting.len();
    while waiting.len() > limit {
        let (half, before, mut i) = (waiting.len() / 2, waiting.len(), 0);
        waiting.retain(|x| { let stay = i == 0 || i >= half || i % 2 == 0 || x["kind"].as_str().unwrap_or("position") != "position"; i += 1; stay });
        if waiting.len() == before { break; }
    }
    was - waiting.len()
}

/// The next upload: the oldest first, by the device's own count.
pub fn batch(waiting: &[Value]) -> Vec<Value> {
    let mut out = waiting.to_vec();
    out.sort_by_key(|x| n(&x["seq"]));
    out.truncate(n(&SEND["queue"]["batch"]) as usize);
    out
}

/// The time of a position: put right only when the way is direct, so the difference really is the clock's.
pub fn right_time(t: i64, clock: &str, sent: i64, got: i64, way: &str) -> i64 {
    let off = got - sent;
    if clock != "satellite" && way == "network" && off.abs() > n(&SEND["clock"]["device_off_s"]) { t + off } else { t }
}

fn acc(x: &Value) -> u16 { if x["lat"].is_null() { NO_PLACE as u16 } else { n(&x["acc_m"]).clamp(0, NO_PLACE - 1) as u16 } }
fn speed(x: &Value) -> u16 { x["speed_mms"].as_i64().map_or(NO_PLACE, |v| (v / 100).clamp(0, NO_PLACE - 1)) as u16 }

/// The newest position first; an older one rides along when it fits. A call for help without a position still goes. None: nothing to send,
/// or a number that does not fit its box.
pub fn pack(key: &[u8], device: &str, kind: &str, points: &[Value], battery: Option<u8>) -> Option<Vec<u8>> {
    let (at, a) = (kind_at(kind)?, points.first()?);
    let mut b = tag(device).to_vec();
    b.extend([16 + at as u8, battery.unwrap_or(255)]);
    b.extend(u32::try_from(a["seq"].as_i64()?).ok()?.to_be_bytes());
    b.extend(u32::try_from(a["t"].as_i64()?).ok()?.to_be_bytes());
    for k in ["lat", "lon"] { b.extend(i32::try_from(n(&a[k])).ok()?.to_be_bytes()); }
    b.extend(acc(a).to_be_bytes());
    b.extend(speed(a).to_be_bytes());
    for o in points.iter().take(n(&SEND["text"]["points"]) as usize).skip(1) {
        let (d, s) = (n(&a["seq"]) - n(&o["seq"]), n(&a["t"]) - n(&o["t"]));
        if o["lat"].is_null() || !(1..256).contains(&d) || !(0..65_536).contains(&s) { continue; }
        b.push(d as u8);
        b.extend((s as u16).to_be_bytes());
        for k in ["lat", "lon"] { b.extend(i32::try_from(n(&o[k])).ok()?.to_be_bytes()); }
        b.extend(acc(o).to_be_bytes());
        b.extend(speed(o).to_be_bytes());
    }
    let mark = check(key, &b);
    b.extend(mark);
    Some(b)
}

fn point(seq: i64, t: i64, b: &[u8]) -> Value {
    let num = |i: usize| i32::from_be_bytes(b[i..i + 4].try_into().unwrap());
    let half = |i: usize| u16::from_be_bytes(b[i..i + 2].try_into().unwrap()) as i64;
    let mut x = json!({"seq": seq, "t": t});
    if half(8) != NO_PLACE {
        x["lat"] = json!(num(0)); x["lon"] = json!(num(4)); x["acc_m"] = json!(half(8));
        if half(10) != NO_PLACE { x["speed_mms"] = json!(half(10) * 100); }
    }
    x
}

/// Reads a small message back. A wrong check mark, size or version is refused as a whole.
pub fn unpack(blob: &[u8], key: &[u8]) -> Result<Value, &'static str> {
    if blob.len() != HEAD + POINT + 8 && blob.len() != HEAD + POINT + OLDER + 8 { return Err("not a location message"); }
    let (body, mark) = blob.split_at(blob.len() - 8);
    if check(key, body).iter().zip(mark).fold(0, |d, (a, b)| d | (a ^ b)) != 0 { return Err("not from this device"); }
    let kind = list(&SEND["kinds"]).get((body[8] & 15) as usize).filter(|_| body[8] >> 4 == 1).ok_or("unknown version")?;
    let num = |i: usize| u32::from_be_bytes(body[i..i + 4].try_into().unwrap()) as i64;
    let (seq, t) = (num(HEAD), num(HEAD + 4));
    let mut points = vec![point(seq, t, &body[HEAD + 8..])];
    if let Some(o) = body.get(HEAD + POINT..).filter(|o| !o.is_empty()) { points.push(point(seq - o[0] as i64, t - u16::from_be_bytes([o[1], o[2]]) as i64, &o[3..])); }
    Ok(json!({"kind": kind, "battery": if body[9] == 255 { Value::Null } else { json!(body[9]) }, "points": points}))
}

//! The location core for the phone apps: the port of core/location.py, proven to the millimetre by contract/vectors/location.v1.json. The
//! rules are read from catalog/location.v1.json, built in. Whole numbers only; every division cuts towards zero, as in the reference.
use serde::Serialize;
use serde_json::Value;
use std::collections::HashSet;
use std::sync::LazyLock;

pub static REG: LazyLock<Value> = LazyLock::new(|| serde_json::from_str(include_str!("../../../catalog/location.v1.json")).expect("location register"));

const FULL: i64 = 360_000_000;
const ONE: i128 = 1_000_000_000_000_000;
const PI: i128 = 3_141_592_653_589_793;
const A_MM: i128 = 6_378_137_000;
const E2: i128 = 6_694_379_990_141;
const R_MM: i128 = 6_371_008_771;
const NEAR: i64 = 1_000_000;

pub type Place = (i64, i64);
fn n(v: &Value) -> i64 { v.as_i64().unwrap_or(0) }

// ---- exact square roots
fn isqrt(x: i128) -> i128 { (x.max(0) as u128).isqrt() as i128 }
/// a x b as 256 bits: (high, low).
fn wide(a: u128, b: u128) -> (u128, u128) {
    const LOW: u128 = u64::MAX as u128;
    let (ah, al, bh, bl) = (a >> 64, a & LOW, b >> 64, b & LOW);
    let (ll, lh, hl) = (al * bl, al * bh, ah * bl);
    let mid = (ll >> 64) + (lh & LOW) + (hl & LOW);
    (ah * bh + (lh >> 64) + (hl >> 64) + (mid >> 64), (mid << 64) | (ll & LOW))
}
/// The whole square root of x*x + y*y, which does not fit in 128 bits.
fn hypot(x: u128, y: u128) -> u128 {
    let ((xh, xl), (yh, yl)) = (wide(x, x), wide(y, y));
    let (low, over) = xl.overflowing_add(yl);
    let sum = (xh + yh + over as u128, low);
    let (mut lo, mut hi) = (x.max(y), x + y);
    while lo < hi { let mid = lo + (hi - lo).div_ceil(2); if wide(mid, mid) <= sum { lo = mid } else { hi = mid - 1 } }
    lo
}

// ---- distance
fn rad(udeg: i64) -> i128 { udeg as i128 * PI / 180_000_000 }
fn sin(x: i128) -> i128 {
    let x = if x > PI / 2 { PI - x } else { x };
    let (x2, mut term, mut out, mut k) = (x * x / ONE, x, x, 1);
    while term != 0 { term = -(term * x2 / ONE / ((k + 1) * (k + 2))); out += term; k += 2; }
    out
}
fn cos_lat(lat: i64) -> i128 { sin(PI / 2 - rad(lat.abs())) }
fn asin(x: i128) -> i128 {
    if 2 * x * x > ONE * ONE { return PI / 2 - asin(isqrt(ONE * ONE - x * x)); }
    let (x2, mut power, mut out, mut k) = (x * x / ONE, x, x, 1);
    while power != 0 { power = power * x2 / ONE * k / (k + 1); out += power / (k + 2); k += 2; }
    out
}
/// From a to b the short way round, so the date line is an ordinary place.
pub fn lon_diff(a: i64, b: i64) -> i64 { let d = (b - a).rem_euclid(FULL); if d >= FULL / 2 { d - FULL } else { d } }

/// Millimetres over the ground between two places.
pub fn distance_mm(a: Place, b: Place) -> i64 {
    let (dlat, dlon) = ((b.0 - a.0).abs(), lon_diff(a.1, b.1).abs());
    if dlat == 0 && dlon == 0 { return 0; }
    if dlat <= NEAR && dlon <= NEAR {
        let mid = (a.0 + b.0) / 2;
        let sn = sin(rad(mid.abs()));
        let w2 = ONE - E2 * (sn * sn / ONE) / ONE;
        let nn = A_MM * ONE / isqrt(w2 * ONE);
        let y = nn * (ONE - E2) / w2 * rad(dlat);
        let x = nn * cos_lat(mid) * rad(dlon) / ONE;
        return (hypot(x as u128, y as u128) / ONE as u128) as i64;
    }
    let (sy, sx) = (sin(rad(dlat) / 2), sin(rad(dlon) / 2));
    let h = sy * sy / ONE + cos_lat(a.0) * cos_lat(b.0) / ONE * (sx * sx / ONE) / ONE;
    (2 * R_MM * asin(isqrt(h.min(ONE) * ONE)) / ONE) as i64
}
fn half_up(mm: i64) -> i64 { (mm + 500) / 1000 }

// ---- what may be kept and who may see it
#[derive(Clone, Copy, Default, Debug)]
pub struct Facts { pub owned: bool, pub consent: bool, pub on_shift: bool, pub share_on: bool, pub serving: bool }

/// "yes", or why a position of this subject is not kept.
pub fn may_store(subject: &str, f: Facts) -> &'static str {
    match REG["subjects"][subject]["store"].as_str().unwrap_or("never") {
        "owned" => if f.owned { "yes" } else { "not_owned" },
        "consent_and_shift" => if !f.consent { "no_consent" } else if f.on_shift { "yes" } else { "off_shift" },
        "share_on" => if f.share_on { "yes" } else { "share_off" },
        _ => "never",
    }
}
/// What this viewer gets: "position", "trip_share" or "nothing".
pub fn may_see(viewer: &str, subject: &str, f: Facts) -> &'static str {
    let among = |what: &str| REG["views"][what][subject].as_array().is_some_and(|l| l.iter().any(|v| v == viewer));
    if among("position") { if viewer == "share_grantee" && !f.share_on { "nothing" } else { "position" } }
    else if among("trip_share") && f.serving { "trip_share" } else { "nothing" }
}

// ---- positions as they arrive
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Fix {
    pub device: String, pub seq: i64, pub t: i64, pub lat: i64, pub lon: i64, pub acc_m: i64,
    #[serde(skip_serializing_if = "Option::is_none")] pub speed_mms: Option<i64>,
    pub suspect: bool, pub engine_on: bool,
}
#[derive(Clone, Debug, Serialize)]
pub struct Kept { #[serde(flatten)] pub fix: Fix, pub state: &'static str }

impl Fix {
    /// A position from a sensor or a message. None when a number is missing or not whole.
    pub fn read(v: &Value) -> Option<Fix> {
        let speed = &v["speed_mms"];
        Some(Fix { device: v["device"].as_str().unwrap_or("").into(), seq: v["seq"].as_i64()?, t: v["t"].as_i64()?, lat: v["lat"].as_i64()?, lon: v["lon"].as_i64()?, acc_m: v["acc_m"].as_i64()?,
            speed_mms: if speed.is_null() { None } else { Some(speed.as_i64()?) }, suspect: v["suspect"] == true, engine_on: v["engine_on"] == true })
    }
    fn at(&self) -> Place { (self.lat, self.lon) }
}
fn point_ok(lat: i64, lon: i64) -> bool { (-90_000_000..=90_000_000).contains(&lat) && (-180_000_000..=180_000_000).contains(&lon) }

/// Why a position is not kept at all, or None.
pub fn refuse(fix: Option<&Fix>, now: i64, keep_s: i64) -> Option<&'static str> {
    let Some(x) = fix else { return Some("not_whole_numbers") };
    if !point_ok(x.lat, x.lon) || x.acc_m < 0 || x.speed_mms.unwrap_or(0) < 0 { Some("out_of_range") }
    else if x.t > now + n(&REG["fix"]["future_s"]) { Some("in_the_future") }
    else if x.t < now - keep_s { Some("too_old") } else { None }
}

fn reachable(a: &Fix, b: &Fix, max_mms: i64) -> bool { distance_mm(a.at(), b.at()) <= max_mms * (b.t - a.t).max(1) + (a.acc_m + b.acc_m) * 1000 }

/// Positions in any order and with repeats put into one line of time: the kept ones with "ok" or why they are uncertain, and the refused.
pub fn join(fixes: &[Value], kind: &str, now: i64, keep_s: i64) -> (Vec<Kept>, Vec<(String, i64, &'static str)>) {
    let (f, top) = (&REG["fix"], n(&REG["kinds"][kind]["max_mms"]));
    let (mut seen, mut good, mut refused) = (HashSet::new(), vec![], vec![]);
    for v in fixes {
        let x = Fix::read(v);
        let key = (v["device"].as_str().unwrap_or("").to_string(), n(&v["seq"]));
        match refuse(x.as_ref(), now, keep_s).or_else(|| seen.contains(&key).then_some("repeated")) {
            Some(why) => refused.push((key.0, key.1, why)),
            None => { seen.insert(key); good.extend(x); }
        }
    }
    good.sort_by(|a, b| (a.t, &a.device, a.seq).cmp(&(b.t, &b.device, b.seq)));
    let (mut out, mut last, mut away): (Vec<Kept>, Option<Fix>, Vec<Fix>) = (vec![], None, vec![]);
    for x in good {
        let state = if x.lat == 0 && x.lon == 0 { "no_real_position" }
            else if x.suspect { "device_suspects" }
            else if x.acc_m > n(&f["poor_accuracy_m"]) { "poor_accuracy" }
            else if last.as_ref().is_none_or(|l| reachable(l, &x, top)) { away.clear(); "ok" }
            else {
                if away.last().is_some_and(|a| !reachable(a, &x, top)) { away.clear(); }
                away.push(x.clone());
                if away.len() as i64 >= n(&f["new_place_after"]) { away.clear(); "ok" } else { "jump" }
            };
        if state == "ok" { last = Some(x.clone()); }
        out.push(Kept { fix: x, state });
    }
    (out, refused)
}

// ---- zones
fn places(z: &Value) -> Option<Vec<Place>> {
    z["points"].as_array().map_or(Some(vec![]), |l| l.iter().map(|p| { let p = p.as_array()?; (p.len() == 2).then_some(())?; Some((p[0].as_i64()?, p[1].as_i64()?)) }).collect())
}
fn within(v: &Value, r: &Value) -> bool { v.as_i64().is_some_and(|x| x >= n(&r[0]) && x <= n(&r[1])) }

pub fn zone_problems(z: &Value) -> Vec<&'static str> {
    let (r, shape, mut out) = (&REG["zones"], z["shape"].as_str().unwrap_or(""), vec![]);
    if !r["shapes"].as_array().is_some_and(|l| l.iter().any(|x| x == shape)) { return vec!["shape"]; }
    if shape == "circle" {
        if !matches!((z["lat"].as_i64(), z["lon"].as_i64()), (Some(a), Some(b)) if point_ok(a, b)) { out.push("place"); }
        if !within(&z["radius_m"], &r["circle_m"]) { out.push("size"); }
        return out;
    }
    let count = z["points"].as_array().map_or(0, Vec::len);
    let span = &r[format!("{shape}_points")];
    if (count as i64) < n(&span[0]) || count as i64 > n(&span[1]) { out.push("points"); }
    let Some(pts) = places(z).filter(|l| l.iter().all(|p| point_ok(p.0, p.1))) else { out.push("place"); return out };
    if shape == "corridor" {
        if !within(&z["width_m"], &r["corridor_width_m"]) { out.push("size"); }
        if pts.windows(2).any(|w| (w[1].0 - w[0].0).abs().max(lon_diff(w[0].1, w[1].1).abs()) > n(&r["corridor_leg_udeg"])) { out.push("leg_too_long"); }
    }
    out
}

fn in_polygon(p: Place, pts: &[Place]) -> bool {
    let here = lon_diff(pts[0].1, p.1);
    let rel: Vec<(i128, i128)> = pts.iter().map(|q| ((q.0 - p.0) as i128, (lon_diff(pts[0].1, q.1) - here) as i128)).collect();
    let mut inside = false;
    for i in 0..rel.len() {
        let ((y1, x1), (y2, x2)) = (rel[i], rel[(i + 1) % rel.len()]);
        let cross = x1 * y2 - x2 * y1;
        if cross == 0 && x1.min(x2) <= 0 && 0 <= x1.max(x2) && y1.min(y2) <= 0 && 0 <= y1.max(y2) { return true; }
        if (y1 > 0) != (y2 > 0) && (cross > 0) == (y2 > y1) { inside = !inside; }
    }
    inside
}

/// Millimetres from a place to the nearest point of a line (a planned route or a corridor). None for a line of fewer than two places.
pub fn off_line_mm(p: Place, pts: &[Place]) -> Option<i64> {
    let c = cos_lat(p.0);
    let rel: Vec<(i128, i128)> = pts.iter().map(|q| (lon_diff(p.1, q.1) as i128 * c / (ONE / 1000), (q.0 - p.0) as i128 * 1000)).collect();
    let best = rel.windows(2).map(|w| {
        let ((x1, y1), (x2, y2)) = (w[0], w[1]);
        let (dx, dy) = (x2 - x1, y2 - y1);
        let length = dx * dx + dy * dy;
        if length == 0 { return isqrt(x1 * x1 + y1 * y1); }
        let t = (-(x1 * dx + y1 * dy)).clamp(0, length);
        let (nx, ny) = (x1 + t * dx / length, y1 + t * dy / length);
        isqrt(nx * nx + ny * ny)
    }).min()?;
    Some((best * (R_MM * PI / 180_000_000) / (1000 * ONE)) as i64)
}

/// Whether a place is in a zone that zone_problems found nothing wrong with. A broken zone holds nothing.
pub fn in_zone(p: Place, z: &Value) -> bool {
    match z["shape"].as_str() {
        Some("circle") => distance_mm(p, (n(&z["lat"]), n(&z["lon"]))) <= n(&z["radius_m"]) * 1000,
        Some("polygon") => places(z).is_some_and(|l| l.len() > 2 && in_polygon(p, &l)),
        _ => places(z).and_then(|l| off_line_mm(p, &l)).is_some_and(|mm| mm <= n(&z["width_m"]) * 500),
    }
}

/// What a unit did at a zone: entered, left, stayed_too_long. The first confirmed state is a start, not an entry.
pub fn zone_moves(kept: &[Kept], zone: &Value, max_stay_s: Option<i64>) -> Vec<(&'static str, i64)> {
    let r = &REG["zones"];
    let (mut state, mut since, mut told, mut out) = (None, 0, false, vec![]);
    let (mut seen, mut seen_t, mut times) = (None, 0, 0);
    for x in kept.iter().filter(|x| x.state == "ok" && x.fix.acc_m <= n(&r["accuracy_m"])) {
        let here = in_zone(x.fix.at(), zone);
        if seen == Some(here) { times += 1; } else { (seen, seen_t, times) = (Some(here), x.fix.t, 1); }
        if state != Some(here) && times >= n(&r["confirm_fixes"]) {
            if state.is_some() { out.push((if here { "entered" } else { "left" }, seen_t)); }
            (state, since, told) = (Some(here), seen_t, false);
        }
        if state == Some(true) && here && !told && max_stay_s.is_some_and(|m| x.fix.t - since > m) { out.push(("stayed_too_long", x.fix.t)); told = true; }
    }
    out
}

// ---- trips
fn speed(prev: Option<&Fix>, x: &Fix) -> i64 {
    if let Some(v) = x.speed_mms { return v; }
    let Some(p) = prev else { return 0 };
    let d = distance_mm(p.at(), x.at());
    if d <= (p.acc_m + x.acc_m) * 1000 { 0 } else { d / (x.t - p.t).max(1) }          // no more than the positions' own error: standing still
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Trip { pub start: i64, pub end: i64, pub distance_m: i64, pub duration_s: i64, pub stopped_s: i64, pub stops: i64, pub idle_s: i64, pub gaps: i64, pub top_mms: i64, pub open: bool }
#[derive(Clone, Copy, Default)]
struct Mark { t: i64, mm: i64, stopped: i64, stops: i64, idle: i64, gaps: i64, top: i64 }
struct Run { start: i64, mark: Mark, mm: i64, gaps: i64, idle: i64, still: bool }

fn close(r: &Run, open: bool) -> Trip {
    let m = r.mark;
    Trip { start: r.start, end: m.t, distance_m: half_up(m.mm), duration_s: m.t - r.start, stopped_s: m.stopped, stops: m.stops, idle_s: m.idle, gaps: m.gaps, top_mms: m.top, open }
}

/// Trips from positions. A gap is counted and never filled in.
pub fn trips(kept: &[Kept], kind: &str) -> Vec<Trip> {
    let (r, mv) = (&REG["trips"], n(&REG["kinds"][kind]["move_mms"]));
    let (mut out, mut trip, mut run, mut first): (Vec<Trip>, Option<Run>, i64, Mark) = (vec![], None, 0, Mark::default());
    let (mut prev, mut anchor): (Option<&Fix>, Option<Place>) = (None, None);
    for x in kept.iter().filter(|x| x.state == "ok").map(|x| &x.fix) {
        let v = speed(prev, x);
        let moving = v >= mv;
        let step = if moving { anchor.map_or(0, |a| distance_mm(a, x.at())) } else { 0 };
        if trip.as_ref().is_some_and(|t| x.t - t.mark.t >= n(&r["end_still_s"]) && (!moving || t.still)) { out.push(close(&trip.take().unwrap(), false)); run = 0; }
        if let Some(t) = trip.as_mut() {
            let before = prev.map_or(x.t, |p| p.t);
            let gap = x.t - before > n(&r["gap_s"]);
            t.mm += step;
            t.gaps += gap as i64;
            if x.engine_on && !moving && !gap { t.idle += x.t - before; }
            if moving {
                let m = t.mark;
                let pause = if t.still { before - m.t } else { 0 };
                let stop = pause >= n(&r["stop_s"]);
                t.mark = Mark { t: x.t, mm: t.mm, stopped: m.stopped + if stop { pause } else { 0 }, stops: m.stops + stop as i64, idle: t.idle, gaps: t.gaps, top: m.top.max(v) };
            }
            t.still = !moving;
        } else if moving {
            run += 1;
            first = if run == 1 { Mark { t: x.t, top: v, ..Mark::default() } } else { Mark { mm: first.mm + step, top: first.top.max(v), ..first } };
            if run >= n(&r["start_fixes"]) { trip = Some(Run { start: first.t, mark: Mark { t: x.t, ..first }, mm: first.mm, gaps: 0, idle: 0, still: false }); }
        } else { run = 0; }
        if moving { anchor = Some(x.at()); }
        prev = Some(x);
    }
    out.extend(trip.map(|t| close(&t, true)));
    out
}

/// Every time the engine ran while the unit stood still for at least a stop's length: (from, seconds).
pub fn idling(kept: &[Kept], kind: &str) -> Vec<(i64, i64)> {
    let (r, mv) = (&REG["trips"], n(&REG["kinds"][kind]["move_mms"]));
    let (mut out, mut start, mut prev): (Vec<(i64, i64)>, Option<i64>, Option<&Fix>) = (vec![], None, None);
    for x in kept.iter().filter(|x| x.state == "ok").map(|x| Some(&x.fix)).chain([None]) {
        let gap = matches!((x, prev), (Some(x), Some(p)) if x.t - p.t > n(&r["gap_s"]));
        let on = x.is_some_and(|x| x.engine_on && speed(prev, x) < mv);
        if let (Some(s), Some(p)) = (start, prev) { if !on || gap { if p.t - s >= n(&r["stop_s"]) { out.push((s, p.t - s)); } start = None; } }
        if on && start.is_none() { start = x.map(|x| x.t); }
        prev = x;
    }
    out
}

// ---- how often, battery and silence
/// Seconds until the next report of a phone or tracker.
pub fn report_every(tier: &str, moving: bool, battery: Option<i64>, sos: bool) -> i64 {
    let (r, b) = (&REG["report"], &REG["battery"]["warn_percent"]);
    if sos { return r["moving_s"].as_object().map_or(1, |m| m.values().map(n).min().unwrap_or(1)); }
    let s = if moving { r["moving_s"][tier].as_i64().unwrap_or_else(|| n(&r["moving_s"]["free"])) } else { n(&r["still_s"]) };
    match battery {
        Some(p) if p <= n(&b[1]) => s.max(n(&r["very_low_battery_s"])),
        Some(p) if p <= n(&b[0]) => s * n(&r["low_battery_times"]),
        _ => s,
    }
}
/// What a new battery reading asks for. Each is said once on the way down.
pub fn battery_says(before: Option<i64>, now: i64) -> Option<&'static str> {
    let (b, was) = (&REG["battery"], before.unwrap_or(101));
    let levels = [(n(&b["last_message_percent"]), "last_message"), (n(&b["warn_percent"][1]), "warn_10"), (n(&b["warn_percent"][0]), "warn_20")];
    levels.into_iter().find(|(l, _)| now <= *l).filter(|(l, _)| *l < was).map(|(_, w)| w)
}
pub fn silence(last_t: i64, every_s: i64, now: i64, last_battery: Option<i64>) -> &'static str {
    let b = &REG["battery"];
    if now - last_t < n(&b["silent_min_s"]).max(n(&b["silent_times"]) * every_s) { "reporting" }
    else if last_battery.is_some_and(|p| p <= n(&b["last_message_percent"])) { "battery" } else { "silent" }
}

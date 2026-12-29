//! Finding lost things for LynkGuard on a phone that chose to help, and the warning when a stranger's tag goes along with its person: the
//! port of core/finder.py and of the phone's side of services/finder.py (contract/vectors/finder.v1.json). What the phone remembers of
//! a tag stays on it. A place leaves it only locked for the tag's owner, only after ten minutes, and never when the tag moved along.
use crate::location::distance_mm;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::BTreeMap;
use std::sync::LazyLock;

static RULES: LazyLock<Value> = LazyLock::new(|| serde_json::from_str::<Value>(include_str!("../../../catalog/protection.v1.json")).expect("protection register")["finder"].clone());
static TAG: LazyLock<Value> = LazyLock::new(|| serde_json::from_str::<Value>(include_str!("../../../catalog/move-automations.v1.json")).expect("automation register")["tag"].clone());
fn rule(k: &str) -> i64 { RULES[k].as_i64().expect("a finder rule") }
fn tag(k: &str) -> i64 { TAG[k].as_i64().expect("a tag rule") }

#[derive(Clone, Copy, Debug, PartialEq, Deserialize, Serialize)]
pub struct Fix { pub t: i64, pub lat: i64, pub lon: i64, pub acc_m: i64 }
/// A place its person marked as their own: nothing is sent from near it.
#[derive(Clone, Copy, Debug, PartialEq, Deserialize, Serialize)]
pub struct Own { pub lat: i64, pub lon: i64, pub m: i64 }
/// What the phone remembers of one tag, for itself only.
#[derive(Clone, Copy, Debug, PartialEq, Deserialize, Serialize)]
pub struct Along { pub since: i64, pub t: i64, pub lat: i64, pub lon: i64, pub places: i64 }
#[derive(Clone, Debug, PartialEq, Deserialize, Serialize)]
pub struct Waiting { pub id: String, pub t: i64, pub number: String, #[serde(rename = "box")] pub sealed: String }

fn metres(a: (i64, i64), b: (i64, i64)) -> i64 { (distance_mm(a, b) + 500) / 1000 }

/// Whether this phone sends what it heard: "yes", or the first reason why not.
#[allow(clippy::too_many_arguments)]
pub fn helps(on: bool, apart: bool, follows: bool, fix: Option<&Fix>, battery: Option<i64>, own: &[Own], now: i64) -> &'static str {
    if !on { return "off"; }
    if !apart { return "with_its_owner"; }
    if follows { return "travels_with_me"; }
    if battery.is_some_and(|b| b < rule("battery_min")) { return "battery"; }
    let Some(f) = fix.filter(|f| f.acc_m <= rule("acc_max_m") && (0..=60).contains(&(now - f.t))) else { return "no_position" };
    if own.iter().any(|p| metres((f.lat, f.lon), (p.lat, p.lon)) <= p.m + f.acc_m) { "own_place" } else { "yes" }
}

/// What to remember of a tag now, and whether it is "still", "moves" with this phone, or "travels" with its person.
pub fn goes_along(had: Option<&Along>, t: i64, lat: i64, lon: i64) -> (Along, &'static str) {
    let new = Along { since: t, t, lat, lon, places: 1 };
    let now = match had.filter(|h| (0..=rule("old_s")).contains(&(t - h.t))) {
        Some(h) if metres((h.lat, h.lon), (lat, lon)) >= tag("min_apart_m") => Along { since: h.since, places: h.places + 1, ..new },
        Some(h) => Along { t, ..*h },
        None => new,
    };
    let long = now.t - now.since >= tag("min_s");
    (now, if now.places >= tag("min_places") && long { "travels" } else if now.places > 1 { "moves" } else { "still" })
}

/// Nothing older than a day, and the newest when there are too many.
pub fn queue(mut waiting: Vec<Waiting>, now: i64) -> Vec<Waiting> {
    waiting.retain(|w| (0..=rule("old_s")).contains(&(now - w.t)));
    waiting.sort_by(|a, b| (a.t, &a.id).cmp(&(b.t, &b.id)));
    let over = waiting.len().saturating_sub(rule("queue_max") as usize);
    waiting.drain(..over);
    waiting
}

#[derive(Clone, Debug, Default, Deserialize, Serialize)]
pub struct Helper {
    pub on: bool, own: Vec<Own>, waiting: Vec<Waiting>, last: BTreeMap<String, i64>, along: BTreeMap<String, Along>,
    /// The tag its person was warned of. The phone helps nobody until `looked_into`.
    pub warned: Option<String>,
}

impl Helper {
    /// The person's own switch. Off throws away what still waited; the warning about strange tags goes on.
    pub fn turn(&mut self, on: bool) { self.on = on; if !on { self.waiting.clear(); self.last.clear(); } }
    pub fn own_place(&mut self, p: Own) -> bool {
        let r = &RULES["private_m"];
        let ok = p.m >= r[0].as_i64().unwrap_or(0) && p.m <= r[1].as_i64().unwrap_or(0) && p.lat.abs() <= 90_000_000 && p.lon.abs() <= 180_000_000;
        if ok { self.own.push(p); }
        ok
    }
    pub fn forget_places(&mut self) { self.own.clear(); }

    /// For the person whose phone it is, also when they do not help.
    pub fn notice(&mut self, number: &str, apart: bool, fix: Option<&Fix>) -> &'static str {
        let Some(f) = fix.filter(|f| apart && f.acc_m <= rule("acc_max_m")) else { return "still" };
        self.along.retain(|_, a| f.t - a.t <= rule("old_s"));
        let (now, how) = goes_along(self.along.get(number), f.t, f.lat, f.lon);
        self.along.insert(number.into(), now);
        if how != "still" { self.waiting.retain(|w| w.number != number); }
        if how == "travels" { self.warned = Some(number.into()); self.waiting.clear(); }
        how
    }
    /// The person found the tag, knows whose it is or reported it.
    pub fn looked_into(&mut self) { self.warned = None; self.along.clear(); }

    /// A tag was heard: its number, and the key it calls out to lock a place with. "yes" means it waits on this phone.
    #[cfg(not(target_arch = "wasm32"))]
    pub fn heard(&mut self, number: &str, key: &[u8; 32], apart: bool, fix: Option<&Fix>, battery: Option<i64>, now: i64) -> &'static str {
        if number.len() != 32 || !number.bytes().all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b)) { return "not_a_tag"; }
        let follows = self.notice(number, apart, fix) != "still" || self.warned.is_some();
        let why = helps(self.on, apart, follows, fix, battery, &self.own, now);
        let Some(f) = fix.filter(|_| why == "yes") else { return why };
        self.last.retain(|_, t| now - *t < rule("again_s"));
        if self.last.contains_key(number) { return "just_sent"; }
        let mut plain = json!({"t": f.t, "lat": f.lat, "lon": f.lon, "acc_m": f.acc_m}).to_string();
        while plain.len() < 128 { plain.push(' '); }                            // one length, so a length says nothing
        let Some(sealed) = crate::keys::seal(plain.as_bytes(), key) else { return "not_a_tag" };
        self.last.insert(number.into(), now);
        self.waiting.push(Waiting { id: crate::keys::name(), t: now, number: number.into(), sealed: hex::encode(sealed) });
        "yes"
    }
    /// What may leave now, on a line that carries no account: whatever waited its ten minutes.
    pub fn to_send(&mut self, now: i64) -> Vec<Waiting> {
        self.waiting = queue(std::mem::take(&mut self.waiting), now);
        self.waiting.iter().filter(|w| now - w.t >= rule("hold_s")).cloned().collect()
    }
    pub fn sent(&mut self, ids: &[String]) { self.waiting.retain(|w| !ids.contains(&w.id)); }
    pub fn waiting(&self) -> usize { self.waiting.len() }
}

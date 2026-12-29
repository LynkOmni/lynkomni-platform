//! One device in LynkMesh: the port of ts/src/meshlive.ts for the phone apps, held to contract/vectors/mesh-device.v1.json. It shares
//! records with devices of the same business and place, carries sealed packets for others to the cloud, and brings the cloud's signed
//! answers back. Nothing here marks anything accepted by itself: only an answer the cloud signed does that.
use crate::mesh::{self as m, REG};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::{BTreeMap, BTreeSet};

#[derive(Clone, Debug, Default, PartialEq, Deserialize, Serialize)]
pub struct Signed { pub text: String, pub sig: String }

/// Keys and signatures: `keys::PhoneKeys` in the apps.
pub trait Keys {
    fn signed(&self, s: &Signed) -> bool;
    fn seal_area(&self, area: &str, set: i64, text: &str) -> Option<String>;
    fn open_area(&self, area: &str, set: i64, sealed: &str) -> Option<String>;
    fn for_cloud(&self, text: &str) -> Option<String>;
    /// Takes the new keys from the box the cloud sealed for this device; false when there is none for it.
    fn learn(&mut self, area_box: &str) -> bool;
    fn print(&self, piece: &[u8]) -> String;
}

#[derive(Clone, Debug, PartialEq, Deserialize, Serialize)]
pub struct Share { pub dev: String, pub n: i64, pub area: String, pub set: i64, pub sealed: String }
#[derive(Clone, Debug, PartialEq, Deserialize, Serialize)]
pub struct Packet { pub id: String, pub kind: String, pub made: i64, pub hops: i64, pub size: i64, pub business: String, pub wire: i64, pub own: bool, pub from: String, pub body: String, pub tokens: i64 }
#[derive(Clone, Debug, PartialEq, Deserialize, Serialize)]
pub struct Hello { pub id: String, pub name: String, pub way: String, pub business: String, pub place: String, pub pass: Signed, pub have: BTreeMap<String, i64>, pub had: BTreeSet<String>, pub answers: Vec<Signed>, pub notice: Option<Signed>, pub online: bool, #[serde(default)] pub to_internet: Option<i64> }
#[derive(Clone, Debug, Default, PartialEq, Deserialize, Serialize)]
pub struct Gift { pub shares: Vec<Share>, pub packets: Vec<Packet> }
#[derive(Clone, Debug, Default, PartialEq, Deserialize, Serialize)]
pub struct Took { pub ok: bool, pub why: Option<String>, pub took: Vec<String>, pub records: i64 }
#[derive(Clone, Debug, PartialEq, Deserialize, Serialize)]
struct Answer { ok: bool, at: i64, signed: Signed }
#[derive(Clone, Debug, PartialEq, Deserialize, Serialize)]
pub struct Heard { pub id: String, pub name: String, pub way: String, pub at: i64, pub same: bool }
#[derive(Clone, Debug, Default, Deserialize, Serialize)]
struct Neighbour { sent: Vec<i64>, wrong: i64, left: Option<i64>, steps: Option<(i64, i64)> }

/// The phone as it is now; the app sets it.
#[derive(Clone, Copy, Debug, Deserialize, Serialize)]
pub struct Phone { pub online: bool, pub battery: i64, pub charging: bool, pub carry: bool }
impl Default for Phone { fn default() -> Self { Phone { online: false, battery: 100, charging: false, carry: true } } }

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct Device {
    pub id: String, name: String, business: String, place: String,
    pass: Signed, key_set: i64, notice: Option<Signed>, pub out: bool, at: i64,
    recs: BTreeMap<String, BTreeMap<i64, Share>>, have: BTreeMap<String, i64>,
    held: BTreeMap<String, Packet>, answers: BTreeMap<String, Answer>, own: BTreeSet<String>, given: BTreeSet<String>,
    day: i64, mobile_used: i64, pub phone: Phone,
    /// For the owner, without blame: ("left_out" or "removed", device).
    pub told: Vec<(String, String)>,
    #[serde(skip)] heard: BTreeMap<String, Heard>,
    #[serde(skip)] near: BTreeMap<String, Neighbour>,
}

fn n(v: &Value) -> i64 { v.as_i64().unwrap_or(0) }
fn first(kind: &str) -> i64 { n(&REG["first"][kind]) }
/// The facts of a packet that the shared rules read.
fn facts(p: &Packet) -> Value { json!({"id": p.id, "kind": p.kind, "made": p.made, "hops": p.hops, "size": p.size, "business": p.business, "wire": p.wire, "own": p.own}) }
fn order(l: &mut [&Packet]) { l.sort_by(|a, b| (first(&a.kind), a.made, &a.id).cmp(&(first(&b.kind), b.made, &b.id))); }

/// A card number typed into a shared note never leaves the device: 13 to 19 digits, with single spaces or dashes, whose check digit fits.
fn card(text: &str) -> bool {
    let c: Vec<char> = text.chars().collect();
    let mut i = 0;
    while i < c.len() {
        let (mut digits, mut j, mut end) = (vec![], i, i);
        while digits.len() < 19 && j < c.len() && c[j].is_ascii_digit() {
            digits.push(c[j].to_digit(10).unwrap_or(0));
            j += 1;
            if j < c.len() && (c[j] == ' ' || c[j] == '-') { j += 1; }
            end = j;
        }
        if digits.len() >= 13 {
            let sum: u32 = digits.iter().rev().enumerate().map(|(k, d)| if k % 2 == 1 { if d * 2 > 9 { d * 2 - 9 } else { d * 2 } } else { *d }).sum();
            if sum % 10 == 0 { return true; }
        }
        i = end.max(i + 1);
    }
    false
}

impl Device {
    /// None when the cloud did not sign this pass for this device.
    pub fn new(id: &str, name: &str, business: &str, place: &str, pass: Signed, keys: &dyn Keys) -> Option<Device> {
        let p: Value = Some(&pass).filter(|p| keys.signed(p)).and_then(|p| serde_json::from_str(&p.text).ok())?;
        if p["dev"] != id || p["business"] != business || p["place"] != place { return None; }
        Some(Device { id: id.into(), name: name.into(), business: business.into(), place: place.into(), key_set: n(&p["key_set"]), pass, notice: None, out: false, at: 0, recs: BTreeMap::new(), have: BTreeMap::new(), held: BTreeMap::new(),
            answers: BTreeMap::new(), own: BTreeSet::new(), given: BTreeSet::new(), day: 0, mobile_used: 0, phone: Phone::default(), told: vec![], heard: BTreeMap::new(), near: BTreeMap::new() })
    }
    /// A fresh pass, asked for by itself whenever the phone has internet.
    pub fn renew(&mut self, pass: Signed, k: &dyn Keys, now: i64) -> bool { let ok = !self.out && self.pass_bad(&pass, &self.id, k, now).is_none(); if ok { self.pass = pass; } ok }

    /// Why this pass is not good here now, or None.
    pub fn pass_bad(&self, p: &Signed, id: &str, k: &dyn Keys, now: i64) -> Option<&'static str> {
        let t: Option<Value> = if k.signed(p) { serde_json::from_str(&p.text).ok() } else { None };
        match t { Some(t) if t["dev"] == id => m::pass_ok(&t, &self.business, &self.place, self.key_set, now), _ => Some("not_signed") }
    }
    pub fn areas(&self, k: &dyn Keys, now: i64) -> Vec<String> {
        if self.out || self.pass_bad(&self.pass, &self.id, k, now).is_some() { return vec![]; }
        serde_json::from_str::<Value>(&self.pass.text).ok().and_then(|t| serde_json::from_value(t["areas"].clone()).ok()).unwrap_or_default()
    }

    // ---- records the place shares
    pub fn write(&mut self, kind: &str, key: &str, value: &Value, k: &dyn Keys, now: i64) -> Result<i64, &'static str> {
        if let Some(why) = m::record_ok(kind, value) { return Err(why); }
        let (area, text) = (REG["records"][kind]["area"].as_str().unwrap_or("").to_string(), value.as_str().map_or_else(|| value.to_string(), str::to_string));
        if !self.areas(k, now).contains(&area) { return Err(if self.out { "removed" } else { "area" }); }
        if key.trim().is_empty() || text.encode_utf16().count() > 500 { return Err("size"); }
        if card(&text) || card(key) { return Err("card"); }
        let at = self.have.get(&self.id).copied().unwrap_or(0) + 1;
        let r = json!({"dev": self.id, "n": at, "at": self.at + 1, "kind": kind, "key": key, "value": value, "seen": self.have});
        let sealed = k.seal_area(&area, self.key_set, &r.to_string()).ok_or("area")?;
        self.at += 1;
        self.keep(Share { dev: self.id.clone(), n: at, area, set: self.key_set, sealed });
        Ok(at)
    }
    fn keep(&mut self, s: Share) { self.have.insert(s.dev.clone(), s.n); self.recs.entry(s.dev.clone()).or_default().insert(s.n, s); }
    fn open_one(s: &Share, k: &dyn Keys) -> Option<Value> {
        let r: Value = serde_json::from_str(&k.open_area(&s.area, s.set, &s.sealed)?).ok()?;
        let kind = r["kind"].as_str()?;
        (r["dev"] == s.dev.as_str() && r["n"] == s.n && m::record_ok(kind, &r["value"]).is_none() && REG["records"][kind]["area"] == s.area.as_str()).then_some(r)
    }
    /// What this device may see of what the place shares.
    pub fn view(&self, k: &dyn Keys, now: i64) -> Vec<Value> {
        let a = self.areas(k, now);
        m::view(&self.recs.values().flat_map(|l| l.values()).filter(|s| a.contains(&s.area)).filter_map(|s| Self::open_one(s, k)).collect::<Vec<_>>())
    }

    // ---- packets for the cloud
    /// Seals the device's own records for the cloud: queued until somebody takes it, then sent, and accepted only on the cloud's answer.
    pub fn batch(&mut self, id: &str, text: &str, kind: &str, k: &dyn Keys, now: i64) -> bool {
        if !matches!(kind, "batch" | "sos" | "alert") || self.own.contains(id) || self.held.contains_key(id) { return false; }
        let Some(body) = k.for_cloud(text) else { return false };
        self.own.insert(id.into());
        self.held.insert(id.into(), Packet { id: id.into(), kind: kind.into(), made: now, hops: 0, size: body.len() as i64, business: self.business.clone(), wire: n(&REG["wire"]), own: true, from: self.id.clone(), body, tokens: n(&REG["packet"]["copies"]) });
        true
    }
    /// The word a screen shows for one of this device's own batches.
    pub fn state(&self, id: &str) -> Option<&'static str> {
        if let Some(a) = self.answers.get(id) { return Some(if a.ok { "accepted" } else { "failed" }); }
        self.held.get(id).filter(|_| self.own.contains(id)).map(|p| if p.tokens < n(&REG["packet"]["copies"]) || self.given.contains(id) { "sent" } else { "queued" })
    }
    fn used_by_others(&self) -> i64 { self.held.values().filter(|p| !p.own).map(|p| p.size).sum() }
    fn take_answer(&mut self, s: &Signed, k: &dyn Keys) -> bool {
        if !k.signed(s) { return false; }
        let Ok(a) = serde_json::from_str::<Value>(&s.text) else { return false };
        let (Some(id), Some(ok)) = (a["id"].as_str(), a["ok"].as_bool()) else { return false };
        if !self.answers.contains_key(id) { self.answers.insert(id.into(), Answer { ok, at: n(&a["at"]), signed: s.clone() }); self.held.remove(id); }
        true
    }
    fn take_notice(&mut self, s: &Signed, k: &mut dyn Keys, now: i64) -> bool {
        if !k.signed(s) { return false; }
        let Ok(x) = serde_json::from_str::<Value>(&s.text) else { return false };
        if x["business"] != self.business.as_str() || x["place"] != self.place.as_str() || n(&x["key_set"]) <= self.key_set { return true; }
        self.notice = Some(s.clone());
        self.key_set = n(&x["key_set"]);
        let pass: Option<Signed> = serde_json::from_value(x["passes"][&self.id].clone()).ok();
        match pass.filter(|p| k.learn(x["boxes"][&self.id].as_str().unwrap_or("")) && self.pass_bad(p, &self.id, k, now).is_none()) {
            Some(p) => self.pass = p,
            None => { self.out = true; self.told.push(("removed".into(), self.id.clone())); }
        }
        true
    }
    /// News of new keys comes before anything else in a meeting; also straight from the cloud.
    pub fn hear(&mut self, s: Option<&Signed>, from: &str, k: &mut dyn Keys, now: i64) { if let Some(s) = s { if !self.take_notice(s, k, now) { self.bad(from, now); } } }
    pub fn notice(&self) -> Option<&Signed> { self.notice.as_ref() }
    /// Old packets of others go; the device's own stay until the cloud answers, however long that takes.
    pub fn tidy(&mut self, now: i64) {
        self.held.retain(|_, p| p.own || now - p.made < m::live_s(&p.kind));
        let own = &self.own;
        self.answers.retain(|id, a| own.contains(id) || now - a.at < n(&REG["packet"]["live_s"]));
    }

    // ---- meeting another device
    fn bad(&mut self, from: &str, now: i64) {
        let x = self.near.entry(from.into()).or_default();
        x.wrong += 1;
        if m::guard(0, x.wrong, None, now) == "leave_out" { (x.left, x.wrong) = (Some(now), 0); self.told.push(("left_out".into(), from.into())); }
    }
    fn may(&mut self, from: &str, now: i64) -> &'static str {
        let x = self.near.entry(from.into()).or_default();
        x.sent.retain(|t| now - t < 60);
        m::guard(x.sent.len() as i64, x.wrong, x.left, now)
    }
    /// How many steps away the internet is, from what neighbours said in the last minutes: 0 for a device that has it, None when nobody
    /// near knows a way.
    pub fn to_internet(&self, now: i64) -> Option<i64> {
        if self.phone.online { return Some(0); }
        self.near.values().filter_map(|x| x.steps).filter(|x| now - x.1 < n(&REG["near"]["gone_s"])).map(|x| x.0 + 1).filter(|x| *x <= n(&REG["packet"]["hops"])).min()
    }
    /// Everything a neighbour is told first: the device's own name, never a person's, and never where it is.
    pub fn hello(&self, way: &str, now: i64) -> Hello {
        Hello { id: self.id.clone(), name: self.name.clone(), way: way.into(), business: self.business.clone(), place: self.place.clone(), pass: self.pass.clone(), have: self.have.clone(), had: self.held.keys().cloned().collect(),
            answers: self.answers.values().map(|a| a.signed.clone()).collect(), notice: self.notice.clone(), online: self.phone.online, to_internet: self.to_internet(now) }
    }
    fn same(&self, h: &Hello, k: &dyn Keys, now: i64) -> bool { h.business == self.business && h.place == self.place && !self.out && self.pass_bad(&h.pass, &h.id, k, now).is_none() }

    /// What this device gives to a neighbour now, within the bytes there is time for.
    pub fn offer(&self, h: &Hello, mut budget: i64, k: &dyn Keys, now: i64) -> Gift {
        let nearer = h.to_internet.is_some_and(|x| self.to_internet(now).is_none_or(|here| x < here));
        let ask: Vec<&Packet> = self.held.values().filter(|p| !h.had.contains(&p.id) && p.from != h.id && (p.kind == "sos" || p.tokens > 1 || h.online || nearer)).collect();
        let (urgent, later): (Vec<&Packet>, Vec<&Packet>) = ask.iter().partition(|p| first(&p.kind) < first("record"));
        let fit = |l: &[&Packet], budget: i64| m::fits(&l.iter().map(|p| facts(p)).collect::<Vec<_>>(), &h.way, budget);
        let mut picked: BTreeSet<String> = fit(&urgent, budget).into_iter().collect();
        budget -= urgent.iter().filter(|p| picked.contains(&p.id)).map(|p| p.size).sum::<i64>();
        let mut shares = vec![];
        if self.same(h, k, now) {
            for (dev, from, to) in m::missing(&h.have, &self.have) {
                for i in from..=to {
                    let Some(s) = self.recs.get(&dev).and_then(|l| l.get(&i)).filter(|s| s.sealed.len() as i64 <= budget) else { break };
                    budget -= s.sealed.len() as i64;
                    shares.push(s.clone());
                }
            }
        }
        picked.extend(fit(&later, budget));
        let mut go: Vec<&Packet> = ask.into_iter().filter(|p| picked.contains(&p.id)).collect();
        order(&mut go);
        let packets = go.into_iter().map(|p| Packet { own: false, from: self.id.clone(), hops: p.hops + 1, tokens: if p.kind == "sos" { p.tokens } else { (p.tokens / 2).max(1) }, ..p.clone() }).collect();
        Gift { shares, packets }
    }

    /// Takes what a neighbour gives. Answers which packets it took, so the giver counts exactly those.
    pub fn take(&mut self, h: &Hello, g: &Gift, k: &mut dyn Keys, now: i64) -> Took {
        let w = self.may(&h.id, now);
        if w != "ok" { return Took { why: Some(w.into()), ..Took::default() }; }
        self.near.entry(h.id.clone()).or_default().sent.extend(std::iter::repeat_n(now, g.packets.len().max(1)));
        let (mut out, mut wrong) = (Took { ok: true, ..Took::default() }, 0);
        if let Some(s) = h.notice.as_ref().filter(|s| self.notice.as_ref().map(|m| &m.sig) != Some(&s.sig)) { self.take_notice(s, k, now); }
        for a in &h.answers { if !self.take_answer(a, k) { wrong += 1; } }
        let same = self.same(h, k, now);
        self.heard.insert(h.id.clone(), Heard { id: h.id.clone(), name: h.name.clone(), way: h.way.clone(), at: now, same });
        self.near.entry(h.id.clone()).or_default().steps = h.to_internet.map(|x| (x, now));
        if same {
            let areas = self.areas(k, now);
            for s in &g.shares {
                if s.n != self.have.get(&s.dev).copied().unwrap_or(0) + 1 { continue; }
                if areas.contains(&s.area) {
                    let Some(r) = Self::open_one(s, k) else { wrong += 1; break };
                    self.at = self.at.max(n(&r["at"]));
                }
                self.keep(s.clone());
                out.records += 1;
            }
        }
        for p in &g.packets {
            if p.size != p.body.len() as i64 || REG["first"].get(&p.kind).is_none() { wrong += 1; continue; }
            if self.answers.contains_key(&p.id) { continue; }
            let dev = json!({"business": self.business, "carry": self.phone.carry, "battery": self.phone.battery, "charging": self.phone.charging, "used": self.used_by_others(), "held": if self.held.contains_key(&p.id) { vec![&p.id] } else { vec![] }});
            let mut why = m::pass_on(&facts(p), &dev, now);
            if why == Some("full") {
                let others: Vec<Value> = self.held.values().filter(|x| !x.own).map(facts).collect();
                if let Some(drop) = m::make_room(&others, p.size, None).filter(|d| d.iter().filter_map(|id| self.held.get(id)).map(|x| first(&x.kind)).min().is_some_and(|least| first(&p.kind) < least)) {
                    for id in drop { self.held.remove(&id); }
                    why = None;
                }
            }
            if why.is_none() { self.held.insert(p.id.clone(), Packet { own: false, ..p.clone() }); out.took.push(p.id.clone()); }
        }
        for _ in 0..wrong { self.bad(&h.id, now); }
        out
    }
    /// The giver counts what was really taken.
    pub fn gave(&mut self, took: &[String]) {
        for id in took { if let Some(p) = self.held.get_mut(id) { self.given.insert(id.clone()); if p.kind != "sos" { p.tokens = (p.tokens - p.tokens / 2).max(1); } } }
    }

    // ---- the cloud
    /// What goes up now, most urgent first, within what the owner allows of the phone's mobile data. The app sends each and hands the
    /// cloud's word to `answered`.
    pub fn to_upload(&mut self, net: &str, now: i64) -> Vec<Packet> {
        if now / 86_400 != self.day { (self.day, self.mobile_used) = (now / 86_400, 0); }
        let mut l: Vec<&Packet> = self.held.values().collect();
        order(&mut l);
        let mut used = self.mobile_used;
        let out: Vec<Packet> = l.into_iter().filter(|p| { let ok = m::upload_ok(net, p.size, p.own || p.kind == "sos", used); if ok && net == "mobile" && !p.own { used += p.size; } ok }).cloned().collect();
        self.mobile_used = used;
        for p in out.iter().filter(|p| p.own) { self.given.insert(p.id.clone()); }
        out
    }
    /// The cloud's signed word on a packet, or None when it could not read this copy: a copy that helps nobody goes, the maker's own stays.
    pub fn answered(&mut self, id: &str, word: Option<&Signed>, k: &dyn Keys) -> bool {
        match word { Some(s) => self.take_answer(s, k), None => { if self.held.get(id).is_some_and(|p| !p.own) { self.held.remove(id); } false } }
    }

    // ---- for the screen
    /// Nearby devices by the name the owner gave each: (name, way, "here" or "quiet", same place).
    pub fn nearby(&self, now: i64) -> Vec<(String, String, &'static str, bool)> {
        let mut l: Vec<_> = self.heard.values().map(|x| (x.name.clone(), x.way.clone(), m::near(x.at, now), x.same)).filter(|x| x.2 != "gone").collect();
        l.sort();
        l
    }
    /// What is still waiting: (own, age of the oldest in seconds, carried for others, bytes carried).
    pub fn health(&self, now: i64) -> (usize, i64, usize, i64) {
        let mine: Vec<_> = self.held.values().filter(|p| self.own.contains(&p.id)).collect();
        (mine.len(), mine.iter().map(|p| now - p.made).max().unwrap_or(0), self.held.len() - mine.len(), self.used_by_others())
    }
    /// The key set in use, and the devices of this place it knows of: those whose records it has and those it met.
    pub fn key_set(&self) -> i64 { self.key_set }
    pub fn known(&self) -> Vec<String> { self.have.keys().cloned().chain(self.heard.values().filter(|x| x.same).map(|x| x.id.clone())).collect::<BTreeSet<_>>().into_iter().collect() }
    pub fn holds(&self) -> Vec<&str> { self.held.keys().map(String::as_str).collect() }
    pub fn have(&self) -> &BTreeMap<String, i64> { &self.have }
    pub fn save(&self) -> String { serde_json::to_string(self).expect("plain data") }
    /// After the app was closed. Neighbours are met again from the start.
    pub fn open(saved: &str) -> Option<Device> { serde_json::from_str(saved).ok() }
}

/// A file on its way between devices, in pieces that are each checked. Only what came whole and right is kept.
#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct Pieces { prints: Vec<String>, got: BTreeMap<i64, Vec<u8>> }
impl Pieces {
    pub fn new(size: i64, prints: Vec<String>) -> Option<Pieces> { (m::pieces(size)? == prints.len() as i64).then_some(Pieces { prints, got: BTreeMap::new() }) }
    pub fn take(&mut self, i: i64, piece: &[u8], k: &dyn Keys) -> bool { let ok = usize::try_from(i).ok().and_then(|i| self.prints.get(i)).is_some_and(|p| *p == k.print(piece)); if ok { self.got.insert(i, piece.into()); } ok }
    pub fn held(&self) -> std::collections::HashSet<i64> { self.got.keys().copied().collect() }
    pub fn whole(&self) -> Option<Vec<u8>> { (self.got.len() == self.prints.len()).then(|| self.got.values().flatten().copied().collect()) }
}

//! What a phone keeps while it is in a pocket: LynkMotion's background tracking, the same on Android and iOS. The app only switches the
//! sensor on and off as `plan` says, hands each reading in, and sends what `next` gives. Nothing is kept unless the rules of
//! catalog/location.v1.json allow it at that moment: a worker's own yes and their shift, never a child, never off shift.
//!
//! `save` holds positions, so the app keeps it only in its encrypted database (SQLCipher).
use crate::location::{self as l, Facts, Fix};
use crate::send;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

/// Numbers set aside at a time, so that a phone switched off without warning never gives a number twice.
const AHEAD: i64 = 100;

#[derive(Clone, Copy, Debug, Default, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Allowed { #[default] No, WhileOpen, Always }

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Plan {
    /// Whether the app keeps the sensor on.
    pub on: bool,
    /// Seconds until the next reading is wanted.
    pub every_s: i64,
    /// "yes", or why nothing is kept: the screen says it in the person's language.
    pub why: &'static str,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct Recorder {
    device: String, subject: String, kind: String, tier: String,
    consent: bool, on_shift: bool, owned: bool, share_on: bool,
    allowed: Allowed, app_open: bool,
    battery: Option<i64>, sos: bool, moving: bool,
    seq: i64, seq_kept: i64, last_t: Option<i64>, last: Option<(i64, i64, i64)>,
    waiting: Vec<Value>, let_go: i64,
}

impl Recorder {
    /// None for a subject that is never tracked, such as a child, or a kind the register does not know.
    pub fn new(device: &str, subject: &str, kind: &str, tier: &str) -> Option<Recorder> {
        let known = |k: &str, v: &str| l::REG[k][v].is_object();
        if device.is_empty() || !known("subjects", subject) || !known("kinds", kind) || l::may_store(subject, Facts { owned: true, consent: true, on_shift: true, share_on: true, serving: true }) != "yes" { return None; }
        Some(Recorder { device: device.into(), subject: subject.into(), kind: kind.into(), tier: tier.into(), consent: false, on_shift: false, owned: false, share_on: false, allowed: Allowed::No, app_open: false,
            battery: None, sos: false, moving: false, seq: 0, seq_kept: 0, last_t: None, last: None, waiting: vec![], let_go: 0 })
    }
    /// After the app was closed by the phone, by the person or by an empty battery. Numbers that were set aside are skipped, never used twice.
    pub fn open(saved: &str) -> Option<Recorder> {
        let mut r: Recorder = serde_json::from_str(saved).ok()?;
        r.seq = r.seq_kept;
        r.app_open = false;
        Some(r)
    }
    pub fn save(&self) -> String { serde_json::to_string(self).expect("plain data") }
    /// The app saves at once when this says so, and otherwise when it is idle.
    pub fn save_now(&mut self) -> bool { if self.seq + AHEAD / 2 > self.seq_kept { self.seq_kept = self.seq + AHEAD; true } else { false } }

    fn facts(&self) -> Facts { Facts { owned: self.owned, consent: self.consent, on_shift: self.on_shift, share_on: self.share_on, serving: false } }
    fn why(&self) -> &'static str {
        match (l::may_store(&self.subject, self.facts()), self.allowed) {
            ("yes", Allowed::No) => "phone_refused",
            ("yes", Allowed::WhileOpen) if !self.app_open => "only_while_open",
            (w, _) => w,
        }
    }
    pub fn plan(&self) -> Plan {
        let why = self.why();
        let on = why == "yes";
        Plan { on, every_s: if on { l::report_every(&self.tier, self.moving, self.battery, self.sos) } else { 0 }, why }
    }

    /// The person's own yes. Taking it back also deletes what still waits on the phone, except a call for help.
    pub fn agree(&mut self, yes: bool) { self.consent = yes; if !yes { self.on_shift = false; self.forget(); } }
    /// A shift starts only after the person's yes. What was kept during it still goes after it ended.
    pub fn shift(&mut self, on: bool) -> bool { self.on_shift = on && self.consent; self.rest(); self.on_shift == on }
    /// The business's own thing, or a share the person switched on. Without it the waiting positions go too.
    pub fn hold(&mut self, owned: bool, share_on: bool) { self.owned = owned; self.share_on = share_on; if self.subject != "worker" && self.why_not() { self.forget(); } }
    pub fn phone(&mut self, allowed: Allowed, app_open: bool) { self.allowed = allowed; self.app_open = app_open; self.rest(); }
    fn why_not(&self) -> bool { l::may_store(&self.subject, self.facts()) != "yes" }
    fn rest(&mut self) { if self.why() != "yes" { self.moving = false; self.last = None; } }
    fn forget(&mut self) { self.waiting.retain(|x| x["kind"] == "sos"); self.moving = false; self.last = None; }

    fn put(&mut self, kind: &str, t: i64, mut x: Value) -> i64 {
        self.seq += 1;
        x["seq"] = json!(self.seq);
        x["t"] = json!(t);
        x["kind"] = json!(kind);
        self.waiting.push(x);
        self.let_go += send::let_go(&mut self.waiting, None) as i64;
        self.seq
    }
    fn place(f: &Fix) -> Value {
        let mut x = json!({"lat": f.lat, "lon": f.lon, "acc_m": f.acc_m, "engine_on": f.engine_on});
        if let Some(v) = f.speed_mms { x["speed_mms"] = json!(v); }
        if f.suspect { x["suspect"] = json!(true); }
        x
    }

    /// One reading of the sensor. The number it was kept under, or why it was not kept.
    pub fn read(&mut self, reading: &Value, now: i64) -> Result<i64, &'static str> {
        let why = self.why();
        if why != "yes" { return Err(why); }
        let mut v = reading.clone();
        v["device"] = json!(self.device);
        v["seq"] = json!(self.seq + 1);
        let fix = Fix::read(&v);
        if let Some(why) = l::refuse(fix.as_ref(), now, 86_400) { return Err(why); }
        let x = fix.expect("refuse says so when it is missing");
        if self.last_t.is_some_and(|t| x.t <= t) { return Err("repeated"); }
        // Moving or still sets how often the next reading is wanted; a poor reading never changes it.
        if x.acc_m <= l::REG["fix"]["poor_accuracy_m"].as_i64().unwrap_or(0) {
            let line = l::REG["kinds"][&self.kind]["move_mms"].as_i64().unwrap_or(0);
            self.moving = match (x.speed_mms, self.last, self.last_t) {
                (Some(s), ..) => s >= line,
                (None, Some((lat, lon, acc)), Some(t)) => { let d = l::distance_mm((lat, lon), (x.lat, x.lon)); d > (acc + x.acc_m) * 1000 && d / (x.t - t).max(1) >= line }
                _ => self.moving,
            };
            self.last = Some((x.lat, x.lon, x.acc_m));
        }
        self.last_t = Some(x.t);
        Ok(self.put("position", x.t, Self::place(&x)))
    }

    /// The phone's battery. Near the end it keeps one last report with the last place it had, so its silence is understood.
    pub fn battery(&mut self, percent: i64, now: i64) -> Option<&'static str> {
        if !(0..=100).contains(&percent) { return None; }
        let says = l::battery_says(self.battery, percent);
        self.battery = Some(percent);
        if says == Some("last_message") && self.why() == "yes" { let x = self.newest(); self.put("last_report", now, x); }
        says
    }
    fn newest(&self) -> Value { self.last.map_or(json!({}), |(lat, lon, acc_m)| json!({"lat": lat, "lon": lon, "acc_m": acc_m})) }

    /// A call for help. It needs no shift and is never held back; it carries a place only when the person's own reading is handed in with it.
    pub fn help(&mut self, now: i64, reading: Option<&Value>) -> i64 {
        self.sos = true;
        let x = reading.and_then(|r| { let mut v = r.clone(); v["seq"] = json!(1); Fix::read(&v) }).filter(|f| l::refuse(Some(f), now, 86_400).is_none()).map_or(json!({}), |f| Self::place(&f));
        self.put("sos", now, x)
    }
    pub fn help_over(&mut self) { self.sos = false; }

    /// What goes now by this way, calls for help first and then the oldest. Without a network only what is small and allowed goes.
    pub fn next(&self, way: &str) -> Vec<Value> {
        let can = |k: &str| send::ways(k, &[way.to_string()]).is_some_and(|w| !w.is_empty());
        let (help, rest): (Vec<Value>, Vec<Value>) = self.waiting.iter().filter(|x| can(x["kind"].as_str().unwrap_or("position"))).cloned().partition(|x| x["kind"] == "sos");
        let mut out = send::batch(&help);
        out.extend(send::batch(&rest));
        out.truncate(send::SEND["queue"]["batch"].as_i64().unwrap_or(1) as usize);
        out
    }
    /// The cloud said it has these; only then do they leave the phone.
    pub fn accepted(&mut self, seqs: &[i64]) { self.waiting.retain(|x| !x["seq"].as_i64().is_some_and(|s| seqs.contains(&s))); }
    pub fn waiting(&self) -> usize { self.waiting.len() }
    pub fn let_go(&self) -> i64 { self.let_go }
}

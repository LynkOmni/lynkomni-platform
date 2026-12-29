//! A hard knock while driving, then "Are you OK?", then a call for help when nobody answers: the port of ts/src/crashsense.ts for the
//! phone apps, which go on feeling it with the screen off (cases contract/vectors/crash.v1.json; lines in catalog/protection.v1.json
//! crash). It keeps no place and no reading. The app rings and hands the alarm over; this never calls a rescue service by itself.
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::VecDeque;
use std::sync::LazyLock;

static LINES: LazyLock<Value> = LazyLock::new(|| serde_json::from_str::<Value>(include_str!("../../../catalog/protection.v1.json")).expect("protection register")["crash"].clone());
fn line(k: &str) -> i64 { LINES[k].as_i64().expect("a crash line") }

#[derive(Clone, Copy, Debug, Deserialize, Serialize)]
pub struct Read { pub t: i64, pub pull: i64, pub speed_mms: Option<i64> }
#[derive(Clone, Copy, Debug, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum What { Asking, Fine, Help, Silent }
#[derive(Clone, Debug, PartialEq, Deserialize, Serialize)]
pub struct Ask { pub id: String, pub t: i64, pub until: i64, pub what: What, pub answered: Option<i64>, pub gone: bool, pub later_fine: Option<i64>, pub told_fine: bool }

#[derive(Clone, Debug, Default, Deserialize, Serialize)]
pub struct Knock {
    pub on: bool, pub paused_until: i64, pub asks: Vec<Ask>,
    /// Never kept when the app is put away: a reading stays on the sensor's side.
    #[serde(skip)] reads: VecDeque<Read>,
    #[serde(skip)] hit: Option<i64>,
    n: u32,
}

impl Knock {
    pub fn turn(&mut self, on: bool) { self.on = on; if !on { self.reads.clear(); self.hit = None; } }
    pub fn pause(&mut self, now: i64, minutes: i64) -> bool {
        if minutes < 1 || minutes > line("pause_max_min") { return false; }
        self.paused_until = now + minutes * 60_000;
        self.hit = None;
        true
    }
    pub fn asking(&self) -> Option<&Ask> { self.asks.last().filter(|a| a.what == What::Asking) }

    /// One reading of the sensors. True when it starts to ask.
    pub fn read(&mut self, r: Read) -> bool {
        if !self.on || r.t < self.paused_until || r.t <= self.reads.back().map_or(-1, |x| x.t) { return false; }
        self.reads.push_back(r);
        while self.reads.front().is_some_and(|x| x.t < r.t - line("before_ms")) { self.reads.pop_front(); }
        if self.asks.last().is_some_and(|a| r.t < a.t + line("apart_ms")) { return false; }
        let Some(hit) = self.hit else {
            if r.pull >= line("knock") {
                let mut v: Vec<i64> = self.reads.iter().filter(|x| x.t < r.t).filter_map(|x| x.speed_mms).collect();
                v.sort_unstable();
                if v.get(v.len() / 2).is_some_and(|&m| m >= line("driving_mms")) && !self.fell(r.t) { self.hit = Some(r.t); }
            }
            return false;
        };
        if r.t > hit + line("stand_ms") { self.hit = None; return false; }
        if r.t < hit + line("settle_ms") || !r.speed_mms.is_some_and(|v| v <= line("still_mms")) { return false; }
        self.hit = None;
        self.n += 1;
        self.asks.push(Ask { id: format!("k{}", self.n), t: hit, until: r.t + line("answer_ms"), what: What::Asking, answered: None, gone: false, later_fine: None, told_fine: false });
        true
    }
    /// Nothing pulled at the phone just before: it was in the air, so it fell.
    fn fell(&self, t: i64) -> bool {
        let l: Vec<_> = self.reads.iter().filter(|x| x.t < t && x.t >= t - line("fall_ms")).collect();
        l.len() >= 2 && l.iter().all(|x| x.pull <= line("falling"))
    }
    pub fn answer(&mut self, now: i64, fine: bool) -> bool {
        let Some(a) = self.asks.last_mut().filter(|a| a.what == What::Asking) else { return false };
        a.answered = Some(now);
        a.what = if fine { What::Fine } else { What::Help };
        true
    }
    /// Every second while it asks, also after the app was closed and opened again.
    pub fn tick(&mut self, now: i64) { if let Some(a) = self.asks.last_mut().filter(|a| a.what == What::Asking && now >= a.until) { a.what = What::Silent; } }
    /// After the alarm the person says they are fine. If nothing had left yet, nothing leaves.
    pub fn fine_after_all(&mut self, now: i64) -> bool {
        let Some(a) = self.asks.last_mut().filter(|a| matches!(a.what, What::Silent | What::Help) && a.later_fine.is_none()) else { return false };
        a.later_fine = Some(now);
        if !a.gone { a.what = What::Fine; }
        true
    }
    /// What still has to leave the phone, calls for help first: (id, "help" or "fine").
    pub fn to_send(&self) -> Vec<(String, &'static str)> {
        let help = self.asks.iter().filter(|a| matches!(a.what, What::Silent | What::Help) && !a.gone).map(|a| (a.id.clone(), "help"));
        help.chain(self.asks.iter().filter(|a| a.gone && a.later_fine.is_some() && !a.told_fine).map(|a| (a.id.clone(), "fine"))).collect()
    }
    /// The cloud, or a neighbour on the way to it, has it.
    pub fn sent(&mut self, id: &str, what: &str) { if let Some(a) = self.asks.iter_mut().find(|a| a.id == id) { if what == "help" { a.gone = true } else { a.told_fine = true } } }
}

"""LynkCCTV in the cloud (CCTV UPDATE, blueprint 89; section 9): who hears about an alarm and who is next, cameras and sites that went quiet,
locked video that lost a copy, people who asked about video of themselves, video that was shared, and a monitoring company's time. The numbers
are catalog/cctv.v1.json "alarm" and "cloud_side"; the automations are registered in catalog/automations.v1.json and run by LynkFlow.

The site's own recorder watches, records and decides without the internet (ts/src/camlive.ts, camalarmlive.ts). Here people are told at their
reference in the PII vault. No event carries a picture, a name, a plate, a face or a key. An alarm is something to look at, never an
accusation, and nothing here calls the police, opens a door or closes an alarm by itself."""
import time

from core import checks as CK, power as PW
from core.cctv import REG
from services.camera_cloud import CameraCloud
from services.flow import REGISTER
from services.improvements import Table
from services.tracking import epoch, iso

RULES, WAITS, DAY, TIERS = REG["cloud_side"], REG["alarm"]["answer_s"], 86400, ("free", "plus", "pro", "max")
DOWN = ("offline", "covered", "not_recording")
TELL = {"urgent": "cctv_alarm_urgent", "check": "cctv_alarm_check", "care": "cctv_alarm_care"}


class CctvCloud:
    def __init__(s, flow, platform, stores=()):
        s.f, s.p, db = flow, platform, platform.c.store.db
        s.sites, s.cams, s.alarms, s.asks, s.shares, s.companies, s.days, s.told = (Table(db, f"cctv_{n}") for n in ("sites", "cams", "alarms", "asks", "shares", "companies", "days", "told"))
        s.video = CameraCloud(db, stores, s._video)
        s._now = 0
        platform.c.store.observers.append(s._follow)
        for aid, fn in s.handlers().items():
            flow.handle(aid, fn)
        flow.on_tick.append(s._clock)

    # ---- plumbing ----------------------------------------------------------------------------------------------------------------
    def _plan(s, m, aid):
        return TIERS.index(s.p.billing.tier(m, "lynkcctv")) >= TIERS.index(REGISTER[aid]["min_tier"])

    def _once(s, *key):
        k = "|".join(map(str, key))
        if k in s.told:
            return False
        s.told.put(k, {}); return True

    def _alert(s, m, kind, ref, detail, aid, now):
        s.f.emit(m, "AlertSent", {"kind": kind, "ref": ref, "detail": detail}, aid, now)

    def _write(s, m, kind, who, key, now, facts=None, record=None, lang="en"):
        got = s.p.notifier.notify(kind, who, key, now, facts=facts, record=record, lang=lang, business=m, contacts=("bell", "push", "email"))
        return got["state"] != "duplicate"

    def _desk(s, m, kind, site, key, now, **kw):
        x = s.sites.get(f"{m}|{site}")
        return sum(s._write(m, kind, who, key, now, **kw) for who in (x["desk"] if x else ()))

    def _day_of(s, m, now):
        """The business's own day, in whole days."""
        import datetime
        from zoneinfo import ZoneInfo
        from merchant.automations import _tz
        return (datetime.datetime.fromtimestamp(now, ZoneInfo(_tz(s.p.business, m))).date() - datetime.date(1970, 1, 1)).days

    def _count(s, m, t, what):
        k = f"{m}|{s._day_of(m, t)}"; x = dict(s.days.get(k) or {}); x[what] = x.get(what, 0) + 1; s.days.put(k, x)

    def _mine(s, table, m):
        return [(k.split("|", 1)[1], x) for k, x in list(table.items()) if k.startswith(f"{m}|")]

    # ---- sites -------------------------------------------------------------------------------------------------------------------
    def site(s, m, site, desk, silent=()):
        """Who is called, in the owner's order, and who hears a silent alarm. True when a silent alarm would reach somebody."""
        if not desk or len(set(desk)) != len(desk):
            raise ValueError("at least one person to call, each once")
        k = f"{m}|{site}"; had = s.sites.get(k) or {"heard": None, "quiet": False}
        s.sites.put(k, {**had, "desk": list(desk), "silent": list(silent)})
        return bool(silent)

    def _site(s, m, site):
        x = s.sites.get(f"{m}|{site}")
        if x is None:
            raise ValueError("no site with that id at this business")
        return x

    def heard(s, m, site, now=None, power=None):
        """The recorder on the site said it is there, with what its backup power says (core/power.py); it does so every few minutes while it
        has a network."""
        x = s._site(m, site); x["heard"] = int(time.time() if now is None else now); PW.keep(x, power)
        if x["quiet"]:
            x["quiet"] = False

    # ---- a monitoring company --------------------------------------------------------------------------------------------------------
    def monitoring_on(s, m, site, company, cameras, desk, until=None, now=None):
        """The owner lets a company see chosen cameras until a day; its desk is called before the owner's own people for those cameras."""
        now = int(time.time() if now is None else now); s._site(m, site)
        if not cameras or not desk or (until is not None and until <= now):
            raise ValueError("chosen cameras, somebody at the company, and a day that is still ahead")
        s.companies.put(f"{m}|{site}|{company}", {"cameras": list(cameras), "desk": list(desk), "until": until, "on": True, "said": []})
        s._share_event(m, site, company, cameras, until, "on", now)

    def monitoring_off(s, m, site, company, now=None):
        x = s.companies.get(f"{m}|{site}|{company}")
        if x is None or not x["on"]:
            return False
        x["on"] = False; x["desk"] = []
        s._share_event(m, site, company, x["cameras"], x["until"], "off", int(time.time() if now is None else now))
        return True

    def _share_event(s, m, site, company, cameras, until, state, now):
        s.p.cloud.event(m, "MonitoringShareChanged", {"site_id": site, "company_id": company, "camera_ids": list(cameras), "until": None if until is None else iso(until), "state": state}, now=now)

    # ---- alarms ------------------------------------------------------------------------------------------------------------------
    def _people(s, m, site, camera, kind, now):
        x = s.sites.get(f"{m}|{site}")
        if x is None:
            return []
        if kind == "duress":
            return list(x["silent"])
        out = []
        for k, c in s._mine(s.companies, m):
            if k.split("|")[0] == site and c["on"] and (c["until"] is None or now < c["until"]) and (camera is None and kind == "panic" or camera in c["cameras"]):
                out += c["desk"]
        return list(dict.fromkeys(out + x["desk"]))

    def _on_CameraAlarmRaised(s, m, p, t):
        k = f"{m}|{p['alarm_id']}"
        if k in s.alarms:
            return
        s.alarms.put(k, {"site": p["site_id"], "camera": p["camera_id"], "kind": p["kind"], "level": p["level"], "at": t, "called": 0, "last": t, "state": "new", "outcome": None, "said": False})
        if p["kind"] != "duress":                                               # a silent alarm is in no figure the site can read
            s._count(m, t, "alarms")

    def _on_CameraAlarmStepped(s, m, p, t):
        x = s.alarms.get(f"{m}|{p['alarm_id']}")
        if x is None or x["state"] == "done":
            return
        x["state"] = {"going": "going", "there": "going", "passed": "passed"}[p["step"]]
        x["last"] = t

    def _on_CameraAlarmClosed(s, m, p, t):
        x = s.alarms.get(f"{m}|{p['alarm_id']}")
        if x is None or x["state"] == "done":
            return
        x["state"], x["outcome"] = "done", p["outcome"]
        if x["kind"] != "duress":
            s._count(m, t, f"was_{p['outcome']}")

    def please_check(s, m):
        """Alarms nobody closed yet, for LynkCheck's one list (catalog/checks.v1.json cctv.alarm). A silent alarm is left out: the people on
        the site can read this list."""
        return [{"alarm_id": i, "kind": x["kind"], "check": CK.result("cctv.alarm", "open")} for i, x in s._mine(s.alarms, m) if x["state"] != "done" and x["kind"] != "duress"]

    def _call(s, m, aid, x, now):
        """The next person in the owner's order, or None when everybody was called often enough."""
        who = s._people(m, x["site"], x["camera"], x["kind"], now)
        if x["called"] >= len(who) * RULES["rounds"]:
            return None
        silent = x["kind"] == "duress"
        n, x["called"], x["last"], x["state"] = x["called"], x["called"] + 1, now, "called"
        s._write(m, "cctv_alarm_silent" if silent else TELL[x["level"]], who[n % len(who)], f"cam:{aid}:{n}", now,
                 facts={"what": x["kind"], "time_called": n // len(who) + 1}, record=aid)
        return who[n % len(who)]

    # ---- cameras -----------------------------------------------------------------------------------------------------------------
    def _on_CameraAdded(s, m, p, t):
        k = f"{m}|{p['camera_id']}"
        if k not in s.cams:
            s.cams.put(k, {"site": p["site_id"], "state": "ok", "since": t, "said": False})

    def _on_CameraHealthChanged(s, m, p, t):
        k = f"{m}|{p['camera_id']}"; had = s.cams.get(k)
        if had and (t < had["since"] or had["state"] == p["state"]):
            return                                                              # a late word never undoes a newer one
        said = bool(had and had["said"] and p["state"] in DOWN)                 # from one trouble into another is one message
        s.cams.put(k, {"site": p["site_id"], "state": p["state"], "since": t, "said": said})

    # ---- people who ask about video of themselves -------------------------------------------------------------------------------------
    def ask(s, m, site, kind, who, lang="en", days=None, now=None):
        """Somebody asks to see video of themselves, or to have it removed. It is answered by a person, inside the country's time."""
        now = int(time.time() if now is None else now); s._site(m, site)
        if kind not in REG["requests"]["kinds"]:
            raise ValueError("to see it, or to have it removed")
        import uuid
        rid = uuid.uuid4().hex; due = now + (days or REG["requests"]["days_default"]) * DAY
        s.asks.put(f"{m}|{rid}", {"site": site, "kind": kind, "who": who, "lang": lang, "due": due, "state": "asked", "at": now, "said": []})
        s._ask_event(m, rid, now)
        return rid

    def _ask_event(s, m, rid, now):
        x = s.asks[f"{m}|{rid}"]
        s.p.cloud.event(m, "VideoRequestStepped", {"request_id": rid, "site_id": x["site"], "kind": x["kind"], "state": x["state"], "due": iso(x["due"])}, now=now)

    def answer(s, m, rid, state, now=None):
        """A person of the business decided. The answer itself, with its reason, is in the person's account; here is only that there is one."""
        x = s.asks.get(f"{m}|{rid}")
        if x is None:
            raise ValueError("no request with that id at this business")
        if state not in ("done", "refused"):
            raise ValueError("done or refused")
        if x["state"] != "asked":
            return False
        now = int(time.time() if now is None else now); x["state"], x["at"] = state, now
        s._ask_event(m, rid, now)
        return True

    # ---- video shared by a link --------------------------------------------------------------------------------------------------------
    def share(s, m, share_id, pack_id, site, until, now=None):
        """A sealed piece shared until a time. It ends by itself, and can be stopped before."""
        now = int(time.time() if now is None else now); s._site(m, site)
        if until <= now:
            raise ValueError("a share ends after it starts")
        if f"{m}|{share_id}" not in s.shares:
            s.shares.put(f"{m}|{share_id}", {"pack": pack_id, "site": site, "until": int(until), "state": "on"})

    def share_opened(s, m, share_id, now=None):
        """True while it may be seen. The first opening is told to the owner; never by whom."""
        now = int(time.time() if now is None else now); x = s.shares.get(f"{m}|{share_id}")
        if x is None or x["state"] in ("stopped", "ended") or now >= x["until"]:
            return False
        if x["state"] == "on":
            x["state"] = "opened"; s._share(m, share_id, x, "opened", now)
        return True

    def share_stop(s, m, share_id, now=None):
        x = s.shares.get(f"{m}|{share_id}")
        if x is None or x["state"] in ("stopped", "ended"):
            return False
        x["state"] = "stopped"; s._share(m, share_id, x, "stopped", int(time.time() if now is None else now))
        return True

    def _share(s, m, share_id, x, state, now):
        s.p.cloud.event(m, "VideoShareChanged", {"share_id": share_id, "pack_id": x["pack"], "state": state}, now=now)

    # ---- locked video (services/camera_cloud.py) -----------------------------------------------------------------------------------------
    def _video(s, what, m, x):
        now = s._now or int(time.time()); at = {"site_id": x["site"], "camera_id": x["camera"], "start": iso(x["start"]), "end": iso(x["end"])}
        if what == "safe":
            s.p.cloud.event(m, "VideoKeptSafe", {**at, "digest": x["digest"]}, now=now)
        elif what == "copy_lost":
            s.p.cloud.event(m, "VideoCopyLost", {**at, "left": x["left"]}, now=now)
        elif what == "gone":
            s.p.cloud.event(m, "VideoDeleted", {**at, "digest": x["digest"], "why": x.get("why", "time")}, now=now)

    def keep(s, m, site, piece, sealed_day, blob, now=None):
        """One locked piece from the recorder. Nothing here can open it."""
        s._now = int(time.time() if now is None else now)
        try:
            return s.video.put(m, site, piece, sealed_day, blob, s._now)
        finally:
            s._now = 0

    # ---- following the log and the clock ---------------------------------------------------------------------------------------------------
    def _follow(s, m, type_, p, ts):
        fn = getattr(s, f"_on_{type_}", None)
        if fn:
            fn(m, p, int(epoch(ts)))

    def _clock(s, kind, subjects, now):
        """What never waits for a switch: a share and a company's time end, copies are looked after, and people are forgotten."""
        now = int(now)
        if kind == "minutely":
            for k, x in list(s.shares.items()):
                m, sid = k.split("|", 1)
                if m in subjects and x["state"] in ("on", "opened") and now >= x["until"]:
                    x["state"] = "ended"; s._share(m, sid, x, "ended", now)
            for k, x in list(s.companies.items()):
                m, site, company = k.split("|", 2)
                if m in subjects and x["on"] and x["until"] is not None and now >= x["until"]:
                    s.monitoring_off(m, site, company, now)
        if kind == "hourly":
            s._now = now
            try:
                s.video.tick(now)
            finally:
                s._now = 0
        if kind == "daily":
            for _, x in list(s.asks.items()):
                if x["who"] and x["state"] != "asked" and now - x["at"] >= RULES["forget_people_days"] * DAY:
                    x["who"] = None
        return []

    # ---- the automations -----------------------------------------------------------------------------------------------------------------
    def handlers(s):
        mine = {"cctv-alarm-call": s.alarm_call, "cctv-alarm-next": s.alarm_next, "cctv-camera-down": s.camera_down, "cctv-site-quiet": s.site_quiet, "cctv-power-low": s.power_low,
                "cctv-video-copy-lost": s.copy_lost, "cctv-request-due": s.request_due, "cctv-request-answered": s.request_answered,
                "cctv-share-opened": s.share_told, "cctv-monitoring-ending": s.monitoring_ending, "cctv-software-back": s.software_back,
                "cctv-day-summary": s.day_summary}
        return {a: (lambda f, m, p, now, a=a, fn=fn: fn(m, p, int(now)) if s._plan(m, a) else None) for a, fn in mine.items()}

    def alarm_call(s, m, p, now):
        x = s.alarms[f"{m}|{p['alarm_id']}"]
        if x["state"] != "new":
            return None
        if s._call(m, p["alarm_id"], x, now) is None:
            if x["kind"] == "duress":
                return None                                                     # nothing on the site may show that there was one
            s._alert(m, "cctv_nobody_to_call", p["alarm_id"], {"what": x["kind"]}, "cctv-alarm-call", now)
            return {"told": 0, "why": "an alarm came from a site that has nobody to call; add somebody on the site's page"}
        return None if x["kind"] == "duress" else {"told": 1, "why": "a camera saw something to look at; the first person in your order was called"}

    def alarm_next(s, m, p, now):
        n, nobody = 0, 0
        for aid, x in s._mine(s.alarms, m):
            if x["state"] == "passed" or (x["state"] == "called" and now - x["last"] >= WAITS[x["level"]]):
                quiet = x["kind"] == "duress"
                if s._call(m, aid, x, now) is not None:
                    n += not quiet
                elif not x["said"]:
                    x["said"] = True
                    if not quiet:
                        nobody += 1; s._alert(m, "cctv_nobody_answered", aid, {"what": x["kind"], "called": x["called"]}, "cctv-alarm-next", now)
        return {"next": n, "nobody_answered": nobody, "why": "nobody answered in time, or it was passed on, so the next person was called; the alarm stays open until a person closes it"} if n or nobody else None

    def camera_down(s, m, p, now):
        down = {}
        for cam, x in s._mine(s.cams, m):
            if x["state"] in DOWN and not x["said"] and now - x["since"] >= RULES["camera_quiet_s"]:
                site = s.sites.get(f"{m}|{x['site']}")
                x["said"] = True
                if not (site and site["quiet"]):                                  # a site that is quiet is said once, not camera by camera
                    down.setdefault(x["site"], []).append((cam, x["state"]))
        for site, L in down.items():
            s._desk(m, "cctv_camera_down", site, f"down:{site}:{now}", now, facts={"cameras": len(L), "what": L[0][1] if len({st for _, st in L}) == 1 else "several"}, record=site)
        return {"cameras": sum(map(len, down.values())), "why": "a camera has given no usable picture for ten minutes; the others keep recording"} if down else None

    def site_quiet(s, m, p, now):
        n = 0
        for site, x in s._mine(s.sites, m):
            if x["heard"] is not None and not x["quiet"] and now - x["heard"] >= RULES["site_quiet_s"]:
                x["quiet"] = True; n += 1
                s._desk(m, "cctv_site_quiet", site, f"quiet:{site}:{x['heard']}", now, facts={"minutes": (now - x["heard"]) // 60}, record=site)
        return {"sites": n, "why": "a site has not been heard from; its cameras keep recording there by themselves, but nobody is called from here until it is back"} if n else None

    def power_low(s, m, p, now):
        n = 0
        for site, x in s._mine(s.sites, m):
            if PW.tell(x, now):
                n += 1; s._desk(m, "site_power_low", site, f"power:{site}:{x['power']['t']}", now, facts={"minutes": x["power"]["minutes"]} if x["power"]["minutes"] is not None else None, record=site)
        return {"sites": n, "why": "a site runs on its battery and it is nearly empty; when it is empty its cameras stop recording"} if n else None

    def copy_lost(s, m, p, now):
        """One message a day for a site, and the worst first: what has no copy left."""
        gone = p["left"] == 0
        if not s._desk(m, "cctv_video_lost", p["site_id"], f"copy:{p['site_id']}:{s._day_of(m, now)}:{'none' if gone else 'one'}", now, facts={"copies_left": p["left"]}, record=p["site_id"]):
            return None
        return {"copies_left": p["left"], "why": "one of the two safe copies of some video was lost; it is made again from the other one, or from the site while it still has it"}

    def request_due(s, m, p, now):
        n, today = 0, s._day_of(m, now)
        for rid, x in s._mine(s.asks, m):
            if x["state"] != "asked":
                continue
            left = s._day_of(m, x["due"]) - today
            due = [d for d in RULES["request_remind_days"] if left <= d and f"d{d}" not in x["said"]]
            if due:
                x["said"] = x["said"] + [f"d{d}" for d in due]
                n += bool(s._desk(m, "cctv_request_due", x["site"], f"ask:{rid}:{min(due)}", now, facts={"days": left, "kind": x["kind"]}, record=rid))
        return {"told": n, "why": "somebody asked about video of themselves and the time to answer is running out; a person decides, waiting never does"} if n else None

    def request_answered(s, m, p, now):
        if p["state"] == "asked":
            return None
        x = s.asks[f"{m}|{p['request_id']}"]
        return {"told": 1, "why": "the business answered what you asked about video of you"} if x["who"] and s._write(m, "cctv_request_answered", x["who"], f"answer:{p['request_id']}", now, facts={"done": p["state"] == "done"}, record=p["request_id"], lang=x["lang"]) else None

    def share_told(s, m, p, now):
        if p["state"] != "opened":
            return None
        x = s.shares[f"{m}|{p['share_id']}"]
        return {"told": 1, "why": "video you shared was opened for the first time; you can stop the share"} if s._desk(m, "cctv_share_opened", x["site"], f"share:{p['share_id']}", now, record=p["share_id"]) else None

    def monitoring_ending(s, m, p, now):
        n, today = 0, s._day_of(m, now)
        for k, x in s._mine(s.companies, m):
            if x["on"] and x["until"] is not None:
                left = s._day_of(m, x["until"]) - today; due = [d for d in RULES["monitoring_remind_days"] if left <= d and f"d{d}" not in x["said"]]
                if due:
                    x["said"] = x["said"] + [f"d{d}" for d in due]; site = k.split("|")[0]
                    n += bool(s._desk(m, "cctv_monitoring_ending", site, f"mon:{k}:{x['until']}:{min(due)}", now, facts={"days": max(0, left)}, record=site))
        return {"told": n, "why": "a monitoring company stops watching a site soon; nobody there is called by it after that day"} if n else None

    def software_back(s, m, p, now):
        if p["result"] != "back" or not s._desk(m, "cctv_software_back", p["site_id"], f"soft:{p['unit_id']}:{p['to']}", now, record=p["site_id"]):
            return None
        return {"told": 1, "why": "new software did not work on this site, so the earlier one was put back by itself; recording went on"}

    def day_summary(s, m, p, now):
        d = s._day_of(m, now) - 1; x = s.days.get(f"{m}|{d}")
        if not x or not s._once("day", m, d):
            return None
        fig = dict(x); s._alert(m, "cctv_day", str(d), fig, "cctv-day-summary", now)
        return {**fig, "why": "yesterday's alarms in numbers only, and what they turned out to be"}


def register(flow, platform, stores=()):
    platform.cctv = CctvCloud(flow, platform, stores)
    return platform.cctv

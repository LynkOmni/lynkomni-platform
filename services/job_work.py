"""LynkJobs' paid work in the cloud (build section 8B; blueprint 69.8), on core/jobwork.py: freelance work in parts, day and shift work, and agencies.

- LynkOmni never holds the money. The licensed partner of "work_hold" does (services/six_partners.py WorkHold), and only its answer, written by
  the cloud (partner_answer), counts. Where none is signed, people agree and work, and paying a part in says "Coming to your country soon."
- A business acts through a named person of its own; the other side sees the business, never which person of it. A business never learns a
  worker's account: it sees the name on the worker's own profile and a number that means nothing elsewhere.
- Everything is kept encrypted. Messages carry the step only: no name, no amount, nothing anybody wrote.
- An argument is settled when both write the same number, or by a named person at the partner."""
import json

from core import jobs as J
from core import jobwork as K
from core import regions
from core import secretbox
from services import six_partners
from services.billing import JOBS_FREELANCE_SHARE_BPS
from services.job_links import Board
from services.improvements import _cur
from services.jobs import _now, _who

EITHER = {"offer_service", "open_service", "end_service", "order", "week", "hours", "finish", "extra", "need", "bid", "take_bid", "yes", "alter", "hold", "deliver", "accept", "changes", "argue", "give_back", "rate"}
LISTS = {"service": "services", "brief": "briefs", "bid": "bids", "work": "works", "shift": "shifts", "take": "takes", "held": "held", "yes": "yesses"}


class Hiring(Board):
    """The board of open jobs that can also take an application an agency brings."""
    def apply(s, person, ref, gave, answers, way="web", agency=None):
        m, _, job = ref.partition("/"); e = s.c._engine(m, s.t); r = e.apply(person, job, gave, answers, way=way, agency=agency, staff_of=m if s.c.p.shared.held(m, person) else None)
        if r["ok"]: s.c._keep(m, e); s.c.db.execute("insert into jobs_mine values(?,?,?)", (_who(person), m, r["id"])); s.c.db.commit(); s.c.p.flow.user_action(m, "application_sent", {"application": r["id"], "job": job}, now=s.t)
        return r


class JobWork:
    def __init__(s, platform, partner=None):
        s.p, s.jobs, s.db, s.partner = platform, platform.jobs, platform.c.store.db, partner or six_partners.SandboxWorkHold()
        s.db.executescript("""create table if not exists jobs_work(kind text not null, id text not null, box blob not null, primary key(kind, id));
            create table if not exists jobs_where(id text primary key, country text not null);
            create table if not exists jobs_billed(work text not null, part integer not null, m text not null, invoice text not null, primary key(work, part));
            create table if not exists jobs_settle(work text not null, part integer not null, side text not null, amount integer not null, primary key(work, part, side));""")
        platform.flow.on_tick.append(lambda kind, subjects, now: s.daily(now) if kind == "daily" else [])

    # ---- keeping: one box for each record; only what changed is written again
    @staticmethod
    def _id(kind, x): return x["id"] if "id" in x else _who("|".join([x.get("shift") or x["agency"], x["person"], x.get("job") or x.get("client") or ""]))
    def _open(s, t, told, asked):
        w = K.Work(Hiring(s.jobs, t), JOBS_FREELANCE_SHARE_BPS, ask=asked.append, told=lambda *a: told.append(a)); s.was = {}
        for kind, i, box in s.db.execute("select kind, id, box from jobs_work order by rowid").fetchall():
            text = secretbox.unseal(box); getattr(w, LISTS[kind]).append(json.loads(text)); s.was[(kind, i)] = text
        return w
    def _keep(s, w):
        now = set()
        for kind, name in LISTS.items():
            for x in getattr(w, name):
                i, text = s._id(kind, x), json.dumps(x, ensure_ascii=False); now.add((kind, i))
                if s.was.get((kind, i)) != text: s.db.execute("insert into jobs_work values(?,?,?) on conflict(kind, id) do update set box=excluded.box", (kind, i, secretbox.seal(text)))
        for gone in set(s.was) - now: s.db.execute("delete from jobs_work where kind=? and id=?", gone)             # taken back or ended
        s.db.commit()

    def _do(s, step, *a, now=None):
        t, told, asked = _now(now), [], []; w = s._open(t, told, asked); r = getattr(w, step)(*a)
        if not isinstance(r, dict) or r.get("ok", True): s._keep(w); s._after(w, told, asked, t)
        return r
    def _after(s, w, told, asked, t):
        for d in asked:
            x = w.work(d["work"]); n = s.db.execute("select count(*) from jobs_work").fetchone()[0]
            s.partner.step(f"{d['work']}:{d['part']}:{d['what']}:{int(t)}:{n}", d["what"], d["amount"], d["fee"], d["currency"], _who(x["client"]), _who(x["worker"]))
        for to, what, about in told:
            for p in (s.jobs.team(to[2:], "owner", "manager") if to.startswith("m:") else [to]):
                s.p.notifier.notify("work_update", p, f"work|{about}|{what}|{int(t)}", t, record=about, business=to[2:] if to.startswith("m:") else None, facts={"step": what})

    # ---- who acts: a person for themself, or a named person of a business for the business
    def _me(s, by, m):
        if m is None: return by
        if s.p.shared.role(m, by) not in J.JOB["approve"]: raise PermissionError("an owner or a manager acts for the business")
        return f"m:{m}"
    def _country(s, i): r = s.db.execute("select country from jobs_where where id=?", (i,)).fetchone(); return r and r[0]
    def _set_country(s, i, c): s.db.execute("insert or replace into jobs_where values(?,?)", (i, c)); s.db.commit()

    def act(s, by, step, *a, m=None, country=None, now=None):
        """Any step of either side of freelance work. The rules of who may are core/jobwork.py's; a part is paid in only where the partner is signed."""
        if step not in EITHER: raise ValueError(f"{step} is not a step people take themselves")
        me = s._me(by, m)
        if step == "need" and country not in regions.COUNTRIES: return J.no("place")
        if step in ("offer_service", "order") and country not in regions.COUNTRIES and not (step == "offer_service" and len(a) > 1 and a[1]): return J.no("place")
        if step in ("hold", "week", "extra") and not regions.enabled(s._country(a[0]) or "", "work_hold"): return J.no("coming_soon")
        r = s._do(step, me, *a, now=now)
        if r["ok"] and step in ("need", "offer_service", "order") and country in regions.COUNTRIES: s._set_country(r["id"], country)
        if r["ok"] and step == "take_bid": q = s._one("bid", a[0]); s._set_country(r["id"], s._country(q["brief"]))
        return r

    def agree(s, by, other, terms, country, as_client=True, m=None, now=None):
        """The first yes to an agreement with somebody; the other side says yes to the same version."""
        me = s._me(by, m); r = s._do("agree", me, me if as_client else other, other if as_client else me, terms, now=now)
        if r["ok"]: s._set_country(r["id"], country)
        return r

    def partner_answer(s, work, part, what, ok, now=None):
        """The cloud's alone: the partner's own answer. A repeat, or an answer nobody waits for, changes nothing."""
        return s._do("answer", work, part, what, ok, now=now)
    def propose(s, by, work, part, to_worker, m=None, now=None):
        """How an argued part is shared: it is settled the moment both sides wrote the same number."""
        me, x = s._me(by, m), s._one("work", work)
        if not x or me not in (x["client"], x["worker"]) or not 0 <= part < len(x["miles"]): return J.no("not_yours")
        if x["miles"][part]["state"] != "argued" or x["miles"][part]["asked"]: return J.no("nothing_waiting")
        if not J.whole(to_worker) or to_worker > x["miles"][part]["amount"]: return J.no("amount")
        s.db.execute("insert or replace into jobs_settle values(?,?,?,?)", (work, part, "client" if me == x["client"] else "worker", to_worker)); s.db.commit()
        said = dict(s.db.execute("select side, amount from jobs_settle where work=? and part=?", (work, part)).fetchall())
        if len(said) < 2 or said["client"] != said["worker"]: return J.yes(waits=True)
        return s._settled(work, part, {"toWorker": to_worker, "client": True, "worker": True, "provider": None}, now)
    def partner_settles(s, work, part, to_worker, name, now=None):
        """The cloud's alone: a named person at the partner decided what both could not."""
        if not str(name).strip(): raise ValueError("a person at the partner is named")
        return s._settled(work, part, {"toWorker": to_worker, "client": False, "worker": False, "provider": name}, now)
    def _settled(s, work, part, d, now):
        r = s._do("settle", work, part, d, now=now)
        if r["ok"]: s.db.execute("delete from jobs_settle where work=? and part=?", (work, part)); s.db.commit()
        return r

    # ---- own services, for anybody who looks
    def find_services(s, words="", country=None, now=None):
        """Every word asked for is in the service; the newest first, never a rank of people. The worker's name is the one on their own profile."""
        t, want, out = _now(now), [w for w in words.casefold().split() if w], []
        for x in s._all("service"):
            text = " ".join([x["what"], x["words"], *(f"{p['name']} {p['gets']}" for p in x["packs"])]).casefold(); land = s._country(x["id"])
            if x["open"] and all(w in text for w in want) and (not country or land == country): out.append({**{k: x[k] for k in ("id", "what", "words", "currency", "packs")}, "name": s._name(x["worker"], t), "country": land, "shown": [] if x["worker"].startswith("m:") else s.p.job_links.showing(x["worker"], t)})
        return out[::-1]

    # ---- a bill for a paid part, and the same bill in the worker's own LynkInv
    def bill(s, by, work, part, m=None, now=None):
        t = _now(now); b = s._open(t, [], []).bill(s._me(by, m), work, part); return b and {**{k: v for k, v in b.items() if k not in ("worker", "client")}, "from": s._name(b["worker"], t), "to": s._name(b["client"], t)}
    def to_invoice(s, by, m, work, part, now=None):
        """The worker's own business in LynkInv gets the paid part as a paid invoice, once; the money already went through the licensed partner."""
        if s.p.shared.role(m, by) not in J.JOB["approve"]: return J.no("not_allowed")
        x = s._one("work", work)
        if not x or x["worker"] not in (by, f"m:{m}"): return J.no("not_yours")
        b = s.bill(by, work, part, m=m if x["worker"].startswith("m:") else None, now=now)
        if not b: return J.no("not_ended")
        if b["currency"] != _cur(s.p, m): return J.no("pay")
        old = s.db.execute("select invoice from jobs_billed where work=? and part=?", (work, part)).fetchone()
        if old: return J.yes(invoice=old[0])
        try: inv = s.p.invoicing.issue(m, b["to"], [{"name": " · ".join(y for y in (b["what"], b["name"]) if y), "qty_milli": 1000, "unit_minor": b["amount"]}], due_days=0, included=True)
        except PermissionError: return J.no("plan")
        s.p.invoicing.record_payment(m, inv["id"], "provider", b["amount"], provider_confirmed=True, payment_ref=f"job:{work}:{part}")
        s.db.execute("insert into jobs_billed values(?,?,?,?)", (work, part, m, inv["id"])); s.db.commit(); return J.yes(invoice=inv["id"])

    # ---- day and shift work
    def add_shift(s, m, by, d, now=None):
        if d.get("way") != "cash" and not regions.enabled(s._land(m, now), "payments"): return J.no("coming_soon")
        return s._do("add_shift", by, m, d, now=now)
    def _land(s, m, now): e = s.jobs._engine(m, _now(now)); return e.org(m)["country"] if e else ""
    def take(s, person, shift, now=None): return s._do("take", person, shift, now=now)
    def leave(s, person, shift, now=None): return s._do("leave", person, shift, now=now)
    def call_off(s, m, by, shift, now=None): return s._do("call_off", by, shift, now=now) if s._is(m, shift) else J.no("not_allowed")
    def my_hours(s, person, shift, a, b, now=None): return s._do("worked", person, shift, person, a, b, now=now)
    def _is(s, m, shift): x = s._one("shift", shift); return bool(x) and x["org"] == m
    def _worker(s, m, shift, ref): return next((x["person"] for x in s._all("take") if x["shift"] == shift and _who(x["person"])[:16] == ref), None) if s._is(m, shift) else None
    def team_step(s, m, by, step, shift, ref, *a, now=None):
        """hours, settle or pay for one person of the business's own shift; ref is the number people() shows."""
        do = {"hours": "worked", "settle": "settle_time", "pay": "pay"}[step]; who = s._worker(m, shift, ref)
        return s._do(do, by, shift, who, *a, now=now) if who else J.no("not_allowed")
    def came(s, person, shift, ok=True, now=None): return s._do("came", person, shift, person, ok, now=now)
    def paid(s, m, shift, ref, ok, now=None):
        """The cloud's alone: the payment provider's answer for a shift that is not paid in cash."""
        who = s._worker(m, shift, ref); return s._do("came", "provider", shift, who, ok, now=now) if who else J.no("nothing_waiting")

    # ---- agencies
    def agency_yes(s, person, agency, ref, now=None): return s._do("say_yes", person, agency, ref, now=now)
    def agency_no(s, person, agency, ref, now=None): return s._do("un_yes", person, agency, ref, now=now)
    def agencies(s, now=None):
        """For the person: the checked agencies they may say yes to."""
        return [{"id": o["id"], "name": o["name"]} for o in Board(s.jobs, _now(now)).orgs if o["agency"] and o["checked"]]
    def agency_people(s, agency, by, now=None):
        """For the agency: only who said yes to it, for the job they said it for, while that job is open."""
        t = _now(now); w = s._open(t, [], [])
        if not w.H.may(by, agency, J.APPLY["decide"]): return []
        out = []
        for y in w.yesses:
            j = w.H.job(y["job"]) if y["agency"] == agency else None; g = j and s.p.job_links._seek(t, y["person"])[0].gives(y["person"])
            if g: out.append({"person": y["person"], "job": j["id"], "title": j["title"], "business": w.H.org(j["org"])["name"], "asks": j["asks"], "name": g["name"], "skills": g["skills"], "held_by_other": w.holder(j["org"], y["person"]) not in (None, agency)})
        return out
    def forward(s, agency, by, ref, person, answers, now=None):
        """The agency names somebody who said yes to it; what goes is the person's own saved profile, never a copy the agency typed."""
        gave = s.p.job_links._seek(_now(now), person)[0].gives(person); return s._do("forward", by, agency, ref, person, gave, answers, now=now) if gave else J.no("no_yes")

    # ---- looking
    def _all(s, kind): return [json.loads(secretbox.unseal(r[0])) for r in s.db.execute("select box from jobs_work where kind=? order by rowid", (kind,)).fetchall()]
    def _one(s, kind, i): r = s.db.execute("select box from jobs_work where kind=? and id=?", (kind, i)).fetchone(); return r and json.loads(secretbox.unseal(r[0]))
    def _name(s, who, t):
        if who.startswith("m:"): e = s.jobs._engine(who[2:], t); return e.org(who[2:])["name"] if e else ""
        return (s.p.job_links.profile(who, t) or {}).get("name", "")

    def open_shifts(s, country=None, now=None):
        """For anybody: shifts with a free place, the soonest first."""
        t, takes, out = _now(now), s._all("take"), []; b = Board(s.jobs, t)
        for x in s._all("shift"):
            o = b.org(x["org"]); left = x["places"] - sum(k["shift"] == x["id"] and k["state"] not in ("back", "off") for k in takes)
            if x["off"] is None and x["from"] > t and left > 0 and o and (not country or o["country"] == country): out.append({**{k: x[k] for k in ("id", "what", "from", "to", "pay", "per", "currency", "way", "lateOff")}, "business": o["name"], "left": left})
        return sorted(out, key=lambda x: (x["from"], x["id"]))

    def people(s, m, by, shift, now=None):
        """Who holds a place, for the business: the name on their own profile and a number for the next step."""
        if s.p.shared.role(m, by) not in J.JOB["approve"] or not s._is(m, shift): return []
        return [{"ref": _who(k["person"])[:16], "name": s._name(k["person"], _now(now)), **{f: k[f] for f in ("state", "org", "mine", "minutes", "due", "paid", "why")}} for k in s._all("take") if k["shift"] == shift and k["state"] != "back"]

    def mine(s, by, m=None, now=None):
        """One side's freelance work and shifts, each part with its state and the sums that add up to the whole."""
        t, me = _now(now), s._me(by, m); w = s._open(t, [], [])
        works = [{"id": x["id"], "side": "client" if x["client"] == me else "worker", "with": s._name(x["worker"] if x["client"] == me else x["client"], t), "terms": x["terms"], "version": x["version"], "state": x["state"], "miles": [{k: v for k, v in y.items() if k != "told"} for y in x["miles"]], "sums": w.sums(x["id"]), "ratings": w.ratings(x["id"]), "can_pay_in": regions.enabled(s._country(x["id"]) or "", "work_hold")} for x in w.works if me in (x["client"], x["worker"])]
        shifts = [] if m else [{**{k: y[k] for k in ("id", "what", "from", "to", "pay", "per", "currency", "way", "off")}, **{k: x[k] for k in ("state", "minutes", "due", "paid")}} for x in w.takes if x["person"] == me and (y := w.shift(x["shift"]))]
        briefs = [{**{k: b[k] for k in ("id", "what", "currency", "last", "open", "most") if k in b}, "offers": [{"id": q["id"], "name": s._name(q["worker"], t), "amount": q["amount"], "words": q["words"], "state": q["state"]} for q in w.offers(me, b["id"])]} for b in w.briefs if b["client"] == me]
        return {"works": works, "shifts": shifts, "needs": briefs, "services": [dict(x) for x in w.services if x["worker"] == me]}

    def daily(s, now=None): s._do("tick", now=now); return []

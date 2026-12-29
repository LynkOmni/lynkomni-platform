"""LynkStation in the cloud (STATION UPDATE, master blueprint section 88; the numbers and the rule are catalog/station.v1.json "cloud").

A station works on its own devices, without the internet (ts/src/stationlive.ts). Here its record arrives, late, twice or out of order,
and is read again (core/station_record.py). The cloud writes only what a station cannot know by itself: what the payment provider
answered, a price the head office sends to many stations, and what a fleet card took at the business's other stations. It never sells,
never starts or stops a pump, and never changes an entry that was written. A customer and a place are only references."""
import time

from core import station as S
from core.station_record import OFFLINE, Record, month, open_tanks
from services.accounting import _cur
from services.improvements import Table

RULES, ROLES, DAY = S.REG["cloud"], S.REG["roles"], 86400
CLOUD, PROVIDER = "cloud", "provider"


class StationRefused(ValueError):
    """The reason: a word of the station's own screens (fu_why_...), or unknown_station or unknown_device for a wrong address."""


class StationCloud:
    def __init__(s, platform, now=time.time):
        s.p, s.now, db = platform, now, platform.c.store.db
        s.sites, s.log, s.odd, s.looks, s.pays, s.terms, s.months = (Table(db, f"station_{n}") for n in ("sites", "log", "odd", "looks", "pays", "terms", "months"))
        db.execute("create table if not exists station_seq(station text, dev text, n integer, k text, primary key(station, dev, n))"); db.commit()
        s.db, s.made = db, {}

    # ---- the stations ------------------------------------------------------------------------------------------------------------
    def site(s, m, setup, devices):
        """A station as it was set up, and the devices that may write its record. The setup is fixed once entries came in: pumps, tanks and
        starting meters are where the record begins; its people and devices may change."""
        i, had = setup["id"], s.sites.get(setup["id"])
        if CLOUD in devices or PROVIDER in {p["id"] for p in setup["people"]}: raise StationRefused("fu_why_role")
        if had is not None:
            if had["m"] != m: raise StationRefused("unknown_station")
            same = lambda x: {k: v for k, v in x.items() if k != "people"}
            if s.have(i) and same(had["setup"]) != same(setup): raise StationRefused("fu_why_twice")
        s.sites.put(i, {"m": m, "setup": setup, "devices": list(devices), "heard": had["heard"] if had else None, "page": had.get("page") if had else None}); s.made.pop(i, None)

    def _site(s, m, station):
        x = s.sites.get(station)
        if x is None or x["m"] != m: raise StationRefused("unknown_station")
        return x
    def stations(s, m): return [i for i, x in s.sites.items() if x["m"] == m]
    def _may(s, x, by, what="decide"): return any(p["id"] == by and p["role"] in ROLES[what] for p in x["setup"]["people"])

    # ---- the record --------------------------------------------------------------------------------------------------------------
    def have(s, station):
        """The last entry of each device that is here with every one before it."""
        return dict(s.db.execute("select dev, max(n) from station_seq where station=? group by dev", (station,)).fetchall())

    def _allowed(s, e):
        k = e["kind"]
        if k in RULES["provider_only"] or k in RULES["cloud_only"] or e["by"] == PROVIDER: return False
        return not (k == "order.paid" and e["d"].get("way") not in OFFLINE)

    def take(s, m, station, device, entries, now=None):
        """Entries from a device of this station, its own or another device's that it passes on. Returns how far the cloud holds each
        device's record: the device sends everything after that, and nothing is lost when an answer is."""
        x = s._site(m, station); t = int(s.now() if now is None else now)
        if device not in x["devices"]: raise StationRefused("unknown_device")
        if len(entries) > RULES["entries_max"]: raise StationRefused("fu_why_amount")
        have, wait = s.have(station), {}
        for e in entries:
            if e["dev"] == CLOUD: continue                                            # its own, coming back
            if e["dev"] not in x["devices"]: raise StationRefused("unknown_device")
            wait.setdefault(e["dev"], {})[e["n"]] = e
        for e in entries:                                                            # in the order they came, each device's own in turn
            d = e["dev"]
            while d in wait and have.get(d, 0) + 1 in wait[d]:
                x_ = wait[d][have.get(d, 0) + 1]; have[d] = x_["n"]; s._keep(station, x_, s._allowed(x_), t)
        x["heard"] = max(t, x["heard"] or 0); s._share(m, station, t)
        return s.have(station)

    def _keep(s, station, e, ok, t):
        """Its place in the device's order is taken either way; one that a device may not write is set aside, never read."""
        n = f"{station}|{s.db.execute('select count(*) from station_seq where station=?', (station,)).fetchone()[0]:09d}"
        s.record(station)                                                            # read up to here before this one joins
        s.db.execute("insert into station_seq values(?,?,?,?)", (station, e["dev"], e["n"], n))
        if ok: s.log.put(n, e); s.made[station].take(e)
        else: s.odd.put(n, {"station": station, "dev": e["dev"], "kind": e["kind"], "t": t}); s.db.commit()

    def record(s, station):
        """What the station's record comes to now. It is read from the entries, so it can always be read again."""
        if station not in s.made:
            r = s.made[station] = Record(s.sites[station]["setup"])
            for (k,) in s.db.execute("select k from station_seq where station=? order by k", (station,)).fetchall():
                e = s.log.get(k)
                if e is not None: r.take(e)
        return s.made[station]

    def _write(s, station, kind, d, by, key, t):
        if key in s.record(station).seen: return False
        s._keep(station, {"key": key, "dev": CLOUD, "n": s.have(station).get(CLOUD, 0) + 1, "t": t, "by": by, "kind": kind, "d": d}, True, t); return True

    def since(s, m, station, device, have):
        """What this device does not hold yet: other devices' entries and the cloud's own, each device's in order."""
        x = s._site(m, station)
        if device not in x["devices"]: raise StationRefused("unknown_device")
        out = []
        for dev, n, k in s.db.execute("select dev, n, k from station_seq where station=? order by k", (station,)).fetchall():
            if n > have.get(dev, 0) and (e := s.log.get(k)) is not None: out.append(dict(e))
        return out[:RULES["entries_max"]]

    # ---- fleet cards across the business's stations ------------------------------------------------------------------------------
    def _share(s, m, station, t):
        """What a fleet card or a vehicle took here is told once to every other station of the same business, so its limits hold there."""
        for u in [u for u in s.record(station).uses if u["station"] == station]:
            for other in s.stations(m):
                if other != station: s._write(other, "fleet.heard", {"use": u}, "", f"fleet:{u['id']}", t)

    # ---- the payment provider ----------------------------------------------------------------------------------------------------
    def provider_answer(s, station, pay, ok, now=None):
        """The licensed provider's own answer for one payment, through its connector: the only way an electronic payment counts, for a fill,
        a charge, food, a wash or an order. The first answer stands; the same one again changes nothing, and a different one is kept to be
        looked at by a person. An order brought to a customer may be tried again after a no, so only its yes is kept."""
        t = int(s.now() if now is None else now); k = f"{station}|{pay}"; had = s.pays.get(k)
        if had is not None:
            if had["ok"] != ok: had["other"] = True
            return had["ok"] == ok
        what = s.record(station).asked().get(pay)
        if what is None: raise StationRefused("fu_why_fill")                         # not here yet: the connector asks again
        if what == "order" and not ok: return False
        kind, d, key = {"pay": ("confirmed", {"pay": pay, "ok": ok}, f"provider:{pay}"), "food": ("food.paid", {"id": pay, "ok": ok}, f"food:{pay}/paid"),
                        "wash": ("wash.paid", {"id": pay, "ok": ok}, f"washbuy:{pay}/paid"), "order": ("order.paid", {"id": pay, "way": PROVIDER}, f"paid:{pay}")}[what]
        s.pays.put(k, {"ok": ok, "t": t, "other": False}); return s._write(station, kind, d, PROVIDER, key, t)

    def refunds(s, station):
        """What the provider must send back: only what was paid through it."""
        return [{"id": i, **x} for i, x in s.record(station).owed_back().items()]
    def provider_returned(s, station, i, now=None):
        x = s.record(station).owed_back().get(i)
        if x is None: raise StationRefused("fu_why_fill")
        kind, d, key = {"fill": ("given_back", {"fill": i}, f"back:{i}"), "food": ("food.refunded", {"id": i}, f"food:{i}/back"), "wash": ("wash.back", {"id": i}, f"washbuy:{i}/back")}[x["what"]]
        return s._write(station, kind, d, PROVIDER, key, int(s.now() if now is None else now))

    # ---- one price for many stations ---------------------------------------------------------------------------------------------
    def price(s, m, pid, grade, price, at, by, stations=None, ref="", now=None):
        """A new price from a moment on, sent once: {station: "sent" or why not}. Each station starts it by itself at that moment, or when it
        hears of it, never backdated. Where prices are regulated it waits for a second person there."""
        t, out = int(s.now() if now is None else now), {}
        for i in stations if stations is not None else s.stations(m):
            x = s._site(m, i); r = s.record(i); key = f"price:{pid}"
            why = ("fu_why_role" if not s._may(x, by) else "fu_why_amount" if type(price) is not int or price <= 0 or grade not in r.live else "fu_why_day" if at > t + S.REG["prices"]["notice_max_days"] * DAY
                   else "fu_why_ref" if x["setup"]["regulated"] and not ref.strip() else "fu_why_twice" if key in r.seen and r.prices[pid]["price"] != price else None)
            if why is None: s._write(i, "price", {"id": pid, "grade": grade, "price": price, "at": at, "ref": ref.strip()}, by, key, t)
            out[i] = why or "sent"
        return out

    # ---- drivers nearby ------------------------------------------------------------------------------------------------------------
    def show(s, m, station, page, by):
        """The owner or a manager puts a station where drivers find it, {name, at, hours}, or takes it away with None. at: millionths of
        a degree; hours: [weekday 0 Monday to 6, opens, closes] in minutes of the day, empty for day and night."""
        x = s._site(m, station)
        if not s._may(x, by): raise StationRefused("fu_why_role")
        if page is not None:
            whole = lambda v, top: type(v) is int and 0 <= v < top
            if not page["name"].strip() or [type(v) for v in page["at"]] != [int, int] or abs(page["at"][0]) > 90_000_000 or abs(page["at"][1]) > 180_000_000: raise StationRefused("fu_why_amount")
            if not all(len(h) == 3 and whole(h[0], 7) and whole(h[1], 1440) and whole(h[2], 1440) for h in page["hours"]): raise StationRefused("fu_why_amount")
            page = {"name": page["name"].strip(), "at": list(page["at"]), "hours": [list(h) for h in page["hours"]]}
        x["page"] = page; s.sites.put(station, x)

    def shown(s):
        """What a driver's phone reads (ts/src/stationfind.ts): only stations put there, their live prices and when the station last told
        them. Nothing about a pump, a sale or a person; the phone looks for the nearest itself and never says where it is."""
        return [{"id": i, **x["page"], "offset": x["setup"]["offset"], "unit": x["setup"]["unit"], "currency": x["setup"]["currency"], "price": dict(s.record(i).live), "told": x["heard"]}
                for i, x in s.sites.items() if x.get("page") and x["heard"]]

    def without(s, m, pid):
        """The stations that do not show this price yet, as far as they have told: {station: "waiting" | "planned" | "none"}."""
        return {i: x for i in s.stations(m) if (x := s.record(i).prices.get(pid, {"state": "none"})["state"]) not in ("live", "replaced")}

    # ---- the head office's month -------------------------------------------------------------------------------------------------
    def set_terms(s, m, station, terms, by):
        """Whose station it is and what its fuel cost: {"kind": company, dealer or consignment, "dealer", "commission", "cost", "tax_bp"}."""
        x = s._site(m, station)
        if not s._may(x, by): raise StationRefused("fu_why_role")
        if terms["kind"] not in RULES["kinds"] or (terms["kind"] == "dealer") != bool(terms.get("dealer")) or not S.whole(terms["commission"], terms["tax_bp"], *terms["cost"].values()): raise StationRefused("fu_why_amount")
        s.terms.put(station, terms)

    def close_month(s, m, name, start, end, by):
        """One month for every station of the business, or none: a station or a tank that is still open is named, never guessed. It waits for
        a second person, and only then goes to LynkAcc, once."""
        ids = s.stations(m); k = f"{m}|{name}"; had = s.months.get(k)
        if not ids or not all(s._may(s.sites[i], by) for i in ids): raise StationRefused("fu_why_role")
        if had is not None and had["state"] == "closed": raise StationRefused("fu_why_twice")
        still = {i: o for i in ids if (o := ["terms"] if i not in s.terms else open_tanks(s.record(i), start, end))}
        if still: return {"state": "open", "open": still}
        other = {i: ["currency"] for i in ids if s.sites[i]["setup"]["currency"] != _cur(s.p, m)}                      # money of two currencies is never added, nor put into books kept in another
        if other: return {"state": "open", "open": other}
        rows = [{"station": i, "kind": s.terms[i]["kind"], **month(s.record(i), s.terms[i], start, end)} for i in ids]; both = {}
        for r in rows:
            for a, n in r["lines"]: both[a] = both.get(a, 0) + n
        s.months.put(k, {"state": "waiting", "by": by, "rows": rows, "from": start, "to": end, "journal": [[a, max(n, 0), max(-n, 0)] for a, n in sorted(both.items()) if n]}); return {"state": "waiting"}

    def approve_month(s, m, name, by):
        k = f"{m}|{name}"; x = s.months.get(k)
        if x is None or x["state"] != "waiting": raise StationRefused("fu_why_twice")
        if not all(s._may(s.sites[r["station"]], by) for r in x["rows"]): raise StationRefused("fu_why_role")
        if by == x["by"]: raise StationRefused("fu_why_second")
        now_ = [month(s.record(r["station"]), s.terms[r["station"]], x["from"], x["to"]) for r in x["rows"]]
        if any(n[f] != r[f] for n, r in zip(now_, x["rows"]) for f in n): s.months.pop(k); raise StationRefused("fu_why_differs")        # something came in since: worked out again first
        x["journal_id"] = s.p.books._post_journal(m, "station", x["journal"], x["by"], by, time.strftime("%Y-%m-%d", time.gmtime(x["to"]))) if x["journal"] else None
        x["state"] = "closed"; return x["journal_id"]

    def see_month(s, m, name, by):
        """Whoever runs every station sees them all; a dealer only their own."""
        x = s.months.get(f"{m}|{name}"); rows = [r for r in x["rows"] if s._may(s.sites[r["station"]], by) or s.terms[r["station"]].get("dealer") == by] if x else []
        s._saw(m, by, "month", bool(rows)); return rows

    # ---- what a person sees ------------------------------------------------------------------------------------------------------
    def _saw(s, m, by, what, ok): s.looks.put(f"{m}|{s.db.execute(f'select count(*) from {s.looks.name}').fetchone()[0]:09d}", {"by": by, "what": what, "ok": ok, "t": int(s.now())})
    def _look(s, m, by, what, ids):
        mine = [i for i in ids if s._may(s.sites[i], by)]
        s._saw(m, by, what, bool(mine))
        if not mine: raise StationRefused("fu_why_role")
        return mine

    def overview(s, m, by, now=None):
        """Every station this person runs, and only those: tanks, takings by way, and what waits for a person. Currencies stay apart."""
        t = int(s.now() if now is None else now); out = []
        for i in s._look(m, by, "overview", s.stations(m)):
            x, r = s.sites[i], s.record(i)
            out.append({"station": i, "currency": x["setup"]["currency"], "heard": x["heard"], "taken": r.taken(), "ways": r.takings(), "tanks": [{"id": k, "level": r.book(k), "size": v["size"], "low": r.low(k)} for k, v in r.tanks.items()], "needs": s.needs(i, t)})
        return out

    def needs(s, station, now):
        """What waits for a person, each named once: never an accusation."""
        x, r, out = s.sites[station], s.record(station), []
        if x["heard"] is not None and now - x["heard"] >= RULES["silent_minutes"] * 60: out.append({"what": "silent", "of": station})
        out += [{"what": "low_tank", "of": k} for k in r.tanks if r.low(k)]
        out += [{"what": "refund_due", "of": q["id"]} for q in s.refunds(station)]
        out += [{"what": "price_waits", "of": k} for k, p in r.prices.items() if p["state"] == "waiting"]
        out += [{"what": "answers_differ", "of": k.split("|", 1)[1]} for k, p in s.pays.items() if p["other"] and k.split("|", 1)[0] == station]
        out += [{"what": "set_aside", "of": f"{o['dev']}:{o['kind']}"} for _, o in s.odd.items() if o["station"] == station and now - o["t"] < RULES["flag_days"] * DAY]
        return out + [{"what": f["flag"], "of": f["of"]} for f in r.flags if now - f["t"] < RULES["flag_days"] * DAY]

"""Partner Hub connections (staff side, private): connect a provider to a slot in a country in a few steps.

1. start: staff choose a provider from the directory for a slot and country and get the request pack (what to ask for, where,
   and a ready message). A provider that is not in the directory is added by its name and its documentation address
   (add_provider), for any slot and country except where nothing may be offered.
   choose_way: a provider with no ready-made connector is connected by any way it offers (providers/ways.v1.json): API, files,
   a feed, text or email lines, a sign-in, a network, a device, an open standard or a person.
2. add_keys: staff paste the keys the provider gave. The values go straight to the secret store; the connection keeps only
   their references and never shows them again.
3. test: the ready-made connector makes its harmless test call in the provider's test environment.
4. contract: staff record the signed contract (a LynkFiles reference) for that country.
5. approve: two different staff approve; the live keys must pass their own test first. Only then is the connection live, and
   only then does the provider ledger count the slot as signed for that country, so the services it gates switch on by
   themselves (providers.ready).
   A provider with no ready-made connector can finish steps 1 to 4; it goes live only once its service steps are built
   (a connector, or the slot's real adapter), so a working address alone never switches a service on.
6. unplug: revokes the keys and ends the connection; requests already sent are finished by the provider.

Every step is written to the audit log with the staff member and the time, never a key. The steps are staff states, not user
states: users still see only queued, sent, accepted, confirmed and failed, and "Coming to your country soon." until live.
"""
import json, sqlite3, time

from providers import connect, directory, ways

STEPS = ("requested", "keys_added", "test_passed", "contract_signed", "live", "unplugged")
ROLES = ("partner_manager", "security_reviewer", "owner")  # staff roles allowed to act in the Partner Hub


class PartnerConnections:
    def __init__(self, secrets=None, transport=None, db=None, clock=None, ledger=False, call=ways.real_call, reach=ways.real_reach):
        self.secrets = secrets or connect.MemorySecrets()
        self.transport, self.call, self.reach = transport, call, reach
        self.clock = clock or time.time
        self.watch = None                                        # services/partner_watch.py: papers, routes and scorecards
        self.db = db or sqlite3.connect(":memory:")
        self.db.executescript(
            "create table if not exists pc_conn(id integer primary key, provider text, slot text, country text, step text, refs text,"
            " test_ok integer, live_ok integer, contract_ref text, approvals text, created real, updated real);"
            "create table if not exists pc_own(id text primary key, name text, slot text, country text, docs text);"
            "create table if not exists pc_way(conn integer primary key, way text);"
            "create table if not exists pc_audit(conn integer, staff text, action text, detail text, at real);")
        if ledger:  # the cloud wires the ledger to the live connections once at start-up
            import providers
            providers.set_live_lookup(self.is_live)

    def _audit(self, conn, staff, action, detail=""):
        self.db.execute("insert into pc_audit values(?,?,?,?,?)", (conn, staff, action, detail, self.clock()))

    def _row(self, cid):
        r = self.db.execute("select id,provider,slot,country,step,refs,test_ok,live_ok,contract_ref,approvals from pc_conn where id=?", (cid,)).fetchone()
        if not r:
            raise KeyError("no such connection")
        return {"id": r[0], "provider": r[1], "slot": r[2], "country": r[3], "step": r[4], "refs": json.loads(r[5]), "test_ok": bool(r[6]),
                "live_ok": bool(r[7]), "contract_ref": r[8], "approvals": json.loads(r[9])}

    @staticmethod
    def _check_staff(staff, role):
        if not staff or role not in ROLES:
            raise PermissionError("only Partner Hub staff may connect providers")

    # ---- a provider of our own list, and how each provider is connected
    def add_provider(self, staff, role, name, docs, slot, country):
        """A provider the directory does not have, for one slot and country. The name is kept as typed."""
        self._check_staff(staff, role)
        name, docs, c = name.strip(), docs.strip(), (country or "").upper()
        import providers
        if slot not in directory.slots() or not providers.applies(directory.slots()[slot], c):
            raise ValueError(f"{slot} does not provide for {c}")
        if directory.gap_reason(slot, c) in ("sanctions", "no_residents"):
            raise ValueError("nothing may be offered in this country")
        if not name or len(name) > 80 or not ways.good("https", docs):
            raise ValueError("the name or the address is not in the right form")
        same = next((p["id"] for p in directory.candidates(slot, c) if p["name"].casefold() == name.casefold()), None)
        old = next((i for i, n in self.db.execute("select id,name from pc_own where slot=? and country=?", (slot, c)) if n.casefold() == name.casefold()), None)
        if same or old:
            return {"provider": same or old, "again": True}
        pid = f"own-{self.db.execute('select count(*) from pc_own').fetchone()[0] + 1}"
        self.db.execute("insert into pc_own values(?,?,?,?,?)", (pid, name, slot, c, docs))
        self._audit(0, staff, "add_provider", f"{pid} {slot} {c}")
        self.db.commit()
        return {"provider": pid, "again": False}

    def _provider(self, pid):
        """(connector or None, the ways it offers, its auth)"""
        if pid.startswith("own-"):
            return None, ways.all_ids(), None
        p = directory.provider(pid)
        return p.get("connect"), ways.ways_of(p["how"]), p["auth"]

    def _pack(self, pid, slot, country):
        if not pid.startswith("own-"):
            return directory.request_pack(pid, slot, country)
        row = self.db.execute("select name,docs from pc_own where id=? and slot=? and country=?", (pid, slot, (country or "").upper())).fetchone()
        if not row:
            raise ValueError(f"{pid} does not provide {slot}")
        return directory.own_pack(pid, row[0], row[1], slot, country)

    def _way(self, cid, pid):
        r = self.db.execute("select way from pc_way where conn=?", (cid,)).fetchone()
        way, _, auth = (r[0] if r else self._provider(pid)[1][0]).partition("/")
        return way, auth or self._provider(pid)[2] or "bearer_secret"

    def _fields(self, cid, pid):
        """Every box for this connection: [{id, kind}], a connector's own keys or the chosen way's boxes."""
        conn_id = self._provider(pid)[0]
        return [{"id": n, "kind": "secret"} for n in connect.key_names(conn_id)] if conn_id else ways.fields(*self._way(cid, pid))

    def _needed(self, cid, pid):
        return [f["id"] for f in self._fields(cid, pid) if not f.get("optional")]

    def choose_way(self, staff, role, cid, way, auth=None):
        """Another way starts the keys and the test again, so nothing proved one way counts for another. A provider of the
        directory keeps the way of signing in it is listed with; one we added ourselves says its own."""
        self._check_staff(staff, role)
        c = self._row(cid)
        if c["step"] == "unplugged":
            raise ValueError("this connection was unplugged; start a new one")
        conn_id, offered, listed = self._provider(c["provider"])
        auth = auth or listed or "bearer_secret"
        if conn_id or way not in offered or auth not in ways.register()["auth"] or (listed and auth != listed):
            raise ValueError("this provider is not connected that way")
        for env in c["refs"].values():
            for ref in env.values():
                self.secrets.drop(ref)
        self.db.execute("insert or replace into pc_way values(?,?)", (cid, f"{way}/{auth}"))
        self.db.execute("update pc_conn set refs='{}', test_ok=0, live_ok=0, contract_ref=null, approvals='[]', step='requested', updated=? where id=?", (self.clock(), cid))
        self._audit(cid, staff, "choose_way", way)
        self.db.commit()
        return {"step": "requested", "keys_needed": self._needed(cid, c["provider"])}

    def start(self, staff, role, provider, slot, country):
        self._check_staff(staff, role)
        pack = self._pack(provider, slot, country)
        t = self.clock()
        cur = self.db.execute("insert into pc_conn(provider,slot,country,step,refs,test_ok,live_ok,contract_ref,approvals,created,updated) values(?,?,?,?,?,0,0,null,'[]',?,?)",
                              (provider, slot, pack["country"], "requested", json.dumps({}), t, t))
        cid = cur.lastrowid
        self._audit(cid, staff, "start", f"{provider} {slot} {pack['country']}")
        self.db.commit()
        return {"connection": cid, "step": "requested", "pack": pack, "keys_needed": self._needed(cid, provider)}

    def add_keys(self, staff, role, cid, env, values):
        """Store each key in the secret store and keep only its reference. Adding live keys clears any earlier live test."""
        self._check_staff(staff, role)
        c = self._row(cid)
        if c["step"] == "unplugged":
            raise ValueError("this connection was unplugged; start a new one")
        kinds = {f["id"]: f["kind"] for f in self._fields(cid, c["provider"])}
        refs = c["refs"].get(env, {})
        for name, value in values.items():
            if name not in kinds:
                raise ValueError(f"{name} is not a key this connector uses")
            if not value:
                raise ValueError(f"{name} is empty")
            if not ways.good(kinds[name], value):
                raise ValueError(f"{name} is not in the right form")
        for name, value in values.items():
            ref = connect.secret_ref(c["provider"], env, name, c["country"])
            self.secrets.put(ref, value)
            refs[name] = ref
        c["refs"][env] = refs
        live_ok = c["live_ok"] and env != "live"
        step = "keys_added" if c["step"] == "requested" else c["step"]
        self.db.execute("update pc_conn set refs=?, step=?, live_ok=?, updated=? where id=?", (json.dumps(c["refs"]), step, int(live_ok), self.clock(), cid))
        self._audit(cid, staff, "add_keys", f"{env}: " + ", ".join(sorted(values)))
        self.db.commit()
        return {"connection": cid, "step": step, "keys": sorted(refs)}

    def test(self, staff, role, cid, env="test"):
        self._check_staff(staff, role)
        c = self._row(cid)
        if c["step"] == "unplugged":
            raise ValueError("this connection was unplugged; start a new one")
        conn_id = self._provider(c["provider"])[0]
        refs = c["refs"].get(env, {})
        missing = [n for n in self._needed(cid, c["provider"]) if n not in refs]
        if missing:
            return {"ok": False, "detail": "keys_missing", "missing": missing}
        r = (connect.Connector(conn_id, env, refs, self.secrets, transport=self.transport, clock=self.clock).health() if conn_id
             else ways.check(*self._way(cid, c["provider"]), {n: self.secrets.get(x) for n, x in refs.items()}, self.call, self.reach))
        if env == "test" and r["ok"]:
            step = "test_passed" if c["step"] in ("requested", "keys_added") else c["step"]
            self.db.execute("update pc_conn set test_ok=1, step=?, updated=? where id=?", (step, self.clock(), cid))
        if env == "live":
            self.db.execute("update pc_conn set live_ok=?, updated=? where id=?", (int(r["ok"]), self.clock(), cid))
        self._audit(cid, staff, "test", f"{env}: {r['detail']}")
        self.db.commit()
        return r

    def contract(self, staff, role, cid, contract_ref):
        self._check_staff(staff, role)
        c = self._row(cid)
        if not c["test_ok"]:
            raise ValueError("the test environment must pass before the contract is recorded")
        if not contract_ref:
            raise ValueError("the signed contract must be filed in LynkFiles first")
        self.db.execute("update pc_conn set contract_ref=?, step='contract_signed', approvals='[]', updated=? where id=?", (contract_ref, self.clock(), cid))
        self._audit(cid, staff, "contract", contract_ref)
        self.db.commit()
        return {"connection": cid, "step": "contract_signed"}

    def approve(self, staff, role, cid):
        """Two different staff approve going live; the live keys must have passed their own test."""
        self._check_staff(staff, role)
        c = self._row(cid)
        if c["step"] != "contract_signed":
            raise ValueError("record the signed contract first")
        if not self.built(c["provider"], c["slot"]):
            raise ValueError("the service steps must be built before this provider goes live")
        if not c["live_ok"]:
            raise ValueError("the live keys must pass their test first")
        if self.watch and self.watch.lacking(cid, int(self.clock()) // 86400):
            raise ValueError("every needed paper must be filed and checked first")
        if staff in c["approvals"]:
            raise PermissionError("the second approval must come from a different person")
        approvals = c["approvals"] + [staff]
        step = "live" if len(approvals) >= 2 else "contract_signed"
        self.db.execute("update pc_conn set approvals=?, step=?, updated=? where id=?", (json.dumps(approvals), step, self.clock(), cid))
        self._audit(cid, staff, "approve", step)
        self.db.commit()
        return {"connection": cid, "step": step, "approvals": len(approvals)}

    def unplug(self, staff, role, cid, reason):
        self._check_staff(staff, role)
        if not reason:
            raise ValueError("say why the provider is unplugged")
        c = self._row(cid)
        for env in c["refs"].values():
            for ref in env.values():
                self.secrets.drop(ref)
        self.db.execute("update pc_conn set step='unplugged', live_ok=0, refs='{}', updated=? where id=?", (self.clock(), cid))
        self._audit(cid, staff, "unplug", reason)
        self.db.commit()
        return {"connection": cid, "step": "unplugged", "revoke": sorted(r for env in c["refs"].values() for r in env.values())}

    def built(self, provider, slot):
        """Do LynkOmni's own steps for this service run on this provider: a ready-made connector, or the slot's real adapter."""
        return bool(self._provider(provider)[0] or directory.slots()[slot].get("real_adapter"))

    def is_live(self, slot, country):
        if self.watch: return self.watch.is_ready(slot, country, int(self.clock()) // 86400)
        r = self.db.execute("select 1 from pc_conn where slot=? and country=? and step='live'", (slot, country)).fetchone()
        return bool(r)

    def live(self):
        """Every live connection: its number, service and country."""
        return [{"id": i, "slot": s, "country": c} for i, s, c in self.db.execute("select id,slot,country from pc_conn where step='live' order by id")]

    def view(self, cid):
        """What the Partner Hub shows: never a key, only which keys are added."""
        c = self._row(cid)
        return {"id": c["id"], "provider": c["provider"], "slot": c["slot"], "country": c["country"], "step": c["step"],
                "keys": {env: sorted(r) for env, r in c["refs"].items()}, "test_ok": c["test_ok"], "live_ok": c["live_ok"],
                "contract": bool(c["contract_ref"]), "approvals": len(c["approvals"]),
                "way": None if self._provider(c["provider"])[0] else self._way(cid, c["provider"])[0], "built": self.built(c["provider"], c["slot"])}

    def audit(self, cid):
        return [{"staff": s, "action": a, "detail": d, "at": t} for s, a, d, t in self.db.execute("select staff,action,detail,at from pc_audit where conn=? order by rowid", (cid,))]

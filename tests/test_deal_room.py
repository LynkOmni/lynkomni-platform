"""The deal room (enterprise step 11, COL-001): email and calendar are off until approved, and only a person's own consent opens them."""
import datetime
import json
import os
import re
import unittest
import urllib.parse
from pathlib import Path

from core import regions
from providers import connect
from services.mail_calendar_partners import GoogleMailCalendar, MicrosoftMailCalendar, SandboxMailCalendar

ROOT = Path(__file__).resolve().parents[1]
load = lambda *p: json.loads(ROOT.joinpath(*p).read_text(encoding="utf-8"))
ROOM = load("catalog", "crm.v1.json")["deal_room"]


class DealRoom(unittest.TestCase):
    def setUp(self):
        os.environ.pop("LYNK_MODE", None)          # these checks are about real users, never the sandbox

    def test_off_everywhere_until_a_provider_is_approved(self):
        countries = load("contract", "countries.v1.json")
        codes = [c["code"] if isinstance(c, dict) else c for c in (countries.get("countries") or countries)]
        self.assertGreater(len(codes), 100)
        for code in codes:
            with self.subTest(country=code):
                self.assertFalse(regions.enabled(code, "mail_calendar"))

    def test_the_ledger_names_the_partner_and_that_nobody_pays(self):
        item = next(i for i in load("providers", "registry.v1.json")["items"] if i["id"] == "mail_calendar")
        self.assertEqual((item["who_pays"], ROOM["partner"]), ("none", "mail_calendar"))

    def test_both_messages_are_registered_and_carry_no_words(self):
        kinds = {k["id"]: k for k in load("catalog", "messages.v1.json")["kinds"]}
        for m in ROOM["messages"].values():
            self.assertIn(m, kinds)
        self.assertEqual(kinds["deal_mention"]["lock_screen"], "neutral")
        event = next(v for v in [load("merchant", "events.v1.json")] + list(load("merchant", "events.v1.json").values()) if isinstance(v, dict) and "DealMentioned" in v)["DealMentioned"]
        self.assertEqual(event["payload"], ["deal", "note", "mentioned"])

    def test_the_sandbox_never_claims_consent_and_never_hands_over_a_message(self):
        door = SandboxMailCalendar()
        self.assertEqual(door.ask("r1", "email")["state"], "pending")
        self.assertFalse(door.ask("", "email")["ok"])
        self.assertFalse(door.ask("r1", "contacts")["ok"])
        door.sample["ref"] = [{"uid": "a", "seq": 0, "subject": "Old", "at": "2027-01-01T09:00Z", "people": []},
                              {"uid": "b", "seq": 0, "subject": "New", "at": "2027-01-12T09:00Z", "people": [], "body": "secret words", "attachments": ["x"]}]
        got = door.items("ref", "email", "2027-01-11")
        self.assertEqual([x["uid"] for x in got], ["b"])
        self.assertNotIn("body", got[0]); self.assertNotIn("attachments", got[0])
        self.assertEqual(door.items("someone-else", "email", "2027-01-01"), [])

    def test_every_line_on_a_customers_timeline_has_words(self):
        engines = "".join((ROOT / "ts" / "src" / f).read_text(encoding="utf-8") for f in ("deallive.ts", "leadlive.ts"))
        kinds = {f"deal_{k}" for k in re.findall(r'this\.step\(d, who, "([a-z_]+)"', engines)} | set(re.findall(r'crm\.record\([^,]+, "([a-z_]+)"', engines)) | {"deal_slipped", "deal_close", "deal_meeting", "deal_email"}
        lines = re.search(r"const DEAL_LINE[^=]*= \{(.*?)\};", (ROOT / "ts" / "src" / "crmview.ts").read_text(encoding="utf-8"), re.S).group(1)
        self.assertEqual(sorted(k for k in kinds if f"{k}: [" not in lines), [])


class Connected(unittest.TestCase):
    """The two ready-made connectors against made-up answers in the shape the providers publish; never run against them yet."""
    BACK, NOW = "https://app.lynkomni.com/crm/connected", datetime.datetime(2027, 1, 11, 12, 0, tzinfo=datetime.timezone.utc)

    def door(self, cls, said):
        store = connect.MemorySecrets(); refs = {}
        for n in connect.key_names(cls.connector):
            refs[n] = connect.secret_ref(cls.connector, "test", n); store.put(refs[n], f"value-of-{n}")
        self.sent, self.store = [], store
        def transport(method, url, headers, body, timeout=20):
            self.sent.append((method, url, headers, (body or b"").decode()))
            a = next(v for k, v in said if k in f"{method} {url}"); a = a(url, (body or b"").decode()) if callable(a) else a
            return (a, {}, b"{}") if isinstance(a, int) else (200, {}, json.dumps(a).encode())
        return cls(connect.Connector(cls.connector, "test", refs, store, transport), store, self.BACK, lambda: self.NOW)

    def joined(self, d, scope):
        a = d.ask("r1", scope); q = urllib.parse.parse_qs(urllib.parse.urlsplit(a["page"]).query)
        self.assertEqual(q["code_challenge_method"], ["S256"]); self.assertNotIn("value-of-client_secret", a["page"])
        got = d.came_back(q["state"][0], "code-1"); self.assertIsNone(d.came_back(q["state"][0], "code-1"), "a state is good once")
        return got and got["ref"]

    def test_google_meetings_and_mail_without_a_word_of_them(self):
        tok = {"access_token": "short", "refresh_token": "LASTING", "expires_in": 3599, "scope": "https://www.googleapis.com/auth/calendar.events.owned https://www.googleapis.com/auth/gmail.metadata"}
        ev = [{"id": "e1", "iCalUID": "u1", "sequence": 2, "summary": "Plan", "start": {"dateTime": "2027-01-12T10:00:00+01:00"}, "end": {"dateTime": "2027-01-12T10:45:00+01:00"}, "organizer": {"email": "Ann@Shop.com"}, "attendees": [{"email": "bo@buyer.com"}]},
              {"id": "e2_1", "iCalUID": "u2", "recurringEventId": "e2", "originalStartTime": {"dateTime": "2027-01-13T08:00:00Z"}, "start": {"dateTime": "2027-01-13T09:00:00Z"}, "end": {"dateTime": "2027-01-13T09:30:00Z"}, "visibility": "private", "summary": "Doctor"},
              {"id": "e3", "iCalUID": "u3", "start": {"date": "2027-01-14"}, "end": {"date": "2027-01-15"}, "status": "cancelled"}]
        hd = lambda **h: {"payload": {"headers": [{"name": k.replace("_", "-"), "value": v} for k, v in h.items()]}}
        ms = lambda day: str(int(datetime.datetime.fromisoformat(day + "T07:30:00+00:00").timestamp() * 1000))
        mails = {"m1": {"id": "m1", "internalDate": ms("2027-01-11"), **hd(Message_ID="<a@x>", Subject="Offer", From="Bo <bo@buyer.com>", To="ann@shop.com, cy@buyer.com")}, "m2": {"id": "m2", "internalDate": ms("2027-01-11"), "labelIds": ["DRAFT"], **hd()}, "m3": {"id": "m3", "internalDate": ms("2027-01-10"), **hd(Subject="Before consent")}}
        d = self.door(GoogleMailCalendar, [("/token", tok), ("/revoke", {}), ("/calendars/primary/events?timeMin", lambda u, b: {"items": ev[:2], "nextPageToken": "p/2"} if "pageToken=&" in u else {"items": ev[2:]}),
                                           ("messages?maxResults", {"messages": [{"id": x} for x in mails]}), ("/messages/", lambda u, b: mails[u.split("/messages/")[1][:2]])])
        cal = self.joined(d, "calendar"); got = d.items(cal, "calendar", "2027-01-11")
        self.assertEqual([(x["uid"], x["seq"], x["subject"], x["at"], x["minutes"], x["private"], x["cancelled"]) for x in got],
                         [("u1", 2, "Plan", "2027-01-12T09:00Z", 45, False, False), ("u2@2027-01-13T08:00Z", 0, "", "2027-01-13T09:00Z", 30, True, False), ("u3", 0, "", "2027-01-14T00:00Z", 1440, False, True)])
        self.assertEqual(got[0]["people"], ["ann@shop.com", "bo@buyer.com"]); self.assertIn("pageToken=p%2F2", self.sent[-1][1]); self.assertNotIn("description", self.sent[-1][1])
        mail = self.joined(d, "email"); self.assertEqual(d.items(mail, "email", "2027-01-11"), [{"uid": "a@x", "seq": 0, "subject": "Offer", "at": "2027-01-11T07:30Z", "people": ["ann@shop.com", "bo@buyer.com", "cy@buyer.com"], "private": False}])
        self.assertTrue(all("format=metadata" in u for _, u, _, _ in self.sent if "/messages/" in u)); self.assertNotIn("LASTING", json.dumps(got))
        self.assertTrue(d.end(mail)["ended_at_provider"]); self.assertIsNone(d.items(mail, "email", "2027-01-11"))

    def test_an_entry_of_our_own_is_never_doubled_and_invites_nobody(self):
        tok = {"access_token": "s", "refresh_token": "L", "scope": "https://www.googleapis.com/auth/calendar.events.owned"}; first = [409]; held = {}
        def add(u, b): held.update(json.loads(b)); return first.pop() if first else {"id": held["id"]}
        d = self.door(GoogleMailCalendar, [("/token", tok), ("POST https://www.googleapis.com/calendar", add), ("PATCH", lambda u, b: {"id": held["id"]}), ("DELETE", 410), ("GET", lambda u, b: {"items": [{"id": held["id"], "iCalUID": "theirs", "start": {"dateTime": "2027-01-20T09:00:00Z"}, "end": {"dateTime": "2027-01-20T09:30:00Z"}}]})])
        ref = self.joined(d, "calendar"); e = {"uid": "lynk:MT1", "title": "Demo", "at": "2027-01-20T09:00Z", "minutes": 30, "cancelled": False}
        self.assertTrue(d.put(ref, e)["ok"], "the first try had gone through; its answer was lost"); self.assertRegex(held["id"], "^[a-v0-9]{5,1024}$"); self.assertNotIn("attendees", held)
        self.assertTrue(d.put(ref, {**e, "title": "Demo 2"})["ok"]); self.assertEqual(self.sent[-1][0], "PATCH"); self.assertTrue(all("sendUpdates=none" in u for m, u, _, _ in self.sent if m in ("POST", "PATCH") and "/calendar/" in u))
        self.assertEqual([x["uid"] for x in d.items(ref, "calendar", "2027-01-11")], ["lynk:MT1"]); self.assertTrue(d.put(ref, {**e, "cancelled": True})["ok"], "already gone there is gone")

    def test_microsoft_reads_the_same_and_half_an_answer_is_none(self):
        tok = {"access_token": "s", "refresh_token": "L1", "expires_in": 3600, "scope": "Calendars.ReadWrite"}; who = lambda a: {"emailAddress": {"address": a}}
        one = lambda n: {"id": f"id{n}", "iCalUId": f"u{n}", "lastModifiedDateTime": "2027-01-10T08:00:00.1234567Z", "subject": f"S{n}", "start": {"dateTime": "2027-01-12T10:00:00.0000000"}, "end": {"dateTime": "2027-01-12T11:00:00.0000000"}, "organizer": who("Ann@shop.com"), "attendees": [who("bo@buyer.com")], "sensitivity": "normal", "isCancelled": False}
        ok = [True]; d = self.door(MicrosoftMailCalendar, [("/token", tok), ("calendarView", lambda u, b: {"value": [one(n) for n in range(100)]} if u.endswith("skip=0") else {"value": [one(100)]} if ok[0] else 503)])
        ref = self.joined(d, "calendar"); got = d.items(ref, "calendar", "2027-01-11"); self.assertEqual(len(got), 101); self.assertEqual((got[0]["seq"], got[0]["at"], got[0]["minutes"], got[0]["people"]), (202701100800, "2027-01-12T10:00Z", 60, ["ann@shop.com", "bo@buyer.com"]))
        ok[0] = False; self.assertIsNone(d.items(ref, "calendar", "2027-01-11"), "one page missing"); self.assertFalse(d.end(ref)["ended_at_provider"], "said plainly: the person ends it there too")
        self.assertIsNone(self.joined(self.door(MicrosoftMailCalendar, [("/token", {**tok, "scope": "User.Read"})]), "calendar"), "unticked on the provider's page")


if __name__ == "__main__":
    unittest.main()

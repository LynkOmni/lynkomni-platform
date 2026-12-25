"""Calendar files in and out (build section 11): LynkProj's dated tasks for any other tool, and another tool's tasks into a project."""
import unittest

from core import calendar_file as CF
from tests.test_api_routes import Base, T

CRLF = "\r\n"
def file(*items): return CRLF.join(["BEGIN:VCALENDAR", "VERSION:2.0", *items, "END:VCALENDAR", ""])
def todo(uid, name, *more, kind="VTODO"): return CRLF.join([f"BEGIN:{kind}", *([f"UID:{uid}"] if uid else []), *([f"SUMMARY:{name}"] if name else []), *more, f"END:{kind}"])


class Rules(unittest.TestCase):
    def test_what_goes_out_comes_back_the_same_in_every_script(self):
        x = [{"ref": "LOTSK-1", "title": "Order paint; blue, not red\\grey", "day": 20833}, {"ref": "LOTSK-2", "title": "اطلب الطلاء " * 12 + "🚚", "day": 0}, {"ref": "LOTSK-3", "title": "a\nb", "day": 20883, "state": "cancelled"}]
        t = CF.write(x, 1_800_000_000); self.assertTrue(all(len(l.encode()) <= 75 for l in t.split(CRLF)), "no line over 75 bytes"); self.assertIn("DTSTART;VALUE=DATE:20270115" + CRLF + "DTEND;VALUE=DATE:20270116", t); self.assertIn("DTSTAMP:20270115T080000Z", t)
        back, left = CF.read(t); self.assertEqual(([(b["uid"], b["day"], b["state"]) for b in back], left), ([("LOTSK-1@lynkomni.com", 20833, "todo"), ("LOTSK-2@lynkomni.com", 0, "todo"), ("LOTSK-3@lynkomni.com", 20883, "cancelled")], 0)); self.assertEqual([back[0]["title"], back[1]["title"], back[2]["title"]], [x[0]["title"], x[1]["title"].strip(), "a b"])
    def test_other_tools_files(self):
        got, left = CF.read("\ufeff" + file(todo("1", "Due wins", "DTSTART:20270101T090000Z", "DUE;TZID=\"Africa/Kigali:x\":20270102T170000"), todo("2", "Long na", ).replace("Long na", "Long na" + CRLF + " me"), todo("3", "With an alarm", "BEGIN:VALARM", "SUMMARY:not this", "UID:9", "END:VALARM", "STATUS:IN-PROCESS"), todo("4", "", "DUE:20270101"), todo("", "No id"), todo("5", "No such day", "DUE:20270230"), todo("1", "Again"), todo("6", "Meeting", "DTSTART:20270103T080000", kind="VEVENT")))
        self.assertEqual([(x["uid"], x["title"], x["day"], x["state"]) for x in got], [("1", "Due wins", 20820, "todo"), ("2", "Long name", None, "todo"), ("3", "With an alarm", None, "doing"), ("5", "No such day", None, "todo"), ("6", "Meeting", 20821, "todo")]); self.assertEqual(left, 2)
        for bad in ("", None, "hello", "BEGIN:VCARD\r\n", " BEGIN:VCALENDAR\r\n"): self.assertRaises(ValueError, CF.read, bad)
        self.assertRaises(ValueError, CF.read, file(*[todo(str(i), "x") for i in range(2001)]))


class InLynkProj(Base):
    def test_tasks_come_in_once_and_go_out_again(self):
        pr = self.ok("projects:projects.write", "POST", body={"name": "Shop refit"})["id"]; f = file(todo("a@tool", "Order the paint", "DUE;VALUE=DATE:20270115"), todo("b@tool", "Call the electrician", "STATUS:IN-PROCESS"), todo("c@tool", "Done long ago", "STATUS:COMPLETED"), todo("", "Nobody"))
        go = lambda t: (lambda r: (r["added"], r["already"], r["unused"]))(self.ok("projects:projects.write", "PATCH", f"/{pr}", {"calendar": t})); self.assertEqual([go(f), go(f)], [(2, 1, 1), (0, 3, 1)])
        l = self.ok("projects:tasks.read", tail=f"?project={pr}")["records"]; self.assertEqual([(t["title"], t["state"], t["due_day"]) for t in l], [("Order the paint", "todo", 20833), ("Call the electrician", "doing", None)])
        out = self.ok("projects:tasks.read", tail="?as=calendar")["calendar"]; self.assertEqual([(x["title"], x["day"]) for x in CF.read(out)[0]], [("Order the paint", 20833)]); self.assertIn(l[0]["id"], out)
        self.d.allow("m2", self.app, self.scopes, "m2", now=T); self.assertEqual(self.ask("projects:projects.write", "PATCH", f"/{pr}", {"calendar": f}, m="m2")[0], 404); self.assertNotIn("paint", self.ok("projects:tasks.read", tail="?as=calendar", m="m2")["calendar"]); self.assertEqual(self.ask("projects:projects.write", "PATCH", f"/{pr}", {"calendar": "hello"})[0], 422)
    def test_the_one_calendar_shows_tasks_and_who_is_away_but_never_why(self):
        pr = self.p.projects.create("m1", "boss", "x", "list"); t = self.p.projects.add_task("m1", pr, "boss", "y", due=20833); self.p.projects.add_task("m1", pr, "boss", "no date"); sid = self.p.hr.add("m1", "boss", "permanent", "2026-01-01", "x"); self.p.hr.set_entitlement("m1", sid, "annual", 40); r = self.p.hr.request_leave("m1", sid, "annual", 2, "2027-02-01", "2027-02-02")["request"]
        cal = lambda: self.p.shared.calendar("m1", "2027-01-01", "2027-12-31"); self.assertEqual(cal(), [{"source": "task", "date": "2027-01-15", "ref": t}]); self.p.hr.answer_leave("m1", r, "boss", "approved"); self.assertEqual(cal()[1], {"source": "leave", "date": "2027-02-01", "ref": r, "until": "2027-02-02"}); self.assertNotIn("annual", str(cal()))


if __name__ == "__main__": unittest.main()

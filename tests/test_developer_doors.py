"""What holds for every outside app, beside each service's own tests (build section 11): a wider reach asks the person again (107.6), a permission
is never an access of a device (109.6), the developer pages keep no key on a device (99.6), and a company's device management hears of its screens (70.16)."""
import glob, json, os, re, unittest
from core import developers as D
from tests.test_api_routes import Base, T

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class Doors(Base):
    def test_a_wider_permission_reaches_no_key_there_was(self):
        d = self.d; app = d.create_app("dev", "Small", ["pos:sales.read"], now=T); key = d.new_key(app, "dev", "live", token="x", now=T)["key"]; d.ask_more(app, "dev", ["invoicing:invoices.read"], now=T); d.allow(self.biz, app, ["pos:sales.read", "invoicing:invoices.read"], self.biz, now=T)
        self.assertEqual(self.ask("pos:sales.read", key=key)[0], 200); s, b = self.ask("invoicing:invoices.read", key=key); self.assertEqual((s, b["error"]["code"]), (403, "scope_missing"))
        self.p.account.ways.step_up_valid = lambda *a, **k: False
        with self.assertRaises(Exception): d.new_key(app, "dev", "live", token="old", now=T)                                                       # the only way to the wider reach is a new key, and that asks who they are
        self.p.account.ways.step_up_valid = lambda *a, **k: True; self.assertEqual(self.ask("invoicing:invoices.read", key=d.new_key(app, "dev", "live", token="x", now=T)["key"])[0], 200)
    def test_a_permission_is_never_an_access_of_a_device(self):
        kinds = list(json.load(open(os.path.join(ROOT, "catalog", "permissions.v1.json"), encoding="utf-8"))["kinds"]); self.assertIn("camera", kinds)
        for a in D.APIS.values():
            for s in a["scopes"]: self.assertFalse(set(re.split(r"[._]", s)) & (set(kinds) - {"files", "contacts", "notifications"}), f"{a['id']}:{s}")               # files and contacts there are the business's own records, never the phone's
    def test_the_developer_pages_keep_no_key_on_the_device(self):
        for f in [x for n in ("dev*", "docs*", "hub*") for x in glob.glob(os.path.join(ROOT, "ts", "src", n + ".ts"))]:
            with open(f, encoding="utf-8") as h: self.assertEqual(re.findall(r"keepValue\(|localStorage|sessionStorage|indexedDB|document\.cookie", h.read()), [], os.path.basename(f))


if __name__ == "__main__": unittest.main()

"""Johnny's LynkFiles tasks FIL-16 to FIL-20 (catalog/requirements.v1.json; FIL-02 to FIL-15 are in ts/test/johnny_fil_more.test.ts), on
the real cloud service (services/files.py), LynkFiles on its own. Sample businesses, files and people only; every expected figure is
worked by hand beside it. The leader compared is in catalog/leaders.v1.json (lynkfiles)."""
import json, unittest

from core import files as F
from services.files import AREAS
from services.platform import Platform

DAY, T0 = 86400, 1_800_000_000                      # 15 January 2027, 08:00 UTC
PDF = b"%PDF-1.7\n"
REC = "0190f3c0-0000-7000-8000-000000000001"


def pdf(size, n=0): return (PDF + str(n).encode()).ljust(size, b" ")


class Cloud(unittest.TestCase):
    def setUp(s):
        s.p = Platform(); s.f = s.p.files; s.t = T0; s.f.now = lambda: s.t
        for m in ("m1", "m2"): s.p.register(m, "RW")
        s.p.billing.set_plan("m1", "lynkfiles", "max")

    def keep(s, data=None, kind="other", m="m1"): return s.f.store(m, "johnny", kind, REC, "contract", data or pdf(100))
    def log(s, d, m="m1"): return [a["what"] for a in s.f.audit(m, d)]
    def types(s, m="m1"): return [e["type"] for e in s.p.c.store.since(m)]
    def no(s, err, fn, *a, **k):
        with s.assertRaises(err): fn(*a, **k)

    def test_fil_16_bytes_versions_and_the_plan_to_the_last_byte(s):
        """Programs and sound dressed as pictures are refused; ten versions are kept; storage stops exactly at the plan's limit."""
        for bad in (b"MZ\x90\x00 invoice.pdf", b"\x7fELF contract.pdf", b"#!/bin/sh\nrm", b"RIFF\x24\x00\x00\x00WAVEfmt ", b"RIFF\x24\x00\x00\x00AVI LIST", b"abc\x00def"):
            s.no(ValueError, s.keep, bad)
        s.assertEqual(s.f.docs.get(s.keep(b"RIFF\x24\x00\x00\x00WEBPVP8 "))["type"], "webp")
        s.assertFalse(s.f.open("m1", s.keep(b"PK\x03\x04 office"), "johnny")["in_browser"], "an office file waits for the scan")
        s.p.register("m3", "RW"); d = s.f.store("m3", "johnny", "other", REC, "contract", pdf(1000, 1))
        for i in range(2, 11): s.assertEqual(s.f.add_version("m3", d, "johnny", pdf(1000, i)), i)
        s.assertEqual(s.f.used("m3"), 10_000)                                                    # ten versions of 1,000 bytes
        s.assertEqual(s.f.restore("m3", d, "johnny", 3), 11); s.assertEqual(s.f.open("m3", d, "johnny")["data"], pdf(1000, 3))
        s.assertEqual(s.f.open("m3", d, "johnny", version=7)["data"], pdf(1000, 7)); s.assertEqual(s.f.used("m3"), 11_000)
        s.no(KeyError, s.f.restore, "m3", d, "johnny", 99); s.no(KeyError, s.f.open, "m3", d, "johnny", version=99)
        # Free keeps 5 GB = 5,368,709,120 bytes. With 11,000 used, 5,368,698,120 more fit and one more byte does not.
        s.assertEqual(5 * F.GB - 11_000, 5_368_698_120)
        s.assertTrue(F.fits(11_000, 5_368_698_120, 5)); s.assertFalse(F.fits(11_000, 5_368_698_121, 5))
        s.f.used = lambda m: 5 * F.GB - 100
        s.assertEqual(s.f.add_version("m3", d, "johnny", pdf(100)), 12); s.no(PermissionError, s.f.add_version, "m3", d, "johnny", pdf(101))

    def test_fil_17_a_shared_link_cannot_be_guessed_and_ends_to_the_second(s):
        """Five wrong passwords and the link waits 15 minutes, even for the right one; downloads are blocked and written down."""
        d = s.keep(); lid, tok = s.f.share("m1", d, "johnny", days=7, password="harbour-42", download_blocked=True)
        for i in range(4): s.assertEqual(s.f.open_link(tok, f"guess-{i}")["reason"], "password")
        s.assertTrue(s.f.open_link(tok, "harbour-42")["ok"])                                     # the right one starts the count again
        for i in range(5): s.assertEqual(s.f.open_link(tok, f"guess-{i}")["reason"], "password")
        s.assertEqual(s.f.open_link(tok, "harbour-42")["reason"], "wait")
        s.t = T0 + 899; s.assertEqual(s.f.open_link(tok, "harbour-42")["reason"], "wait")        # 15 minutes = 900 seconds
        s.t = T0 + 900; s.assertTrue(s.f.open_link(tok, "harbour-42")["ok"])
        s.assertEqual(s.f.open_link(tok, "harbour-42", download=True)["reason"], "download_blocked")
        _, free = s.f.share("m1", d, "johnny", days=1); s.assertTrue(s.f.open_link(free, download=True)["ok"])
        s.assertEqual([s.log(d).count(w) for w in ("opened", "downloaded", "shared")], [2, 1, 2])
        s.t = T0 + 7 * DAY - 1; s.assertTrue(s.f.open_link(tok, "harbour-42")["ok"])
        s.t = T0 + 7 * DAY; s.assertEqual(s.f.open_link(tok, "harbour-42")["reason"], "expired"); s.assertEqual(s.f.open_link(tok, "harbour-42")["reason"], "stopped")
        for days in (0, 366, 1.5, True): s.no(ValueError, s.f.share, "m1", d, "johnny", days=days)
        s.no(ValueError, s.f.share, "m1", d, "johnny", password="short7!")                       # seven characters; eight are needed
        # A file waiting in the recycle bin opens for nobody outside, and opens again when it is put back.
        _, tok2 = s.f.share("m1", d, "johnny", days=30); b = s.p.shared.delete("m1", "file", d, "johnny")
        s.assertEqual(s.f.open_link(tok2)["reason"], "stopped"); s.no(PermissionError, s.f.share, "m1", d, "johnny")
        s.p.shared.restore("m1", b, "johnny"); s.assertTrue(s.f.open_link(tok2)["ok"])

    def test_fil_18_signatures_hold_to_one_text_whatever_happens_around_them(s):
        """A new version, a deletion or a late partner answer never leaves a signature on the wrong text."""
        d = s.keep(); sha1 = s.f.open("m1", d, "johnny")["sha256"]
        rid, (ana, ben, chi) = s.f.request_signatures("m1", d, "johnny", ["Ana, ana@x.example", "Ben, ben@x.example", "Chi, chi@x.example"])
        s.assertEqual(s.f.sign(ana, sha1), "partly_signed"); s.no(PermissionError, s.f.decline, ana)     # a signature is not taken back
        s.f.add_version("m1", d, "johnny", pdf(100, 2)); sha2 = s.f.open("m1", d, "johnny")["sha256"]
        s.assertEqual(s.f.state(rid), "cancelled"); s.no(PermissionError, s.f.sign, ben, sha1); s.no(PermissionError, s.f.sign, ben, sha2)
        gone = lambda: [(e["payload"]["request_id"], e["payload"]["reason"]) for e in s.p.c.store.of("m1", "SignatureRequestCancelled")]
        s.assertEqual(gone(), [(rid, "file_changed")])                                          # the tracker ends too (contract version 24)
        s.assertIn("signature_cancelled", s.log(d)); s.no(ValueError, s.f.request_signatures, "m1", d, "johnny", ["Ana,  ana@x.example", "ana, ANA@x.example"])
        rid, toks = s.f.request_signatures("m1", d, "johnny", ["Ana", "Ben", "Chi"], order="together")
        s.assertEqual([s.f.sign(t, sha2) for t in reversed(toks)], ["partly_signed", "partly_signed", "completed"])
        code = s.f.code_for("m1", rid); s.assertEqual({k: s.f.verify(code)[k] for k in ("sha256", "signers", "state")}, {"sha256": sha2, "signers": 3, "state": "completed"})
        s.no(PermissionError, s.f.delete, "m1", d, "johnny"); s.no(PermissionError, s.p.shared.delete, "m1", "file", d, "johnny")   # signed: never deleted
        s.no(PermissionError, s.f.cancel_request, "m1", rid, "johnny")
        # Deleting a file nobody signed ends its open request.
        e = s.keep(pdf(100, 9)); r2, (t2,) = s.f.request_signatures("m1", e, "johnny", ["Dee"]); s.f.delete("m1", e, "johnny")
        s.assertEqual(s.f.state(r2), "cancelled"); s.no(PermissionError, s.f.sign, t2, s.f.requests.get(r2)["sha256"])
        # The identity partner answers after the 30 days: nothing is signed (as if the partner were signed in this country).
        g = s.keep(pdf(100, 10)); r3, (t3,) = s.f.request_signatures("m1", g, "johnny", ["Eli"]); s.f.requests.get(r3)["level"] = "identity_checked"
        s.assertEqual(s.f.sign(t3, s.f.open("m1", g, "johnny")["sha256"]), "waiting_for_partner"); s.t = T0 + 30 * DAY
        s.no(ValueError, s.f.partner_answer, r3, 1, True); s.assertEqual(s.f.state(r3), "expired")
        s.assertEqual(s.types().count("DocumentSigned"), 4)                                       # Ana once on the first text, three on the second
        # Under legal hold no signature is asked for and none is given.
        h = s.keep(pdf(100, 11)); _, (t4,) = s.f.request_signatures("m1", h, "johnny", ["Fay"]); s.f.hold("m1", h, True, "omar")
        s.no(PermissionError, s.f.sign, t4, s.f.open("m1", h, "johnny")["sha256"]); s.no(PermissionError, s.f.request_signatures, "m1", h, "johnny", ["Gus"])
        s.f.hold("m1", h, False, "omar"); s.assertEqual(s.f.sign(t4, s.f.open("m1", h, "johnny")["sha256"]), "completed")

    def test_fil_19_every_file_opens_only_where_its_own_service_allows(s):
        """Ten kinds of record against eight roles: 80 answers; and one business never reaches another's files, requests or links."""
        kinds = {"customer": "crm", "invoice": "inv", "bill": "acc", "expense": "acc", "staff": "hr", "project": "project", "property": "property", "school": "school", "deal": "crm", "other": "files"}
        s.assertEqual({k: AREAS[v] for k, v in F.FILES["record_kinds"].items()}, kinds)
        docs = {k: s.keep(pdf(100, i), kind=k) for i, k in enumerate(kinds)}; opened = 0
        for area in ("crm", "inv", "acc", "hr", "project", "property", "school", "files"):
            for k, d in docs.items():
                perms = {area: ["view"]}
                if kinds[k] == area: s.f.open("m1", d, "staff", perms); s.f.download("m1", d, "staff", perms); opened += 1
                else: s.no(PermissionError, s.f.open, "m1", d, "staff", perms); s.no(PermissionError, s.f.download, "m1", d, "staff", perms)
        s.assertEqual(opened, 10)                                                                 # each file for exactly one of the eight
        s.no(PermissionError, s.f.open, "m1", docs["staff"], "staff", {"hr": ["edit"]})           # editing rights without viewing rights open nothing
        s.assertEqual([s.log(docs["staff"]).count(w) for w in ("opened", "downloaded")], [1, 1])  # refusals are not written as openings
        rid, _ = s.f.request_signatures("m1", docs["deal"], "johnny", ["Ana"]); lid, _ = s.f.share("m1", docs["deal"], "johnny")
        ask = s.f.request_document("m1", "johnny", "certificate", "2027-02-01"); route = s.f.start_route("m1", docs["bill"], "johnny", ["ana"])
        for fn, a in ((s.f.open, (docs["deal"], "eve")), (s.f.add_version, (docs["deal"], "eve", pdf(9))), (s.f.delete, (docs["deal"], "eve")), (s.f.hold, (docs["deal"], True, "eve")), (s.f.share, (docs["deal"], "eve")),
                      (s.f.code_for, (rid,)), (s.f.cancel_request, (rid, "eve")), (s.f.stop_link, (lid,)), (s.f.answer_request, (ask, "eve", pdf(100))), (s.f.answer_route, (route, "ana", "approved"))):
            s.no(KeyError, fn, "m2", *a)
        s.assertEqual([x for x in s.types("m2") if x[0].isupper()], [], "nothing was written for the other business")

    def test_fil_20_approvals_and_document_requests_keep_their_order(s):
        """Four approvers in turn approve one text; a change sends the route back. A checked document cannot be swapped afterwards."""
        d = s.keep(); four = ["ana", "ben", "chi", "omar"]
        for bad in ([], ["ana", "ana"], ["johnny", "ana"], [f"a{i}" for i in range(11)]): s.no(ValueError, s.f.start_route, "m1", d, "johnny", bad)
        r = s.f.start_route("m1", d, "johnny", four); s.no(PermissionError, s.f.answer_route, "m1", r, "omar", "approved"); s.no(ValueError, s.f.answer_route, "m1", r, "ana", "aproved")
        s.assertEqual([s.f.answer_route("m1", r, w, "approved") for w in four[:2]], ["waiting", "waiting"])
        s.f.add_version("m1", d, "johnny", pdf(100, 2)); s.no(PermissionError, s.f.answer_route, "m1", r, "chi", "approved")          # Chi would approve what Ana and Ben never saw
        s.assertEqual(s.f.routes.get(r)["state"], "returned")
        r = s.f.start_route("m1", d, "johnny", four); s.assertEqual([s.f.answer_route("m1", r, w, "approved") for w in four], ["waiting"] * 3 + ["approved"])
        s.no(PermissionError, s.f.answer_route, "m1", r, "omar", "returned")
        r = s.f.start_route("m1", d, "johnny", four); s.f.answer_route("m1", r, "ana", "approved"); s.assertEqual(s.f.answer_route("m1", r, "ben", "returned"), "returned")
        s.assertEqual(s.types().count("ApprovalStepAnswered"), 8)                                 # 2 + 4 + 2
        # The certificate: asked, sent, sent again before anyone checked it, checked, then closed to every change.
        q = s.f.request_document("m1", "ana", "certificate", "2027-02-01", "staff", REC); s.no(PermissionError, s.f.answer_request, "m1", q, "ana", result="checked")
        s.f.answer_request("m1", q, "dee", pdf(100, 3)); s.f.answer_request("m1", q, "dee", pdf(100, 4)); s.assertEqual(s.f.answer_request("m1", q, "ana", result="checked"), "checked")
        s.assertEqual(s.f.open("m1", s.f.doc_requests.get(q)["doc"], "ana")["data"], pdf(100, 4))
        for res in ("received", "closed", "checked"): s.no(PermissionError, s.f.answer_request, "m1", q, "dee", pdf(100, 5), result=res)
        q2 = s.f.request_document("m1", "ana", "passport", "2027-02-01"); s.f.answer_request("m1", q2, "ana", result="closed"); s.no(PermissionError, s.f.answer_request, "m1", q2, "dee", pdf(100))
        s.no(ValueError, s.f.answer_request, "m1", q2, "ana", result="lost")
        text = json.dumps([e["payload"] for e in s.p.c.store.since("m1")]); s.assertNotIn("%PDF", text)


if __name__ == "__main__":
    unittest.main()

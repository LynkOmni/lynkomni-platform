"""Takes the notices LynkOmni sends: checks the signature, answers at once, and does each one only once."""
import os
from http.server import BaseHTTPRequestHandler, HTTPServer

from lynkomni import LynkOmniError, notice

PORT, SEEN = int(os.environ.get("PORT") or 4242), set()


class Notices(BaseHTTPRequestHandler):
    def do_POST(self):
        body = self.rfile.read(int(self.headers.get("Content-Length") or 0))
        try:
            told = notice(os.environ.get("LYNKOMNI_SECRET", ""), self.headers.get("LynkOmni-Signature"), body)
        except LynkOmniError:
            print("Refused: not signed by LynkOmni", flush=True)
            return self.answer(400)
        self.answer(204)
        if told["id"] in SEEN:
            return
        SEEN.add(told["id"])
        print(f"New: {told['type']}", flush=True)  # your own work starts here

    def answer(self, status):
        self.send_response(status)
        self.send_header("Content-Length", "0")
        self.end_headers()

    def log_message(self, *words):
        pass


server = HTTPServer(("localhost", PORT), Notices)
print(f"Listening at http://localhost:{PORT}/notices", flush=True)
server.serve_forever()

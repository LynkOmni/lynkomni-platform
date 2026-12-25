"""What the LynkSDK tests share: the reference cloud behind a real web address, a line that can break in every way, and one driver for each
language (sdk/check), so the same request is made by all seven kits. A language whose tools are missing on this computer is left out by name."""
import functools, http.server, json, os, shutil, sqlite3, subprocess, tempfile, threading, time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); CHECK, KITS = os.path.join(ROOT, "sdk", "check"), os.path.join(ROOT, "sdk", "kits"); OUT = tempfile.mkdtemp(prefix="sdk-")
NEEDS = {"csharp": "dotnet", "go": "go", "java": "javac", "javascript": "node", "php": "php", "python": "python3", "ruby": "ruby"}
LANGS = [k for k, v in NEEDS.items() if shutil.which(v) and (k != "php" or b"curl" in subprocess.run(["php", "-m"], capture_output=True).stdout)]
class Built:
    how = {}
    @classmethod
    def of(s, lang):
        """The command that starts a language's driver, compiled once."""
        if lang not in s.how:
            env = {**os.environ, "DOTNET_CLI_TELEMETRY_OPTOUT": "1", "DOTNET_NOLOGO": "1"}; run = lambda *a, cwd=CHECK: subprocess.run(a, cwd=cwd, env=env, check=True, capture_output=True, text=True)
            try:
                if lang == "go": run("go", "build", "-o", f"{OUT}/go", ".", cwd=f"{CHECK}/go")
                if lang == "java": run("javac", "-Xlint:all", "-Werror", "-d", f"{OUT}/java", f"{KITS}/java/LynkOmni.java", "Driver.java")
                if lang == "csharp": run("dotnet", "build", "-c", "Release", f"-p:BaseIntermediateOutputPath={OUT}/obj/", "-o", f"{OUT}/cs", cwd=f"{CHECK}/csharp")
            except subprocess.CalledProcessError as e: raise AssertionError(f"{lang}: {e.stdout[-3000:]}{e.stderr[-3000:]}") from None
            s.how[lang] = {"go": [f"{OUT}/go"], "java": ["java", "-cp", f"{OUT}/java", "Driver"], "csharp": ["dotnet", f"{OUT}/cs/check.dll"], "javascript": ["node", "driver.mjs"], "php": ["php", "-d", "display_errors=stderr", "driver.php"], "python": ["python3", "-B", "driver.py"], "ruby": ["ruby", "-W", "driver.rb"]}[lang]
        return s.how[lang]


class Kit:
    """One running program that uses a kit."""
    def __init__(s, lang, url, key, **env):
        clean = {k: v for k, v in os.environ.items() if k.lower() not in ("http_proxy", "https_proxy", "all_proxy")}; s.lang = lang
        s.p = subprocess.Popen(Built.of(lang), cwd=CHECK, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, encoding="utf-8", env={**clean, "KIT": f"{KITS}/{lang}", "BASE": url, "LYNKOMNI_KEY": key, "FIRST_WAIT": "10", "TRIES": "4", "TIMEOUT_MS": "3000", **{k: str(v) for k, v in env.items()}})
    def do(s, op, **c):
        s.p.stdin.write(json.dumps({"op": op, **c}) + "\n"); s.p.stdin.flush(); line = s.p.stdout.readline()
        if not line: raise AssertionError(f"{s.lang} {op}: {s.p.stderr.read()[-3000:]}")
        return json.loads(line)
    def ok(s, op, **c): r = s.do(op, **c); assert "ok" in r, (s.lang, op, r); return r["ok"]
    def no(s, op, **c): r = s.do(op, **c); assert "error" in r, (s.lang, op, r); return r["error"]
    def close(s): s.p.stdin.close(); s.p.wait(20); s.p.stdout.close(); s.said = s.p.stderr.read(); s.p.stderr.close()


class Cloud:
    """The reference cloud on a web address of this computer. `breaks` holds what goes wrong next, one for each request."""
    def __init__(s, make):
        old = sqlite3.connect; sqlite3.connect = functools.partial(old, check_same_thread=False)
        try: s.t = make()
        finally: sqlite3.connect = old
        s.d, s.lock, s.breaks, s.seen, s.now = s.t.d, threading.Lock(), [], [], None; me = s
        class H(http.server.BaseHTTPRequestHandler):
            protocol_version = "HTTP/1.1"
            def log_message(s, *a): pass
            def handle_any(h):
                raw = h.rfile.read(int(h.headers.get("Content-Length") or 0)); bad = None
                with me.lock:
                    me.seen.append({"method": h.command, "path": h.path, "body": raw.decode(), **{k.lower(): v for k, v in h.headers.items()}}); bad = me.breaks.pop(0) if me.breaks else None
                if bad == "before": return h.drop()                                  # the line broke before the request arrived
                if isinstance(bad, tuple): return h.say(*bad)
                with me.lock: a = me.d.http(h.command, h.path, dict(h.headers), raw, "127.0.0.1", me.now)
                if bad == "after": return h.drop()                                   # it was done, and the answer was lost on the way
                if bad == "slow": time.sleep(4); return h.drop()
                if bad == "half": h.send_response(a[0]); h.send_header("Content-Length", str(len(a[2]))); h.end_headers(); h.wfile.write(a[2][:len(a[2]) // 2]); return h.drop()
                h.say(*a)
            def drop(h):
                h.close_connection = True
                try: h.connection.shutdown(2)
                except OSError: pass
            def say(h, status, headers, raw):
                h.send_response(status); [h.send_header(k, v) for k, v in headers.items()]; h.send_header("Content-Length", str(len(raw))) if status != 304 else None; h.end_headers(); h.wfile.write(raw)
            do_GET = do_POST = do_PATCH = do_DELETE = handle_any
        s.server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), H); s.server.daemon_threads = True; s.server.handle_error = (lambda *a: __import__("traceback").print_exc()) if os.environ.get("SDK_DEBUG") else lambda *a: None; threading.Thread(target=s.server.serve_forever, daemon=True).start(); s.url = f"http://127.0.0.1:{s.server.server_address[1]}"
    def close(s): s.server.shutdown(); s.server.server_close()

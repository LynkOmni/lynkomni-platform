<?php
/** LynkOmni's kit for PHP (LynkSDK). For a server or a till, never for an app in a customer's hands: the key is a secret.
 *  Money is a whole number in the smallest unit of its currency; quantities are thousandths; time is seconds since 1970. */
declare(strict_types=1);

namespace LynkOmni;

// <register>
// Written by tools/sdk_kits.py from LynkOmni's registers: do not edit by hand.
const API_VERSION = "2026-12-23";
const KIT_VERSION = "1.1.0";
const TRIES = 4;
const FIRST_WAIT_MS = 500;
const LONGEST_WAIT_MS = 8000;
const TOLD_WAIT_S = 60;
const TIMEOUT_S = 30;
const KEPT = 100;
const TOLERANCE_S = 300;
const RETRY = [429, 500, 502, 503, 504];
const RETRY_CODES = ["repeat_running"];
const NEVER = ["coming_soon", "day_used_up", "agent_day", "rule_day"];
const SAYS = ["no_connection" => ["LynkOmni could not be reached.", "Check the connection. A change can be put in the outbox and sent later."], "not_whole" => ["Only whole numbers are sent.", "Write money in its smallest unit and quantities in thousandths."], "no_key" => ["There is no key.", "Put the key in LYNKOMNI_KEY."], "bad_notice" => ["This notice was not signed by LynkOmni, or it is too old.", "Refuse it. Check that the secret and the untouched body are used."], "not_this_way" => ["These records cannot be used that way.", "Look at the permission's page in the documentation."], "bad_answer" => ["The answer could not be read.", "Try again. A change is safe to send again."]];
const APIS = [
  "pos" => ["catalog" => "lgmc", "orders" => "lgmc", "sales" => "lg", "shifts" => "lg"],
  "accounting" => ["books" => "lg", "journal" => "m", "reports" => "r"],
  "invoicing" => ["invoices" => "lgm", "credit_notes" => "m"],
  "crm" => ["contacts" => "lgmc", "partners.registrations" => "mc", "partners.updates" => "lg", "tasks" => "lgm"],
  "stock" => ["stock" => "lg", "holds" => "lgmc", "transfers" => "lgm", "reorders" => "m"],
  "rewards" => ["points" => "lgmc"],
  "analytics" => ["reports" => "r", "exports" => "lg"],
  "growth" => ["campaigns" => "lg", "audiences" => "lg"],
  "chat" => ["conversations" => "lgmc", "messages" => "m", "queues" => "lg", "statuses" => "lgm", "notices" => "m"],
  "support" => ["tickets" => "lgmc", "articles" => "lgmc"],
  "payments" => ["payments" => "lgmc", "refunds" => "mc"],
  "recovery" => ["retries" => "lgmc"],
  "checkout" => ["paylinks" => "lgmc"],
  "assistant" => ["assist" => "m", "drafts" => "m"],
  "cards" => ["cards" => "mc", "limits" => "mc", "statements" => "lg"],
  "developer" => ["apps" => "lgmc", "plans" => "lg"],
  "bookings" => ["availability" => "lg", "bookings" => "mc", "layouts" => "lg"],
  "essentials" => ["purchases" => "lgmc"],
  "motion-land" => ["units" => "lg", "trips" => "lg", "places" => "lg", "routes" => "lg", "maps" => "lg"],
  "motion-sea" => ["units" => "lg", "voyages" => "lg", "places" => "lg", "maps" => "lg"],
  "motion-air" => ["units" => "lg", "flights" => "lg", "places" => "lg", "maps" => "lg"],
  "map" => ["maps" => "lg", "places" => "lgmc", "areas" => "lgmc"],
  "trace" => ["shipments" => "lgm", "proof" => "lg", "passes" => "lgmc"],
  "guard" => ["assets" => "lg", "rules" => "lg"],
  "sentry" => ["alerts" => "lg", "incidents" => "lg"],
  "cctv" => ["cameras" => "lg", "clips" => "lg", "alarms" => "lg"],
  "gate" => ["lanes" => "lg", "passages" => "lg", "passes" => "lgm"],
  "ops" => ["apps" => "lg", "records" => "lgmc"],
  "storefront" => ["listings" => "lgmc", "orders" => "lg", "reviews" => "lg", "returns" => "lg", "problems" => "lg", "deliveries" => "lgmc"],
  "translation" => ["texts" => "m"],
  "identity" => ["identity" => "lgmc"],
  "usernames" => ["shops" => "lg"],
  "documents" => ["files" => "lgm", "documents" => "lgmc", "signatures" => "mc"],
  "attendance" => ["people" => "lgmc", "checkins" => "lg", "visitors" => "lg", "hours" => "lg"],
  "queue" => ["places" => "lg", "tickets" => "lgm", "waits" => "lg"],
  "survey" => ["surveys" => "lgm", "answers" => "lg", "results" => "lg"],
  "exchange" => ["rates" => "lg", "quotes" => "m", "requests" => "lgmc", "transfers" => "lgmc", "recipients" => "lg"],
  "bet" => ["shops" => "lg", "bets" => "lg", "tickets" => "lg", "payouts" => "lg", "referrals" => "lg", "settlements" => "lg"],
  "voting" => ["votes" => "lgm", "rolls" => "mc", "results" => "lg", "proofs" => "lg"],
  "check" => ["checks" => "lgm", "codes" => "lgmc", "helpers" => "m"],
  "hr" => ["staff" => "lgm", "leave" => "lgm"],
  "projects" => ["projects" => "lgmc", "tasks" => "lgmc", "time" => "lg"],
  "school" => ["classes" => "lg", "timetable" => "lg", "attendance" => "lg", "marks" => "lg", "fees" => "lg"],
  "academy" => ["courses" => "lgm", "learners" => "lg", "results" => "lg"],
  "property" => ["properties" => "lg", "units" => "lg", "leases" => "lg", "repairs" => "lgm"],
  "jobs" => ["jobs" => "lgmc", "applications" => "lg", "offers" => "mc"],
  "devices" => ["devices" => "lg", "connections" => "lgmc"],
];
// </register>

final class Problem extends \RuntimeException {
  public function __construct(public readonly int $status, public readonly string $codeName, public readonly string $reason, public readonly string $fix, public readonly array $fields = [], public readonly string $requestId = "") { parent::__construct(trim("$reason $fix")); }
  public static function own(string $code): self { return new self(0, $code, ...SAYS[$code]); }
}
function whole(mixed $v): void {
  if (is_float($v) || (is_int($v) && abs($v) > 2 ** 53 - 1)) throw Problem::own("not_whole");
  if (is_array($v) || $v instanceof \stdClass) foreach ($v as $x) whole($x);
}

final class Records {
  public function __construct(private Client $kit, private string $api, private string $name, private string $ways) {}
  private function ask(string $way, string $method, ?string $id = null, array $query = [], ?array $fields = null, ?string $repeatKey = null): array {
    if (!str_contains($this->ways, $way) || in_array($id, ["", ".", ".."], true)) throw Problem::own("not_this_way");
    return $this->kit->request($method, "/v1/{$this->api}/{$this->name}" . ($id === null ? "" : "/" . rawurlencode($id)), $query, $fields, $repeatKey);
  }
  /** One page: ["records" => [...], "next" => ...]. Ask for fewer fields with ["only" => "id,total_minor"]. */
  public function list(array $query = []): array { return $this->ask("l", "GET", null, $query); }
  public function get(string $id, array $query = []): array { return $this->ask("g", "GET", $id, $query); }
  /** A report has no list: it is read as one answer. */
  public function read(array $query = []): array { return $this->ask("r", "GET", null, $query); }
  public function make(array $fields, ?string $repeatKey = null): array { return $this->ask("m", "POST", null, [], $fields, $repeatKey); }
  public function change(string $id, array $fields, ?string $repeatKey = null): array { return $this->ask("c", "PATCH", $id, [], $fields, $repeatKey); }
  /** Every record, page after page. */
  public function each(array $query = []): \Generator {
    while (true) {
      $page = $this->list($query); foreach ($page["records"] as $r) yield $r;
      if ($page["next"] === null || $page["next"] === ($query["after"] ?? null)) return; $query["after"] = $page["next"];
    }
  }
}

final class Client {
  private array $kept = []; private array $apis = []; private \Closure $secret;
  public function __construct(?string $key = null, public readonly string $base = "https://api.lynkomni.com", public readonly string $business = "", public readonly string $version = API_VERSION, private int $tries = TRIES, private int $timeoutS = TIMEOUT_S, private int $firstWaitMs = FIRST_WAIT_MS, private string $proxy = "", private ?\Closure $watch = null, private string $app = "", private ?\Closure $send = null) {
    $key = $key ?: (getenv("LYNKOMNI_KEY") ?: ""); if ($key === "") throw Problem::own("no_key"); $this->secret = static fn(): string => $key;
    foreach (APIS as $api => $records) { $a = []; foreach ($records as $n => $ways) $a[strtr($n, ".", "_")] = new Records($this, $api, $n, $ways); $this->apis[strtr($api, "-", "_")] = (object) $a; }
  }
  public function __get(string $api): object { return $this->apis[$api] ?? throw Problem::own("not_this_way"); }
  public function __debugInfo(): array { return ["base" => $this->base, "business" => $this->business]; }
  /** The same kit with something else for one call or one business: $kit->with(timeoutS: 5)->pos->sales->list(). The first one stays as it was. */
  public function with(mixed ...$other): self { return new self(...($other + ["key" => ($this->secret)(), "base" => $this->base, "business" => $this->business, "version" => $this->version, "tries" => $this->tries, "timeoutS" => $this->timeoutS, "firstWaitMs" => $this->firstWaitMs, "proxy" => $this->proxy, "watch" => $this->watch, "app" => $this->app, "send" => $this->send])); }
  /** One request, tried again when that is safe: a change always carries one repeat key, so it is never done twice. */
  public function request(string $method, string $path, array $query = [], ?array $fields = null, ?string $repeatKey = null): array {
    if ($fields !== null) whole($fields); if ($repeatKey !== null && preg_match('/[\r\n]/', $repeatKey)) throw Problem::own("not_this_way");
    $q = http_build_query(array_filter(($this->business === "" ? [] : ["business" => $this->business]) + $query, fn($v) => $v !== null)); $url = rtrim($this->base, "/") . $path . ($q === "" ? "" : "?$q"); $kept = $method === "GET" ? ($this->kept[$url] ?? null) : null;
    $headers = ["Authorization: Bearer " . ($this->secret)(), "LynkOmni-Version: {$this->version}", "User-Agent: lynkomni-php/" . KIT_VERSION . ($this->app === "" ? "" : " " . preg_replace('/[^ -~]/', "", $this->app)), "Expect:"];
    if ($fields !== null) $headers[] = "Content-Type: application/json"; if ($method !== "GET") $headers[] = "Idempotency-Key: " . ($repeatKey ?? bin2hex(random_bytes(16))); if ($kept) $headers[] = "If-None-Match: {$kept[0]}";
    for ($n = 1; ; $n++) {
      $h = []; $began = hrtime(true); $body = $fields === null ? null : json_encode($fields ?: new \stdClass(), JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
      if ($this->send) { try { [$status, $h, $text] = ($this->send)($method, $url, $headers, $body); $h = array_change_key_case($h); } catch (\RuntimeException) { $status = 0; $text = false; } } else {
      $c = curl_init($url); if ($this->proxy !== "") curl_setopt_array($c, [CURLOPT_PROXY => $this->proxy, CURLOPT_NOPROXY => ""]); 
      curl_setopt_array($c, [CURLOPT_CUSTOMREQUEST => $method, CURLOPT_RETURNTRANSFER => true, CURLOPT_FOLLOWLOCATION => false, CURLOPT_TIMEOUT => $this->timeoutS, CURLOPT_HTTPHEADER => $headers, CURLOPT_HEADERFUNCTION => function ($_, $line) use (&$h) { $p = explode(":", $line, 2); if (count($p) === 2) $h[strtolower(trim($p[0]))] = trim($p[1]); return strlen($line); }]
        + ($fields === null ? [] : [CURLOPT_POSTFIELDS => $body]));
      $text = curl_exec($c); $status = curl_getinfo($c, CURLINFO_RESPONSE_CODE); }
      $told = $h["retry-after"] ?? null;
      if ($this->watch) try { ($this->watch)(["method" => $method, "path" => $path, "status" => $text === false ? 0 : $status, "ms" => (int) round((hrtime(true) - $began) / 1e6), "try" => $n, "request_id" => $h["request-id"] ?? ""]); } catch (\Throwable) { /* a watcher never breaks a request */ }
      if ($text === false) $problem = Problem::own("no_connection");
      else {
        if ($status === 304 && $kept) return json_decode($kept[1], true);
        $out = json_decode($text, true);
        if ($status < 300 && is_array($out)) { if ($method === "GET" && isset($h["etag"])) { unset($this->kept[$url]); $this->kept[$url] = [$h["etag"], $text]; if (count($this->kept) > KEPT) array_shift($this->kept); } return $out; }
        $e = is_array($out["error"] ?? null) ? $out["error"] : []; $problem = $status < 300 ? Problem::own("bad_answer") : new Problem($status, $e["code"] ?? "refused", $e["message"] ?? "The answer was $status.", $e["fix"] ?? "", $e["fields"] ?? [], $e["request_id"] ?? $h["request-id"] ?? "");
      }
      $again = !in_array($problem->codeName, NEVER, true) && ($problem->status === 0 || in_array($problem->status, RETRY, true) || in_array($problem->codeName, RETRY_CODES, true)); $wait = $told !== null && ctype_digit($told) ? (int) $told : null;
      if (!$again || $n >= $this->tries || ($wait !== null && $wait > TOLD_WAIT_S)) throw $problem;
      usleep((int) ($wait !== null ? $wait * 1e6 : min(LONGEST_WAIT_MS, $this->firstWaitMs * 2 ** ($n - 1)) * (500 + random_int(0, 500))));
    }
  }
  /** Changes made without a connection, kept in one file and sent later in their order, each only once. */
  public function outbox(string $file): Outbox { return new Outbox($this, $file); }
}

final class Outbox {
  public function __construct(private Client $kit, private string $file) {}
  private function load(): array {                                  // an empty object stays an object, so what is sent later is what was put in
    $d = is_file($this->file) ? json_decode(file_get_contents($this->file), false, 512, JSON_THROW_ON_ERROR) : (object) ["waiting" => [], "refused" => []]; $row = fn($x) => ["fields" => (array) $x->fields] + (array) $x;
    return ["waiting" => array_map($row, $d->waiting), "refused" => array_map($row, $d->refused)];
  }
  private function keep(array $d): void { $f = "{$this->file}.new"; $old = umask(0077); $h = fopen($f, "w"); umask($old); fwrite($h, json_encode($d, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE)); fflush($h); fsync($h); fclose($h); rename($f, $this->file); }
  /** Keeps a change to send later and gives back its repeat key. The state is queued until the cloud has answered. */
  public function put(string $method, string $path, array $fields): string { whole($fields); $d = $this->load(); $repeat = bin2hex(random_bytes(16)); $d["waiting"][] = ["method" => $method, "path" => $path, "fields" => $fields, "repeat" => $repeat]; $this->keep($d); return $repeat; }
  public function waiting(): array { return $this->load()["waiting"]; }
  public function refused(): array { return $this->load()["refused"]; }
  /** Sends what waits. It stops at the first one that finds no connection; one that is refused is set aside with its reason. */
  public function send(): array {
    $accepted = [];
    while (($d = $this->load())["waiting"]) {
      $x = $d["waiting"][0];
      try { $accepted[] = ["repeat" => $x["repeat"], "answer" => $this->kit->request($x["method"], $x["path"], [], $x["fields"], $x["repeat"])]; }
      catch (Problem $e) { if (in_array($e->status, [0, 401, 402, 429], true) || $e->status >= 500) break; $d["refused"][] = $x + ["code" => $e->codeName, "why" => $e->getMessage()]; }
      array_shift($d["waiting"]); $this->keep($d);
    }
    $d = $this->load(); return ["accepted" => $accepted, "waiting" => count($d["waiting"]), "refused" => count($d["refused"])];
  }
}

/** Whether a notice was signed by LynkOmni in the last five minutes. Give the body exactly as it came, before it is read as JSON. */
function trusted(string $secret, string $header, string $body, ?int $now = null): bool {
  $t = null; $signs = []; foreach (explode(",", $header) as $p) { $x = explode("=", $p, 2); if (count($x) < 2) continue; if ($x[0] === "t") $t ??= $x[1]; elseif ($x[0] === "v1") $signs[] = $x[1]; }
  if ($t === null || !preg_match('/\A[0-9]{1,15}\z/', $t) || abs(($now ?? time()) - (int) $t) > TOLERANCE_S) return false;
  $want = hash_hmac("sha256", (int) $t . ".$body", $secret); foreach ($signs as $v) if (hash_equals($want, $v)) return true; return false;
}
/** A signature as LynkOmni makes it, for your own tests: send your server a notice with this header. */
function sign(string $secret, string $body, ?int $now = null): string { $t = $now ?? time(); return "t=$t,v1=" . hash_hmac("sha256", "$t.$body", $secret); }
/** The notice itself, once its signature is right. */
function notice(string $secret, string $header, string $body, ?int $now = null): array { if (!trusted($secret, $header, $body, $now)) throw Problem::own("bad_notice"); return json_decode($body, true, 512, JSON_THROW_ON_ERROR); }

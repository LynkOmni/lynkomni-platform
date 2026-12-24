<?php
$E = getenv(); require "{$E["KIT"]}/lynkomni.php";
$o = ["base" => $E["BASE"], "business" => $E["BUSINESS"] ?? ""]; if (($E["TRIES"] ?? "") !== "") $o["tries"] = (int) $E["TRIES"]; if (($E["FIRST_WAIT"] ?? "") !== "") $o["firstWaitMs"] = (int) $E["FIRST_WAIT"]; if (($E["TIMEOUT_MS"] ?? "") !== "") $o["timeoutS"] = max(1, intdiv((int) $E["TIMEOUT_MS"], 1000));
$kit = new LynkOmni\Client(...$o);
$rec = fn($c) => $kit->{strtr($c["api"], "-", "_")}->{strtr($c["rec"], ".", "_")}; $q = fn($c) => $c["query"] ?? [];
$do = ["list" => fn($c) => $rec($c)->list($q($c)), "get" => fn($c) => $rec($c)->get($c["id"], $q($c)), "read" => fn($c) => $rec($c)->read($q($c)), "make" => fn($c) => $rec($c)->make($c["fields"], $c["repeat"] ?? null), "change" => fn($c) => $rec($c)->change($c["id"], $c["fields"], $c["repeat"] ?? null),
  "each" => fn($c) => array_map(fn($r) => $r["id"], iterator_to_array($rec($c)->each($q($c)), false)), "float" => fn($c) => $rec($c)->make(["price_minor" => 1.5]), "big" => fn($c) => $rec($c)->make(["lines" => [["n" => 2 ** 53]]]), "put" => fn($c) => $kit->outbox($c["file"])->put($c["method"], $c["path"], $c["fields"]), "send" => fn($c) => $kit->outbox($c["file"])->send(),
  "box" => fn($c) => ["waiting" => $kit->outbox($c["file"])->waiting(), "refused" => $kit->outbox($c["file"])->refused()], "trusted" => fn($c) => LynkOmni\trusted($c["secret"], $c["header"], $c["body"], $c["now"]), "notice" => fn($c) => LynkOmni\notice($c["secret"], $c["header"], $c["body"], $c["now"]), "show" => fn($c) => print_r($kit, true) . json_encode($kit) . print_r($kit->pos, true),
  "many" => fn($c) => count(array_map(fn() => $rec($c)->list($q($c)), range(1, $c["n"])))];
while (($line = fgets(STDIN)) !== false) {
  $c = json_decode($line); $f = $c->fields ?? null; $c = json_decode($line, true); if ($f !== null) $c["fields"] = (array) $f;
  try { $out = ["ok" => $do[$c["op"]]($c)]; } catch (LynkOmni\Problem $e) { $out = ["error" => ["status" => $e->status, "code" => $e->codeName, "message" => $e->reason, "fix" => $e->fix, "fields" => $e->fields, "request_id" => $e->requestId, "text" => (string) $e]]; }
  echo json_encode($out), "\n";
}

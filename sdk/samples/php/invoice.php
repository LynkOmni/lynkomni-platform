<?php
// Makes an invoice, even without internet: the change waits in a file and is sent the next time, only once.
require __DIR__ . "/lynkomni.php";

$customer = $argv[1] ?? "sample-4";
$amount = (int) ($argv[2] ?? "1500");
$kit = new LynkOmni\Client(base: getenv("LYNKOMNI_BASE") ?: "https://api.lynkomni.com");
$box = $kit->outbox("waiting.json");
$before = count($box->refused());
$box->put("POST", "/v1/invoicing/invoices", ["customer" => $customer, "lines" => [["quantity_thousandths" => 1000, "unit_minor" => $amount]]]);
$sent = $box->send();
foreach ($sent["accepted"] as $done) {
    echo "Made {$done["answer"]["number"]}: {$done["answer"]["total_minor"]} {$done["answer"]["currency"]}\n";
}
foreach (array_slice($box->refused(), $before) as $no) {
    echo "Refused: {$no["why"]}\n";
}
if ($sent["waiting"] > 0) {
    echo "No internet. Kept, and sent next time: {$sent["waiting"]}\n";
}

<?php
// Adds up every sale since a day, for each currency. Money stays a whole number in the smallest unit.
require __DIR__ . "/lynkomni.php";

$kit = new LynkOmni\Client(base: getenv("LYNKOMNI_BASE") ?: "https://api.lynkomni.com");
$sums = [];
foreach ($kit->pos->sales->each(isset($argv[1]) ? ["from" => $argv[1]] : []) as $sale) {
    if ($sale["voided"]) {
        continue;
    }
    $sums[$sale["currency"]] ??= ["sales" => 0, "total" => 0];
    $sums[$sale["currency"]]["sales"] += 1;
    $sums[$sale["currency"]]["total"] += $sale["total_minor"];
}
ksort($sums);
foreach ($sums as $currency => $sum) {
    echo "$currency: {$sum["sales"]} sales, {$sum["total"]} in the smallest unit\n";
}

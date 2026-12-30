<?php
// Takes the notices LynkOmni sends: checks the signature, answers at once, and does each one only once.
// Start it with: php -S localhost:4242 notices.php
require __DIR__ . "/lynkomni.php";

function say(string $line): void
{
    file_put_contents("php://stdout", "$line\n");
}

try {
    $told = LynkOmni\notice(getenv("LYNKOMNI_SECRET") ?: "", $_SERVER["HTTP_LYNKOMNI_SIGNATURE"] ?? "", file_get_contents("php://input"));
} catch (LynkOmni\Problem) {
    say("Refused: not signed by LynkOmni");
    http_response_code(400);
    return;
}
http_response_code(204);
$seen = fopen(__DIR__ . "/seen.txt", "a+"); // PHP forgets between two requests, so the numbers are kept in a file
flock($seen, LOCK_EX);
rewind($seen);
if (!in_array($told["id"], explode("\n", stream_get_contents($seen)), true)) {
    fwrite($seen, $told["id"] . "\n");
    say("New: " . $told["type"]); // your own work starts here
}
fclose($seen);

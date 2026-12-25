# Send a change only once

If the connection breaks, send the same request again with the same Idempotency-Key. You get the first answer again, and nothing is done twice.

```
curl -X POST "https://api.lynkomni.com/v1/pos/catalog" \
  -H "Authorization: Bearer $LYNKOMNI_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: $(openssl rand -hex 16)" \
  -d '{"name":"Sample soap","price_minor":1500}'
```

LynkOmni remembers each Idempotency-Key for 30 days.

Read next: https://lynkomni.com/developers/docs/errors.md https://lynkomni.com/developers/docs/limits.md

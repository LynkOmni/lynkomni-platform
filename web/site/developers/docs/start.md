# Your first request

Practice shops and a practice server. Nothing here reaches a real business.

1. Make an app and choose what it may do.

2. Make a practice place. It is a made-up business of your own.

3. Make a practice key for that place and copy it.

Put the key in LYNKOMNI_KEY on your computer, so it is never written in your code.

4. Send this request. It lists the products of your practice place.

```
curl "https://api.lynkomni.com/v1/pos/catalog" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

5. Now make a product of your own.

```
curl -X POST "https://api.lynkomni.com/v1/pos/catalog" \
  -H "Authorization: Bearer $LYNKOMNI_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: $(openssl rand -hex 16)" \
  -d '{"name":"Sample soap","price_minor":1500}'
```

Read next: https://lynkomni.com/developers/docs/numbers.md https://lynkomni.com/developers/docs/repeat.md https://lynkomni.com/developers/docs/errors.md

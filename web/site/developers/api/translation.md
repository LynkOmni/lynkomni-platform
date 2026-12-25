# Translation

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| translation:texts.write | Makes changes |

## What you can ask

| Request | Permission |
|---|---|
| POST /v1/translation/texts | translation:texts.write |

```
curl -X POST "https://api.lynkomni.com/v1/translation/texts" \
  -H "Authorization: Bearer $LYNKOMNI_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: $(openssl rand -hex 16)" \
  -d '{"to":"fr","texts":["Your order is ready."]}'
```

## translation:texts.write

| Field | Type | Optional |
|---|---|---|
| to | text | No |
| source | text | Yes |
| texts | list | No |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md

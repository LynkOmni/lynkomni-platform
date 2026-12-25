# LynkAssist

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| assistant:assist.ask | Makes changes |
| assistant:assist.draft | Makes changes |

## What you can ask

| Request | Permission |
|---|---|
| POST /v1/assistant/assist | assistant:assist.ask |
| POST /v1/assistant/assist | assistant:assist.draft |
| PATCH /v1/assistant/assist/{record} | assistant:assist.draft |

```
curl -X POST "https://api.lynkomni.com/v1/assistant/assist" \
  -H "Authorization: Bearer $LYNKOMNI_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: $(openssl rand -hex 16)" \
  -d '{"question":"week"}'
```

## assistant:assist.ask

| Field | Type | Optional |
|---|---|---|
| question | text | No |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md

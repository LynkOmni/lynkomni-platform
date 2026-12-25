# LynkAssist

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| assistant:assist.ask | Makes changes |
| assistant:drafts.write | Makes changes |

## What you can ask

| Request | Permission |
|---|---|
| POST /v1/assistant/assist | assistant:assist.ask |
| POST /v1/assistant/drafts | assistant:drafts.write |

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

## assistant:drafts.write

| Field | Type | Optional |
|---|---|---|
| invoice | text | No |
| instalments | whole | Yes |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md

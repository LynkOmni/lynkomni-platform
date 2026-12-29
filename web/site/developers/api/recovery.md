# LynkRecover

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| recovery:retries.read | Reads only |
| recovery:retries.write | Makes changes |

## What you can ask

| Request | Permission |
|---|---|
| GET /v1/recovery/retries | recovery:retries.read |
| GET /v1/recovery/retries/{record} | recovery:retries.read |
| POST /v1/recovery/retries | recovery:retries.write |
| PATCH /v1/recovery/retries/{record} | recovery:retries.write |

```
curl "https://api.lynkomni.com/v1/recovery/retries" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md

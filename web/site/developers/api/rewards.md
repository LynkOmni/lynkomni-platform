# LynkRewards

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| rewards:points.read | Reads only |
| rewards:points.write | Makes changes |

## What you can ask

| Request | Permission |
|---|---|
| GET /v1/rewards/points | rewards:points.read |
| GET /v1/rewards/points/{record} | rewards:points.read |
| POST /v1/rewards/points | rewards:points.write |
| PATCH /v1/rewards/points/{record} | rewards:points.write |

```
curl "https://api.lynkomni.com/v1/rewards/points" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md

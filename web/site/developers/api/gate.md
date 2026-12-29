# LynkGate

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| gate:lanes.read | Reads only |
| gate:passages.read | Reads only |
| gate:passes.write | Makes changes |
| gate:passes.read | Reads only |
| gate:tracking.read | Reads only |
| gate:tracking.events | Reads only |

## What you can ask

| Request | Permission |
|---|---|
| GET /v1/gate/lanes | gate:lanes.read |
| GET /v1/gate/lanes/{record} | gate:lanes.read |
| GET /v1/gate/passages | gate:passages.read |
| GET /v1/gate/passages/{record} | gate:passages.read |
| POST /v1/gate/passes | gate:passes.write |
| PATCH /v1/gate/passes/{record} | gate:passes.write |
| GET /v1/gate/passes | gate:passes.read |
| GET /v1/gate/passes/{record} | gate:passes.read |

```
curl "https://api.lynkomni.com/v1/gate/lanes" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md

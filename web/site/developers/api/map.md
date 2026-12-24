# LynkMap

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| map:maps.read | Reads only |
| map:places.read | Reads only |
| map:places.write | Makes changes |
| map:areas.read | Reads only |
| map:areas.write | Makes changes |

## What you can ask

| Request | Permission |
|---|---|
| GET /v1/map/maps | map:maps.read |
| GET /v1/map/maps/{record} | map:maps.read |
| GET /v1/map/places | map:places.read |
| GET /v1/map/places/{record} | map:places.read |
| POST /v1/map/places | map:places.write |
| PATCH /v1/map/places/{record} | map:places.write |
| GET /v1/map/areas | map:areas.read |
| GET /v1/map/areas/{record} | map:areas.read |
| POST /v1/map/areas | map:areas.write |
| PATCH /v1/map/areas/{record} | map:areas.write |

```
curl "https://api.lynkomni.com/v1/map/maps" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md

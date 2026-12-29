# LynkMotion API (Sea)

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| motion-sea:units.read | Reads only |
| motion-sea:voyages.read | Reads only |
| motion-sea:places.read | Reads only |
| motion-sea:maps.read | Reads only |
| motion-sea:zones.events | Reads only |
| motion-sea:tracking.read | Reads only |
| motion-sea:tracking.events | Reads only |

## What you can ask

| Request | Permission |
|---|---|
| GET /v1/motion-sea/units | motion-sea:units.read |
| GET /v1/motion-sea/units/{record} | motion-sea:units.read |
| GET /v1/motion-sea/voyages | motion-sea:voyages.read |
| GET /v1/motion-sea/voyages/{record} | motion-sea:voyages.read |
| GET /v1/motion-sea/places | motion-sea:places.read |
| GET /v1/motion-sea/places/{record} | motion-sea:places.read |
| GET /v1/motion-sea/maps | motion-sea:maps.read |
| GET /v1/motion-sea/maps/{record} | motion-sea:maps.read |
| GET /v1/motion-sea/zones | motion-sea:zones.events |
| GET /v1/motion-sea/zones/{record} | motion-sea:zones.events |

```
curl "https://api.lynkomni.com/v1/motion-sea/units" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

## Make a list shorter

| Field | Request |
|---|---|
| after | GET /v1/motion-sea/units?after= |
| only | GET /v1/motion-sea/units?only= |

## motion-sea:units.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| name | text | No |
| capacity | whole | Yes |

## motion-sea:voyages.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| vessel | text | No |
| ref | text | No |
| state | text | No |
| leave | time | No |
| deadline | time | No |
| left | time | Yes |
| ended | time | Yes |
| calls | list | No |
| late | yesno | No |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md

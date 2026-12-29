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

## motion-sea:units.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| kind | text | No |
| added_at | time | No |
| on_trip | yesno | No |
| lent_out | yesno | No |
| service_due | yesno | No |

## motion-sea:voyages.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| unit | text | No |
| state | text | No |
| deadline | time | No |
| left_at | time | No |
| ended_at | time | Yes |
| is_late | yesno | No |

## motion-sea:places.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| latitude_udeg | whole | Yes |
| longitude_udeg | whole | Yes |
| accuracy_m | whole | Yes |
| at | time | Yes |

## What your server can hear about

| Notice | Record |
|---|---|
| VoyageStarted | voyage_id |
| VoyageEnded | voyage_id |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md https://lynkomni.com/developers/docs/notices.md

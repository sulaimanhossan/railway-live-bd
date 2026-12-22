# API — RAILWAY LIVE BD

Backend: Supabase (PostgREST + Auth + Edge Functions). Base: `https://<project>.supabase.co/rest/v1`
Headers: `apikey: <anon key>`, `Authorization: Bearer <user JWT or anon key>`.
RLS enforces authorization — the anon key is safe in frontend; service-role key is server-only.

| Spec endpoint | Supabase equivalent | Auth |
|---|---|---|
| GET /api/trains | `GET /trains?select=*&order=number` | public |
| GET /api/trains/:id | `GET /trains?id=eq.<id>` | public |
| GET /api/stations | `GET /stations?select=*` | public |
| GET /api/stations/:id | `GET /stations?id=eq.<id>` | public |
| GET /api/routes/search | Edge Function `route-search?from=&to=&date=` (direct + connecting, transfer ≥45m) | public |
| GET /api/routes/:id | `GET /routes?id=eq.<id>&select=*,route_stops(*,stations(*))` | public |
| GET /api/trains/:id/status | Edge Function `train-status` → `{status: LIVE\|RECENT\|USER_REPORTED\|SCHEDULED\|UNAVAILABLE, eta, source, updated_at}` | public |
| GET /api/trains/:id/position | `GET /live_positions?train_id=eq.<id>&order=recorded_at.desc&limit=1` | public |
| GET /api/stations/:id/board | `GET /schedules?station_id=eq.<id>&select=*,train_services(trains(*))` | public |
| POST /api/favourites | `POST /favourites` `{train_id}` | user |
| DELETE /api/favourites/:id | `DELETE /favourites?id=eq.<id>` | owner |
| POST /api/journeys | `POST /saved_journeys` | user |
| GET /api/journeys | `GET /saved_journeys` | owner |
| POST /api/tracking/reports | `POST /tracking_reports` (fresh ≤10m, validated by RLS) | user |

Rules: validate every input; consistent JSON; never present SCHEDULED estimates as LIVE;
reporter identity is never returned. Rate-limit report inserts in the Edge Function.

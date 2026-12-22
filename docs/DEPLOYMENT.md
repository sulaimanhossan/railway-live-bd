# Deployment & Setup — RAILWAY LIVE BD

## 1. Frontend (GitHub Pages)
1. Push this folder to a GitHub repository.
2. Settings → Pages → Deploy from branch → `main` / root.
3. The PWA works over HTTPS (required for service worker, GPS, notifications).

## 2. Backend (Supabase)
1. Create a project at supabase.com.
2. SQL Editor → run `database/schema.sql` (18 tables + RLS).
3. Authentication → enable Email provider.
4. Seed `stations` / `trains` from `js/data.js` (Time Table No.54 data).
5. Make yourself admin: insert your auth user id into `admin_roles`.
6. In `js/store.js` set `Backend.supabaseUrl` and `Backend.anonKey`
   (Project Settings → API → anon public key). **Never** put the service-role key in frontend code.
7. Edge Functions (optional, for route search / status / push): deploy per `docs/API.md`;
   keep secrets in Supabase function secrets / environment variables.

## 3. Environment
| Variable | Where | Secret? |
|---|---|---|
| SUPABASE_URL | frontend `js/store.js` | no |
| SUPABASE_ANON_KEY | frontend `js/store.js` | no (RLS protects) |
| SUPABASE_SERVICE_ROLE_KEY | Edge Functions only | **yes** |
| VAPID keys (Web Push) | Edge Functions only | **yes** |

## 4. Honest status
Without steps 2–6 the app runs fully on embedded timetable data + localStorage.
Accounts, admin, server GPS reports, notices and push activate only after backend setup.
Live GPS requires an authorized railway/third-party feed — schedule estimates stay labelled SCHEDULED.

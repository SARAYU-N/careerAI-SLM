# Docker Deployment Guide

The platform runs as independent containers behind Docker Compose. Each major
feature (resume, interview, assessment, admin) is toggled by an `ENABLE_*`
environment variable — flipping one restarts a single container and never
touches the others. Gemini 1.5 Flash is an **external HTTP API**: there is no
model container in this stack.

## Services

| Service         | Image / build         | Port (host)     | Profile | Notes                                   |
| --------------- | --------------------- | --------------- | ------- | --------------------------------------- |
| `mongodb`       | `mongo:7`             | — (internal)    | always  | Data persists in the `mongo_data` volume |
| `backend`       | `backend/Dockerfile`  | `8000`          | always  | FastAPI + Motor + Gemini API calls      |
| `frontend`      | `frontend/Dockerfile` | `3000`          | always  | nginx serving the built SPA, proxies `/api` |
| `redis`         | `redis:7-alpine`      | — (internal)    | `async` | Off by default                          |
| `celery-worker` | `backend/Dockerfile`  | —               | `async` | Same image as backend, different command |

## First-time setup

```bash
cp .env.example .env
# then edit .env: set GEMINI_API_KEY and a real JWT_SECRET_KEY
```

The backend refuses to start without `JWT_SECRET_KEY`.

## Command reference

### Start everything

```bash
docker-compose --profile async up -d --build
```

(Or uncomment `COMPOSE_PROFILES=async` in `.env`, after which a plain
`docker-compose up -d` also starts everything.)

### Start core only (no async features)

```bash
docker-compose --profile core up -d --build
# equivalent: docker-compose up -d --build
```

Starts `mongodb + backend + frontend`. Redis and the Celery worker stay off.

### Disable just the interview service

In `.env`:

```env
ENABLE_INTERVIEW=false
```

then recreate only the backend:

```bash
docker-compose up -d backend
```

All `/api/interview/*` routes now return 404; every other feature is untouched
and no other container restarts.

### Disable just the assessment service

In `.env`:

```env
ENABLE_ASSESSMENT=false
```

```bash
docker-compose up -d backend
```

The other flags work identically: `ENABLE_RESUME`, `ENABLE_ADMIN` (admin +
admin-exams routers). Auth, candidate, notifications, and the remaining
routers are always on.

### Stop and clean up volumes

```bash
docker-compose --profile async down          # stop containers, keep data
docker-compose --profile async down -v       # ALSO DELETE mongo data, uploads, model cache
```

`-v` removes the named volumes (`mongo_data`, `redis_data`, `uploads_data`,
`model_cache`) — MongoDB data survives any restart/`down` **unless** you pass `-v`.

### View logs for a specific service

```bash
docker-compose logs -f backend
docker-compose logs -f frontend
docker-compose logs -f mongodb
docker-compose --profile async logs -f celery-worker
docker-compose logs --tail=100 backend       # last 100 lines only
```

### Rebuild after code changes

```bash
docker-compose build backend && docker-compose up -d backend    # backend only
docker-compose build frontend && docker-compose up -d frontend  # frontend only
docker-compose --profile async up -d --build                    # rebuild everything
```

## How the pieces fit

- **Feature flags** are read once at backend startup
  ([main.py](backend/app/main.py)) — a disabled flag means the router is never
  registered, so its routes 404 as if the feature didn't exist. No route paths
  or API contracts change when a flag is on.
- **Frontend → backend**: the SPA calls relative `/api/...` URLs; nginx
  ([nginx.conf](frontend/nginx.conf)) proxies `/api/*` and `/health` to
  `http://backend:8000` inside the compose network. No CORS involved.
- **MongoDB** is not published to the host by default (uncomment the `ports`
  block in `docker-compose.yml` if you need Compass/mongosh from the host).
  The database name comes from `MONGODB_DB_NAME`, not the URL path.
- **Async profile**: `celery-worker` runs the same backend image with
  `celery -A app.celery_app worker`. No tasks are registered yet
  ([celery_app.py](backend/app/celery_app.py)) — it's plumbing for future
  background jobs.
- **Ollama warnings** in backend logs are expected and harmless if you don't
  run Ollama on the host — the agent-chat feature degrades gracefully;
  everything Gemini-backed is unaffected.
- `docker-compose.prod.yml` remains the production variant (multi-worker
  uvicorn, resource limits, port 80); it now builds the same
  `backend/Dockerfile` and uses the same `backend` service name.

## Health

```bash
curl http://localhost:8000/health   # direct
curl http://localhost:3000/health   # via nginx proxy
```

Reports overall status plus per-dependency detail (mongodb, gemini config,
ollama). The backend container also has a built-in Docker `HEALTHCHECK` on the
same endpoint.

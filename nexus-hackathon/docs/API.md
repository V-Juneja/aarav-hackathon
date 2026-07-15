# API

All successful responses use `{ "data": ... }`; errors use `{ "error": { "code", "message" } }`.

- `GET /api/health`, `GET /api/server-info` (includes `broadcastStats`: `criticalSent`, `routineBatchesSent`, `routineMessagesCoalesced`), `GET /api/dashboard?userId=`
- `POST|GET /api/users`, `GET|PATCH /api/users/:id`
- `POST|GET /api/signals`, `GET|PATCH /api/signals/:id`, `GET /api/signals/:id/matches`, `POST /api/signals/:id/accept|reject|cancel`
- `GET /api/missions`, `GET /api/missions/:id`, `PATCH /api/missions/:id/status`, `POST /api/missions/:id/participants|tasks`, `PATCH /api/missions/:missionId/tasks/:taskId`
- `GET|POST /api/chat/:roomId/messages`
- `POST /api/host/open-hotspot-settings` — opens macOS Sharing settings
- `GET /api/host/export` — downloads the full SQLite database (`application/octet-stream`) for host handoff
- `POST /api/host/import` — body is the raw `.db` file (`Content-Type: application/octet-stream`); replaces the local database and broadcasts `HOST_DATA_REPLACED`, which reloads every connected client
- `GET /api/relay/export` — returns a JSON snapshot of users, signals, missions, and messages for cross-hub relay/data-mule sync
- `POST /api/relay/import` — body is a JSON relay package; merges it in (idempotent, last-write-wins by `updatedAt`) and returns `{ imported, counts }`

Mutating endpoints use JSON except `/api/host/import`, which takes a raw binary body. `actorId` is required for permission-sensitive actions.

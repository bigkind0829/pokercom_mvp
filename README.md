# pokercom_mvp

6-max SNG Texas Hold'em MVP on **Cloudflare** (Workers + Pages).

- **Backend:** Cloudflare Workers + Durable Objects (WebSocket)
- **Frontend:** React + Vite on Cloudflare Pages

Repository: https://github.com/bigkind0829/pokercom_mvp

## Architecture

```
Browser (Pages)
    │  wss://…/ws  (JSON WebSocket)
    ▼
Worker (index.ts)
    │  routes to
    ▼
PokerHub Durable Object  ← queue, games, GameEngine
```

Socket.IO was replaced with a simple JSON protocol (`{ type, payload }`) compatible with the existing frontend event names.

## Local development

### Backend (Wrangler)

```bash
cd backend
npm install
npm run dev
```

Default: `http://127.0.0.1:8787` · WebSocket: `ws://127.0.0.1:8787/ws`

### Frontend

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

`.env`:

```
VITE_SERVER_URL=http://127.0.0.1:8787
```

## Deployed URLs (production)

| Service | URL |
|---------|-----|
| **API** | https://pokercom-mvp-api.dskim1729.workers.dev |
| **WebSocket** | `wss://pokercom-mvp-api.dskim1729.workers.dev/ws` |
| **Health** | https://pokercom-mvp-api.dskim1729.workers.dev/health |

See [DEPLOY.md](./DEPLOY.md) for the full checklist.

## Deploy to Cloudflare

### 1. Backend (Workers)

```bash
cd backend
npx wrangler login
npm run deploy
```

Set **`FRONTEND_URL`** in Cloudflare dashboard (Workers → pokercom-mvp-api → Settings → Variables):

```
https://your-project.pages.dev
```

Or multiple origins comma-separated.

Note the Worker URL, e.g. `https://pokercom-mvp-api.<account>.workers.dev`

> **Free plan:** Durable Objects require `new_sqlite_classes` in `wrangler.toml` (not `new_classes`). Error `10097` means this migration type is wrong.

### 2. Frontend (Pages)

1. Cloudflare Dashboard → **Workers & Pages** → **Create** → **Pages** → Connect GitHub
2. Repository: `bigkind0829/pokercom_mvp`
3. **Root directory:** `frontend`
4. **Build command:** `npm run build`
5. **Build output:** `dist`
6. **Environment variable:**

```
VITE_SERVER_URL=https://pokercom-mvp-api.<account>.workers.dev
```

7. Deploy, then update backend `FRONTEND_URL` to your Pages URL and redeploy Worker.

## WebSocket protocol

**Client → server**

```json
{ "type": "joinQueue" }
{ "type": "leaveQueue" }
{ "type": "player_action", "payload": { "action": "CALL" } }
```

**Server → client**

```json
{ "type": "queue_joined", "payload": { "position": 1, "queueSize": 1, "waitMs": 15000 } }
{ "type": "request_action", "payload": { … } }
{ "type": "player_action_broadcast", "payload": { … } }
```

## Tests

```bash
cd backend
npm run test:seating
npm run test:preflop
npm run sim
```

## Project layout

```
backend/
  src/worker/       # Cloudflare Worker + PokerHub DO
  src/core/         # Game engine (shared)
frontend/
  src/hooks/        # useGameSocket (native WebSocket)
  src/lib/          # ws client helpers
```

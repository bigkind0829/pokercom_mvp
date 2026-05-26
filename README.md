# pokercom_mvp

6-max SNG Texas Hold'em MVP — real-time WebSocket backend + React frontend.

## Repository

https://github.com/bigkind0829/pokercom_mvp

## Structure

```
pokercom_mvp/
├── backend/   # Node.js + Socket.IO game server
└── frontend/  # Vite + React client
```

## Local development

### 1. Backend

```bash
cd backend
npm install
npm run dev
```

Runs on http://localhost:3000

### 2. Frontend

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

Opens on http://localhost:5173

## Environment variables

### Backend (`backend/.env`)

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3000` | HTTP / WebSocket port |
| `FRONTEND_URL` | `*` | CORS origin (set to your frontend URL in production) |

### Frontend (`frontend/.env`)

| Variable | Default | Description |
|----------|---------|-------------|
| `VITE_SERVER_URL` | `http://localhost:3000` | Backend WebSocket URL |

## Deploy

### Backend (Railway / Render / Fly.io)

- Root directory: `backend`
- Build: `npm install && npm run build`
- Start: `npm start`
- Set `PORT` and `FRONTEND_URL` (e.g. `https://your-app.vercel.app`)

### Frontend (Vercel / Netlify)

- Root directory: `frontend`
- Build: `npm run build`
- Output: `dist`
- Set `VITE_SERVER_URL` to your deployed backend URL

## Socket events

| Event | Direction | Description |
|-------|-----------|-------------|
| `joinQueue` | client → server | Enter matchmaking queue |
| `player_action` | client → server | FOLD / CALL / RAISE |
| `request_action` | server → client | Your turn |
| `player_action_broadcast` | server → all | Table updates |
| `game_started` / `hand_started` | server → client | New game / hand |

## Tests (backend)

```bash
cd backend
node --import tsx scripts/engine-seating.test.ts
node --import tsx scripts/preflop-scenario.test.ts
```

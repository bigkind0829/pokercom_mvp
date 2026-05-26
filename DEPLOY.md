# 배포 체크리스트

## 이미 완료된 것 (자동)

- [x] Worker API: https://pokercom-mvp-api.dskim1729.workers.dev
- [x] Pages (프론트): https://pokercom-mvp.pages.dev
- [x] Worker `FRONTEND_URL` → Pages URL 연동

## 당신이 할 일 (5분)

### 1. 게임 테스트

👉 **https://pokercom-mvp.pages.dev** 접속 → Join Queue → 플레이

### 2. (선택) GitHub ↔ Pages 자동 배포 연결

지금 프론트는 CLI로 한 번 올려둔 상태입니다.  
`main` push마다 자동 배포하려면:

1. Cloudflare Dashboard → **pokercom-mvp** Pages 프로젝트
2. **Settings** → **Build** → **Connect to Git**
3. GitHub `bigkind0829/pokercom_mvp` 연결
4. Root: `frontend` / Build: `npm run build` / Output: `dist`
5. Env: `VITE_SERVER_URL=https://pokercom-mvp-api.dskim1729.workers.dev`

### 3. (선택) Git pull

로컬에서 최신 코드 받기:

```powershell
cd c:\Users\gram\pokercom_mvp
git pull
```

---

## 로컬 개발

```powershell
# 터미널 1
cd backend
npm run dev

# 터미널 2
cd frontend
copy .env.example .env
npm run dev
```

## 문제 해결

| 증상 | 해결 |
|------|------|
| `10097` deploy 에러 | `wrangler.toml`에 `new_sqlite_classes` 사용 |
| LIVE 안 됨 / 연결 끊김 | `VITE_SERVER_URL` Worker URL 확인 |
| CORS / WebSocket 실패 | Worker `FRONTEND_URL` = Pages URL |
| 액션 안 됨 | 브라우저 F12 → Network → WS 탭 확인 |

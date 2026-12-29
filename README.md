# PulseNet — Realtime Social Network

A full-stack, real-time **social network** built with **React 18 + Vite**, **Node.js + Express**, **Socket.IO**, **MongoDB 7**, **JWT authentication**, and **Docker Compose**.

Originally developed for the *Programming Languages* course (7th Semester, Systems Engineering — UNA Puno) and completely refactored with real JWT + WebSocket authentication, persistent chat storage in MongoDB, likes & comments, typing indicators, friend requests, profile avatars, dark/light mode, automated REST + Socket.IO integration tests, and CI.

---

## Architecture

```mermaid
flowchart LR
    B["Browser (localhost:3000)"] --> F["frontend (Nginx + React 18 SPA)"]
    F -->|"/api/* & /socket.io/* proxy"| A["backend (Express + Socket.IO :4000)"]
    A -->|"Mongoose (Users, Posts, Messages)"| M["mongodb (MongoDB 7 + volume)"]
```

- **Auth:** `bcryptjs` password hashing + signed **JWT** verified on both REST endpoints (`Authorization: Bearer <token>`) and Socket.IO handshakes (`auth.token`).
- **Persistence:** Posts, likes, comments, friend graphs, and **all chat messages** (general & 1-on-1 private rooms) are stored via a repository abstraction (`MongoSocialStore` in production / `MemorySocialStore` for tests & instant local preview).
- **Real-time events:** Live feed updates, likes, comments, deduplicated online presence, persisted general/private chat with edit/delete validated by `userId` (survives reloads!), typing indicators, and friend-request notifications.

---

## Quick Start

### Option 1 — Full Stack with Docker Compose

```bash
cp .env.example .env   # optional — customize JWT_SECRET, DB creds, ports
docker compose up --build
```

Open `http://localhost:3000` (if port `3000` is busy, run `FRONTEND_PORT=3001 docker compose up --build`).

### Option 2 — Local Preview Without Docker (in-memory mode)

```bash
# Terminal 1: Backend (pre-seeded with 2 demo accounts, posts & chat)
cd backend
npm install
npm start

# Terminal 2: Frontend (Vite dev server with /api & /socket.io WS proxy)
cd frontend
npm install
npm run dev
```

Demo accounts (only in `memory` mode):
- `andersson@demo.com` / `Demo123!`
- `sofia@demo.com` / `Demo123!`

*(Tip: open two browser windows — one normal, one incognito — and sign in as each user to test live 1-on-1 chat, typing indicators, likes, and comments in real time!)*

---

## REST API

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Server health, active storage mode, DB state |
| `POST` | `/api/auth/register` | Public | Register account, returns `{ token, user }` |
| `POST` | `/api/auth/login` | Public | Authenticate account, returns `{ token, user }` |
| `GET` | `/api/auth/me` | JWT | Current authenticated user profile |
| `GET` | `/api/posts` | JWT | Feed sorted newest first with likes & comments |
| `POST` | `/api/posts` | JWT | Create post (optional base64 image ≤ 2 MB) |
| `PUT` | `/api/posts/:id` | JWT | Edit own post (`403` otherwise) |
| `DELETE` | `/api/posts/:id` | JWT | Delete own post (`403` otherwise) |
| `POST` | `/api/posts/:id/like` | JWT | Toggle like on post |
| `POST` | `/api/posts/:id/comments` | JWT | Add comment to post |
| `DELETE` | `/api/posts/:id/comments/:commentId` | JWT | Delete comment (author or post owner) |
| `GET` | `/api/profile/:userId` | JWT | Fetch public user profile |
| `PUT` | `/api/profile/me` | JWT | Update own profile (name, age, bio, avatar) |
| `GET` | `/api/friends` | JWT | List friends, pending requests, discoverable users |
| `POST` | `/api/friends/request/:targetId` | JWT | Send friend request |
| `POST` | `/api/friends/accept/:requesterId` | JWT | Accept friend request |
| `POST` | `/api/friends/reject/:requesterId` | JWT | Reject friend request |
| `DELETE` | `/api/friends/:friendId` | JWT | Remove friend |
| `GET` | `/api/messages/general` | JWT | Persisted general chat history |
| `GET` | `/api/messages/private/:otherUserId` | JWT | Persisted 1-on-1 chat history |

---

## Socket.IO Events (JWT-authenticated)

- **Presence:** `presence:update` (deduplicated online users across tabs)
- **Feed:** `posts:nuevo`, `posts:actualizado`, `posts:eliminado`, `posts:liked`, `posts:commented`
- **Friends:** `friends:updated`
- **General Chat:** `chat:history`, `chat:send`, `chat:new`, `chat:edit`, `chat:updated`, `chat:delete`, `chat:deleted`, `chat:typing`
- **Private Chat:** `pm:history`, `pm:send`, `pm:new`, `pm:edit`, `pm:updated`, `pm:delete`, `pm:deleted`, `pm:typing`

---

## Tests & CI

```bash
cd backend
npm test
```

Runs `node:test` integration tests covering REST endpoints, JWT auth, impersonation blocking (`403`), likes/comments, friends workflow, and **real Socket.IO client connections** (unauthenticated rejection, message edit persistence across reconnect, and private message delivery).

---

## Security & Engineering Upgrades Over Original MVP

- Removed hardcoded MongoDB Atlas credentials → `.env.example` + Docker Compose env vars.
- Implemented real JWT authentication across **both** Express REST API and Socket.IO handshake (prevented `usuario_id` impersonation).
- Persisted chat messages in MongoDB and validated edit/delete by `userId` instead of ephemeral `socket.id`.
- Deduplicated online presence across multiple tabs.
- Removed unused/duplicate deps (`mssql`, duplicate `bcrypt`/`bcryptjs`), migrated from `react-scripts 5` (conflicting with React 19) to **Vite 6 + React 18**, and added Nginx WebSocket reverse proxying.
- Added likes, comments, live typing indicators, unread PM badges, profile bio, dark/light mode, automated tests, and CI.

---

## License

MIT License — see [LICENSE](LICENSE).

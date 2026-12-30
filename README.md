# PulseNet — Red Social en Tiempo Real

[![CI](https://github.com/thelimmp/realtime-social-network/actions/workflows/ci.yml/badge.svg)](https://github.com/thelimmp/realtime-social-network/actions/workflows/ci.yml)
![React](https://img.shields.io/badge/React-18%20%2B%20Vite%206-61DAFB?style=flat-square&logo=react&logoColor=black)
![Socket.IO](https://img.shields.io/badge/Socket.IO-Tiempo%20Real-010101?style=flat-square&logo=socketdotio&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-7-47A248?style=flat-square&logo=mongodb&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?style=flat-square&logo=docker&logoColor=white)
![Licencia: MIT](https://img.shields.io/badge/Licencia-MIT-10B981?style=flat-square)

**Red social full-stack en tiempo real** construida con **React 18 + Vite 6**, **Node.js + Express**, **Socket.IO**, **MongoDB 7**, autenticación **JWT + bcryptjs** y **Docker Compose**. Incluye *feed* en vivo, likes, comentarios, chat general y privado 1 a 1 persistido en BD, indicadores de escritura, gestión de amigos, modo oscuro/claro, pruebas de integración y CI.

## Características principales

- **Autenticación segura (`JWT` + `bcryptjs`):** verificada tanto en endpoints REST (`Authorization: Bearer <token>`) como en el *handshake* de Socket.IO (`auth.token`), evitando suplantación de identidad.
- **Persistencia completa (`MongoSocialStore` / `MemorySocialStore`):** publicaciones, likes, comentarios, solicitudes de amistad y **todos los mensajes de chat** (general y privados) sobreviven recargas.
- **Eventos en tiempo real:** presencia en línea deduplicada entre pestañas, likes/comentarios en vivo, edición/eliminación validada por `userId`, indicadores de escritura (*typing*) y badges de mensajes no leídos.
- **Experiencia moderna:** proxy inverso Nginx para REST y WebSockets, perfiles editables (nombre, edad, bio, avatar), botón ver/ocultar contraseña y **modo oscuro/claro**.

## Arquitectura

```mermaid
flowchart LR
    B["Navegador (localhost:3000)"] --> F["frontend (Nginx + React 18 SPA)"]
    F -->|"/api/* & /socket.io/* proxy"| A["backend (Express + Socket.IO :4000)"]
    A -->|"Mongoose (Users, Posts, Messages)"| M["mongodb (MongoDB 7 + volumen)"]
```

## Endpoints API (REST)

| Método | Ruta | Auth | Descripción |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/health` | Pública | Estado del servidor, almacenamiento activo y BD |
| `POST` | `/api/auth/register` | Pública | Registro de cuenta (`{ token, user }`) |
| `POST` | `/api/auth/login` | Pública | Inicio de sesión (`{ token, user }`) |
| `GET` | `/api/auth/me` | JWT | Perfil del usuario autenticado |
| `GET` / `POST` | `/api/posts` | JWT | Feed ordenado y creación de posts (imagen base64 ≤ 2 MB) |
| `PUT` / `DELETE` | `/api/posts/:id` | JWT | Edita o elimina post propio (`403` si no es autor) |
| `POST` | `/api/posts/:id/like` | JWT | Alterna *like* en publicación |
| `POST` / `DELETE` | `/api/posts/:id/comments` | JWT | Crea o elimina comentarios |
| `GET` / `PUT` | `/api/profile/:id` · `/api/profile/me` | JWT | Consulta y edición de perfil |
| `GET` / `POST` / `DELETE` | `/api/friends/*` | JWT | Solicitudes, aceptar/rechazar y eliminar amigos |
| `GET` | `/api/messages/general` · `/private/:userId` | JWT | Historial persistido de chat general y 1 a 1 |

## Eventos Socket.IO (autenticados con JWT)

- **Presencia y feed:** `presence:update`, `posts:nuevo`, `posts:actualizado`, `posts:eliminado`, `posts:liked`, `posts:commented`, `friends:updated`.
- **Chat general:** `chat:history`, `chat:send`, `chat:new`, `chat:edit`, `chat:updated`, `chat:delete`, `chat:deleted`, `chat:typing`.
- **Chat privado 1 a 1:** `pm:history`, `pm:send`, `pm:new`, `pm:edit`, `pm:updated`, `pm:delete`, `pm:deleted`, `pm:typing`.

## Inicio rápido

### Opción 1 — Stack completo con Docker Compose

```bash
git clone https://github.com/thelimmp/realtime-social-network.git
cd realtime-social-network
cp .env.example .env   # opcional: personaliza JWT_SECRET, puertos o BD
docker compose up --build
```

Abre `http://localhost:3000` (si el puerto `3000` está ocupado: `FRONTEND_PORT=3001 docker compose up --build`).

### Opción 2 — Vista previa local sin Docker (modo memoria)

```bash
# Terminal 1: Backend (precargado con 2 cuentas demo)
cd backend && npm install && npm start

# Terminal 2: Frontend (Vite dev server con proxy REST + WS)
cd frontend && npm install && npm run dev
```

Cuentas demo precargadas:
- `andersson@demo.com` / `Demo123!`
- `sofia@demo.com` / `Demo123!`

*(Tip: abre una ventana normal y otra de incógnito para probar chat privado, likes, comentarios y estado "escribiendo..." en vivo.)*

## Pruebas y CI

```bash
cd backend
npm test
```

Ejecuta **9 pruebas de integración REST + Socket.IO** (`node:test`) cubriendo JWT, bloqueo de suplantación (`403`), likes/comentarios, amistades, rechazo de sockets sin token, persistencia de edición de mensajes y chat privado. GitHub Actions (`.github/workflows/ci.yml`) corre los tests, compila el frontend y valida Docker Compose.

## Estructura del proyecto

```text
realtime-social-network/
├── .github/workflows/ci.yml   # Tests REST/WS + build Vite + Compose check
├── backend/                   # Express, Socket.IO, JWT, modelos y tests
├── frontend/                  # React 18 + Vite 6 + Nginx WS proxy
├── docker-compose.yml
├── .env.example
├── LICENSE
└── README.md
```

## Autor y Licencia

Desarrollado por **Andersson C.** ([@thelimmp](https://github.com/thelimmp)).  
Distribuido bajo la licencia [MIT](LICENSE).

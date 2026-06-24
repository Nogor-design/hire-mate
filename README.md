# 🚀 HireMate — AI-Powered Recruitment Platform

A production-ready, full-stack recruitment SaaS with **AI-powered candidate evaluation**, automated task assignment, **Google Calendar** interview scheduling, and **email notifications**.

![Tech Stack](https://img.shields.io/badge/Next.js-14-black?logo=next.js) ![Express](https://img.shields.io/badge/Express-4-green?logo=express) ![PostgreSQL](https://img.shields.io/badge/PostgreSQL-15-blue?logo=postgresql) ![Prisma](https://img.shields.io/badge/Prisma-6-purple?logo=prisma)

---

## 📁 Project Structure

```
Hiremate/
├── frontend/                   # Next.js app
│   └── src/
│       ├── app/
│       │   ├── login/          # Email OTP login
│       │   ├── admin/          # Admin portal
│       │   │   ├── dashboard/  # Stats & overview
│       │   │   ├── applications/ # AI evaluations
│       │   │   ├── tasks/      # Task CRUD
│       │   │   └── interviews/ # Calendar view
│       │   └── student/        # Student portal
│       │       ├── dashboard/  # Status & AI summary
│       │       ├── tasks/      # Submit tasks
│       │       └── interviews/ # View & reschedule
│       ├── components/         # Reusable UI
│       └── lib/api.js          # API client
├── backend/                    # Express.js API
│   ├── prisma/schema.prisma    # Database schema
│   ├── src/
│   │   ├── index.js            # Server entry point
│   │   ├── config/env.js       # Environment configuration
│   │   ├── middleware/auth.js  # JWT auth + role guards
│   │   ├── routes/             # API endpoints
│   │   └── services/           # AI, email, calendar
│   ├── .env                    # Local config
│   └── .env.example            # Template
├── docker-compose.yml
└── README.md
```

---

## 🐳 Docker Quick Start

```bash
docker-compose up -d
```

- **Frontend:** http://localhost:3000
- **Backend API:** http://localhost:5000/api
- **PostgreSQL:** localhost:5432 (postgres/postgres)

Set `NEXT_PUBLIC_API_URL=http://localhost:5000/api` for the frontend to reach the backend.

---

## 🔧 Local Setup (without Docker)

### 1. Database

```bash
# Using Docker for Postgres only
docker run -d --name hiremate_postgres -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=hiremate -p 5432:5432 postgres:15
```

### 2. Backend

```bash
cd backend
npm install
cp .env.example .env
# Edit .env: DATABASE_URL="postgresql://postgres:postgres@localhost:5432/hiremate?schema=public"
npx prisma generate
npx prisma db push
npm run dev
```

### 3. Frontend

```bash
cd frontend
npm install
# Create .env with: NEXT_PUBLIC_API_URL=http://localhost:5000/api
npm run dev
```

---

## ⚙️ Environment Variables

### Backend (`backend/.env`)

| Variable | Description |
|----------|-------------|
| `DATABASE_URL` | `postgresql://postgres:postgres@postgres:5432/hiremate` (Docker) or `@localhost:5432` (local) |
| `JWT_SECRET` | Secret for JWT signing |
| `OPENAI_API_KEY` | OpenAI API key for AI evaluation |
| `PORT` | Backend port (default: 5000) |
| `FRONTEND_URL` | Allowed CORS origin (e.g. http://localhost:3000) |

### Frontend (`frontend/.env`)

| Variable | Description |
|----------|-------------|
| `NEXT_PUBLIC_API_URL` | Backend API URL (e.g. http://localhost:5000/api) |

---

## 📡 API Routes

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/api/auth/login` | — | Login with email/password |
| POST | `/api/auth/send-register-otp` | — | Send OTP for registration |
| POST | `/api/auth/verify-register-otp` | — | Verify OTP, get JWT |
| GET | `/api/auth/me` | ✅ | Current user |
| GET | `/api/applications` | ✅ | List applications |
| GET | `/api/applications/stats` | Admin | Dashboard stats |
| POST | `/api/applications/:id/screening-answers` | Student | Submit screening test |
| GET | `/api/positions` | ✅ | List job positions |
| GET | `/api/tasks` | ✅ | List tasks |
| GET | `/api/interviews` | ✅ | List interviews |
| GET | `/api/health` | — | Health check |

---

## License

MIT

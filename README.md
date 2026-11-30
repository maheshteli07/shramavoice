# ShramaVoice

ShramaVoice is a multilingual, voice-first wage ledger for India's daily-wage and informal workers. It helps workers keep a personal record of work, agreed wages, payments received, and outstanding balances in Kannada, Hindi, or English.

## The problem

Daily-wage workers may rely on verbal agreements and informal payment tracking. Workdays, agreed amounts, and partial payments can be difficult to remember or verify later, especially when records are not kept in writing.

## The solution

ShramaVoice provides a simple digital ledger with manual entry as a dependable fallback and optional voice tools for workers who prefer speaking. Ledger totals are calculated from the authenticated worker's saved records; AI services help interpret language but do not supply financial totals.

## Features

- Worker registration, login, protected sessions, and logout.
- Employer creation, editing, and worker-specific employer lists.
- Manual work records with date, hours, agreed wage, work type, and notes.
- Partial and additional payment recording with payment history and outstanding-balance checks.
- Dashboard totals for agreed wages, received wages, pending wages, working days, and hours.
- Kannada, Hindi, and English interface and voice-language selection.
- Optional microphone recording and Sarvam speech-to-text.
- Gemini-assisted work/payment interpretation and read-only wage, earnings, days, and work-history questions.
- Explicit review/confirmation before voice-assisted ledger changes; read-only queries do not save records.
- Sarvam text-to-speech for spoken responses when configured.

## Technology

- **Frontend:** React JSX, Vite, Tailwind CSS, React Router, Axios, and Lucide React.
- **Backend:** Node.js 22, Express, Mongoose, JWT authentication, and Zod validation.
- **Database:** MongoDB 7.
- **Optional AI services:** Sarvam STT/TTS and Gemini intent interpretation.
- **Containers:** Docker Compose.

## Architecture

```text
Browser (React / Vite)
        │ relative /api requests
        ▼
Vite proxy ──► Express API ──► MongoDB
                    │
                    ├── Sarvam STT / TTS (optional)
                    └── Gemini interpretation (optional)
```

The browser uses relative `/api` requests. AI credentials remain in the backend environment and are not sent to the frontend. Authenticated ledger endpoints scope reads and writes to the logged-in worker.

The main code areas are:

- `frontend/src/` — React application, pages, components, and voice UI.
- `backend/src/modules/` — authentication, workers, employers, records, payments, dashboard, and voice APIs.
- `backend/src/services/ai/` — Gemini and Sarvam integrations.
- `docker-compose.yml` — frontend, backend, and MongoDB services.

## Start the demo

### Requirements

- Docker Desktop with Docker Compose.
- Ports `5173` and `5000` available.

### Run without `.env` or AI keys

From the repository root:

```bash
docker compose up --build
```

No `.env` file or provider API keys are required for startup or manual ledger use.

- App: <http://localhost:5173>
- Backend health: <http://localhost:5000/api/health>
- Optional voice-service status: <http://localhost:5000/api/voice/status>

The database uses the Compose named volume `mongo_data`. `docker compose down` stops the services but preserves the volume. **Do not use `docker compose down -v` if you want to keep ledger data.**

### Optional API keys

Copy `.env.example` to `.env` and set credentials locally to enable provider-backed voice features:

```powershell
Copy-Item .env.example .env
```

| Variable | Purpose | Default / keyless behavior |
|---|---|---|
| `PORT` | Backend listen port | `5000` |
| `MONGODB_URI` | MongoDB connection | `mongodb://mongo:27017/shramavoice` in Compose |
| `JWT_SECRET` | Persistent JWT signing secret | Empty uses a process-local random fallback; tokens will not survive a backend restart |
| `SARVAM_API_KEY` | Speech-to-text and text-to-speech | Empty disables provider voice services |
| `GEMINI_API_KEY` | Voice intent interpretation | Empty disables AI interpretation |
| `GEMINI_MODEL` | Gemini model name | `gemini-3.1-flash-lite` |
| `API_PROXY_TARGET` | Vite proxy target inside Compose | `http://backend:5000` |

Keep `.env` private; it is ignored by Git. For stable sessions across backend restarts, configure a long, random `JWT_SECRET`. Do not put provider keys in frontend variables.

### Local development without Docker

Use Node.js 22 or newer and a reachable MongoDB instance. Configure `MONGODB_URI` and `JWT_SECRET` in the backend environment, then run each service in a separate terminal:

```bash
cd backend
npm install
npm run dev
```

```bash
cd frontend
npm install
npm run dev
```

Vite proxies `/api` to `http://localhost:5000` by default. Override `API_PROXY_TARGET` only when the backend is at another address.

## Demo workflow

1. Open the app and create a worker account; choose Kannada, Hindi, or English.
2. Add an employer from the Employers area.
3. On the dashboard, choose **Manual** and save a workday with its hours and agreed wage.
4. Record a payment and confirm the remaining balance in the dashboard and work history.
5. Optionally use the Voice Assistant to record or type a request. Review the interpretation before confirming any ledger change.
6. Ask a read-only question such as “How much money is pending?” or “Show my work history.” Values are read from the signed-in worker's records.
7. Log out and back in to verify the protected session flow.

Manual employer, work, payment, and dashboard features remain available without AI keys. With missing keys, `/api/voice/status` reports the unavailable providers, and voice requests return an explicit service error rather than simulated results.

## Validation commands

From the repository root:

```bash
docker compose config --quiet
```

```bash
cd frontend
npm run build
npm run lint
```

The authenticated integration suite is available with Docker and configured provider keys:

```bash
cd backend
npm run test:integration
```

It creates uniquely named test accounts and ledger data that remain in MongoDB; it does not clean up test users or existing records.

## Known limitations

- Sarvam transcription/speech and Gemini interpretation require valid API keys, network access, and provider availability. Provider errors or rate limits can make voice features temporarily unavailable.
- Without `JWT_SECRET`, the keyless demo creates a random secret when the backend process starts; signing in works for that process, but existing tokens are invalidated after a backend restart.
- Microphone recording depends on browser support, microphone permission, and a secure context (HTTPS or localhost). Typing and manual ledger entry remain alternatives.
- This ledger stores user-entered information and is not independent verification or legal proof of wages.

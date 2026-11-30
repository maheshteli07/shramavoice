# ShramaVoice

ShramaVoice is a multilingual, voice-first wage ledger for Indian daily-wage and informal workers. Workers can record attendance, agreed wages and payments in Kannada, Hindi or English, then review their real MongoDB-backed balance.

## Launch

The demo runs without an `.env` file or AI credentials:

```bash
docker compose up --build
```

Open `http://localhost:5173`. The backend health endpoint is `http://localhost:5000/api/health`.

For local development, start MongoDB, then run `npm install && npm run dev` in `backend` and `npm install && npm run dev` in `frontend`. Vite proxies `/api` to `http://localhost:5000` by default.

## Environment

Copy `.env.example` to `.env` only when needed. Variables are:

- `PORT`: backend port, normally `5000`.
- `MONGODB_URI`: MongoDB connection string.
- `JWT_SECRET`: optional signing secret; keyless demo startup uses a process-local fallback.
- `SARVAM_API_KEY`: optional Sarvam key for speech-to-text and text-to-speech.
- `GEMINI_API_KEY`: optional Gemini key for intent extraction.
- `GEMINI_MODEL`: Gemini model name, default `gemini-3.1-flash-lite`.

Missing AI keys do not prevent manual wage tracking. `/api/voice/status` reports `Key not set`, and the UI keeps manual text and form entry available.

## Features

- JWT worker registration, login and protected routes.
- Employer management, work records and payment records.
- Dashboard totals from MongoDB: agreed, received, pending, hours and working days.
- Paid, unpaid and partially-paid work history.
- Mobile-first bottom navigation and large touch targets.
- Kannada, Hindi and English labels based on the worker profile.
- Browser `MediaRecorder` flow: record, transcribe, interpret, review/edit, and explicitly confirm before saving.
- Rupee values are converted to integer paise at the API boundary.

## Voice dependencies and limitations

Voice recording requires a browser with microphone permission and `MediaRecorder`. Sarvam and Gemini keys are required for the cloud voice workflow; without them the app clearly reports the missing service and manual entry remains usable. Audio is held in memory by the backend and is not written to disk. Worker-entered records are not legally verified wage evidence.

The current backend APIs expose payment creation and listing. A payment entered with a new work record is submitted only after the record is created and is checked against that record's outstanding wage by the backend.

## Demo script

1. Create a worker account using a 10-digit Indian mobile number and choose a language.
2. Add an employer.
3. Use Manual on the dashboard to enter a date, hours, agreed wage and any amount received.
4. Confirm that dashboard totals and work history reflect the saved values.
5. Use the microphone card with Sarvam/Gemini keys, or type a message when keys are unavailable.
6. Review the extracted work details and choose Review and save; nothing is saved before this confirmation.
7. Log out and log back in to verify JWT-protected data access.

## Architecture

React 19 + Vite + Tailwind CSS + React Router + Axios frontend; Node.js + Express + Mongoose backend; MongoDB persistence; Sarvam STT/TTS and Gemini intent extraction behind backend-only routes. API keys are never sent to the browser.

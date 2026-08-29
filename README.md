# SkillCheck

SkillCheck turns an uploaded study guide or job description into a document-grounded quiz.

## MVP progress

- [x] React + Express project foundation
- [x] Upload a PDF and extract text
- [x] Store document chunks in PostgreSQL + pgvector
- [x] Create embeddings and retrieve relevant chunks by meaning
- [x] Generate grounded multiple-choice quiz questions with source-chunk citations
- [ ] Take a quiz and view results

## Start locally

```bash
npm install
npm run dev
```

The React client runs on `http://localhost:5173` and the API runs on `http://localhost:5000`.

## Phase 3 setup

1. Run both SQL files in `server/database/migrations/` in your Neon PostgreSQL SQL editor.
2. Copy `server/.env.example` to `server/.env` and set `DATABASE_URL`, `DATABASE_SSL`, and `OPENAI_API_KEY`.
3. Upload a PDF, click **Create embeddings**, then ask a question or generate a grounded quiz. The app shows the source chunks used as evidence.

`OPENAI_API_KEY` stays only in `server/.env`; never add it to GitHub or the React client.

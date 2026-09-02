# SkillCheck

**Turn any PDF into a grounded, AI-generated practice quiz — with every answer traceable back to the exact source text it came from.**

SkillCheck is a full-stack Retrieval-Augmented Generation (RAG) application. Upload a document, and instead of asking an LLM to "make up some quiz questions" from general knowledge, SkillCheck retrieves the actual relevant passages from *your* document first, then generates questions strictly from that evidence. Every question ships with a citation back to the source chunk that produced it.

---

## Table of contents

- [Why this exists](#why-this-exists)
- [How it works](#how-it-works)
- [Tech stack](#tech-stack)
- [Architecture](#architecture)
- [Features](#features)
- [Getting started](#getting-started)
  - [Prerequisites](#prerequisites)
  - [Setup](#setup)
  - [Running with OpenAI](#running-with-openai)
  - [Running with Ollama (free, local)](#running-with-ollama-free-local)
- [Environment variables](#environment-variables)
- [Database schema](#database-schema)
- [API reference](#api-reference)
- [Project structure](#project-structure)
- [Design decisions](#design-decisions)
- [Known limitations](#known-limitations)
- [Roadmap](#roadmap)
- [License](#license)

---

## Why this exists

Most "AI quiz generator" demos just paste a prompt like *"write 5 quiz questions about X"* into an LLM and hope it doesn't hallucinate. That works for famous topics the model already knows, and falls apart for anything specific — a company's internal policy doc, a niche textbook chapter, a job description.

SkillCheck solves the actual hard problem: **grounding**. The model is only allowed to write questions from text it was explicitly given, and every question is validated server-side to confirm it cites a real source chunk before it's ever shown to a user. If the model can't support a claim with the supplied evidence, the response is rejected — not silently accepted.

## How it works

```
 Upload PDF
     │
     ▼
 Extract text  ──────────────────────────  pdf-parse
     │
     ▼
 Split into overlapping chunks  ─────────  ~900 chars, 150-char overlap
     │
     ▼
 Embed each chunk  ───────────────────────  OpenAI text-embedding-3-small
     │                                      (or Ollama nomic-embed-text, locally)
     ▼
 Store vectors in Postgres  ──────────────  pgvector + HNSW index
     │
     ▼
 Ask a question  ─────────────────────────  embed the query
     │
     ▼
 Semantic search  ────────────────────────  cosine similarity, top-k chunks
     │
     ▼
 Generate quiz  ──────────────────────────  LLM writes MCQs from retrieved
     │                                      chunks only, with structured output
     ▼
 Validate  ────────────────────────────────  server re-checks shape + citations
     │
     ▼
 Save + serve quiz  ──────────────────────  persisted, retakeable, scored
     │
     ▼
 Take quiz → submit → grade server-side → save attempt → view history
```

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React (Vite) |
| Backend | Node.js, Express |
| Database | PostgreSQL (hosted on Neon) |
| Vector search | `pgvector` extension, HNSW index, cosine similarity |
| Embeddings | OpenAI `text-embedding-3-small`, or Ollama `nomic-embed-text` (local, free) |
| Quiz generation | OpenAI `gpt-4o-mini` with Structured Outputs, or Ollama (e.g. `llama3.1`) |
| File handling | Multer (in-memory), `pdf-parse` |

## Architecture

```
client/                 React frontend (Vite)
  src/App.jsx            Upload UI, embeddings panel, search, quiz taking, history

server/                 Express backend
  src/app.js              Route definitions + error handling
  src/services/
    documentService.js     Upload, chunk, save, embed, search documents
    embeddingService.js     Talks to the embedding model (OpenAI/Ollama)
    quizService.js          Generates + validates grounded quiz questions
    quizHistoryService.js   Persists quizzes, questions, attempts, grading
  src/utils/chunkText.js  Splits document text into overlapping chunks
  database/migrations/    SQL migration files, run in order against Postgres
```

## Features

- **PDF upload & validation** — type and size checked before processing (10 MB limit)
- **Automatic chunking** with overlap, so ideas near chunk boundaries aren't lost
- **Semantic search** — ask a natural-language question, get back the most relevant source passages with similarity scores
- **Grounded quiz generation** — every question cites the exact chunk it came from
- **Server-side validation** — the model's output is double-checked (4 options, valid answer index, real citation) before it's ever saved
- **Persisted quiz history** — quizzes and every attempt are saved; retake a quiz and your score history builds over time
- **Server-side grading** — scores are computed from the database, not trusted from the client
- **Provider-agnostic AI layer** — switch between OpenAI (paid, higher quality) and Ollama (free, local) with a single environment variable

## Getting started

### Prerequisites

- Node.js 18+
- A PostgreSQL database with the `pgvector` extension available (e.g. [Neon](https://neon.tech) or [Supabase](https://supabase.com), both have free tiers)
- Either an OpenAI API key, **or** [Ollama](https://ollama.com) installed locally — your choice

### Setup

```bash
git clone https://github.com/aqsam-dev/skillcheck.git
cd skillcheck
npm install
cp server/.env.example server/.env
```

Open the SQL editor on your Postgres provider and run the migration files in `server/database/migrations/` in numeric order.

### Running with OpenAI

In `server/.env`:

```bash
DATABASE_URL=your_postgres_connection_string
DATABASE_SSL=true

LLM_PROVIDER=openai
OPENAI_API_KEY=your_key_here
OPENAI_EMBEDDING_MODEL=text-embedding-3-small
OPENAI_QUIZ_MODEL=gpt-4o-mini
```

```bash
npm run dev
```

Open `http://localhost:5173`. The API runs at `http://localhost:5000`.

### Running with Ollama (free, local)

No API key, no cost — everything runs on your machine.

```bash
# 1. Install Ollama: https://ollama.com
# 2. Pull the models
ollama pull nomic-embed-text
ollama pull llama3.1

# 3. Make sure Ollama is running
ollama serve
```

In `server/.env`:

```bash
DATABASE_URL=your_postgres_connection_string
DATABASE_SSL=true

LLM_PROVIDER=ollama
OLLAMA_BASE_URL=http://localhost:11434/v1
EMBEDDING_MODEL=nomic-embed-text
QUIZ_MODEL=llama3.1
```

```bash
npm run dev
```

> **Note:** local models are slower and occasionally less reliable at following the exact output format than OpenAI's — this is expected. The app's server-side validation layer exists specifically to catch and reject malformed output rather than silently accepting it.

## Environment variables

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | Yes | Postgres connection string |
| `DATABASE_SSL` | Yes | `true` for Neon/Supabase |
| `LLM_PROVIDER` | Yes | `openai` or `ollama` |
| `OPENAI_API_KEY` | If using OpenAI | Your OpenAI API key |
| `OPENAI_EMBEDDING_MODEL` | No | Defaults to `text-embedding-3-small` |
| `OPENAI_QUIZ_MODEL` | No | Defaults to `gpt-4o-mini` |
| `OLLAMA_BASE_URL` | If using Ollama | Defaults to `http://localhost:11434/v1` |
| `EMBEDDING_MODEL` | If using Ollama | e.g. `nomic-embed-text` |
| `QUIZ_MODEL` | If using Ollama | e.g. `llama3.1` |

`.env` is never committed — keep your keys private.

## Database schema

```
documents
  id, original_file_name, mime_type, file_size_bytes,
  page_count, extracted_text_length, created_at

document_chunks
  id, document_id → documents.id, chunk_index, content,
  char_start, char_end, embedding vector(N)

quizzes
  id, document_id → documents.id, question_count, created_at

quiz_questions
  id, quiz_id → quizzes.id, question_index, question_text,
  options (jsonb), correct_option_index, explanation, source_chunk_index

quiz_attempts
  id, quiz_id → quizzes.id, score, total_questions, submitted_at

attempt_answers
  id, attempt_id → quiz_attempts.id, quiz_question_id → quiz_questions.id,
  selected_option_index, is_correct
```

One document has many chunks. One document has many quizzes. One quiz has many questions and many attempts. One attempt has many graded answers.

## API reference

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/health` | API status check |
| `POST` | `/api/documents/upload` | Upload a PDF, extract text, chunk and save it |
| `POST` | `/api/documents/:documentId/embeddings` | Create embeddings for a document's chunks |
| `POST` | `/api/documents/:documentId/search` | Semantic search: `{ "query": "..." }` |
| `POST` | `/api/documents/:documentId/quiz` | Generate + save a grounded quiz: `{ "questionCount": 5 }` |
| `GET` | `/api/documents/:documentId/quizzes` | List saved quizzes for a document, with attempt history |
| `GET` | `/api/quizzes/:quizId` | Fetch a saved quiz to take or retake |
| `POST` | `/api/quizzes/:quizId/attempts` | Submit answers, get graded, save the attempt |

## Project structure

```
skillcheck/
├── client/
│   ├── src/
│   │   ├── App.jsx
│   │   └── styles.css
│   └── package.json
├── server/
│   ├── database/
│   │   └── migrations/
│   ├── src/
│   │   ├── app.js
│   │   ├── server.js
│   │   └── services/
│   ├── .env.example
│   └── package.json
├── package.json
└── README.md
```

## Design decisions

- **Chunking with overlap, not clean splits.** A 150-character overlap between chunks means an idea sitting near a chunk boundary still appears with enough surrounding context in at least one chunk — otherwise retrieval could return half a sentence.
- **Cosine similarity over Euclidean distance.** For embeddings, the *direction* of a vector represents meaning; cosine similarity compares direction, which is the right metric for semantic search.
- **Structured Outputs + a second validation pass.** The LLM is asked for a strict JSON schema, but the server never trusts that blindly — it independently checks option count, answer range, and that the cited `source_chunk_index` was actually a chunk that was sent to the model. This is what makes "grounded" an enforced guarantee rather than a claim.
- **Grading happens server-side.** The client submits selected answers, not correctness — the server looks up the real answer and computes the score, so the result can't be spoofed from the browser.
- **Provider-agnostic AI layer.** Embeddings and quiz generation go through a single `aiProvider.js` module, so the rest of the app doesn't know or care whether it's talking to OpenAI or a local Ollama model.

## Known limitations

- Text-based PDFs only — scanned/image PDFs need OCR, which isn't implemented yet
- No authentication yet — documents, quizzes, and attempts aren't scoped to individual users
- No retrieval-confidence tracking — a well-grounded question and a borderline one currently look identical after the fact
- Local (Ollama) models are less reliable at following exact output formats than OpenAI's, and generation is slower

## Roadmap

- [ ] User accounts & auth, scoping data per user
- [ ] Store retrieval confidence scores per question; flag low-confidence questions
- [ ] Automated groundedness evaluation (verify cited chunks actually support the answer)
- [ ] OCR support for scanned PDFs
- [ ] Deployment (Vercel/Netlify + Render/Railway)

## License

MIT

# SkillCheck Phase 2: PostgreSQL and pgvector

## What changes in this phase?

Phase 1 could read a PDF, but it forgot the result when the request ended. Phase 2 gives SkillCheck memory.

1. A PDF is read into text.
2. The text is split into small overlapping chunks.
3. PostgreSQL stores one `documents` row and many `document_chunks` rows.
4. Each chunk has an empty `embedding` column, ready for Phase 3.

## PostgreSQL vs pgvector

- **PostgreSQL** stores normal application data: document name, page count, dates, chunks, and later users and quizzes.
- **pgvector** is a PostgreSQL extension. It adds the `vector` data type so a chunk can also store an embedding: a long list of numbers representing its meaning.
- In Phase 2 the vector is `NULL`. In Phase 3 an embedding API will create that value.

## Why chunks?

Sending a whole document to an LLM is expensive and inaccurate. A chunk is a small piece of text, about 900 characters for this MVP. The next chunk repeats the last 150 characters of the previous one. That repeated section is called **overlap**; it avoids losing context at boundaries.

## Database relationship

```text
documents (one uploaded PDF)
  └── document_chunks (many chunks from that PDF)
```

`document_chunks.document_id` is a **foreign key** pointing to `documents.id`. `ON DELETE CASCADE` means deleting a document automatically removes its chunks.

## Setup

1. Create a PostgreSQL database with the pgvector extension. Neon or Supabase is a good hosted choice.
2. Copy `server/.env.example` to `server/.env`.
3. Put your real connection string in `DATABASE_URL`. Keep `DATABASE_SSL=true` for Neon or Supabase.
4. Run `server/database/migrations/001_create_documents.sql` in your database SQL editor.
5. Start the project with `npm run dev`.

Never commit `server/.env`; it contains private database credentials.

## Phase 3 note

Phase 3 adds `OPENAI_API_KEY` to `server/.env`, then uses `text-embedding-3-small` to create a 1,536-number embedding for every chunk. The application stores those embeddings in pgvector and searches with cosine distance. Read the Phase 3 guide before adding an API key.

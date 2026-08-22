# SkillCheck Phase 3: Embeddings and Semantic Search

Phase 3 adds the retrieval part of RAG (Retrieval-Augmented Generation).

## What now happens

1. Phase 2 already splits an uploaded PDF into small chunks and stores them in PostgreSQL.
2. When the user clicks **Create embeddings**, the server sends every chunk to the OpenAI embeddings API.
3. The API returns one 1,536-number meaning vector for each chunk.
4. The server saves each vector in the `embedding` pgvector column.
5. When the user asks a question, the server embeds the question with the same model.
6. PostgreSQL compares the question vector to the saved vectors using cosine distance and returns the closest chunks.
7. The React page displays those chunks as evidence.

This phase deliberately stops before quiz generation. We first prove that the system retrieves the right source evidence. Phase 4 can then give those chunks to an LLM to create grounded quiz questions with citations.

## New API routes

| Method | Route | Purpose |
| --- | --- | --- |
| `POST` | `/api/documents/:documentId/embeddings` | Creates and stores vectors for chunks that do not have one yet. |
| `POST` | `/api/documents/:documentId/search` | Embeds `{ "query": "..." }` and returns the most similar source chunks. |

## Important security rule

The OpenAI API key is used only by the Express server through `server/.env`. Do not put it in `client/`, `VITE_...` variables, screenshots, or GitHub.

## Database update

Run `002_add_embedding_index.sql` in Neon after the first migration. It adds an HNSW cosine-similarity index, which keeps semantic search fast as you store more chunks.

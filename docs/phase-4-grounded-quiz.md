# SkillCheck Phase 4: Grounded Quiz Generation

Phase 4 adds the generation part of RAG. It does not let the model invent a quiz from its general knowledge.

## Safe flow

1. The user uploads a PDF.
2. Phase 3 splits it into chunks, creates embeddings, and stores them in pgvector.
3. The Phase 4 quiz route loads only the saved, embedded chunks for this document.
4. The server sends those chunks to the model with strict instructions to use no outside facts.
5. Structured Outputs requires a predictable JSON quiz shape.
6. The server validates that each question has four options, a valid correct answer, and a source chunk supplied to the model.
7. The user answers in React and sees their score, explanation, and evidence chunk number.

## New route

`POST /api/documents/:documentId/quiz`

Request body:

```json
{ "questionCount": 5 }
```

The route accepts 1 to 10 questions. It requires embeddings to exist first.

## Environment variable

```env
OPENAI_QUIZ_MODEL=gpt-4o-mini
```

This is separate from `OPENAI_EMBEDDING_MODEL`. The embedding model finds meaning; the quiz model writes the questions.

## What "grounded" means

Each returned question includes `source_chunk_index`. The user interface displays this as an evidence label, for example `Evidence: chunk 2`. This is not a guarantee that every question is perfect, but it makes every question inspectable and gives us a concrete base for later evaluation tests.

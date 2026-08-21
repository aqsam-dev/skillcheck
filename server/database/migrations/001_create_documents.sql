-- -- Run this once in your PostgreSQL database before starting the Phase 2 API.
-- -- pgvector lets PostgreSQL store the embedding created in the next phase.
-- CREATE EXTENSION IF NOT EXISTS vector;
-- CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- CREATE TABLE IF NOT EXISTS documents (
--   id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
--   original_file_name VARCHAR(255) NOT NULL,
--   mime_type VARCHAR(100) NOT NULL,
--   file_size_bytes INTEGER NOT NULL CHECK (file_size_bytes > 0),
--   page_count INTEGER NOT NULL CHECK (page_count > 0),
--   extracted_text_length INTEGER NOT NULL CHECK (extracted_text_length > 0),
--   created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
-- );

-- CREATE TABLE IF NOT EXISTS document_chunks (
--   id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
--   document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
--   chunk_index INTEGER NOT NULL CHECK (chunk_index >= 0),
--   content TEXT NOT NULL CHECK (char_length(content) > 0),
--   char_start INTEGER NOT NULL CHECK (char_start >= 0),
--   char_end INTEGER NOT NULL CHECK (char_end > char_start),
--   -- 1536 is the dimension for OpenAI text-embedding-3-small, our planned MVP model.
--   embedding vector(1536),
--   created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
--   UNIQUE (document_id, chunk_index)
-- );

-- CREATE INDEX IF NOT EXISTS document_chunks_document_id_idx
--   ON document_chunks(document_id);

-- -- Add a vector index only after embeddings are being stored in Phase 3.
-- -- Example: CREATE INDEX ... USING hnsw (embedding vector_cosine_ops);

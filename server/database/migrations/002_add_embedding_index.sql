-- Phase 3: makes semantic search faster as the number of chunks grows.
-- Run this after 001_create_documents.sql.
CREATE INDEX IF NOT EXISTS document_chunks_embedding_hnsw_idx
  ON document_chunks
  USING hnsw (embedding vector_cosine_ops)
  WHERE embedding IS NOT NULL;

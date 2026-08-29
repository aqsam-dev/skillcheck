import pool from '../config/database.js'
import { chunkText } from '../utils/chunkText.js'
import { createEmbeddings, toVectorLiteral } from './embeddingService.js'

export async function saveDocumentWithChunks({ fileName, mimeType, sizeBytes, pageCount, text }) {
  const chunks = chunkText(text)
  const client = await pool.connect()

  try {
    await client.query('BEGIN')

    const documentResult = await client.query(
      `INSERT INTO documents (original_file_name, mime_type, file_size_bytes, page_count, extracted_text_length)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, original_file_name, page_count, extracted_text_length, created_at`,
      [fileName, mimeType, sizeBytes, pageCount, text.length],
    )

    const document = documentResult.rows[0]

    for (const chunk of chunks) {
      await client.query(
        `INSERT INTO document_chunks (document_id, chunk_index, content, char_start, char_end)
         VALUES ($1, $2, $3, $4, $5)`,
        [document.id, chunk.chunkIndex, chunk.content, chunk.charStart, chunk.charEnd],
      )
    }

    await client.query('COMMIT')
    return { document, chunkCount: chunks.length }
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}

export async function embedDocumentChunks(documentId) {
  const chunkResult = await pool.query(
    `SELECT id, content
     FROM document_chunks
     WHERE document_id = $1 AND embedding IS NULL
     ORDER BY chunk_index ASC`,
    [documentId],
  )

  if (chunkResult.rows.length === 0) {
    const documentExists = await pool.query('SELECT id FROM documents WHERE id = $1', [documentId])

    if (documentExists.rowCount === 0) {
      const error = new Error('Document not found.')
      error.statusCode = 404
      throw error
    }

    return { documentId, embeddedChunkCount: 0, message: 'Every chunk already has an embedding.' }
  }

  const embeddings = await createEmbeddings(chunkResult.rows.map((chunk) => chunk.content))
  const client = await pool.connect()

  try {
    await client.query('BEGIN')

    for (const [index, chunk] of chunkResult.rows.entries()) {
      await client.query(
        'UPDATE document_chunks SET embedding = $1::vector WHERE id = $2',
        [toVectorLiteral(embeddings[index]), chunk.id],
      )
    }

    await client.query('COMMIT')
    return {
      documentId,
      embeddedChunkCount: chunkResult.rows.length,
      message: 'Embeddings created and stored in pgvector.',
    }
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}

export async function searchDocumentChunks({ documentId, query, limit = 3 }) {
  const [queryEmbedding] = await createEmbeddings([query])
  const result = await pool.query(
    `SELECT id, chunk_index, content,
       1 - (embedding <=> $2::vector) AS similarity
     FROM document_chunks
     WHERE document_id = $1 AND embedding IS NOT NULL
     ORDER BY embedding <=> $2::vector ASC
     LIMIT $3`,
    [documentId, toVectorLiteral(queryEmbedding), limit],
  )

  return result.rows.map((chunk) => ({
    ...chunk,
    similarity: Number(chunk.similarity),
  }))
}

export async function getEmbeddedDocumentChunks(documentId) {
  const documentExists = await pool.query('SELECT id FROM documents WHERE id = $1', [documentId])

  if (documentExists.rowCount === 0) {
    const error = new Error('Document not found.')
    error.statusCode = 404
    throw error
  }

  const result = await pool.query(
    `SELECT chunk_index, content
     FROM document_chunks
     WHERE document_id = $1 AND embedding IS NOT NULL
     ORDER BY chunk_index ASC
     LIMIT 12`,
    [documentId],
  )

  if (result.rowCount === 0) {
    const error = new Error('Create embeddings before generating a quiz.')
    error.statusCode = 409
    throw error
  }

  return result.rows
}

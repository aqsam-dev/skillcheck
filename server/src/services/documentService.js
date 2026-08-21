import pool from '../config/database.js'
import { chunkText } from '../utils/chunkText.js'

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

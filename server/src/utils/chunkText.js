const DEFAULT_CHUNK_SIZE = 900
const DEFAULT_CHUNK_OVERLAP = 150

/**
 * Splits text into overlapping pieces. The overlap keeps a little context
 * available on both sides of a boundary for later RAG retrieval.
 */
export function chunkText(text, options = {}) {
  const chunkSize = options.chunkSize ?? DEFAULT_CHUNK_SIZE
  const overlap = options.overlap ?? DEFAULT_CHUNK_OVERLAP

  if (chunkSize <= overlap) {
    throw new Error('chunkSize must be larger than overlap.')
  }

  const cleanedText = text.replace(/\s+/g, ' ').trim()
  const chunks = []
  let start = 0

  while (start < cleanedText.length) {
    let end = Math.min(start + chunkSize, cleanedText.length)

    // Do not cut in the middle of a word when a nearby space is available.
    if (end < cleanedText.length) {
      const naturalBreak = cleanedText.lastIndexOf(' ', end)
      if (naturalBreak > start + Math.floor(chunkSize * 0.6)) {
        end = naturalBreak
      }
    }

    const content = cleanedText.slice(start, end).trim()
    if (content) {
      chunks.push({
        chunkIndex: chunks.length,
        content,
        charStart: start,
        charEnd: end,
      })
    }

    if (end >= cleanedText.length) break
    start = end - overlap
  }

  return chunks
}

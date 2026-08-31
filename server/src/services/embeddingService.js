import { getAiClient, EMBEDDING_MODEL, EMBEDDING_DIMENSIONS, isOllama } from './aiProvider.js'

export async function createEmbeddings(texts) {
  const client = getAiClient()

  // Ollama's OpenAI-compat embeddings endpoint wants one string at a time
  // in some versions; batching is safer done sequentially for local models.
  if (isOllama()) {
    const embeddings = []
    for (const text of texts) {
      const response = await client.embeddings.create({ model: EMBEDDING_MODEL, input: text })
      embeddings.push(response.data[0].embedding)
    }
    validateDimensions(embeddings)
    return embeddings
  }

  const response = await client.embeddings.create({
    model: EMBEDDING_MODEL,
    input: texts,
    encoding_format: 'float',
  })

  const embeddings = response.data
    .sort((first, second) => first.index - second.index)
    .map((item) => item.embedding)

  validateDimensions(embeddings)
  return embeddings
}

function validateDimensions(embeddings) {
  if (embeddings.some((embedding) => embedding.length !== EMBEDDING_DIMENSIONS)) {
    throw new Error(`Expected ${EMBEDDING_DIMENSIONS}-dimension embeddings. Check LLM_PROVIDER/EMBEDDING_MODEL against your database schema.`)
  }
}

export function toVectorLiteral(embedding) {
  return `[${embedding.join(',')}]`
}
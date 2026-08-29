import OpenAI from 'openai'

const EMBEDDING_MODEL = process.env.OPENAI_EMBEDDING_MODEL || 'text-embedding-3-small'
const EXPECTED_DIMENSIONS = 1536

let openaiClient

export function getOpenAIClient() {
  if (!process.env.OPENAI_API_KEY) {
    const error = new Error('OPENAI_API_KEY is missing. Add it to server/.env before using SkillCheck AI features.')
    error.statusCode = 503
    throw error
  }

  if (!openaiClient) {
    openaiClient = new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
  }

  return openaiClient
}

export async function createEmbeddings(texts) {
  const response = await getOpenAIClient().embeddings.create({
    model: EMBEDDING_MODEL,
    input: texts,
    encoding_format: 'float',
  })

  const embeddings = response.data
    .sort((first, second) => first.index - second.index)
    .map((item) => item.embedding)

  if (embeddings.some((embedding) => embedding.length !== EXPECTED_DIMENSIONS)) {
    throw new Error(`Expected ${EXPECTED_DIMENSIONS}-dimension embeddings. Check the embedding model and database schema.`)
  }

  return embeddings
}

export function toVectorLiteral(embedding) {
  return `[${embedding.join(',')}]`
}

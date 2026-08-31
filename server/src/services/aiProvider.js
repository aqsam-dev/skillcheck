import OpenAI from 'openai'

const PROVIDER = process.env.LLM_PROVIDER || 'openai' // 'openai' | 'ollama'

export function isOllama() {
  return PROVIDER === 'ollama'
}

export const EMBEDDING_MODEL = process.env.EMBEDDING_MODEL
  || (isOllama() ? 'nomic-embed-text' : 'text-embedding-3-small')

export const CHAT_MODEL = process.env.QUIZ_MODEL
  || (isOllama() ? 'llama3.1' : 'gpt-4o-mini')

// Ollama's nomic-embed-text is 768-dim, mxbai-embed-large is 1024-dim.
// OpenAI's text-embedding-3-small is 1536-dim.
// This MUST match your document_chunks.embedding column's vector(N) size.
export const EMBEDDING_DIMENSIONS = Number(process.env.EMBEDDING_DIMENSIONS)
  || (isOllama() ? 768 : 1536)

let client

export function getAiClient() {
  if (isOllama()) {
    if (!client) {
      client = new OpenAI({
        baseURL: process.env.OLLAMA_BASE_URL || 'http://localhost:11434/v1',
        apiKey: 'ollama', // required by the SDK's shape, unused by Ollama
      })
    }
    return client
  }

  if (!process.env.OPENAI_API_KEY) {
    const error = new Error('OPENAI_API_KEY is missing. Add it to server/.env before using SkillCheck AI features.')
    error.statusCode = 503
    throw error
  }

  if (!client) {
    client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
  }

  return client
}
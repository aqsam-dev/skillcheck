import { getAiClient, CHAT_MODEL, isOllama } from './aiProvider.js'

const quizSchema = {
  name: 'grounded_quiz',
  strict: true,
  schema: {
    type: 'object',
    additionalProperties: false,
    required: ['questions'],
    properties: {
      questions: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['question', 'options', 'correct_option_index', 'explanation', 'source_chunk_index'],
          properties: {
            question: { type: 'string' },
            options: { type: 'array', items: { type: 'string' } },
            correct_option_index: { type: 'integer' },
            explanation: { type: 'string' },
            source_chunk_index: { type: 'integer' },
          },
        },
      },
    },
  },
}

function validateQuiz(questions, chunkIndexes, requestedCount) {
  if (!Array.isArray(questions) || questions.length !== requestedCount) {
    throw new Error('The quiz model did not return the requested number of questions. Please try again.')
  }

  for (const question of questions) {
    const hasValidOptions = Array.isArray(question.options)
      && question.options.length === 4
      && question.options.every((option) => typeof option === 'string' && option.trim())
    const hasValidAnswer = Number.isInteger(question.correct_option_index)
      && question.correct_option_index >= 0
      && question.correct_option_index < 4

    if (!question.question?.trim() || !question.explanation?.trim() || !hasValidOptions || !hasValidAnswer) {
      throw new Error('The quiz response was incomplete. Please generate it again.')
    }

    if (!chunkIndexes.has(question.source_chunk_index)) {
      throw new Error('The quiz cited a source chunk that was not supplied. Please generate it again.')
    }
  }
}

export async function generateGroundedQuiz({ chunks, questionCount }) {
  const sources = chunks
    .map((chunk) => `SOURCE CHUNK ${chunk.chunk_index}\n${chunk.content}`)
    .join('\n\n---\n\n')

  const baseInstruction = `You create accurate multiple-choice revision questions. Use only the supplied source chunks. Do not use outside knowledge or invent facts. Return exactly ${questionCount} questions. Each question must have exactly four options, one unambiguous correct answer, a short explanation based only on the cited source, and the zero-based source_chunk_index of the chunk that supports it. If the sources cannot support a question, do not invent one.`

  // Ollama's OpenAI-compat layer doesn't reliably enforce json_schema strict
  // mode the way OpenAI does, so we spell the exact shape out in the prompt
  // and lean on validateQuiz() below to catch anything that slips through.
  const systemContent = isOllama()
    ? `${baseInstruction}\n\nRespond with ONLY a JSON object, no markdown, no commentary, in exactly this shape:\n{"questions":[{"question":"...","options":["...","...","...","..."],"correct_option_index":0,"explanation":"...","source_chunk_index":0}]}`
    : baseInstruction

  const requestBody = {
    model: CHAT_MODEL,
    messages: [
      { role: 'system', content: systemContent },
      { role: 'user', content: `Create a grounded quiz from these source chunks:\n\n${sources}` },
    ],
  }

  requestBody.response_format = isOllama()
    ? { type: 'json_object' }
    : { type: 'json_schema', json_schema: quizSchema }

  const completion = await getAiClient().chat.completions.create(requestBody)
  const message = completion.choices[0]?.message

  if (message?.refusal) {
    const error = new Error('The model could not generate this quiz: ' + message.refusal)
    error.statusCode = 422
    throw error
  }

  if (!message?.content) {
    throw new Error('The quiz model returned an empty response. Please try again.')
  }

  let quiz
  try {
    quiz = JSON.parse(message.content)
  } catch {
    throw new Error('The quiz model returned malformed JSON. Please try again.')
  }

  validateQuiz(quiz.questions, new Set(chunks.map((chunk) => chunk.chunk_index)), questionCount)
  return quiz.questions
}
import cors from 'cors'
import express from 'express'
import multer from 'multer'
import pdf from 'pdf-parse'
import {
  embedDocumentChunks,
  getEmbeddedDocumentChunks,
  saveDocumentWithChunks,
  searchDocumentChunks,
} from './services/documentService.js'
import { generateGroundedQuiz } from './services/quizService.js'
import { getQuiz, listDocumentQuizzes, saveQuiz, submitAttempt } from './services/quizHistoryService.js'

const app = express()
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE_BYTES },
  fileFilter: (_request, file, callback) => {
    if (file.mimetype !== 'application/pdf') {
      callback(new Error('Only PDF files are allowed.'))
      return
    }

    callback(null, true)
  },
})

app.use(cors({
  origin: ['http://localhost:5173', 'http://localhost:5174'],
}))
app.use(express.json())

app.get('/api/health', (_request, response) => {
  response.json({
    success: true,
    message: 'SkillCheck API is running.',
  })
})

app.post('/api/documents/upload', upload.single('document'), async (request, response, next) => {
  try {
    if (!request.file) {
      return response.status(400).json({
        success: false,
        message: 'Please attach a PDF using the document field.',
      })
    }

    const parsedPdf = await pdf(request.file.buffer)
    const text = parsedPdf.text.replace(/\s+/g, ' ').trim()

    if (!text) {
      return response.status(422).json({
        success: false,
        message: 'We could not extract readable text from this PDF. Try a text-based PDF, not a scanned image.',
      })
    }

    const savedDocument = await saveDocumentWithChunks({
      fileName: request.file.originalname,
      mimeType: request.file.mimetype,
      sizeBytes: request.file.size,
      pageCount: parsedPdf.numpages,
      text,
    })

    return response.status(201).json({
      success: true,
      message: 'PDF read and saved. Create embeddings to make it searchable.',
      document: {
        id: savedDocument.document.id,
        fileName: request.file.originalname,
        sizeBytes: request.file.size,
        pageCount: parsedPdf.numpages,
        extractedCharacters: text.length,
        chunkCount: savedDocument.chunkCount,
        textPreview: text.slice(0, 800),
      },
    })
  } catch (error) {
    return next(error)
  }
})

app.post('/api/documents/:documentId/embeddings', async (request, response, next) => {
  try {
    const result = await embedDocumentChunks(request.params.documentId)
    return response.json({ success: true, ...result })
  } catch (error) {
    return next(error)
  }
})

app.post('/api/documents/:documentId/search', async (request, response, next) => {
  try {
    const query = request.body?.query?.trim()

    if (!query) {
      return response.status(400).json({ success: false, message: 'Enter a question to search this document.' })
    }

    const chunks = await searchDocumentChunks({
      documentId: request.params.documentId,
      query,
    })

    return response.json({ success: true, query, chunks })
  } catch (error) {
    return next(error)
  }
})

app.post('/api/documents/:documentId/quiz', async (request, response, next) => {
  try {
    const questionCount = Number(request.body?.questionCount ?? 5)

    if (!Number.isInteger(questionCount) || questionCount < 1 || questionCount > 10) {
      return response.status(400).json({ success: false, message: 'Choose between 1 and 10 quiz questions.' })
    }

    const chunks = await getEmbeddedDocumentChunks(request.params.documentId)
    const questions = await generateGroundedQuiz({ chunks, questionCount })

    const quiz = await saveQuiz({ documentId: request.params.documentId, questions })
    return response.status(201).json({ success: true, quiz })
  } catch (error) {
    return next(error)
  }
})

app.get('/api/documents/:documentId/quizzes', async (request, response, next) => {
  try { return response.json({ success: true, quizzes: await listDocumentQuizzes(request.params.documentId) }) } catch (error) { return next(error) }
})

app.get('/api/quizzes/:quizId', async (request, response, next) => {
  try { return response.json({ success: true, quiz: await getQuiz(request.params.quizId) }) } catch (error) { return next(error) }
})

app.post('/api/quizzes/:quizId/attempts', async (request, response, next) => {
  try { return response.status(201).json({ success: true, ...(await submitAttempt({ quizId: request.params.quizId, answers: request.body?.answers })) }) } catch (error) { return next(error) }
})

app.use((error, _request, response, _next) => {
  if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
    return response.status(413).json({ success: false, message: 'The PDF must be 10 MB or smaller.' })
  }

  if (error.message === 'Only PDF files are allowed.') {
    return response.status(415).json({ success: false, message: error.message })
  }

  console.error(error)
  return response.status(error.statusCode || 500).json({
    success: false,
    message: error.message || 'The server could not process this request.',
  })
})

export default app

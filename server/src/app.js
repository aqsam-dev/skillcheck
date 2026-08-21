import cors from 'cors'
import express from 'express'
import multer from 'multer'
import pdf from 'pdf-parse'
import { saveDocumentWithChunks } from './services/documentService.js'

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

app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:5173' }))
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
      message: 'PDF read and saved. It is now ready for embeddings in the next phase.',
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

app.use((error, _request, response, _next) => {
  if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
    return response.status(413).json({ success: false, message: 'The PDF must be 10 MB or smaller.' })
  }

  if (error.message === 'Only PDF files are allowed.') {
    return response.status(415).json({ success: false, message: error.message })
  }

  console.error(error)
  return response.status(500).json({ success: false, message: 'Could not process this PDF.' })
})

export default app

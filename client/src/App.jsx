import React, { useState } from 'react'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000'

export default function App() {
  const [file, setFile] = useState(null)
  const [message, setMessage] = useState('Choose a PDF to begin.')
  const [isChecking, setIsChecking] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  const [document, setDocument] = useState(null)
  const [isEmbedding, setIsEmbedding] = useState(false)
  const [embeddingMessage, setEmbeddingMessage] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [isSearching, setIsSearching] = useState(false)
  const [searchResults, setSearchResults] = useState([])

  async function checkApi() {
    setIsChecking(true)

    try {
      const response = await fetch(`${API_URL}/api/health`)
      const data = await response.json()
      setMessage(data.message)
    } catch {
      setMessage('The API is not running yet. Start it with npm run dev.')
    } finally {
      setIsChecking(false)
    }
  }

  function handleFileChange(event) {
    const selectedFile = event.target.files?.[0]

    if (!selectedFile) return

    if (selectedFile.type !== 'application/pdf') {
      setFile(null)
      setMessage('Please choose a PDF file.')
      return
    }

    setFile(selectedFile)
    setDocument(null)
    setEmbeddingMessage('')
    setSearchResults([])
    setMessage(`Ready to process: ${selectedFile.name}`)
  }

  async function createEmbeddings() {
    if (!document) return

    setIsEmbedding(true)
    setEmbeddingMessage('Turning each chunk into a meaning vector...')

    try {
      const response = await fetch(`${API_URL}/api/documents/${document.id}/embeddings`, {
        method: 'POST',
      })
      const data = await response.json()

      if (!response.ok) throw new Error(data.message || 'Could not create embeddings.')
      setEmbeddingMessage(`${data.embeddedChunkCount} chunk embeddings are ready in pgvector.`)
    } catch (error) {
      setEmbeddingMessage(error.message || 'Could not create embeddings.')
    } finally {
      setIsEmbedding(false)
    }
  }

  async function searchDocument(event) {
    event.preventDefault()
    if (!document || !searchQuery.trim()) return

    setIsSearching(true)
    setSearchResults([])

    try {
      const response = await fetch(`${API_URL}/api/documents/${document.id}/search`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: searchQuery }),
      })
      const data = await response.json()

      if (!response.ok) throw new Error(data.message || 'Could not search this document.')
      setSearchResults(data.chunks)
    } catch (error) {
      setEmbeddingMessage(error.message || 'Could not search this document.')
    } finally {
      setIsSearching(false)
    }
  }

  async function uploadDocument() {
    if (!file) return

    setIsUploading(true)
    setMessage('Reading the PDF...')

    try {
      const formData = new FormData()
      formData.append('document', file)

      const response = await fetch(`${API_URL}/api/documents/upload`, {
        method: 'POST',
        body: formData,
      })
      const data = await response.json()

      if (!response.ok) throw new Error(data.message || 'Upload failed.')

      setDocument(data.document)
      setMessage(data.message)
    } catch (error) {
      setMessage(error.message || 'Could not upload this PDF.')
    } finally {
      setIsUploading(false)
    }
  }

  return (
    <main className="page-shell">
      <header className="topbar">
        <a className="brand" href="/">Skill<span>Check</span></a>
        <button className="text-button" onClick={checkApi} disabled={isChecking}>
          {isChecking ? 'Checking...' : 'Check API'}
        </button>
      </header>

      <section className="hero">
        <p className="eyebrow">AI-GROUNDED ASSESSMENTS</p>
        <h1>Turn your documents into <em>real</em> practice.</h1>
        <p className="intro">
          Upload a study guide or job description. SkillCheck will create a quiz based only on its content.
        </p>
      </section>

      <section className="upload-card" aria-labelledby="upload-title">
        <div>
          <p className="step">STEP 01</p>
          <h2 id="upload-title">Add a source document</h2>
          <p className="muted">PDF files only for the first version. Your document will become the quiz source.</p>
        </div>

        <label className="drop-zone" htmlFor="pdf-upload">
          <input id="pdf-upload" type="file" accept="application/pdf" onChange={handleFileChange} />
          <span className="upload-icon">↑</span>
          <strong>{file ? file.name : 'Choose a PDF'}</strong>
          <span>{file ? `${Math.ceil(file.size / 1024)} KB selected` : 'Maximum size: 10 MB'}</span>
        </label>

        <p className="status" aria-live="polite">{message}</p>
        <button className="primary-button" onClick={uploadDocument} disabled={!file || isUploading}>
          {isUploading ? 'Reading PDF...' : 'Read this PDF'}
        </button>

        {document && (
          <section className="document-result" aria-live="polite">
            <div className="result-summary">
              <strong>PDF successfully understood</strong>
              <span>{document.pageCount} pages · {document.extractedCharacters.toLocaleString()} characters · {document.chunkCount} chunks saved</span>
            </div>
            <p>{document.textPreview}{document.extractedCharacters > document.textPreview.length ? '…' : ''}</p>
          </section>
        )}

        {document && (
          <section className="rag-panel" aria-labelledby="rag-title">
            <div>
              <p className="step">STEP 02</p>
              <h3 id="rag-title">Create document memory</h3>
              <p className="muted">Embeddings let pgvector compare the meaning of your question with the meaning of each saved chunk.</p>
            </div>
            <button className="secondary-button" onClick={createEmbeddings} disabled={isEmbedding}>
              {isEmbedding ? 'Creating embeddings...' : 'Create embeddings'}
            </button>
            {embeddingMessage && <p className="status" aria-live="polite">{embeddingMessage}</p>}

            <form className="search-form" onSubmit={searchDocument}>
              <label htmlFor="document-search">Ask something from this document</label>
              <div>
                <input
                  id="document-search"
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder="Example: What type of internship is offered?"
                />
                <button className="primary-button" disabled={isSearching || !searchQuery.trim()}>
                  {isSearching ? 'Searching...' : 'Search by meaning'}
                </button>
              </div>
            </form>

            {searchResults.length > 0 && (
              <div className="search-results">
                <strong>Retrieved source chunks</strong>
                {searchResults.map((result) => (
                  <article key={result.id}>
                    <span>Chunk {result.chunk_index + 1} · {Math.round(result.similarity * 100)}% similarity</span>
                    <p>{result.content}</p>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}
      </section>

      <section className="how-it-works" aria-label="How SkillCheck works">
        <article><span>01</span><h3>Read</h3><p>We extract text from your PDF.</p></article>
        <article><span>02</span><h3>Ground</h3><p>We find the relevant source sections.</p></article>
        <article><span>03</span><h3>Assess</h3><p>You receive a cited practice quiz.</p></article>
      </section>
    </main>
  )
}

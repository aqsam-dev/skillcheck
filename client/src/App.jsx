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
  const [questionCount, setQuestionCount] = useState(5)
  const [isGeneratingQuiz, setIsGeneratingQuiz] = useState(false)
  const [quizMessage, setQuizMessage] = useState('')
  const [quizQuestions, setQuizQuestions] = useState([])
  const [quizId, setQuizId] = useState(null)
  const [quizHistory, setQuizHistory] = useState([])
  const [answers, setAnswers] = useState({})
  const [showResults, setShowResults] = useState(false)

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
    setQuizQuestions([])
    setQuizId(null)
    setQuizHistory([])
    setAnswers({})
    setShowResults(false)
    setQuizMessage('')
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

  async function generateQuiz() {
    if (!document) return

    setIsGeneratingQuiz(true)
    setQuizMessage('Creating questions from your saved source chunks...')
    setQuizQuestions([])
    setAnswers({})
    setShowResults(false)

    try {
      const response = await fetch(`${API_URL}/api/documents/${document.id}/quiz`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ questionCount: Number(questionCount) }),
      })
      const data = await response.json()

      if (!response.ok) throw new Error(data.message || 'Could not generate the quiz.')
      setQuizId(data.quiz.id)
      setQuizQuestions(data.quiz.questions)
      setQuizMessage(`${data.quiz.questions.length} grounded questions were saved. Answer them, then submit your attempt.`)
      loadQuizHistory(document.id)
    } catch (error) {
      setQuizMessage(error.message || 'Could not generate the quiz.')
    } finally {
      setIsGeneratingQuiz(false)
    }
  }

  async function loadQuizHistory(documentId = document?.id) {
    if (!documentId) return
    try {
      const response = await fetch(`${API_URL}/api/documents/${documentId}/quizzes`)
      const data = await response.json()
      if (!response.ok) throw new Error(data.message)
      setQuizHistory(data.quizzes)
    } catch { /* Quiz history is supplementary. */ }
  }

  async function openQuiz(savedQuizId) {
    try {
      const response = await fetch(`${API_URL}/api/quizzes/${savedQuizId}`)
      const data = await response.json()
      if (!response.ok) throw new Error(data.message || 'Could not open this quiz.')
      setQuizId(data.quiz.id); setQuizQuestions(data.quiz.questions); setAnswers({}); setShowResults(false)
      setQuizMessage('Saved quiz opened. You can take it again; each submission is recorded.')
    } catch (error) { setQuizMessage(error.message || 'Could not open this quiz.') }
  }

  async function submitQuiz() {
    if (!quizId) return
    setIsGeneratingQuiz(true)
    try {
      const response = await fetch(`${API_URL}/api/quizzes/${quizId}/attempts`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answers: quizQuestions.map((question) => ({ questionId: question.id, selectedOptionIndex: answers[question.id] })) }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.message || 'Could not save your attempt.')
      setAnswers(Object.fromEntries(data.answers.map((answer) => [answer.questionId, answer.selectedOptionIndex])))
      setShowResults(true); setQuizMessage(`Attempt saved: ${data.attempt.score} / ${data.attempt.total_questions}.`)
      loadQuizHistory()
    } catch (error) { setQuizMessage(error.message || 'Could not submit your attempt.') } finally { setIsGeneratingQuiz(false) }
  }

  function selectAnswer(questionIndex, optionIndex) {
    if (showResults) return
    setAnswers((currentAnswers) => ({ ...currentAnswers, [quizQuestions[questionIndex].id]: optionIndex }))
  }

  const score = quizQuestions.reduce(
    (total, question) => total + (answers[question.id] === question.correct_option_index ? 1 : 0),
    0,
  )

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
      loadQuizHistory(data.document.id)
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

        {document && (
          <section className="quiz-panel" aria-labelledby="quiz-title">
            <div>
              <p className="step">STEP 03</p>
              <h3 id="quiz-title">Generate a grounded quiz</h3>
              <p className="muted">The AI receives only your stored document chunks. Every question includes the source chunk used to create it.</p>
            </div>

            <div className="quiz-controls">
              <label htmlFor="question-count">Questions</label>
              <select id="question-count" value={questionCount} onChange={(event) => setQuestionCount(event.target.value)}>
                {[3, 5, 8, 10].map((count) => <option key={count} value={count}>{count}</option>)}
              </select>
              <button className="primary-button" onClick={generateQuiz} disabled={isGeneratingQuiz}>
                {isGeneratingQuiz ? 'Generating quiz...' : 'Generate quiz'}
              </button>
            </div>

            {quizMessage && <p className="status" aria-live="polite">{quizMessage}</p>}

            {quizQuestions.length > 0 && (
              <div className="quiz-questions">
                {quizQuestions.map((question, questionIndex) => (
                  <article className="quiz-question" key={`${question.source_chunk_index}-${questionIndex}`}>
                    <div className="quiz-question-heading">
                      <strong>Question {questionIndex + 1}</strong>
                      <span>Evidence: chunk {question.source_chunk_index + 1}</span>
                    </div>
                    <p>{question.question}</p>
                    <div className="option-list">
                      {question.options.map((option, optionIndex) => {
                        const isSelected = answers[question.id] === optionIndex
                        const isCorrect = question.correct_option_index === optionIndex
                        const stateClass = showResults
                          ? (isCorrect ? 'correct-option' : isSelected ? 'incorrect-option' : '')
                          : (isSelected ? 'selected-option' : '')

                        return (
                          <button
                            className={`quiz-option ${stateClass}`}
                            key={option}
                            onClick={() => selectAnswer(questionIndex, optionIndex)}
                            disabled={showResults}
                          >
                            <b>{String.fromCharCode(65 + optionIndex)}</b>{option}
                          </button>
                        )
                      })}
                    </div>
                    {showResults && <p className="answer-explanation"><b>Why:</b> {question.explanation}</p>}
                  </article>
                ))}

                {!showResults ? (
                  <button className="primary-button" onClick={submitQuiz} disabled={Object.keys(answers).length !== quizQuestions.length || isGeneratingQuiz}>
                    {isGeneratingQuiz ? 'Saving attempt...' : 'Submit and check answers'}
                  </button>
                ) : (
                  <p className="quiz-score">Your score: <b>{score} / {quizQuestions.length}</b></p>
                )}
              </div>
            )}
            {quizHistory.length > 0 && <div className="quiz-history"><strong>Saved quiz history</strong>{quizHistory.map((savedQuiz) => <button key={savedQuiz.id} className="history-item" onClick={() => openQuiz(savedQuiz.id)}>Quiz · {savedQuiz.question_count} questions · {savedQuiz.attempt_count} attempts{savedQuiz.best_score !== null ? ` · best ${savedQuiz.best_score}/${savedQuiz.best_score_total}` : ''}</button>)}</div>}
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

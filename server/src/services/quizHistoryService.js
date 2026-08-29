import pool from '../config/database.js'

const mapQuestion = (row) => ({ id: row.id, question: row.question_text, options: row.options, correct_option_index: row.correct_option_index, explanation: row.explanation, source_chunk_index: row.source_chunk_index })

export async function saveQuiz({ documentId, questions }) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const quiz = (await client.query('INSERT INTO quizzes (document_id, question_count) VALUES ($1, $2) RETURNING id, document_id, question_count, created_at', [documentId, questions.length])).rows[0]
    const savedQuestions = []
    for (const [index, q] of questions.entries()) {
      const result = await client.query('INSERT INTO quiz_questions (quiz_id, question_index, question_text, options, correct_option_index, explanation, source_chunk_index) VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7) RETURNING *', [quiz.id, index, q.question, JSON.stringify(q.options), q.correct_option_index, q.explanation, q.source_chunk_index])
      savedQuestions.push(mapQuestion(result.rows[0]))
    }
    await client.query('COMMIT'); return { ...quiz, questions: savedQuestions }
  } catch (error) { await client.query('ROLLBACK'); throw error } finally { client.release() }
}

export async function getQuiz(quizId) {
  const quizResult = await pool.query('SELECT id, document_id, question_count, created_at FROM quizzes WHERE id = $1', [quizId])
  if (!quizResult.rowCount) { const error = new Error('Quiz not found.'); error.statusCode = 404; throw error }
  const questionResult = await pool.query('SELECT * FROM quiz_questions WHERE quiz_id = $1 ORDER BY question_index', [quizId])
  return { ...quizResult.rows[0], questions: questionResult.rows.map(mapQuestion) }
}

export async function submitAttempt({ quizId, answers }) {
  const quiz = await getQuiz(quizId)
  if (!Array.isArray(answers) || answers.length !== quiz.questions.length) { const error = new Error('Answer every question before submitting.'); error.statusCode = 400; throw error }
  const byQuestion = new Map(answers.map((answer) => [answer.questionId, answer.selectedOptionIndex]))
  if (byQuestion.size !== quiz.questions.length || quiz.questions.some((q) => !Number.isInteger(byQuestion.get(q.id)) || byQuestion.get(q.id) < 0 || byQuestion.get(q.id) > 3)) { const error = new Error('The submitted answers are invalid.'); error.statusCode = 400; throw error }
  const graded = quiz.questions.map((q) => ({ questionId: q.id, selectedOptionIndex: byQuestion.get(q.id), isCorrect: byQuestion.get(q.id) === q.correct_option_index }))
  const score = graded.filter((answer) => answer.isCorrect).length
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const attempt = (await client.query('INSERT INTO quiz_attempts (quiz_id, score, total_questions) VALUES ($1, $2, $3) RETURNING id, score, total_questions, submitted_at', [quizId, score, quiz.questions.length])).rows[0]
    for (const answer of graded) await client.query('INSERT INTO attempt_answers (attempt_id, quiz_question_id, selected_option_index, is_correct) VALUES ($1, $2, $3, $4)', [attempt.id, answer.questionId, answer.selectedOptionIndex, answer.isCorrect])
    await client.query('COMMIT'); return { attempt, questions: quiz.questions, answers: graded }
  } catch (error) { await client.query('ROLLBACK'); throw error } finally { client.release() }
}

export async function listDocumentQuizzes(documentId) {
  const result = await pool.query('SELECT q.id, q.question_count, q.created_at, COUNT(a.id)::int AS attempt_count, MAX(a.score) AS best_score, MAX(a.total_questions) AS best_score_total FROM quizzes q LEFT JOIN quiz_attempts a ON a.quiz_id = q.id WHERE q.document_id = $1 GROUP BY q.id ORDER BY q.created_at DESC', [documentId])
  return result.rows
}

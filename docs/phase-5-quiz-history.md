# Phase 5 — Persistent quiz attempts

Phase 4 created a quiz only in the browser. Refreshing the page lost it. Phase 5 uses PostgreSQL to remember quizzes and attempts.

## One setup step

In Neon SQL Editor, run `server/database/migrations/003_create_quiz_history.sql` once.

## New flow

1. Generate a grounded quiz.
2. The server saves the quiz and its questions.
3. Answer every question and submit.
4. The server grades it, saves your attempt, and returns the result.
5. Use **Saved quiz history** to open a past quiz and retake it.

The browser sends selected option numbers only. It does not calculate the official score; the server does. This protects correct answers and makes stored scores reliable.

## New tables

- `quizzes` — a generated quiz for a document
- `quiz_questions` — its questions, options, evidence, and correct answer
- `quiz_attempts` — a submitted quiz with score
- `attempt_answers` — each chosen answer in an attempt

# 130. Voice Recall Practice Mode (Speaking Drill on FSRS Due Queue)

> Inspired by `voice_ai_agents` (`awesome-llm-apps`), scoped strictly to SubStreamEdu's FSRS + Active Practice architecture and `context/project_overview.md` boundaries (cloud STT/LLM APIs, zero self-hosted 70B models).

## Problem

SubStreamEdu trains reading/listening recognition (`Card Type 0`), written cloze production (`Card Type 1`), and typed 2-word sentence building (Spec 99), but learners still lack a low-friction **speaking recall** loop where they must actively say due lexemes aloud in a natural sentence.

## Acceptance criteria

- **Backend (`substreamedu-dictionary-service-go`)**:
  - Add JWT-authenticated endpoint `POST /api/dictionary/practice/voice-evaluate` (`userId` strictly from `c.Get("userId")`).
  - Accepts multipart audio upload (`webm`/`ogg`/`mp4`, max `2 MB`, max `30s`) plus `words[]` (1–3 target lexemes) and optional `language`.
  - Transcribes audio via Groq Whisper API (`GROQ_API_KEY`, already configured in service env) with circuit-breaker + timeout (`<= 10s`), then delegates directly to the existing multi-word sentence evaluator (`evaluate-sentence`, Spec 99).
  - Returns `{ transcript, is_correct, feedback, corrected_sentence, word_checks, missing_words }` with zero breaking changes to existing practice endpoints.
  - Enforces per-user rate limit & IAM quota check (reusing existing AI practice quota path) and rejects oversized/unsupported MIME types with HTTP `400`/`413`.
- **Frontend (`substreamedu-frontend`)**:
  - Add a **Voice Recall** mode option alongside `Swipe cards` and `2-Word Sentence` on `/learning` (gated behind `featureFlags.ts` until validated).
  - Humble Object separation: `useVoiceRecorder` hook manages `MediaRecorder`, permissions, max-duration auto-stop (`20s`), and error states; UI component (`VoiceRecallWorkspace.tsx`) stays purely declarative using `src/components/ui/` and `src/styles/tokens.css` (zero raw `#hex`, zero UI emojis).
  - Displays live transcript, per-word check pills (`word_checks`), concise correction, and feeds directly into `handleBatchRating` (FSRS + durable `reviewQueue.ts`).
- **Phase 2 (Follow-up, separate spec)**: Telegram Bot voice-note handler in `substreamedu-notification-service-go` calling the same `voice-evaluate` endpoint.
- **Rollback**: Additive endpoint + feature-flagged UI mode; zero DB schema migrations required.

## Allowed files

- `context/feature_specs/130_voice_recall_practice.md`
- `context/api_specs/dictionary_service.yaml`
- `substreamedu-dictionary-service-go/internal/client/stt_client.go`
- `substreamedu-dictionary-service-go/internal/client/stt_client_test.go`
- `substreamedu-dictionary-service-go/internal/dto/dto.go`
- `substreamedu-dictionary-service-go/internal/handler/dictionary_ai_handler.go`
- `substreamedu-dictionary-service-go/internal/handler/dictionary_handler_test.go`
- `substreamedu-dictionary-service-go/internal/router/router.go`
- `substreamedu-dictionary-service-go/internal/service/ai_service.go`
- `substreamedu-frontend/src/constants/featureFlags.ts`
- `substreamedu-frontend/src/services/DictionaryService.ts`
- `substreamedu-frontend/src/components/LearningPage/hooks/useVoiceRecorder.ts`
- `substreamedu-frontend/src/components/LearningPage/hooks/useVoiceRecorder.test.ts`
- `substreamedu-frontend/src/components/LearningPage/components/VoiceRecallWorkspace.tsx`
- `substreamedu-frontend/src/components/LearningPage/components/VoiceRecallWorkspace.module.css`
- `substreamedu-frontend/src/components/LearningPage/components/VoiceRecallWorkspace.test.tsx`
- `substreamedu-frontend/src/components/LearningPage/Flashcards.tsx`

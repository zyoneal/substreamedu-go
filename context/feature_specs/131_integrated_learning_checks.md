# 131. Integration corrections for 125–130

## Acceptance criteria

- Exercise Voice Recall through the dictionary router using the normal authenticated principal. Permit multipart and 2 MiB audio plus 64 KiB form overhead only on the voice POST at gateway and dictionary. Retain other routes' limits and JSON checks. Apply per-account throttling and existing usage accounting. Reject recordings over 30 s before sentence evaluation based on transcription metadata. Keep the recorder's 20 s auto-stop.
- Leaving a drill or changing cards cancels microphone acquisition and recording without uploading. Ignore stale evaluations. Track only confirmed review IDs, including partial batches and recovery.
- Do not validate a nonexistent vocabulary item by context alone. Reject invalid question keys and unsupported quotes. Ignore stale subtitle responses when switching videos and keep valid captions if dictionary loading fails.
- Refresh guest cards when the selected scene changes or disappears, even if its text matches a demo.
- Verify regressions with isolated test doubles, offline LLM evaluations, disposable database tests, harness and ./verify.sh. No paid provider calls or persistent database changes.

## Allowed files

- `docs/PRODUCT_ROADMAP.md`
- `context/api_specs/dictionary_service.yaml`
- `substreamedu-gateway-go/internal/middleware/bodylimit.go`
- `substreamedu-gateway-go/internal/middleware/bodylimit_test.go`
- `substreamedu-dictionary-service-go/internal/router/router.go`
- `substreamedu-dictionary-service-go/internal/router/router_test.go`
- `substreamedu-dictionary-service-go/internal/middleware/middleware.go`
- `substreamedu-dictionary-service-go/internal/handler/dictionary_ai_handler.go`
- `substreamedu-dictionary-service-go/internal/handler/dictionary_handler_test.go`
- `substreamedu-dictionary-service-go/internal/client/stt_client.go`
- `substreamedu-dictionary-service-go/internal/client/stt_client_test.go`
- `substreamedu-dictionary-service-go/internal/service/ai_lesson_generator.go`
- `substreamedu-dictionary-service-go/internal/service/ai_lesson_generator_test.go`
- `substreamedu-frontend/src/components/LearningPage/hooks/useVoiceRecorder.ts`
- `substreamedu-frontend/src/components/LearningPage/hooks/useVoiceRecorder.test.ts`
- `substreamedu-frontend/src/components/LearningPage/components/VoiceRecallWorkspace.tsx`
- `substreamedu-frontend/src/components/LearningPage/components/VoiceRecallWorkspace.test.tsx`
- `substreamedu-frontend/src/components/LearningPage/hooks/useReviewSync.ts`
- `substreamedu-frontend/src/services/reviewQueue.ts`
- `substreamedu-frontend/src/services/reviewQueue.test.ts`
- `substreamedu-frontend/src/components/VideoPage/hooks/useVideoSubtitles.ts`
- `substreamedu-frontend/src/components/VideoPage/hooks/useVideoSubtitles.test.ts`
- `substreamedu-frontend/src/components/LearningPage/components/GuestMiniSession.test.tsx`
- `substreamedu-frontend/src/components/LearningPage/utils/guestMiniSession.ts`
- `substreamedu-dictionary-service-go/internal/service/ai_service.go`
- `substreamedu-frontend/src/components/LearningPage/Flashcards.test.tsx`

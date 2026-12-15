# 126. P0-05 — transcript-grounded lesson generation and partial drafts

## Acceptance criteria

- Every scene-grounded claim in a generated lesson (`vocabulary`, `grammar_focus`, `comprehension_questions`) carries a verified `cue_ref` (`cue_index`, `start_sec`, `end_sec`, `quote`) and `source_type: "transcript_quote"`.
- Grounding verification checks both timestamp range and text presence with wordform normalization (inflections, punctuation, case, Unicode letters). Out-of-range timestamps for real phrases snap to the verified cue's `start`; fabricated quotes or non-existent words/timestamps are dropped (`dropped_unverified`).
- Remove all fabricated fallback items from `generateAlgorithmicLessonPlan`, `extractLessonGrammarFocus`, and `buildComprehensionQuestions` (no hardcoded `perspective`/`clarification`/`nuance` at `10s`/`25s`/`45s`, no fabricated grammar example, no generic empty-subtitle question).
- Clearly separate synthetic instructional examples (`source_type: "teaching_example"`, `cue_ref: nil`) from verified transcript quotes (`source_type: "transcript_quote"`).
- When source subtitles are empty, too short, repetitive, or lack extractable material, return an explicit partial draft (`draft_status.is_partial = true`, `incomplete_sections`, `suggested_action`) instead of fabricating content.
- Validate both AI provider output (including malformed JSON, hallucinated quotes/timestamps, and provider outages) and algorithmic fallback against: empty subtitles, very short subtitles, multilingual subtitles, repetitive cues, AI outage, and invalid AI JSON.
- In `LessonStudioModal`, surface incomplete sections and `suggested_action` prominently before saving/publishing, and clearly badge verified transcript quotes vs synthetic teaching examples.
- Rollback: new JSON fields (`cue_ref`, `source_type`, `draft_status`) are additive and optional (`omitempty`), keeping saved lessons and older clients backward-compatible.

## Allowed files

- `context/feature_specs/126_lesson_transcript_grounding.md`
- `context/api_specs/dictionary_service.yaml`
- `docs/PRODUCT_ROADMAP.md`
- `substreamedu-dictionary-service-go/internal/dto/lesson_dto.go`
- `substreamedu-dictionary-service-go/internal/service/ai_lesson_generator.go`
- `substreamedu-dictionary-service-go/internal/service/ai_lesson_generator_test.go`
- `substreamedu-dictionary-service-go/internal/service/ai_service.go`
- `substreamedu-frontend/src/services/LessonService.ts`
- `substreamedu-frontend/src/components/VideoPage/components/LessonStudioModal.tsx`
- `substreamedu-frontend/src/components/VideoPage/components/LessonStudioModal.test.tsx`

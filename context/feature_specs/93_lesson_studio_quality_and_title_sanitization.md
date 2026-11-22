# Feature Spec 93: Teacher Mode / Lesson Studio Quality, Title Sanitization & Authentic Transcript Grounding

**Status:** Approved (User requested immediate execution in session)

## 1. Context & Problem Statement
When a user generates a lesson plan in **Teacher Mode / Lesson Studio** (`LessonStudioModal`), several defects cause the generated worksheet to display nonsensical or placeholder content:

1. **`blob:https://...` leaked as Lesson Title**:
   - In `VideoPlayer.tsx`, `videoTitle` was computed as `selectedSubtitle || videoId || 'English Video Lesson'`. However, `selectedSubtitle` is an object URL (`URL.createObjectURL(new Blob(...))`) created for `<track src={selectedSubtitle}>` WebVTT playback, NOT a human-readable title!
   - When `ai_lesson_generator.go` interpolated `title` into `Title`, `Summary`, `ComprehensionQuestions[0]`, `SpeakingPrompts[0]`, and `HomeworkIdea`, the raw `blob:https://substreamedu.com/...` URL appeared across every tab of Lesson Studio.
2. **Head-Only Subtitle Truncation (`subtitles.slice(0, 70)` / `limit = 60`)**:
   - `LessonStudioModal.tsx` sliced only the first 70 subtitle cues (`subtitles.slice(0, 70)`), and `ai_service.go` truncated to the first 60 cues. For a 90-minute movie, only the opening 60–90 seconds (e.g., `01:05`–`01:13`) were ever analyzed.
3. **LLM JSON Truncation & Silent Unlogged Fallback**:
   - `GenerateLessonPlan` in `ai_service.go` set `MaxTokens: 2000`, which frequently truncated larger JSON responses, or failed when LLM wrapped output in prose around JSON fences. Unmarshal failures were silently swallowed without logging why the AI response failed.
4. **Low-Quality Algorithmic Fallback (`ai_lesson_generator.go`)**:
   - When LLM keys were absent or providers failed, `generateAlgorithmicLessonPlan` picked the first 6 words with `len >= 5`, including proper nouns (`Hansen`, `Margate`, `Jersey`) and trivial A1 words (`story`, `meets`), gave every word the placeholder definition `"Key contextual term observed in video segment: ..."`, and emitted generic boilerplate for Grammar (`"Authentic dialogue extracted from video playback."`) and Comprehension (`"What is the central focus of the video discussion in blob:..."`) completely disconnected from the actual subtitles.

## 2. Design It Twice (Architectural Alternatives)

### Option A: Strict Fail-Closed Only (Disable Algorithmic Fallback)
- Return HTTP 503 whenever no LLM key is configured or providers time out.
- *Pros*: Never shows algorithmic fallback content.
- *Cons*: Breaks local development, offline demos, and CI/E2E environments where external LLM API keys (`DEEPSEEK_API_KEY`, `GROQ_API_KEY`, `GEMINI_API_KEY`) are unset, and breaks existing unit test expectations in `ai_lesson_generator_test.go`.

### Option B: End-to-End Title Sanitization + Stratified Full-Video Sampling + Robust LLM JSON Extraction + Context-Grounded Algorithmic Fallback (Chosen)
- **Seam 1 (Frontend Title & Uniform Sampling)**:
  - Sanitize video title resolution in `VideoPlayer.tsx` (`videoFileName` / `fileName` cleaned of `.srt`/`.mp4` extensions and `blob:`/`http:` URLs) and enforce a defensive `sanitizeLessonTitle` guard in `LessonStudioModal.tsx` and `ai_lesson_generator.go`.
  - Replace head-only `subtitles.slice(0, 70)` with stratified sampling across the entire subtitle timeline (`sampleSubtitlesAcrossVideo`, up to 120 substantive cues evenly distributed across the video).
- **Seam 2 (Backend LLM Prompt & JSON Extraction)**:
  - Increase `MaxTokens` to `3500`, sample evenly across incoming subtitles in `GenerateLessonPlan`, extract the outermost `{...}` JSON object even if the LLM includes preamble/trailing text, validate `correct_index` bounds, and log warning details if unmarshaling fails.
- **Seam 3 (Backend Context-Grounded Algorithmic Fallback)**:
  - Upgrade `generateAlgorithmicLessonPlan` in `ai_lesson_generator.go` to:
    1. Sanitize `blob:` / raw URL titles into a clean human-readable title (or derive from dialogue theme).
    2. Use a curated B1–C1 academic/conversational lexicon (with real definitions, parts of speech, and CEFR levels) matched against the transcript FIRST, and for remaining slots select high-value content words across the whole video while strictly filtering out capitalized mid-sentence proper nouns (`Hansen`, `Margate`, `Jersey`) and basic A1 stop words (`story`, `meets`, `boy`, `girl`), generating meaningful morphological/contextual definitions instead of `"Key contextual term observed in video segment"`.
    3. Scan actual video subtitles for authentic grammar structures (Modal Perfects, Conditionals, Passive Voice, Perfect Continuous, Habitual `used to`, Discourse Connectors, Relative Clauses, Past Narrative) and build a real gap-fill exercise directly from the actual video sentence with timestamp context.
    4. Generate comprehension questions and speaking prompts grounded in actual dialogue lines and timestamps from the beginning, middle, and later parts of the video, with valid distractors and explanations.

*Decision*: **Option B** is chosen because it eliminates the `blob:` bug, fixes LLM truncation and full-video coverage when AI providers are active, and guarantees that even in offline/no-key mode the generated worksheet is 100% grounded in actual dialogue from the video without placeholder slop.

## 3. Allowed files
- `context/feature_specs/93_lesson_studio_quality_and_title_sanitization.md`
- `context/progress_tracker.md`
- `.autopilot/PROGRESS.md`
- `substreamedu-dictionary-service-go/internal/service/ai_service.go`
- `substreamedu-dictionary-service-go/internal/service/ai_lesson_generator.go`
- `substreamedu-dictionary-service-go/internal/service/ai_lesson_generator_test.go`
- `substreamedu-frontend/src/components/VideoPage/VideoPlayer.tsx`
- `substreamedu-frontend/src/components/VideoPage/components/LessonStudioModal.tsx`
- `substreamedu-frontend/src/services/LessonService.ts`
- `substreamedu-frontend/src/services/LessonService.test.ts`
- `substreamedu-frontend/src/utils/grammarDetector.ts`
- `substreamedu-frontend/src/utils/grammarDetector.test.ts`
- `.agents/skills/go-backend/**`
- `INVESTOR_PITCH_DECK.md`
- `PROJECT_OVERVIEW.md`

## 4. Acceptance Criteria & Test Plan
1. **Title Sanitization**:
   - Passing `blob:https://substreamedu.com/d8ce3d92-d6fc-49bd-ba3c-6ccd81f7c123` or `Movie_Title.2009.1080p.srt` as `title` never produces `blob:` in `Title`, `Summary`, `ComprehensionQuestions`, `SpeakingPrompts`, or `HomeworkIdea`.
2. **Vocabulary Quality & Proper-Noun Filtering**:
   - Given the "(500) Days of Summer" opening cues (`"This is a story of boy meets girl."`, `"The boy, Tom Hansen of Margate, New Jersey, grew up believing that he'd never truly be happy until the day he met his soulmate."`), the generator excludes proper nouns (`hansen`, `margate`, `jersey`, `tom`) and basic A1 nouns (`story`, `meets`), selects meaningful words (`soulmate`, `believing`, `truly`), and provides real English definitions (never `"Key contextual term observed in video segment"`).
3. **Authentic Grammar & Comprehension from Subtitles**:
   - `GrammarFocus` uses an actual sentence extracted from `req.Subtitles` as `ExampleFromVideo` and constructs a matching gap-fill exercise (`ExerciseGapFill` with `___` and `ExerciseAnswer` present in the sentence), never `"Authentic dialogue extracted from video playback."` when subtitles are provided.
   - `ComprehensionQuestions` reference actual dialogue lines/timestamps from the transcript rather than generic `"What is the central focus of the video discussion in blob:..."`.
4. **Full-Video Stratified Subtitle Sampling**:
   - Frontend `sampleSubtitlesForLesson` samples evenly across the entire subtitle array rather than slicing only the first 70 cues.
5. **Verification**:
   - All Go tests (`go test ./...`), Frontend tests (`npm test`), TypeScript check, and `./verify.sh` pass cleanly.

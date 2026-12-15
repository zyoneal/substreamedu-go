# Spec 116: Lexicon-Backed English Lemmatizer & High-Precision Subtitle Matching

## Goal
Replace heuristic bidirectional suffix-stripping in `englishMorphology.ts` with a **lexicon-backed canonical lemmatizer** (WordNet/Wiktionary inflection dictionary + closed-class stop-word guard + O(1) lemma-indexed matching), eliminating false-positive subtitle highlights (e.g. `she` matching `shed` / `sheer`) while preserving high recall on genuine English inflections and phrasal verbs.

## Problem Statement
Currently `matchesEnglishWord(candidate, saved)` runs `isFormOfBase` in both directions using pure suffix heuristics without knowing whether a word is an independent English lemma:
1. `isFormOfBase("shed", "she", false)` matches via `SILENT_E_DIRECT_SUFFIXES` (`she + d`), misclassifying the noun/verb `shed` as the past tense of pronoun `she`.
2. `isFormOfBase("sheer", "she", false)` matches via `REGULAR_VOWEL_INITIAL_INFLECTIONS` (`she + er`), lacking a guard against adding `-er/-ed/-est` directly after a trailing `-e`.
3. `subtitleHighlightUtils.tsx` merges translations of all overlapping non-exact matches (`isExact = false`), producing combined garbage tooltips (e.g. `явный, линять, сарай` on `she`).
4. `subtitleHighlightUtils.tsx` scans `O(dictionary_size × tokens)` per subtitle cue instead of using an `O(tokens)` lemma index.

## Architecture Overview

### Phase 2A — Frontend Lexicon-Backed Lemmatizer (Zero-Backend-Risk Core)

#### 1. Compact Static English Lexicon (`enLexicon.json`)
- **Offline Build Script (`substreamedu-frontend/scripts/build-en-lexicon.mjs`):**
  - Deterministically compiles an open-license English inflection lexicon (WordNet 3.1 morphology + Wiktionary inflections) into a compact JSON asset at `substreamedu-frontend/src/utils/data/enLexicon.json`.
  - **Format (inverted, space-optimized):**
    ```json
    {
      "v": 1,
      "m": {
        "stem": "stems,stemmed,stemming",
        "shed": "sheds,shedding",
        "go": "goes,went,gone,going",
        "leaf": "leaves",
        "leave": "leaves,left,leaving"
      },
      "s": "sheer birthmark obvious ..."
    }
    ```
    - `m`: map of `lemma -> comma-separated inflected forms` (gives both `knownLemmas` keys and `inflectionToLemmas` reverse index without repeating lemmas).
    - `s`: space-separated standalone known base lemmas without regular inflections (e.g. adjectives/nouns/adverbs like `sheer`, `manner`, `butter`).
  - **Size budget:** `<= 180 KiB` gzipped; excluded from main bundle via Webpack 5 dynamic `import(/* webpackChunkName: "en-lexicon" */ './data/enLexicon.json')`.

#### 2. Lemmatization Engine (`englishLexicon.ts` + `englishMorphology.ts`)
- **Lookup algorithm `getWordLemmas(rawWord: string): readonly string[]`:**
  1. Normalize lowercase + strip trailing possessive (`'s` / `’s`). Non-ASCII tokens return `[word]` (exact match only).
  2. **Closed-Class Guard (synchronous, always active):** ~150 English function words (pronouns, articles, prepositions, conjunctions, auxiliaries/modals: `she`, `he`, `her`, `his`, `him`, `the`, `for`, `are`, `was`, `were`, `one`, `who`, `not`, `but`, `and`, `all`, `any`, `our`, `out`, `off`, `can`, `may`, `had`, `has`, `did`, `its`, `you`, `they`, `them`, `this`, `that`, etc.) return `[word]` and are marked non-inflectable. They **only** match exact tokens.
  3. **Lexicon Hit (when `enLexicon` is loaded):**
     - Collect all lemmas from `inflectionToLemmas.get(word)`.
     - If `knownLemmas.has(word)`, include `word` itself (handles dual-role forms like `saw -> ["see", "saw"]`, `left -> ["leave", "left"]`, `shed -> ["shed"]`).
     - If non-empty, **return immediately** — NEVER fall through to suffix heuristics. This guarantees `shed -> ["shed"]`, `sheer -> ["sheer"]`, `seed -> ["seed"]`, `feed -> ["feed"]`.
  4. **OOV Fallback (unknown slang/neologisms or pre-load window):**
     - Run tightened `isFormOfBase` heuristic with two structural fixes:
       - Disallow direct `-ed`, `-er`, `-ers`, `-est` suffixation when `base.endsWith('e')` (only `-d`, `-r`, `-rs`, `-st` or `-ee/-ye/-oe + -ing` are valid).
       - Reject any match where `base` is in `CLOSED_CLASS_WORDS`.

- **Async Preload & Hydration (`preloadEnglishLexicon()`):**
  - Called once on mount of `VideoPlayer`, `SubtitleViewer`, `TextPasteHighlighter`, and `SongSearchPlayer`.
  - Exposes `isEnglishLexiconLoaded()` and a lightweight `subscribeLexiconReady(cb)` hook (`useEnglishLexicon()`) so memoized subtitle highlights automatically refresh once the chunk finishes loading (~50–150 ms cold, instant from browser cache).
  - Synchronous fallback before load still enforces `CLOSED_CLASS_WORDS` + fixed `-e` rule, so zero false positives occur even during initial render.

#### 3. Lemma-Intersection Matching & O(1) Index
- **Single-word matching (`matchesEnglishWord(candidate, saved)`):**
  - Exact (after lowercase + possessive strip) → `true`.
  - If either word is in `CLOSED_CLASS_WORDS` → `false`.
  - When lexicon is loaded and both words are in-lexicon: `true` iff `getWordLemmas(candidate) ∩ getWordLemmas(saved) ≠ ∅`.
  - Otherwise (OOV): tightened heuristic fallback.
- **Pre-built Lemma Index (`buildDictionaryMatchIndex`):**
  - Replace first-character bucket scanning with a **`lemmaToEntries: Map<string, DictionaryHighlightEntry[]>`** index (plus exact-form map for closed-class words and OOV fallback list).
  - Adopt `DictionaryMatchIndex` in `subtitleHighlightUtils.tsx` as well so `VideoPlayer` highlights each cue in `O(tokens)`.
- **Tooltip Merging Rule (`subtitleHighlightUtils.tsx`):**
  - Exact surface match (`isExact = true`) strictly overrides non-exact matches on the same token.
  - Non-exact matches only merge translations when they share the **same matched lemma** (e.g. duplicate dictionary entries for the same word), preventing unrelated lemmas from being concatenated into one tooltip.

---

### Phase 2B — Backend Canonical Lemma Persistence (Optional Follow-Up)
`substreamedu-dictionary-service-go` AI translation **already returns `TranslationLinguisticDto.Lemma`** (`internal/dto/dto.go:208`), currently discarded on save.
- Add nullable `lemma VARCHAR(255)` column to `dictionary` table via versioned migration (`*.up.sql` / `*.down.sql`).
- Accept optional `lemma` in `CreateDictionaryItemRequest`, normalize lowercase/trimmed, and return `lemma` in `GET /api/dictionary/highlighted`.
- Frontend `DictionaryItem.lemma?: string` takes precedence over `lemmatize(highlightedText)` when present — disambiguating context-dependent homographs (e.g. user saves `saw` as verb *«видел»* with `lemma: "see"` vs noun *«пила»* with `lemma: "saw"`).

## Verification & Quality Gates (Golden Precision/Recall Suite)
1. **Precision Benchmark (`englishMorphology.benchmark.test.ts`):**
   - Cross-check top ~1,000 frequent English words + known false-cognate traps (`she/shed/sheer`, `see/seed`, `fee/feed`, `wee/weed`, `man/manner`, `let/letter`, `car/card`, `art/artist`, `her/herd/here`, `for/ford`, `one/once`, `not/note`, `his/hiss`, `has/hash`).
   - **Invariant:** `0` false positives (`100%` precision on distinct lemmas).
2. **Recall Suite (`englishMorphology.test.ts`):**
   - All existing unit tests pass + regular/irregular inflections, CVC doubling, `-ic→-ick`, `-y→-ies`, `-f→-ves`, reverse matching (`stemmed → stem`, `went → go`, `gone → went`), and phrasal verbs (`stem from → stemmed from`, `give up → gave up`).
3. **Performance & Bundle Gates:**
   - Indexing 2,000 dictionary items + matching 500 subtitle lines `< 50 ms`.
   - `enLexicon.json` gzipped size `<= 180 KiB`; verified as separate async chunk in `npm run build`.
4. **Full repo DoD:** `./verify.sh` green on final `HEAD`.

## Allowed files
### Phase 2A (Frontend)
- `context/feature_specs/116_lexicon_backed_lemmatizer.md`
- `substreamedu-frontend/scripts/build-en-lexicon.mjs`
- `substreamedu-frontend/src/utils/data/enLexicon.json`
- `substreamedu-frontend/src/utils/englishLexicon.ts`
- `substreamedu-frontend/src/utils/englishLexicon.test.ts`
- `substreamedu-frontend/src/utils/englishMorphology.ts`
- `substreamedu-frontend/src/utils/englishMorphology.test.ts`
- `substreamedu-frontend/src/utils/englishMorphology.benchmark.test.ts`
- `substreamedu-frontend/src/components/VideoPage/utils/subtitleHighlightUtils.tsx`
- `substreamedu-frontend/src/components/VideoPage/utils/subtitleHighlightUtils.test.tsx`
- `substreamedu-frontend/src/components/VideoPage/VideoPlayer.tsx`
- `substreamedu-frontend/src/components/SubtitleViewer/SubtitleViewer.tsx`
- `substreamedu-frontend/src/components/TextPasteHighlighter/TextPasteHighlighter.tsx`
- `substreamedu-frontend/src/components/SongsPage/SongSearchPlayer.tsx`

### Phase 2B (Backend — Optional)
- `substreamedu-dictionary-service-go/migrations/`
- `substreamedu-dictionary-service-go/internal/model/models.go`
- `substreamedu-dictionary-service-go/internal/dto/dto.go`
- `substreamedu-dictionary-service-go/internal/repository/dictionary_repository.go`
- `substreamedu-dictionary-service-go/internal/handler/dictionary_handler.go`
- `substreamedu-dictionary-service-go/internal/service/dictionary_service.go`
- `substreamedu-frontend/src/components/VideoPage/types.ts`

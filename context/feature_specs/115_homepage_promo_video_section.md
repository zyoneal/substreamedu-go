# Spec 115: HomePage Vertical Promo Video Section

## Goal
Embed the 25-second vertical `promo.mp4` (`464×848`, 9:16) on `HomePage` as a dedicated Pixzen Light Editorial walkthrough section (`HomePromoSection`) with four interactive, timestamp-synced chapters (`01`–`04`) and accessible playback controls.

## Scope & Behavior
- Place `HomePromoSection` on `HomePage` directly after the `Method` manifesto section.
- Serve `/promo.mp4` and `/promo-poster.jpg` from `substreamedu-frontend/public/`.
- Sync the 4 chapter cards (`01 Instant Phrase Translation`, `02 Smart Listening Controls`, `03 Swipe SRS Flashcards`, `04 Teacher Workspace`) bidirectionally with `video.currentTime`.
- Auto-play muted when scrolled into view (`IntersectionObserver`), auto-pause when scrolled out, and respect `prefers-reduced-motion: reduce`.
- Strictly use Pixzen Light Editorial tokens (`src/styles/tokens.css`), zero raw `#hex`, zero UI emojis.

## Allowed files
- `style.md`
- `promo.mp4`
- `promo_en.mp4`
- `promo_ru.mp4`
- `promo_uk.mp4`
- `context/feature_specs/115_homepage_promo_video_section.md`
- `substreamedu-frontend/public/promo_en.mp4`
- `substreamedu-frontend/public/promo_ru.mp4`
- `substreamedu-frontend/public/promo_uk.mp4`
- `substreamedu-frontend/public/promo-poster-en.jpg`
- `substreamedu-frontend/public/promo-poster-ru.jpg`
- `substreamedu-frontend/public/promo-poster-uk.jpg`
- `substreamedu-frontend/src/App.tsx`
- `substreamedu-frontend/src/components/Header.tsx`
- `substreamedu-frontend/src/components/HomePage/HomePage.tsx`
- `substreamedu-frontend/src/components/HomePage/HomePage.test.tsx`
- `substreamedu-frontend/src/components/HomePage/homePageData.tsx`
- `substreamedu-frontend/src/components/HomePage/HomeReviewsFaqSection.tsx`
- `substreamedu-frontend/src/components/HomePage/HomePromoSection.tsx`
- `substreamedu-frontend/src/components/HomePage/HomePromoSection.module.css`
- `substreamedu-frontend/src/components/HomePage/HomePromoSection.test.tsx`
- `substreamedu-frontend/src/components/HomePage/HomePricingSection.tsx`
- `substreamedu-frontend/src/components/Subscribe/SubscribePage.tsx`
- `substreamedu-frontend/src/components/Subscribe/SubscribePage.test.tsx`
- `substreamedu-frontend/src/constants/featureFlags.ts`
- `substreamedu-frontend/src/constants/featureFlags.test.tsx`
- `substreamedu-frontend/src/services/GuestLimitService.ts`
- `substreamedu-frontend/src/services/GuestLimitService.test.ts`
- `substreamedu-frontend/src/locales/en.json`
- `substreamedu-frontend/src/locales/homeTranslations.ts`
- `substreamedu-frontend/src/locales/homeTranslations.test.tsx`
- `substreamedu-frontend/Dockerfile`
- `docker-compose.yml`
- `substreamedu-dictionary-service-go/cmd/server/main.go`
- `substreamedu-dictionary-service-go/internal/config/config.go`
- `substreamedu-dictionary-service-go/internal/handler/dictionary_handler.go`
- `substreamedu-dictionary-service-go/internal/handler/dictionary_handler_test.go`

# 118. Remove unused homepage assets and disconnected packages

Keep the localized promo, posters, FAQ, pricing and onboarding subtitles. Remove the retired demo and its preload, unused animations, styles and data. Check layout stability against the current promo viewport. Remove only byte-identical root copies of localized videos. Preserve the original promo and its design notes.

The dictionary server uses FSRS and the outbox processor. Remove the isolated SM-2 implementation with its private tests and the unregistered review consumer. The server dependency graph must stay unchanged.

Verify with the import graph, Go dependency comparison, tests, production build and ./verify.sh.

The frontend image publishes static files for Caddy. Remove the obsolete Nginx configuration, unused by both Compose configurations and the deployment scripts.

## Allowed files

- `context/feature_specs/118_unused_files_cleanup.md`
- `promo_ru.mp4`
- `promo_uk.mp4`
- `promo_en.mp4`
- `substreamedu-frontend/src/components/HomePage/HeroCinemaPlayer.module.css`
- `substreamedu-frontend/src/components/HomePage/HeroCinemaPlayer.tsx`
- `substreamedu-frontend/src/components/HomePage/HomeDemoModal.tsx`
- `substreamedu-frontend/src/components/HomePage/HomeInteractiveDemoSection.tsx`
- `substreamedu-frontend/src/components/HomePage/ScrollingTextWall.module.css`
- `substreamedu-frontend/src/components/HomePage/ScrollingTextWall.tsx`
- `substreamedu-frontend/src/components/HomePage/pixzen/MagneticLink.tsx`
- `substreamedu-frontend/src/components/HomePage/pixzen/TypingHeadline.tsx`
- `substreamedu-frontend/src/components/HomePage/pixzen/ManifestoReveal.tsx`
- `substreamedu-frontend/src/components/HomePage/pixzen/BrandMarquee.tsx`
- `substreamedu-frontend/src/components/HomePage/pixzen/pixzen.module.css`
- `substreamedu-frontend/public/movies_example.mp4`
- `substreamedu-frontend/public/assets/castle_hill_scene.jpg`
- `substreamedu-frontend/public/assets/interstellar_cinema_scene.jpg`
- `substreamedu-frontend/public/assets/interstellar_cinema_scene.webp`
- `substreamedu-frontend/public/assets/suits_podcast_scene.jpg`
- `substreamedu-dictionary-service-go/internal/service/srs/sm2.go`
- `substreamedu-dictionary-service-go/internal/service/srs/sm2_test.go`
- `substreamedu-dictionary-service-go/internal/kafka/consumer.go`
- `substreamedu-frontend/public/index.html`
- `substreamedu-frontend/src/components/HomePage/HomePage.test.tsx`
- `substreamedu-frontend/src/components/HomePage/homePageData.tsx`
- `substreamedu-frontend/src/components/HomePage/HomePage.module.css`
- `substreamedu-frontend/nginx.conf`

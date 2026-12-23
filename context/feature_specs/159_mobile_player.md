# Mobile video player
## Acceptance criteria
- Keep video unobstructed by study switches on phones. Fit timeline, controls and captions at 320–430 px.
- Tap a subtitle word or drag across words in either direction. Pause and issue a single lookup. Cancel interrupted gestures.
- Prefer container fullscreen where available. Support native iPhone video fullscreen and an immersive viewport fallback for embeds or rejected requests. Restore state on exit.
- Preserve desktop selection and player controls.

## Allowed files
- substreamedu-frontend/src/components/VideoPage/**
- substreamedu-frontend/src/components/shared/MobileHint.types.ts
- substreamedu-frontend/src/locales/en.json
- context/feature_specs/159_mobile_player.md

# Spec 111: Frontend Dead Dependency Cleanup

- **Status**: Completed
- **Author**: Antigravity (requested by user)
- **Date**: 2026-12-09

## Context & Problem Statement

Static import/require/CSS-import analysis across `substreamedu-frontend/src/`, `scripts/`, `public/`, `config-overrides.js`, and `Dockerfile` identified **26 completely unused dependencies** in `substreamedu-frontend/package.json`, including heavy native/media/mapping packages (`sharp`, `imagemin`, `imagemin-pngquant`, `ag-charts-community`, `ag-charts-react`, `video.js`, `plyr`, `leaflet`, `react-leaflet`, `moment`, `dayjs`, `lenis`, etc.) and a stale type stub `src/types/react-input-mask.d.ts`.

## Goals & Non-Goals

### Goals
1. Remove the 26 verified zero-usage dependencies from `substreamedu-frontend/package.json` and refresh `substreamedu-frontend/package-lock.json`.
2. Delete the unused ambient type stub `substreamedu-frontend/src/types/react-input-mask.d.ts`.
3. Verify `npx tsc --noEmit`, `npm run build`, `npm run lint`, and `CI=true npm test -- --watchAll=false` remain 100% green.

### Non-Goals
- Upgrading React, TypeScript, Tailwind, or `react-scripts`.
- Removing `gsap` (still imported in 2 landing components).

## Verification Plan

1. `cd substreamedu-frontend && npx tsc --noEmit`
2. `cd substreamedu-frontend && CI=true npm test -- --watchAll=false`
3. `cd substreamedu-frontend && npm run build`
4. `ALLOW_PROTECTED_CHANGES=true ./verify.sh`

## Allowed files

- `context/feature_specs/111_frontend_dead_deps_cleanup.md`
- `substreamedu-frontend/package.json`
- `substreamedu-frontend/package-lock.json`
- `substreamedu-frontend/src/types/react-input-mask.d.ts`

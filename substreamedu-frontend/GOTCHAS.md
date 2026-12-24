# GOTCHAS: substreamedu-frontend

Read before editing the React 18 + TS SPA. Keep `<= 2 KiB`.

- **Dual-Surface Design Tokens**: Strictly use [`DESIGN.md`](../DESIGN.md), `src/styles/tokens.css` (Pixzen Light Editorial & Warm Cinematic Espresso, `Geist` + `Geist Mono`), and primitives in `src/components/ui/`. Zero raw `#hex` colors, zero banned Tailwind `purple-*` classes, and zero UI emojis — enforced mechanically by `.harness/scripts/check-design-tokens.sh`.
- **Humble Object Separation**: Keep `.tsx` components focused on rendering and UI state wiring; put pure logic/validation/mapping in `use*.ts` or `*.logic.ts` / `utils/*.ts`, and HTTP calls in `src/services/*Service.ts`.
- **Async Action Controls**: Every control triggering a network mutation must expose pending/loading state and prevent double-submit (unless explicitly optimistic/fire-and-forget).
- **Accessibility Baseline**: Native interactive elements (`<button>`, `<a href>`, `<input>`), `<label htmlFor>`/`aria-label` on inputs, `aria-expanded` on disclosures, `aria-hidden="true"` on decorative icons, and `role="dialog"` + `aria-modal="true"` + `window` `Escape` dismissal on modals.
- **Client-Side Books Storage**: Custom `.epub`/`.txt` books and reading progress live in IndexedDB (`substreamedu_books_db`) with in-memory fallback — never upload raw book blobs to backend PostgreSQL.
- **No Wireframe Literals**: Never ship placeholder strings (`user@example.com`, `John Doe`, fake counters) in production JSX/services. For UI changes, verify live via `./local.sh smoke` and `./local.sh e2e`.
- **Always Rebuild Local Container**: After any frontend code changes when the local Docker stack is running, always rebuild and recreate the `frontend` container (`docker compose -f docker-compose.yml -f docker-compose.local.yml build frontend && docker compose -f docker-compose.yml -f docker-compose.local.yml up -d --no-deps frontend`).

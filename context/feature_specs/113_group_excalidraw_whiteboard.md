# Spec 113: Group Excalidraw Whiteboard

## Context & Goal
Teachers in SubStreamEdu can already create learning groups, invite students via `XXXX-XXXX` codes, assign lessons/homework (`000010`–`000011`), and attach shared vocabulary word sets (`000012`).
This spec adds a dedicated **Excalidraw whiteboard** inside each learning group (`GroupDetailPage`), tightly integrated with the group's lessons and word sets:

- **One persistent board per group** stored as JSONB in PostgreSQL (`group_boards`).
- **Teacher-only editing** (Zero-Trust enforced in Go repository & handler): only the group owner (`owner_id == userID` from JWT) can save board updates; students get read-only Excalidraw (`viewModeEnabled={true}`).
- **Autosave & auto-refresh**: teacher edits are debounced and auto-saved (with manual save & status badge); students automatically poll for newer board versions while viewing the board.
- **Quick Insert from group lessons & words**: teachers can drop any group word set (or individual word) and any group lesson/assignment directly onto the Excalidraw canvas as structured visual cards.

## Backend Design (`substreamedu-dictionary-service-go`)

### Migration `000013_create_group_boards`
- `group_boards (group_id UUID PK REFERENCES learning_groups(id) ON DELETE CASCADE, scene JSONB NOT NULL DEFAULT '{"elements":[],"appState":{},"files":{}}'::jsonb, version BIGINT NOT NULL DEFAULT 1, updated_by UUID NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`

### API Endpoints (JWT-authenticated under `/api/dictionary/groups`)
- `GET /api/dictionary/groups/:groupId/board`:
  - Allowed for group owner or any `group_members` row (`ErrGroupForbidden` otherwise).
  - Returns `{ groupId, scene, version, updatedBy, updatedAt, canEdit }`.
  - If no row exists in `group_boards`, returns empty default scene with `version: 0` and `canEdit: (owner_id == userID)`.
- `PUT /api/dictionary/groups/:groupId/board`:
  - Allowed **only** for group owner (`owner_id == userID` from verified JWT). Students receive `403 Forbidden`.
  - Validates JSON object payload and enforces max scene size (`5 MiB`).
  - Upserts `group_boards` and atomically increments `version`.

## Frontend Design (`substreamedu-frontend`)
- Dependency: `@excalidraw/excalidraw@0.17.6` (React 18 compatible, lazy-loaded via `React.lazy`).
- `GroupService.ts`: `getGroupBoard(groupId)` and `saveGroupBoard(groupId, scene)`.
- `boardElements.ts` (Humble Object pure logic):
  - `serializeBoardScene`: strips ephemeral Excalidraw `appState` keys (`collaborators`, selection, editing state) before saving.
  - `computeNextInsertOrigin`: finds non-overlapping canvas coordinates below existing elements.
  - `buildWordSetElements` / `buildWordCardElements` / `buildLessonCardElements`: creates structured Excalidraw rectangle + text elements for group word sets, words, and lessons.
- `GroupBoardPanel.tsx` + `GroupBoardPanel.module.css`:
  - Uses `src/styles/tokens.css` variables only (zero raw `#hex`, zero UI emojis).
  - Teacher toolbar: Save status, manual Save button, Quick Insert Word Set / Lesson pickers, Fullscreen toggle.
  - Student toolbar: Read-only badge, last updated version/time, Refresh button, 15s background polling when visible, Fullscreen toggle.
- `GroupDetailPage.tsx`:
  - Adds workspace tab switcher (`Overview` | `Whiteboard`) using existing `SegmentedControl`, plus quick access button in header/overview.

## Allowed files
- `context/feature_specs/113_group_excalidraw_whiteboard.md`
- `substreamedu-dictionary-service-go/internal/repository/migrations/000013_create_group_boards.up.sql`
- `substreamedu-dictionary-service-go/internal/repository/migrations/000013_create_group_boards.down.sql`
- `substreamedu-dictionary-service-go/internal/model/group_board.go`
- `substreamedu-dictionary-service-go/internal/repository/group_board_repository.go`
- `substreamedu-dictionary-service-go/internal/handler/group_handler.go`
- `substreamedu-dictionary-service-go/internal/handler/group_board_handler.go`
- `substreamedu-dictionary-service-go/internal/handler/group_board_handler_test.go`
- `substreamedu-dictionary-service-go/internal/router/router.go`
- `substreamedu-dictionary-service-go/internal/router/router_test.go`
- `substreamedu-dictionary-service-go/cmd/server/main.go`
- `substreamedu-frontend/package.json`
- `substreamedu-frontend/package-lock.json`
- `substreamedu-frontend/src/services/GroupService.ts`
- `substreamedu-frontend/src/components/GroupsPage/boardElements.ts`
- `substreamedu-frontend/src/components/GroupsPage/boardElements.test.ts`
- `substreamedu-frontend/src/components/GroupsPage/GroupBoardPanel.tsx`
- `substreamedu-frontend/src/components/GroupsPage/GroupBoardPanel.module.css`
- `substreamedu-frontend/src/components/GroupsPage/GroupDetailPage.tsx`
- `substreamedu-frontend/src/components/GroupsPage/GroupDetailPage.module.css`

# Spec 117: User Profile Name & Avatar Editing

## Goal
Allow authenticated users to view and edit their display name and avatar from the Account (`ProfilePage`) screen, persisted in `sse_user` (`substreamedu-iam-service-go`).

## Architecture & Invariants
1. **Database Migration (`sse_iam`)**:
   - Versioned migration `000006_add_user_profile_fields.up.sql` / `.down.sql` adding nullable `display_name VARCHAR(80)` and `avatar_url TEXT` to `sse_user`.
2. **Zero-Trust Auth**:
   - New endpoint `PATCH /auth-service/users/me/profile` (routed through Gateway as `PATCH /api/users/me/profile`) behind `AuthMiddleware(r.jwtService)`.
   - Reads `userID` strictly from JWT context (`c.Get("userID")`), never from path/query/headers.
   - Partial updates via pointer fields (`displayName *string`, `avatarUrl *string`); empty string clears the field to `NULL`.
   - Dedicated repository `UpdateProfile` SQL updates only `display_name` and `avatar_url` so concurrent quota/premium mutations are never overwritten.
3. **Validation & Security**:
   - `displayName`: trimmed, max 80 Unicode characters, control characters rejected.
   - `avatarUrl`: empty string clears avatar; otherwise accepts only validated raster data URLs (`data:image/png;base64,...`, `data:image/jpeg;base64,...`, `data:image/webp;base64,...`) verified by base64 decoding + magic-byte content-type sniffing (SVG explicitly rejected to prevent XSS) with a 200 KiB encoded ceiling, OR `https://` URLs up to 512 chars with no control chars.
4. **Frontend (Pixzen Light Editorial + Humble Object)**:
   - Client-side image processing in `avatarUtils.ts` resizes selected images to a 256×256 center-cropped square (`image/webp` or `image/jpeg`) before upload, validating file type and raw file size (<= 5 MiB).
   - `EditProfileModal.tsx` uses `Modal`, `Input`, and `Button` primitives from `src/components/ui/`, exposes pending state, supports avatar upload/remove and display name editing.
   - `ProfilePage.tsx` displays the custom avatar (or initial fallback from `displayName || email`), shows `displayName` as primary heading when set (with email as secondary), and provides an "Edit profile" button and clickable avatar affordance.
   - Zero raw `#hex` colors, zero UI emojis, full WCAG keyboard/ARIA compliance.

## Allowed files
- `substreamedu-iam-service-go/internal/repository/migrations/000006_add_user_profile_fields.up.sql`
- `substreamedu-iam-service-go/internal/repository/migrations/000006_add_user_profile_fields.down.sql`
- `substreamedu-iam-service-go/internal/model/user.go`
- `substreamedu-iam-service-go/internal/dto/dto.go`
- `substreamedu-iam-service-go/internal/repository/user_repository.go`
- `substreamedu-iam-service-go/internal/service/user_service.go`
- `substreamedu-iam-service-go/internal/handler/user_handler.go`
- `substreamedu-iam-service-go/internal/handler/user_handler_test.go`
- `substreamedu-iam-service-go/internal/handler/promo_handler_test.go`
- `substreamedu-iam-service-go/internal/router/router.go`
- `substreamedu-frontend/src/interfaces/response/UserDto.tsx`
- `substreamedu-frontend/src/interfaces/request/UpdateUserDto.tsx`
- `substreamedu-frontend/src/services/UserService.ts`
- `substreamedu-frontend/src/components/ProfilePage/avatarUtils.ts`
- `substreamedu-frontend/src/components/ProfilePage/avatarUtils.test.ts`
- `substreamedu-frontend/src/components/ProfilePage/EditProfileModal.tsx`
- `substreamedu-frontend/src/components/ProfilePage/ProfilePage.tsx`
- `substreamedu-frontend/src/components/ProfilePage/ProfilePage.module.css`
- `substreamedu-frontend/src/components/ProfilePage/ProfilePage.test.tsx`
- `substreamedu-dictionary-service-go/internal/model/group.go`
- `substreamedu-dictionary-service-go/internal/client/iam_client.go`
- `substreamedu-dictionary-service-go/internal/handler/group_handler.go`
- `substreamedu-dictionary-service-go/internal/handler/group_handler_test.go`
- `substreamedu-dictionary-service-go/cmd/server/main.go`
- `substreamedu-frontend/src/services/GroupService.ts`
- `substreamedu-frontend/src/components/GroupsPage/GroupDetailPage.tsx`
- `substreamedu-frontend/src/components/GroupsPage/GroupDetailPage.module.css`

## Verification Plan
- `go test ./...` in `substreamedu-iam-service-go/`
- `npm test -- --watchAll=false --testPathPattern="ProfilePage|avatarUtils"` in `substreamedu-frontend/`
- `./verify.sh`

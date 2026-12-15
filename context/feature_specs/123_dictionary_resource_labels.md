# 123. Dictionary source categories and readable video titles

The existing resource list and detail page changes belong together. Both views use the shared YouTube title resolver. The category picker, pagination and source classifier must agree on the Groups category.

## Acceptance criteria

- Classify class: and group: resources under Groups and expose the category in the dictionary navigation.
- Resolve supported raw video IDs for display, share an in-flight metadata request and retain the original resource key for navigation.
- Preserve a readable fallback on lookup failure. A late response for a previous resource must not replace the current title.
- Run the frontend type check, changed-file lint and unit suite.

## Allowed files

- `substreamedu-frontend/src/components/DictionaryItemsPage/DictionaryItemsPage.tsx`
- `substreamedu-frontend/src/components/DictionaryPage/DictionaryPage.tsx`
- `substreamedu-frontend/src/components/DictionaryPage/components/DictionaryResourceCard.tsx`
- `substreamedu-frontend/src/components/DictionaryPage/hooks/useDictionarySearchPagination.ts`
- `substreamedu-frontend/src/components/DictionaryPage/utils/dictionaryUtils.tsx`
- `substreamedu-frontend/src/services/YouTubeService.ts`

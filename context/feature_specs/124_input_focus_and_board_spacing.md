# 124. Input focus treatment and board spacing

The existing CSS edits align input focus states across search, import, practice, promo, text and video controls. The group board uses the shared spacing scale. This scope is limited to the affected CSS modules.

## Acceptance criteria

- Preserve a visible border or ring for focused controls and the text editor's focus-within state.
- Use shared theme and spacing tokens. Keep layout and input behavior unchanged outside the edited styles.
- Run the design token guard and frontend verification.

## Allowed files

- `substreamedu-frontend/src/components/AdminDashboard/css/AdminDashboard.module.css`
- `substreamedu-frontend/src/components/DictionaryPage/DictionaryPage.module.css`
- `substreamedu-frontend/src/components/GroupsPage/GroupBoardPanel.module.css`
- `substreamedu-frontend/src/components/LearningPage/ActivePractice.module.css`
- `substreamedu-frontend/src/components/SongsPage/SongSearchBar.module.css`
- `substreamedu-frontend/src/components/Subscribe/styles/layout.module.css`
- `substreamedu-frontend/src/components/SubtitlesPage/css/SubtitlesPage.module.css`
- `substreamedu-frontend/src/components/TextPasteHighlighter/TextPasteHighlighter.module.css`
- `substreamedu-frontend/src/components/VideoPage/components/GoogleDriveButton.module.css`
- `substreamedu-frontend/src/components/VideoPage/components/YouTubeUrlInput.module.css`
- `substreamedu-frontend/src/components/VideoPage/css/VideoPlayerPopover.module.css`

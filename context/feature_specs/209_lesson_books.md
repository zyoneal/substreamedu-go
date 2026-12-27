# Кабинет учителя: стопка книг

Владелец попросил перевести на новый дизайн страницы, которые остались в старом (26.12.2026). Здесь `/teacher` и `/lessons`.

## Поведение
1. Урок это объёмная книга в комнате `lesson`. Чем больше в уроке материала, тем она толще. Оранжевая книга уже задана классу.
2. Нажатая книга встаёт и показывает обложку: описание, счёт материала и действия (задать, результаты, открыть, изменить,
   поделиться, копия, удалить). Остальные лежат стопкой. Поиск и уровень фильтруют стопку.
3. Урок создаётся только из видео: кнопка ведёт на `/videos`, «Создать урок» есть в плеере. Урок из текста убран 27.12.2026 по просьбе владельца;
   уже созданные такие уроки открываются, правятся и назначаются. Правка, просмотр глазами ученика, назначение и результаты открываются на странице, без окна.
   Вид хранится в адресе (`?view=`), «Назад» и Escape работают.
4. Перед потерей несохранённой правки есть вопрос. Перед удалением урока тоже.
5. Пока пишется название, оно появляется на корешке книги.
6. Назначение и результаты идут в комнате `class`: класс это та же скамья, что на `/groups`. Выбранная скамья желтеет.
7. Работа ученика: имя (почта, только если имени нет), ответы, оценка, комментарий. Пустые состояния, загрузка и ошибки нарисованы в том же стиле.
8. Объём есть с первого кадра (`solids.test.ts`). `prefers-reduced-motion`: без движения.
9. Проверяются 1440×744, 1024×768, 768×806, 390×844, 360×640. Новые тексты есть на всех 8 языках.

## Устройство
- `LessonPage/LessonLibraryPage.tsx` (данные, вопросы), `TeacherAssignments.tsx`, `SubmissionReview.tsx`, `QuestionEditor.tsx`.
- `LessonPage/room/`: `Book` (книга), `LessonShelf`, `LevelField`, `LessonEditor`, `useLessonDraft`, `useRoomView`, `lessonRoom.logic`.
- CSS 3D без WebGL. `package.json` не меняется.
- Дополнение: `GET /groups/{groupId}/assignments` отдаёт учителю `attempts[].displayName` из IAM. Поле необязательное: без IAM ответ приходит без имён.

## Allowed files
- `context/feature_specs/209_lesson_books.md`
- `context/feature_specs/210_lesson_layers.md`
- `context/progress_tracker.md`
- `context/archive/progress_tracker_history.md`
- `DESIGN.md`
- `context/api_specs/dictionary_service.yaml`
- `substreamedu-dictionary-service-go/internal/client/iam_client.go`
- `substreamedu-dictionary-service-go/internal/handler/**`
- `substreamedu-dictionary-service-go/internal/model/assignment.go`
- `substreamedu-dictionary-service-go/internal/dto/lesson_dto.go`
- `substreamedu-dictionary-service-go/internal/service/ai_service.go`
- `substreamedu-dictionary-service-go/internal/service/ai_lesson_generator.go`
- `substreamedu-dictionary-service-go/internal/service/lesson_text_test.go`
- `substreamedu-dictionary-service-go/internal/service/ai_lesson_generator_test.go`
- `substreamedu-frontend/src/services/LessonService.ts`
- `docs/LESSON_STUDIO_LIVE_EVAL.md`
- `substreamedu-frontend/src/services/GroupService.ts`
- `substreamedu-frontend/src/components/GroupsPage/classroom/**`
- `PROJECT_OVERVIEW.md`
- `substreamedu-frontend/src/components/LessonPage/**`
- `substreamedu-frontend/src/components/GroupsPage/GroupsPage.module.css`
- `substreamedu-frontend/src/components/LearningPage/room/room.logic.ts`
- `substreamedu-frontend/src/components/VideoPage/hall/solids.test.ts`
- `substreamedu-frontend/src/routes/pageRooms.ts`
- `substreamedu-frontend/src/routes/pageRooms.test.ts`
- `substreamedu-frontend/src/styles/tokens.css`
- `substreamedu-frontend/src/locales/**`

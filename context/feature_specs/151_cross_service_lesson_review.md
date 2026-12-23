# Проверка перед сохранением урока

Dictionary и frontend в одном репозитории. POST /lessons и PATCH /lessons/{id} проверяют вопросы перед записью и созданием версии. Передавать review_source только на время запроса. Пример дополнения к прежнему {"title":"Trip","content":{...}} — {"title":"Trip","content":{...},"review_source":[{"text":"They took a bus.","start":0,"end":3}]}. Без вопросов поле не нужно. Старым клиентам с вопросами без источника вернуть 422 без записи. Выпускать клиент первым, затем сервер. Схема БД и прежние ссылки не меняются.

## Acceptance
- Проверять вопрос, все варианты, явный индекс и источник. Не доверять клиентскому статусу. Только verified допускает запись. При отсутствии провайдера или превышении общего времени отказ без записи. Не сохранять сырой фрагмент в уроке. Кратковременный кеш успешной проверки привязан к содержанию.
- В библиотеке сохранить текст генерации в состоянии редактора, для старых заданий предложить дополнить цитаты. Проверять перед созданием, копированием, редактированием. Показать спорные номера. Сохранять черновик при ошибке.
- Тесты отказов POST/PATCH, изменённых ключей, библиотеки и студии. Mutation check и isolated review.
## Allowed files
- context/api_specs/dictionary_service.yaml
- substreamedu-dictionary-service-go/internal/dto/lesson_dto.go
- substreamedu-dictionary-service-go/internal/handler/dictionary_lesson_handler.go
- substreamedu-dictionary-service-go/internal/handler/lesson_publish_test.go
- substreamedu-dictionary-service-go/internal/service/lesson_publish.go
- substreamedu-dictionary-service-go/internal/service/lesson_publish_test.go
- substreamedu-dictionary-service-go/internal/service/lesson_question.go
- substreamedu-frontend/src/components/VideoPage/components/LessonStudioChecks.tsx
- substreamedu-frontend/src/components/VideoPage/components/LessonStudioModal.tsx
- substreamedu-frontend/src/components/VideoPage/components/LessonStudioModal.test.tsx
- substreamedu-frontend/src/components/LessonPage/LessonLibraryPage.tsx
- substreamedu-frontend/src/components/LessonPage/TeacherWorkspace.test.tsx
- substreamedu-frontend/src/components/LessonPage/lessonReview.logic.ts
- substreamedu-frontend/src/services/LessonService.ts
- substreamedu-frontend/src/locales/teacher.ts
- docs/LESSON_STUDIO_LIVE_EVAL.md

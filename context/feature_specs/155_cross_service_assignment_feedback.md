# Индивидуальный разбор домашней работы

В /teacher → результаты → группа показывать сданные работы. По раскрытию загрузить ответы, показать балл, выбранные варианты, грамматику, пропуски и правильные ответы по сохранённой версии урока. Владелец группы может добавить, изменить или очистить один комментарий до 2000 символов. Ученик видит его при открытии своего результата. EN/RU/UK. Ошибка записи сохраняет текст для повтора.

Dictionary → frontend. Новые GET и PUT /assignments/{assignmentId}/reviews/{studentId}, точная схема в dictionary_service.yaml. GET возвращает data как open, PUT принимает {"feedback":"Review tense"} и обновляет только комментарий. До изменения open возвращал {"data":{"status":"completed","answers":{}}}, после добавляется необязательное "feedback":"Review tense". Проверять владельца по JWT и текущее зачисление ученика, только completed, иначе 404. Черновики остаются локальными. Баллы, ответы, время неизменны. Проверить чужой доступ, смену ученика, сохранение, очистку, миграцию и откат на временной БД.

Сначала миграция 15 и dictionary, затем frontend. Старый клиент игнорирует поле, при старом API новый клиент сохраняет общую статистику и предлагает повторить загрузку. Откат приложения без удаления данных.

## Allowed files
- context/feature_specs/155_cross_service_assignment_feedback.md
- context/api_specs/dictionary_service.yaml
- substreamedu-dictionary-service-go/internal/repository/migrations/000015_assignment_feedback.up.sql
- substreamedu-dictionary-service-go/internal/repository/migrations/000015_assignment_feedback.down.sql
- substreamedu-dictionary-service-go/internal/repository/assignment_repository.go
- substreamedu-dictionary-service-go/internal/repository/teacher_workspace_test.go
- substreamedu-dictionary-service-go/internal/handler/assignment_handler.go
- substreamedu-dictionary-service-go/internal/model/assignment.go
- substreamedu-dictionary-service-go/internal/router/router.go
- substreamedu-frontend/src/services/GroupService.ts
- substreamedu-frontend/src/components/LessonPage/TeacherAssignments.tsx
- substreamedu-frontend/src/components/LessonPage/SubmissionReview.tsx
- substreamedu-frontend/src/components/LessonPage/SubmissionReview.module.css
- substreamedu-frontend/src/components/LessonPage/TeacherWorkspace.test.tsx
- substreamedu-frontend/src/components/LessonPage/StudentLessonPage.tsx
- substreamedu-frontend/src/components/LessonPage/StudentLessonPage.test.tsx
- substreamedu-frontend/src/locales/teacher.ts
- substreamedu-dictionary-service-go/internal/router/router_test.go

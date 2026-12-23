# Сохранность попыток при удалении
Владелец может удалить пустое задание или класс после подтверждения. При наличии открытой или сданной попытки оба DELETE возвращают 409, включая гонку со сдачей. Сохранить ответы, оценки, комментарии и ограничения доступа. Диалог показывает класс, для задания также название и число сдач. Фокус на отмене. Объяснить отказ, обновить список. Проверить миграцию в обе стороны, конкурентное удаление, отмену и ошибки. Архивирование отдельно.
## Allowed files
- context/api_specs/dictionary_service.yaml
- substreamedu-dictionary-service-go/internal/repository/migrations/000016_protect_attempts.up.sql
- substreamedu-dictionary-service-go/internal/repository/migrations/000016_protect_attempts.down.sql
- substreamedu-dictionary-service-go/internal/repository/assignment_repository.go
- substreamedu-dictionary-service-go/internal/repository/group_repository.go
- substreamedu-dictionary-service-go/internal/repository/teacher_workspace_test.go
- substreamedu-dictionary-service-go/internal/handler/group_handler.go
- substreamedu-dictionary-service-go/internal/handler/attempt_protection_test.go
- substreamedu-frontend/src/components/GroupsPage/GroupDetailPage.tsx
- substreamedu-frontend/src/components/GroupsPage/GroupDetailPage.test.tsx
- substreamedu-frontend/src/components/ui/modal.tsx
- substreamedu-frontend/src/locales/lessonStudio.ts

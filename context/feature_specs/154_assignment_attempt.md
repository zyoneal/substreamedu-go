# Одна сдача домашней работы
Сервер атомарно сохраняет первую сдачу для пары ученик и задание. Повторная отправка, включая две вкладки, не меняет ответы, балл и время. При открытии возвращается только собственная попытка текущего участника с идентификатором урока и названием класса. После отправки и обновления страницы видны результат и отправленные ответы без редактирования оцениваемых полей. Проверить недоступность чужих попыток, ошибку загрузки, повторную отправку, новый переход, обычный урок и предпросмотр. После сдачи только просмотр. Самостоятельные уроки сохраняют свободную практику. Список группы ведёт к результату.
## Allowed files
- context/api_specs/dictionary_service.yaml
- substreamedu-dictionary-service-go/internal/repository/assignment_repository.go
- substreamedu-dictionary-service-go/internal/repository/teacher_workspace_test.go
- substreamedu-dictionary-service-go/internal/model/assignment.go
- substreamedu-dictionary-service-go/internal/handler/assignment_handler.go
- substreamedu-frontend/src/services/GroupService.ts
- substreamedu-frontend/src/components/LessonPage/StudentLessonPage.tsx
- substreamedu-frontend/src/components/LessonPage/StudentLessonPage.test.tsx
- substreamedu-frontend/src/components/LessonPage/LessonVocabulary.tsx
- substreamedu-frontend/src/components/GroupsPage/GroupDetailPage.tsx
- substreamedu-frontend/src/locales/lessonStudio.ts

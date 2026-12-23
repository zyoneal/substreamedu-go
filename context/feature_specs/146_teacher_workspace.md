# P1-08. Кабинет преподавателя

Отдельная страница /teacher из раздела классов, совместимость с /lessons. Библиотека, черновик с редактированием вопросов и ответов, предпросмотр до сохранения в компоненте ученика без записи прогресса. Назначение сохранённого урока нескольким своим группам с независимым статусом и повтором ошибок. Результаты по каждому вопросу с числом верных, пропущенных и сданных ответов видит преподаватель в кабинете.

GET lessons/my дополняется assigned. PATCH lessons/:id для назначенного урока создаёт копию с новым идентификатором и ссылкой. Исходная версия, её задания, ответы и баллы остаются неизменными. Удаление урока с назначениями блокируется. GET groups/:groupId/assignments включает questionResults только для роли преподавателя. Расчёт по завершённым попыткам учеников текущей группы и тем же правилам, что при сдаче. Схема БД без изменений.

Проверить работу на телефоне, создание и редактирование вопросов, возврат из предпросмотра без потери черновика, частичный сбой назначения, неизменность старых ссылок, оценок и состава вопросов на повторном использовании, отсутствие чужих результатов у ученика.

## Allowed files

- `context/feature_specs/146_teacher_workspace.md`
- `docs/PRODUCT_ROADMAP.md`
- `substreamedu-dictionary-service-go/internal/dto/lesson_dto.go`
- `substreamedu-dictionary-service-go/internal/model/assignment.go`
- `substreamedu-dictionary-service-go/internal/repository/lesson_repository.go`
- `substreamedu-dictionary-service-go/internal/repository/assignment_repository.go`
- `substreamedu-dictionary-service-go/internal/repository/teacher_workspace_test.go`
- `substreamedu-frontend/src/components/LessonPage/**`
- `substreamedu-frontend/src/components/GroupsPage/GroupsPage.tsx`
- `substreamedu-frontend/src/components/HeaderNavigation.tsx`
- `substreamedu-frontend/src/components/SEO/routeSeoConfig.ts`
- `substreamedu-frontend/src/routes/routes.tsx`
- `substreamedu-frontend/src/services/GroupService.ts`
- `substreamedu-frontend/src/services/LessonService.ts`
- `substreamedu-frontend/src/locales/teacher*.ts`

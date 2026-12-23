# Проверка задания по исходному диалогу

POST /lessons/questions в сервисе словаря работает без записи в БД. Вход — action review или replace, subtitles (1–90), question, options, correct_index, level, focus и exclude (заголовки остальных вопросов). Ответ — status verified, mismatch, ambiguous или unsupported, evidence при наличии точной реплики, replacement только при успешной замене. Ошибка провайдера или неоднозначный формат ответа не считаются проверкой.

Проверка по запросу в студии. Отдельный запрос модели не содержит ключа или пояснения. Успех требует совпадения индекса, единственности ответа и дословной опоры в выбранном отрывке. Замена одного вопроса должна пройти привязку к реплике и отдельную проверку перед предложением преподавателю. Исключить повтор исходных вопросов. Сохранять исходный фрагмент и настройки черновика при переключении. После принятия меняется один вопрос и сбрасывается ссылка. Не применять устаревший результат после правок, не терять черновик при отказе. Интерфейс EN, RU, UK.

После завершения теста дать ученику отдельную тренировку по ошибкам с подсказкой из диалога. Не менять исходные ответы, баллы и отправляемую попытку. Проверить отказ, отрицание или смену решения, отсутствие ключа в запросе, дубли, выборочную замену и сохранность оценки.

## Allowed files

- `context/feature_specs/148_lesson_question_review.md`
- `substreamedu-dictionary-service-go/internal/service/lesson_question*.go`
- `substreamedu-dictionary-service-go/internal/dto/lesson_question.go`
- `substreamedu-dictionary-service-go/internal/router/router.go`
- `substreamedu-dictionary-service-go/internal/handler/lesson_question.go`
- `substreamedu-frontend/src/services/LessonService.ts`
- `substreamedu-frontend/src/locales/lessonStudio.ts`
- `substreamedu-frontend/src/components/VideoPage/components/LessonStudio*`
- `substreamedu-frontend/src/components/LessonPage/QuestionEditor.tsx`
- `substreamedu-frontend/src/components/LessonPage/StudentLessonPage*.tsx`
- `substreamedu-frontend/src/components/LessonPage/MistakePractice.tsx`

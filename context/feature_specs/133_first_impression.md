# P1-01. Первое знакомство

Гости на /?intro=pilot получают один из двух вариантов с равной вероятностью на 7 дней в браузере. По умолчанию остаётся ролик. В чистом браузере /?intro=phrase и /?intro=promo показывают предпросмотр без участия. Участник сохраняет свой вариант. При запрете хранения оставить ролик.

Вместо ролика в варианте phrase предложить выделенную реплику, перевод по нажатию, практику и явное сохранение через вход. Сохранить существующий черновик. Проверить локализацию, клавиатуру и два размера экрана.

IAM принимает first_lesson через существующий POST /auth/events. Использовать только формат promo или phrase и статусы exposure, translation, visit. Учитывать перевод после отображения в реплике или видеоплеере. Исключить ошибки. Без текста реплик в аналитике. Отчёт по браузерам учитывает первый показ, перевод за 60 секунд, подтверждённое сохранение за сутки и новую загрузку приложения после паузы от 30 минут за 7 дней. Отдельные знаменатели для завершённых окон. Исключить тестовые данные.

## Allowed files

- `context/feature_specs/133_first_impression.md`
- `docs/PRODUCT_ROADMAP.md`
- `docs/first_lesson.sql`
- `substreamedu-iam-service-go/internal/handler/analytics_handler.go`
- `substreamedu-iam-service-go/internal/handler/analytics_handler_test.go`
- `substreamedu-frontend/src/services/AnalyticsService.ts`
- `substreamedu-frontend/src/services/firstLesson.ts`
- `substreamedu-frontend/src/services/firstLesson.test.ts`
- `substreamedu-frontend/src/components/HomePage/HomePage.tsx`
- `substreamedu-frontend/src/components/HomePage/FirstLesson.tsx`
- `substreamedu-frontend/src/components/HomePage/FirstLesson.module.css`
- `substreamedu-frontend/src/components/HomePage/FirstLesson.test.tsx`
- `substreamedu-frontend/src/components/VideoPage/hooks/useSubtitleTranslation.ts`
- `substreamedu-frontend/src/locales/homeTranslations.ts`
- `substreamedu-frontend/src/components/VideoPage/hooks/useVideoWordSave.test.tsx`
- `substreamedu-frontend/src/components/HomePage/HomePage.test.tsx`

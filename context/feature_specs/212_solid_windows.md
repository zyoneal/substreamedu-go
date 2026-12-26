# Всплывающие окна как объёмные плиты

Владелец попросил перевести на новый дизайн всё, что ещё в старом (26.12.2026). Эта часть: общее окно и все окна, кроме правки профиля.

## Поведение
1. Окно это объёмная плита: сначала видна её верхняя сторона, как брусок у слова в попапе перевода, затем плита раскрывается листом
   к человеку (0,46 с). При закрытии складывается и уходит вверх (0,26 с).
2. Шапка и грани одного цвета. По умолчанию жёлтая, как слово в попапе; `tone` задаёт цвет комнаты, `danger` красный: удаление.
3. Внутри листа прямые углы, линии цвета текста, Sofia Sans. Это даёт само окно, странице ничего менять не нужно.
4. Объём есть с первого кадра: прозрачность только у затемнения позади плиты (`solids.test.ts`). `prefers-reduced-motion`: без движения.
5. Фокус, Tab, Escape, возврат фокуса и блокировка прокрутки как в Spec 205 (`useDialog`). Интерфейс `Modal` и `ConfirmModal` прежний.
6. Окна со своей разметкой (приветствие, серия, окна плеера) переходят на общее `Modal`.
7. Проверяются 1440×744, 1024×768, 390×844, 360×640. Тексты есть на всех 8 языках.

## Порядок
Сначала отдельный PR с `ui/modal`, затем остальные окна. Бэкенд, контракты и `package.json` не меняются.

## Allowed files
- `context/feature_specs/212_solid_windows.md`
- `context/progress_tracker.md`
- `context/archive/progress_tracker_history.md`
- `DESIGN.md`
- `substreamedu-frontend/src/components/ui/**`
- `substreamedu-frontend/src/components/PremiumLimitModal*`
- `substreamedu-frontend/src/components/DesignSystemPage/**`
- `substreamedu-frontend/src/components/DictionaryPage/**`
- `substreamedu-frontend/src/components/DashboardPage/**`
- `substreamedu-frontend/src/components/LearningPage/components/**`
- `substreamedu-frontend/src/components/LearningPage/Flashcards.test.tsx`
- `substreamedu-frontend/src/components/shared/**`
- `substreamedu-frontend/src/hooks/useDialog*`
- `substreamedu-frontend/src/components/SubtitleViewer/**`
- `substreamedu-frontend/src/components/VideoPage/**`
- `substreamedu-frontend/src/locales/**`
- `substreamedu-frontend/src/styles/**`

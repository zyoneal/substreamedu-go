# 241 · Подсветка строки песни в такт

Владелец попросил (02.01.2027) подсвечивать на `/songs` строку, которую поют.

## Замер

LRCLIB знает время строк почти для каждой найденной песни (80 из 80 карточек),
но для записи определённой длины. Длина ролика совпала с точностью до 2 секунд у
9 из 12 песен уровней и у 45 из 80 карточек поиска. Остальные это концерты,
караоке, повторы на час и клипы со вступлением: там строки шли бы невпопад.

## Решение

- `GET /api/lyrics` добавляет `synced`: строки со временем, по одному тексту на
  каждую длину записи, не больше 8. Из записей одной длины берётся та, где пение
  начинается в средний момент. Перевод и транслитерация не берутся. Пустые
  строки между куплетами возвращаются из обычного текста.
- Страница узнаёт длину ролика у плеера и берёт текст записи той же длины
  (±2 с). Не совпало: обычный текст без подсветки, как раньше.
- Поющаяся строка остаётся полным цветом, остальные бледнее (от 3:1). Размер не
  меняется, строки не прыгают. `aria-current` на строке.
- Страница прокручивается за песней. Читатель ушёл от строки: прокрутка
  останавливается, вернулся к ней: продолжается. При открытом переводе и нажатой
  кнопке мыши страница стоит. `prefers-reduced-motion`: без плавности.
- Плеер теперь `react-youtube`, как на `/videos`: простой iframe не говорит время.

Отклонено: ручной сдвиг текста (ещё один орган управления ради части роликов) и
переход по нажатию на строку (нажатие уже переводит слово). Старая страница
работает с новым сервером и наоборот. Откат: вернуть код.

## Allowed files

- `context/feature_specs/241_song_sung_line.md`
- `context/api_specs/media_service.yaml`
- `DESIGN.md`
- `substreamedu-media-service-go/internal/service/lyrics_match.go`
- `substreamedu-media-service-go/internal/service/lyrics_service.go`
- `substreamedu-media-service-go/internal/service/lyrics_service_test.go`
- `substreamedu-media-service-go/internal/service/lyrics_synced.go`
- `substreamedu-media-service-go/internal/service/lyrics_synced_test.go`
- `substreamedu-frontend/src/components/SongsPage/**`
- `substreamedu-frontend/src/services/EnhancedSongSearchService.ts`
- `substreamedu-frontend/src/services/FreeLyricsService.ts`
- `substreamedu-frontend/src/services/FreeLyricsService.test.ts`

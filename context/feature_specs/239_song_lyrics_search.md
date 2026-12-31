# 239 · Поиск текстов песен

Замер на рабочем сайте 31.12.2026: в поиске текст получили 58 карточек из 84, у
двух из них он был от чужой песни. Причины: название ролика уходило в источник
целиком, исполнитель терялся, первый ответ принимался без проверки, а сбой
источника (LRCLIB отвечает 429 на частые запросы) выглядел как «текста нет».

## Решение

- `media-service` ищет в LRCLIB по названию, затем без слов о ролике, затем по
  запросу посетителя, и берёт только ответ, где совпали песня и исполнитель.
  Нет совпадения, нет текста: чужая песня хуже пустого ответа.
- `GET /api/lyrics` принимает необязательный `query`; сбой источника теперь 503,
  а не 404. `GET /api/youtube/search` добавляет `channelTitle`: канал
  «Artist - Topic» называет исполнителя.
- На 429 и 5xx одна повторная попытка после паузы. lyrics.ovh не говорит, какую
  песню нашёл, поэтому его спрашиваем, только когда LRCLIB не отвечает, и текст
  должен содержать название.
- Найденное хранится в Redis сутки; пустой ответ и сбой не хранятся.

Отклонено: чистить название на странице (правила пришлось бы держать в двух
местах) и `GET /api/get` LRCLIB (нужны точные имена). Старая страница работает с
новым сервером и наоборот. Откат: вернуть код.

## Allowed files

- `context/feature_specs/239_song_lyrics_search.md`
- `context/api_specs/media_service.yaml`
- `substreamedu-media-service-go/cmd/server/main.go`
- `substreamedu-media-service-go/internal/client/youtube.go`
- `substreamedu-media-service-go/internal/dto/dto.go`
- `substreamedu-media-service-go/internal/handler/media_handler.go`
- `substreamedu-media-service-go/internal/service/lyrics_match.go`
- `substreamedu-media-service-go/internal/service/lyrics_service.go`
- `substreamedu-media-service-go/internal/service/lyrics_service_test.go`
- `substreamedu-frontend/src/components/SongsPage/SongSearchPlayer.tsx`
- `substreamedu-frontend/src/components/SongsPage/SongSearchPlayer.test.tsx`
- `substreamedu-frontend/src/services/EnhancedSongSearchService.ts`
- `substreamedu-frontend/src/services/FreeLyricsService.ts`
- `substreamedu-frontend/src/services/FreeLyricsService.test.ts`
- `substreamedu-frontend/src/services/YouTubeMusicService.ts`
- `substreamedu-frontend/src/services/YouTubeMusicService.test.ts`

## Приёмка

- На тех же 84 карточках найдено не меньше 78, чужих текстов нет.
- Песни уровней находятся не хуже 96 из 97.
- Сбой источника показывает «Не удалось загрузить», а не «текста нет».

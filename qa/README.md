# Проверки Little Bloom

Запускайте команды из корня проекта после `pnpm install --frozen-lockfile`. Для проверок в браузере нужен Chrome. Скрипты запускают локальные серверы сами. Перед проверкой автономной игры и площадок выполните `pnpm build`.

## Кадры из игры

Снимки, видеозаписи и журналы JSON создаются локально. В репозитории хранятся сценарии, [результаты проверки лесной главы](forest-chapter/REPORT.md), [замеры загрузки](web-build/REPORT.md) и две таблицы темпа.

| Команда | Что проверить | Каталог внутри qa |
| --- | --- | --- |
| `pnpm run build:pages`, затем `pnpm run qa:web` | [Размер файлов и скорость старта](web-build/REPORT.md), подарок и первый гость | `web-build` |
| `pnpm run qa:mobile` | Подсказка, анимация, пауза, касания, ручная срезка и продажа | `mobile` |
| `pnpm run qa:chapter` | 25 уровней леса, гибриды, Лея, свадьба, причал | `forest-chapter` |
| `pnpm run qa:loading`, `pnpm run qa:welcome` | Заставка и подарок | `loading`, `welcome` |
| `pnpm run qa:forest`, `pnpm run qa:level`, `pnpm run qa:home` | Карта, выбор уровня, цели, альбом | `forest`, `level`, `home` |
| `pnpm run qa:preparation`, `pnpm run qa:basket`, `pnpm run qa:supply` | Подготовка, корзина, грядки | `preparation`, `basket`, `supply` |
| `pnpm run qa:counter`, `pnpm run qa:bouquets`, `pnpm run qa:tools` | Заказы, ручная сборка, инструменты | `counter`, `bouquets`, `tools` |
| `pnpm run qa:settings` | Язык, пауза, звук, счётчик FPS | `settings` |
| `pnpm run qa:service`, `pnpm run qa:campaign` | Весь маршрут через интерфейс и проверка переноса сохранения | `service`, `campaign` |
| `pnpm run qa:portals` | События локальных имитаций SDK | `counter/portals` |

В `mobile` файлы `rotate-start.png` и `rotate-end.png` показывают начало и конец поворота. Кадр `rotate-appearing.png` показывает повторное появление телефона в вертикальном положении. Кадры `rotate-tablet.png` и `rotate-reduced.png` показывают планшет и режим сокращённого движения. После возврата идут `map.png`, `garden.png`, `bouquet.png` и `sale.png`.

Для проверки отдельных движений гостей используйте [сценарии прилавка](guests/). Для проверки автономной игры выполните `pnpm run test:offline`. Состав материалов для каталога описан в [документации площадок](../docs/PLATFORMS.md).

## Референсы

В [ART_DIRECTION.md](../ART_DIRECTION.md) перечислены исходные иллюстрации для каждой сцены. Порядок сверки и проверки на устройствах приведён в [VISUAL_QA.md](../VISUAL_QA.md).

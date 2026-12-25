# Иллюстрации для первой карты Little Bloom

[Исходный образец](forest.png) · [Ранняя примерка](preview.png) · [Кадры и видео из игры](../../qa/forest/REPORT.md)

Для подготовки графики использован встроенный ImageGen. [Описание первой иллюстрации](README.md) указывает кадры из предоставленного ролика. Для игры из утверждённой иллюстрации получены фон без персонажа, вариант с запасом неба и травы для телефона, отдельный мишка, кнопки и иконки. Интерфейс и движения собраны в коде. Исходный ролик и ранняя примерка в сборку не входят.

## Слои

| Что видно в игре | Материал |
| --- | --- |
| Лавка, сад и дорожка | [Широкий рисунок 1672 × 941](../../src/art/forest.webp) · [Высокий рисунок 1122 × 1402](../../src/art/forest-tall.webp) |
| Персонаж с букетом | [Части, моргание и запросы](bear.md) · [Движения](../../src/forest-bear.css) |
| Карта, монета, сад, запасы | [Значки и запрос](icons.md) |
| Ключ, крылья, задания, альбом, улучшения, солнце | [Рисунки SVG](../../src/forest-icons.ts) · [Кнопки и состояния](../../src/forest-map.css) |
| Деревянный указатель и звезда | [Графика и запрос](sign.md) |
| Верхняя панель | [Клён](../../src/art/maple.webp) · [Оформление](../../src/forest-hud.css) |
| Заказы, букет, сундук и настройки | [Рисунки и запрос](sidebar.md) · [Верхняя и боковые панели](../../src/forest-hud.css) |
| Закрытие окна запасов | [Красная кнопка](../../src/art/red.webp) |

Оба фона сохранены в исходном разрешении. Значки панели сохранены с прозрачностью. Подложка счётчиков, подписи и отметки наград собраны в CSS. Для нижней панели и номеров уровней используются CSS и SVG. Для фонов и основ кнопок использован WebP с качеством 0,94 через Canvas в Chrome. На изображениях нет подписей. Текст, номера, состояние уровней, количество цветов и стоимость покупок выводит [интерфейс](../../src/preparation-ui.ts).

## Деревянная панель

Встроенный ImageGen создал цельную текстуру клёна 2172 × 724. Для игры она экспортирована через Canvas в Chrome в [maple.webp](../../src/art/maple.webp) размером 1260 × 420, качество 0,88. Одна текстура проходит под всеми тремя счётчиками. В CSS добавлены светлая кромка, тень снизу и полупрозрачные углубления. Звезда и солнце используют прежние рисунки. [Результат в Chrome](../../qa/forest/header/REPORT.md).

```text
Use case: stylized-concept. A production-ready hand-painted wood grain surface texture map for the upper resource bar of a cheerful casual flower shop mobile game. Ultra-wide landscape canvas, aspect ratio 3:1. Fill EVERY pixel edge to edge with the face of ONE smooth solid honey maple board viewed exactly straight-on, extending infinitely beyond all four edges. This is purely a material texture swatch for a game artist. No actual user interface, no border, no plank ends, no outline or external background.

Warm luminous golden honey, butterscotch and light chestnut, with darker caramel grain. Polished stylized game art. Clean confident simplified organic wood veins flowing horizontally LEFT to RIGHT, with graceful small wavy undulations, tapered brush strokes, occasional gentle elongated whorls around a few small wood knots. Some fine strokes paired with soft pale golden highlights. Readable, clearly recognizable natural wood grain at thumbnail size. Mix broad quiet shapes and narrower warm brown strokes. About 16 to 22 irregular primary grain bands across the full height. Subtle smoothly painted tonal transitions, carefully art-directed and pleasingly irregular like handcrafted toy illustration. Uniform even diffuse lighting across the texture. No planks or seams, no trim, no divided sections, no beveled edges, no cast shadows, no objects, no scratches, no marks, no nails, no typography or brand symbols, no buttons, no noise or photo realism.
```

## Фон без мишки

Входной рисунок — [forest.png](forest.png).

```text
Make one precise removal edit to the supplied game background. Remove only the little standing teddy bear in front of the shop, the small bunch of flowers he holds in his paw, and his floor shadow. Paint in the small area behind him with the continuation of the shop wall, pavement and flower pots in the exact same style. Keep all other flowers including the big pots to his right. No characters. Preserve the entire remaining image unchanged pixel-for-pixel, same framing, composition, geometry, palette, sharpness and illustration. Keep the whole original wide 16:9 image edge to edge, no text, no UI, no border.
```

## Высокий вариант для телефона и планшета

Входной рисунок — фон без мишки.

```text
Outpaint the existing image into an almost square portrait 4:5 image for a vertically held phone screen, by EXTENDING THE CANVAS TOP AND BOTTOM only. Keep the ENTIRE reference landscape EXACTLY AS IT IS in the center band at full width. Continue the sky upwards with a large expanse of luminous blue sky with a few soft clouds, hills and green tree canopies at edges, continue the grass, small daisies and foreground flower beds downwards. Spacious, open. Maintain the exact same framing horizontally. We need the whole width of the original scene visible from the waterfall including the bridge on left to the bench and tree at right. Keep the exact existing flower shop in center in same scale relative to width. The chimney should be near y=28%, the curved sandy walkway y=65% of total image height. NO additions in center, NO people, NO bear, no new buildings, no text or UI or borders. Match original illustration style seamlessly.
```

## Основы кнопок

Входной рисунок — [forest.png](forest.png). Включена прозрачность.

```text
Create a production-ready transparent sprite sheet of EIGHT blank UI button shapes for the illustrated flower-shop game in the reference image, as if painted by the same game artist. Do NOT draw the landscape, characters, icons, any words, numbers, symbols or decorations. These are empty control surfaces for placing type and icons on in the game engine. Beautiful polished painted dimensional mobile casual game style, warm darker brown thin outline, golden honey edge bevel, gentle highlight brush stroke at top left, shadow at base. Readable simple juicy saturated clean colors with soft lacquered highlights and dark bevel on bottom. No photographic textures, no noise. Square sheet, no background. Layout exactly four equally spaced horizontal rows, two objects per row. Left 68% of each row is a WIDE 3.6:1 blank pill button, round ends, chunky golden rim, with a large clean fill area. Right 22% is a perfect CIRCLE button with the same rim, same height as the pill next to it. Leave generous transparent gaps around each shape, NO objects touching, never crop edges. First row spring leaf GREEN pill, coral RED circle. Second row rich turquoise TEAL pill, honey YELLOW circle. Third row violet PURPLE pill, deep tropical BLUE circle. Fourth row pale warm VANILLA parchment cream pill used for text labels, tangerine ORANGE circle. Make each shape symmetrical, polished, consistent friendly hand-painted style. Empty button sprites only.
```

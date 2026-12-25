# Цветы для собранных букетов

Во встроенном ImageGen я подготовил три охапки по пять соцветий одного сорта. Образец для света, контраста и ракурса — кадр с прилавком из предоставленной записи Cooking Madness. Для каждого сорта сделан собственный рисунок на прозрачном фоне. [Обёртки и банты](counter-items.md#обёртки-и-банты-для-заказов) накладываются отдельно.

## Файлы игры

У каждого WebP холст 320 × 320 пикселей. Начало координат в левом верхнем углу. В прямоугольниках указаны x, y, ширина и высота в пикселях. Координаты нижней точки стеблей приведены относительно холста.

| Сорт | Область исходного атласа | Область WebP | Низ стеблей |
| --- | --- | --- | --- |
| [Ромашки](../../src/art/bunch-daisy.webp) | 17, 47, 682, 652 | 2, 9, 316, 302 | 51%, 96% |
| [Тюльпаны](../../src/art/bunch-tulip.webp) | 717, 30, 701, 675 | 2, 8, 316, 304 | 47%, 96% |
| [Лаванда](../../src/art/bunch-lavender.webp) | 1465, 30, 683, 676 | 2, 3, 316, 313 | 49%, 98% |

## Экспорт и проверка

Исходный атлас 2172 × 724 пикселя разделён на три части по x = 706 и x = 1448. Границы каждого рисунка определены по альфа-каналу выше 5 из 255 с запасом в два пикселя со всех сторон. В Chrome Canvas я уменьшил рисунки с сохранением пропорций и высоким качеством сглаживания. Качество экспорта WebP — 0,94.

Я повторно открыл файлы в Chrome через Playwright. У каждого прозрачный периметр и один связный силуэт при пороге видимости 16 из 255. Проверил в отдельном окне читаемость всех трёх при ширине 60 пикселей на тёплом и тёмно-синем фоне, а также совмещение с бумагой и бантом. Для примерки использовал обёртку шириной 160 пикселей, цветы шириной 172 пикселя с нижней границей на 53% высоты бумаги и бант шириной 88 пикселей. Передний край обёртки закрывал низ стеблей по форме выреза. Это отдельная проверка спрайтов, игровая анимация в неё не входила.

## Запрос к ImageGen

```text
Use case: style-transfer. Asset type: a single, horizontal 3:1 transparent sprite atlas for a polished casual game, with THREE isolated illustrations of different luxurious little bunches of fresh-cut flowers, one bunch per cell. The reference image shows the exact vibrant, highly legible, sumptuous hand-painted rendering of finished dishes on a counter in a classic mobile game. Adapt this illustrative treatment, viewing angle, color intensity, color contrast and controlled detail to the three NEW florist subjects below. Discard everything in the reference image. No food, characters, scenery or interface.

Wide 3:1 image. Layout is critical: ONE SINGLE ROW with three invisible square cells. Center one complete bunch within each square at x=16.67%, x=50%, x=83.33%. Each bunch occupies about 84% of its cell and is roughly as wide as tall. Generous transparent padding on ALL sides and between bunches. All tips, stems, leaves and petals fully visible with nothing cropped, separate or overlapping other cells. No visible frames, no dividers, no ground shadows. Genuine transparent alpha everywhere outside the silhouettes.

An attractively abundant, rounded FAN of blossoms in each bunch, viewed from the front and slightly above. Gently asymmetric overlapping flowers of DIFFERENT sizes, heights and orientations. One star blossom in front with a halo of three or four others peeking out behind and beside it. Make the flower heads BIG, tightly clustered and dominant, covering most of the square. A fresh, gorgeous arrangement that reads as a single lush, voluminous form even at just 60 pixels wide. Surround them with a few bright curving green leaves, layered darker green leaves and small green leafy sprigs emerging sidewards from the bunches at varied levels. Short cut green stems naturally converge to a tiny narrow stem base in the bottom center of each bunch, ending just below the leaves. Absolutely bare stems at bottom, NO binding whatsoever. No paper, string, ribbon, bows, pots, vases, baskets, wrapping or hands. Just cut flowers and verdant foliage.

LEFT: one bunch of FIVE pure WHITE daisies, with broad silky slightly curved white petals, warm creamy highlights, subtly blue-violet occlusion shadows, large textured round golden honey-yellow pollen centers, fresh green foliage and a few fine leafy sprigs.
MIDDLE: one dense bunch of FIVE juicy, vivid RED tulips, plump cupped flowers with beautiful delicately turned petal tips, ruby-red shaded inner petals, bright sunlit vermilion red edges, flowing elegant spring-green tulip leaves curled outward.
RIGHT: one dense fan of FIVE big, thick, vividly PURPLE lavender flower spikes. Clearly articulated clusters of overlapping violet florets on each stem, luminous lilac highlights, rich deep grape shadows. Slightly varied angles and heights, a few narrow sage-green leaves around the edges.
One flower species only per bunch, no additional flowers or berries.

Bold readable silhouettes, beautifully designed painterly casual game art, lively, dimensional and refined. Confident value separation, deep colored shadows between petals, warm light from top left, crisp small hand-painted reflected highlights and layered shapes. Avoid repetitive patterns or symmetrical rows, vector shapes, flat pictograms, plastic toys, rigid cylinders or spheres, black outlines, distracting speckles or realistic photos. No text, numbers, watermarks, backgrounds, glow or checkerboard.
```

# Бумага и ленты для прилавка

Для ракурса и освещения использован кадр прилавка из ролика владельца (`counter-reference.png`). Цвета, рисунки на бумаге и форму бантов задаёт [игровой кадр Little Bloom](../../qa/arrangement/one.png).

Во встроенном ImageGen создан общий атлас с прозрачным фоном. В первом варианте рулоны заняли лишь 90–92 пикселя по высоте после уменьшения. Во втором варианте видна более широкая часть листа, а свободные концы лент стали короче. Для игры выбран второй вариант размером 1254 × 1254 пикселя.

## Экспорт

Порядок файлов повторяет расположение предметов в атласе.

| Бумага | Лента |
| --- | --- |
| [Персиковая со штрихами](../../src/art/supply-peach.webp) | [Мятная](../../src/art/supply-mint.webp) |
| [Голубая со звёздочками](../../src/art/supply-sky.webp) | [Ягодная](../../src/art/supply-berry.webp) |
| [Сиреневая в горошек](../../src/art/supply-lilac.webp) | [Золотая](../../src/art/supply-gold.webp) |

Нарезка выполнена через Playwright и Canvas в Chrome. Границы ячеек проходят по x = 631 и y = 418, 810. Границы каждого предмета определены по альфа-каналу от 128 из 255 с запасом в четыре исходных пикселя для полупрозрачных краёв. Рисунок без изменения пропорций вписан в область 248 × 138 по центру прозрачного холста 256 × 144. Формат WebP, качество 0,95.

После повторного открытия шести WebP в Chrome у каждого файла крайние пиксели полностью прозрачны. Разница между отступами с противоположных сторон составляет не более одного пикселя. Отдельно проверена различимость узоров и бантов на светлом и тёмном фоне при ширине 256, 100, 64 и 48 пикселей.

## Первый запрос

```text
Use case: style-transfer. Asset type: a single transparent sprite sheet for the flower shop game Little Bloom. Replace the scenes entirely with six original isolated florist supplies lying flat, viewed from the same elevated three-quarter angle as the objects on the work surface in Image 1. Image 1 is the rendering and camera reference only. Image 2 is the color and pattern reference for the wrapping paper and ribbon in the little shelf at lower left and in the two order cards. Reorient those supplies to be WIDE, HORIZONTAL, partly unrolled and ready for work.

Layout: exactly TWO columns by THREE rows. Slightly landscape canvas. One fully contained object in each of six equal invisible rectangular cells. Centers x=25%,75%, y=16.7%,50%,83.3%. Each object is about 1.8 times as wide as tall, with a consistent apparent size and clearly separated from all neighbors by transparent gutters. Leave a small safe transparent margin on every side of each cell. No touching, cropping or overlap.

LEFT column: three identical horizontal rolls of patterned florist paper. Show the cylindrical roll across the back, the round spiral end visible at left, and a wide short sheet unfurling forward with a gently curled leading edge. The colored pattern is prominent and bold on the cylinder AND the wide opened sheet. Upper left is rich orange PEACH paper with repeating chunky WHITE DIAGONAL DASHES with round ends. Middle left is saturated SKY BLUE paper with several unmistakable LARGE WHITE FOUR-POINT STARS like the blue paper on the right order card in Image 2. Lower left is bright LILAC purple paper with big evenly spaced pure WHITE POLKA DOTS.

RIGHT column: three identical horizontal spools of thick glossy satin ribbon. Each reel lies on its side with rounded honey-colored wooden end discs at left and right, one large matching lush tied satin bow prominently on its front, small cream pearl center, and a broad loose ribbon tail curling a little toward the right. Upper right MINT GREEN, middle right BERRY PINK, lower right GOLDEN YELLOW. Match the vivid bow colors on the supply shelf in Image 2.

Polished painterly casual game art with softly sculpted forms, luminous upper-left highlights, rich shaded color edges, smooth dimensional folds and bold readable silhouettes at 50 pixels wide. Genuine transparent alpha everywhere outside the six silhouettes. No hard black outlines, floor shadows, trays, shelf, boxes, scenery, flowers, loose decorations, characters, food, lettering, digits, UI, tiles, grid lines, labels, borders, glow, checkerboard or backdrop.
```

## Уточнение пропорций

Для второго запроса исходным изображением послужил первый атлас.

```text
Use case: precise-object-edit. Edit the attached sprite atlas into a SQUARE 1:1 canvas keeping its same TWO columns and THREE rows of six separate objects. The only change is the proportions of the objects. Make all six silhouettes more compact, chunkier and taller to better fill the square sheet. Each individual silhouette should be approximately 1.8 times as wide as it is tall, all six of similar size. Shorten the wrapping paper cylinders and unroll a broader sheet down towards the viewer. Shorten the rightward tail of each ribbon, keeping a visible wave. Preserve the round white dots and pearls without distortion.

Keep exactly the same colors, patterns, pearl bows, lighting, painterly shading, angle, horizontal orientation, subject and order as in the input. Left column from top to bottom is peach paper with thick white diagonal dashes, sky blue paper with large white four-point stars, lilac paper with white polka dots. Right column from top to bottom is mint green, berry pink and gold satin ribbon on wooden spools with matching bows. Keep all six silhouettes fully visible, equally centered in six invisible equal cells with generous transparent gutters around and between each one. Keep genuine transparent alpha around each object. No shadows outside the silhouette, no text, tiles, grid or backdrop.
```

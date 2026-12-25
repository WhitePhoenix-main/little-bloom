# Указатель причала и звезда целей

Встроенный ImageGen создал оба рисунка в одном прозрачном атласе 1774 × 887 пикселей. За образец света, цвета и материалов взята [иллюстрация Лесной лавки](forest.png). Надпись «Причал» добавляется в интерфейсе, поэтому её можно перевести без замены графики.

## Размещение

- [Указатель](../../src/art/pier.webp) занимает 400 × 222 пикселя. Центр надписи на лицевой стороне доски находится в точке (176, 80). При масштабировании используй `left: 44%`, `top: 36%` и `transform: translate(-50%, -50%)` относительно прямоугольника изображения. Поле для букв располагается между x = 24 и 328, y = 42 и 117. Для «Причал» подходит белый жирный шрифт высотой около 18% от ширины спрайта с коричневой тенью.
- [Звезда](../../src/art/star.webp) занимает 160 × 160 пикселей. Размещай её в квадрате рядом с надписью «Цели». Внутри спрайта уже есть небольшой прозрачный отступ.

## Экспорт

Я разделил атлас в Chrome Canvas и сохранил оба изображения в WebP с качеством 0,96. У координат начало в левом верхнем углу. При повторном экспорте из этого же атласа подставь в `drawImage` следующие прямоугольники.

| Часть рисунка | Исходные x, y, ширина, высота | На выходе x, y, ширина, высота |
| --- | --- | --- |
| Верх столбика | 95, 84, 1024, 120 | 0, 0, 400, 23 |
| Доска | 95, 204, 1024, 363 | 0, 23, 400, 121 |
| Стойка и цветок | 95, 567, 1024, 243 | 0, 144, 400, 78 |
| Звезда | 1198, 210, 480, 480 | 0, 0, 160, 160 |

Полоса толщиной в один пиксель по краям каждого холста очищена перед экспортом. Я повторно открыл WebP в Chrome и проверил прозрачность по периметру. На фоне Лесной лавки проверил надпись при ширине указателя 400 и 112 пикселей и звезду при ширине 60 и 28 пикселей. Это отдельная проверка спрайтов.

## Запрос к ImageGen

```text
Use case: style-transfer. Asset type: a single, wide transparent sprite atlas for the Little Bloom flower shop game. Adapt the supplied forest illustration's warm light, painting technique, palette, materials and depth to a set of exactly two isolated objects. Remove the entire landscape, shop, characters and backdrop. The two objects must be separate, with a large fully transparent gap and transparent margins on all sides. No shadows outside the objects, no checkerboard, no floor.

Layout: landscape 2:1, left two thirds for the signpost and right third for the star. Never overlap or crop the objects. The sign width is about 1.8 times its entire height including the post. The star width is about half the sign width.

Left object: a chunky wood direction signpost. ONE horizontal arrow-shaped wooden plank pointing to the RIGHT, front facing, centered on one short vertical wooden post. The plank occupies the upper 60 percent of the signpost's total height. Broad rectangular board with a triangular point on the right, no notches at the left. It has a rich medium caramel brown front face, warm sunlit honey-colored beveled edges, rounded corners and a thick shaded lower edge. Very subtle woodgrain, only near edges. The large MIDDLE of the board is completely BLANK and even-toned, ready to accept the game's white lettering later. The whole front face is straight and level with no rotation or tilt. A small sprig of mint-green leaves and a white daisy grows at the base of its short post, below the board. No ground or grass.

Right object: one beautiful plump, dimensional, bright yellow GOLD FIVE-POINTED STAR, seen straight on, perfectly upright with one point up. Cheerfully rounded corners, glossy painted highlights on the upper left and a rich amber-gold bevel along the bottom edge. A solid star alone, no coin, no medallion, no circle, no frame.

Use highly polished hand-painted casual mobile game illustration. Warm sunlight from the top left. Distinct material highlights, rich shaded edges in local colors. Clear, bold forms that read at small size. No black outlines, no flat vector graphics, no photographic texture. Absolutely NO text, glyphs, marks, numerals, faces, symbols, stars on the sign, extra arrows, loose elements, glow or watermark. Preserve true transparency in all empty space.
```

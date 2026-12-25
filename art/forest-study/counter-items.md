# Прилавок флориста

Встроенный ImageGen подготовил три прозрачных атласа. Прилавок использует отдельные рисунки предметов. Размер, положение и движение задаются в игре. В изображениях нет подписей, настольных подставок или внешних теней.

## Предметы и материалы

Первый атлас размером 1254 × 1254 пикселя состоит из девяти ячеек. Образцами послужили [горшок для сада](../../src/art/garden.webp), [букет](../../src/art/bouquet.webp) и [кадр предыдущей версии прилавка](../../qa/counter/two.png). Названия материалов соответствуют цветам из [упаковки](../../src/packaging.ts).

В таблицах прямоугольники заданы в пикселях от верхнего левого угла в порядке x, y, ширина, высота. Для воспроизведения технического экспорта в Chrome Canvas последовательно передай в `drawImage` исходный атлас, четыре числа области атласа и четыре числа области в файле игры.

| Предмет | Холст WebP | Область атласа | Область в файле |
| --- | --- | --- | --- |
| [Персиковая бумага со штрихами](../../src/art/desk-peach.webp) | 156 × 256 | 123, 29, 228, 374 | 2, 3, 152, 249 |
| [Голубая бумага со звездой](../../src/art/desk-sky.webp) | 156 × 256 | 514, 29, 228, 376 | 2, 2, 152, 251 |
| [Сиреневая бумага в горошек](../../src/art/desk-lilac.webp) | 156 × 256 | 907, 29, 230, 374 | 2, 4, 152, 247 |
| [Мятная лента](../../src/art/desk-mint.webp) | 240 × 256 | 67, 451, 322, 344 | 2, 2, 236, 252 |
| [Ягодная лента](../../src/art/desk-berry.webp) | 240 × 256 | 465, 451, 321, 344 | 2, 2, 235, 252 |
| [Золотая лента](../../src/art/desk-gold.webp) | 240 × 256 | 862, 451, 321, 344 | 2, 2, 235, 252 |
| [Ножницы](../../src/art/desk-scissors.webp) | 224 × 256 | 69, 860, 313, 354 | 2, 3, 220, 249 |
| [Касса](../../src/art/desk-register.webp) | 316 × 320 | 418, 846, 377, 382 | 2, 2, 312, 316 |
| [Горшок с землёй](../../src/art/desk-pot.webp) | 246 × 256 | 850, 859, 343, 357 | 2, 2, 242, 252 |

Шарнир ножниц находится около точки (112, 126). В отверстиях ручек виден фон. Центр земли в горшке находится около точки (123, 50) при ширине видимого овала около 180 пикселей.

## Цветы

Второй атлас размером 2172 × 724 пикселя содержит три цветка. Образцы — [букет](../../src/art/bouquet.webp) и [первоначальный концепт сада](../concept.png). У каждого цветка короткий стебель с двумя листками. Для совмещения с горшком используется нижняя точка стебля примерно на 50% ширины и 98% высоты изображения.

| Цветок | Холст WebP | Область атласа | Область в файле |
| --- | --- | --- | --- |
| [Ромашка](../../src/art/desk-daisy.webp) | 214 × 256 | 141, 37, 544, 655 | 2, 2, 209, 252 |
| [Тюльпан](../../src/art/desk-tulip.webp) | 200 × 256 | 838, 52, 498, 640 | 2, 2, 196, 252 |
| [Лаванда](../../src/art/desk-lavender.webp) | 164 × 256 | 1546, 27, 422, 665 | 2, 2, 160, 252 |

## Экспорт и проверка

У каждого рисунка вычислены границы по пикселям со значением альфа-канала выше 5 из 255 с запасом два пикселя со всех сторон. Уменьшение сделано с высоким качеством сглаживания и сохранением пропорций. Качество экспорта WebP — 0,94. Я повторно открыл файлы в Chrome через Playwright. У всех двенадцати рисунков полностью прозрачный периметр. При пороге видимости 16 из 255 у каждого рисунка один связный силуэт. В отдельном окне я проверил предметы при высоте 24 и 36 пикселей, а также совмещение каждого цветка с горшком. Проверка не охватывает сборку букетов и другую игровую логику.

## Обёртки и банты для заказов

Встроенный ImageGen создал третий прозрачный атлас 1536 × 1024 пикселя из шести рисунков. Образцами послужили [собранный букет](../../src/art/bouquet.webp) и три рисунка рулонов из первого атласа. Экспорт выполнен в Chrome Canvas с теми же настройками WebP, что для первых двух атласов.

| Рисунок | Холст WebP | Область атласа | Область в файле |
| --- | --- | --- | --- |
| [Персиковая обёртка](../../src/art/wrap-peach.webp) | 256 × 206 | 54, 121, 447, 360 | 2, 2, 251, 202 |
| [Голубая обёртка](../../src/art/wrap-sky.webp) | 256 × 206 | 536, 120, 446, 361 | 3, 2, 250, 202 |
| [Сиреневая обёртка](../../src/art/wrap-lilac.webp) | 256 × 206 | 1023, 121, 448, 360 | 2, 2, 251, 202 |
| [Мятный бант](../../src/art/wrap-mint.webp) | 256 × 190 | 54, 607, 433, 322 | 3, 2, 250, 186 |
| [Ягодный бант](../../src/art/wrap-berry.webp) | 256 × 190 | 545, 607, 441, 322 | 2, 3, 252, 184 |
| [Золотой бант](../../src/art/wrap-gold.webp) | 256 × 190 | 1043, 606, 439, 323 | 2, 2, 252, 185 |

Вырез обёртки по центру доходит до 45% её высоты. Самое узкое место находится на 49% ширины и 76% высоты. Узел банта расположен на 50% ширины и 35,5% высоты его рисунка.

В Chrome я проверил внешний вид при высоте 32 и 48 пикселей и отдельно собрал три образца с одним цветком. В пробе при ширине обёртки 160 пикселей высота цветка составляла 145 пикселей, низ стебля приходился на 49% высоты бумаги, ширина банта — 96 пикселей. Стебель перекрыт передней частью обёртки по форме выреза. У всех шести WebP прозрачный периметр и цельный силуэт при пороге видимости 16 из 255.

### Запрос для обёрток и бантов

```text
Use case: style-transfer. Asset type: a single, horizontal 3:2 TRANSPARENT atlas of 6 separate bouquet components for the original flower shop game Little Bloom. Image 1 shows the rendering style and shape of the wrapper and ribbon on a finished bouquet. Images 2, 3 and 4 are references only for the three wrapping paper colors and printed patterns. Disassemble the bouquet into exchangeable components with the exact layout below. Remove flowers and plants entirely.

Layout is critical. Divide this wide canvas into TWO horizontal ROWS and THREE equal COLUMNS (six invisible square cells). Show one completely isolated asset per cell, all contours within the cell, with generous clear margins at every edge. Column centers x=16.67%, 50%, 83.33%. Row centers y=25%, 75%. Each item fills 80% of its cell in its largest dimension. No overlap, touching or clipping. True transparent alpha everywhere outside the six separate objects.

TOP ROW: three separate EMPTY V-shaped florist paper sleeves ready to place flowers inside. All three are the exact SAME shape and size, perfectly upright facing us straight on. Equal extra-wide open flared tops, two raised corners, a V-shaped notch centered on the front where two folded paper flaps overlap diagonally, narrowing down to the gathering point about 70 percent of the way down, then a short, slightly flared pleated paper stub at the bottom, as on the bouquet in image 1. Squat, wide proportions, about 1.25 times as wide as tall. The sculpted upper edges are neatly turned over so the light pastel paper lining is visible. The outside paper on the FRONT faces is a saturated color with a few LARGE, simple, bold, clearly visible printed motifs. Absolutely NO bows, bands, ties, string, ribbons, flowers, stems, leaves or plants on these top-row sleeves. Just the empty paper by itself. Show the entire sleeve down to its base. No cylinders, no rolls.
1 left: a warm peach-orange folded paper sleeve with several large cream DIAGONAL DASHES.
2 center: a bright sky-blue folded paper sleeve with large ivory FOUR-POINTED STARS.
3 right: a lilac violet folded paper sleeve with large round white POLKA DOTS.

BOTTOM ROW: three separate plush tied satin bows ALONE, each with two generous puffy loops and two SHORT, neatly fork-cut ribbon tails like the bow in Image 1. Each bow has a small warm ivory pearl as its central knot. Perfectly frontal and upright with two short tails pointing downwards. Identical proportions on all three bows, wider than tall. No paper or spools, no additional elements.
4 left: a vivid mint green satin bow.
5 center: a bright raspberry berry-pink satin bow.
6 right: a brilliant sunny golden yellow satin bow.

Polished painted casual mobile game icon artwork, luminous saturated hues, smooth dimensional folds, soft highlights at the upper left, rich clean shadows in local colors. Simple bold silhouettes and glowing material highlights readable at 36-72px. NO lettering, numbers, checkerboards, grids, borders, badge backings, background, hard black outlines, floor shadows, loose particles or watermark.
```

## Запрос для предметов

```text
Use case: style-transfer. Asset type: a single, perfectly square 3 by 3 TRANSPARENT sprite atlas of florist tools for the original mobile game Little Bloom. Image 1 shows the in-game flowerpot's shape and material reference. Image 2 shows the desired hand-painted rendering of paper, ribbon and flowers. Image 3 illustrates ONLY the specific colors and tools currently on the florist counter in the lower half of that scene. Draw just the nine objects requested below in the richly dimensional painting technique of images 1 and 2. Eliminate the shop, people and rest of the scene.

Layout is critical. Divide the square canvas into an invisible 3 by 3 grid of equal SQUARE cells. Exactly nine separate objects, one fully inside each cell and centered on it. Row and column centers aligned at 1/6, 3/6 and 5/6. All sides and corners of every object entirely visible with ample transparent padding, filling about 78% of each cell in their largest dimension. No touching, no overlap or clipping, transparent gutters. All objects shown standing upright on the same invisible counter, viewed from the front and slightly ABOVE, like inventory sprites in a serving game. Same camera, angle and light throughout.

TOP ROW: three separate upright rolls of colorful florist wrapping paper. Identical chunky cylinder silhouettes, about 1.65 times as tall as wide, showing elliptical top and concentric layers around a hollow cardboard core. Small curling free edge tucked along the side. The designs must be clearly readable at 36 px.
1 left: one warm juicy peach-orange paper roll, printed with several LARGE CREAM DIAGONAL DASHES, each like a short diagonal line.
2 middle: one bright sky-blue paper roll with large ivory FOUR-POINTED STAR prints.
3 right: one vibrant lilac-purple paper roll with large white round POLKA DOTS.
Keep each roll's pattern absolutely distinct, large and uncomplicated.

MIDDLE ROW: three short chunky satin ribbon reels on identical squat upright spools, with pale honey wood flanges above and below, one visible small hole in the horizontal top. Each has a single HUGE tied satin bow on the FRONT facing us, big shiny loops and two short tails, matching its ribbon color. A small creamy golden pearl on each bow's central knot.
4 left: one saturated mint-teal green ribbon spool with a large mint-green bow.
5 middle: one raspberry berry-pink ribbon spool with a large berry-pink bow.
6 right: one sunny golden yellow ribbon spool with a large yellow-gold bow.

BOTTOM ROW: three different tools.
7 left: a single open pair of shiny silver florist scissors oriented VERTICALLY, two large glossy red loop handles at the TOP and two silver blades open into a V pointing DOWN. Small shiny brass pivot in the middle. Transparent finger holes. NO stand.
8 middle: one cute sturdy shiny mint-green retro cash register, visible top and a little right side, creamy ivory sloped keyboard with large rounded turquoise and coral keys, metallic gold handle on the closed drawer and a small integrated screen displaying one simple white daisy. NO numbers or words.
9 right: one plain terracotta flowerpot with a thick rolled lip exactly like image 1, filled level with dark rich brown soil. Viewed slightly from above, showing the wide oval top of the soil clearly. ONLY SOIL. NO plant, NO sprout, NO flower, NO leaves or stems in or on the pot.

Clean polished painterly casual game art, expressive rounded dimensional shapes, warm directional sunlight from upper left, rich color saturation, clean curved highlights with softly painted material detail and deeper tones along the lower edge. Prioritize bold, instantly legible shapes for small gameplay sizes. No hard black outlines or flat vectors. NO text, glyphs, letters, digits, UI buttons, gridlines, badges, halos, floating particles, scenery, ground shadows, loose accessories, stands, rack or shelves. Genuine transparent alpha everywhere outside the nine individual objects including between scissor blades and inside finger loops. No checkerboard, artificial background or watermark.
```

## Запрос для цветов

```text
Use case: style-transfer. Asset type: a single wide horizontal three-column transparent sprite atlas for the flower shop game Little Bloom. Image 1 is the reference for the white daisy, coral tulip, violet lavender and lush green leaves. Image 2 is the reference for the simplicity, shape and scale of the short stems, the two leaves, and the species in their growing stage. Replace the bouquet and all scenery entirely with three separate single living flowers.

Layout is critical. Use a horizontal wide canvas. One single ROW of THREE isolated flowers, side by side, evenly spaced in three invisible equal columns. Centers x=16.67%, 50%, 83.33%. Full silhouettes entirely visible with transparent margins on all sides and wide transparent gaps. Each flower is about the same height and has a substantial bold compact silhouette. They share the same baseline. Face the viewer directly, as viewed from very slightly above.

Each of the THREE flowers must have one LARGE, completely unobstructed flower head occupying the upper two-thirds of the sprite, one SHORT, upright fresh green stem, and exactly TWO rounded green leaves attached low down beneath the blossom near the stem's base. One leaf on each side pointing up and outward. The end of the short stem should stick out a little below the leaf pair. These are each one individual flower to show growing. No extra buds.

LEFT: one big white daisy facing us, seven or eight substantial rounded creamy white petals around a plump textured golden-yellow pollen center. Like the daisy in the first reference, isolated with its own short stem and two leaves.
MIDDLE: a single coral red tulip with a broad, softly cupped, plump bud, three large overlapping rounded petals visible in front. Sunny warm peach highlights on the petal tips, deep coral in the shadows, with a short stem and two leaves.
RIGHT: a single lively violet-purple lavender flower spike. A compact, full, tapering cluster of a few large plump purple florets attached all around the SAME short stem, lilac highlights on top of each floret and rich deep purple shading. One dense thick flower spike on a short stem, two green leaves at the base. Keep this flower compact and readable.

Match the first image's polished painted casual mobile game illustration technique, bright saturated colors, playful rounded dimensional shapes, soft shadows in local colors, crisp soft material highlights and a warm light source at the upper left. Clean expressive silhouettes readable at 24-48 pixels. No hard black outlines, no flat vector graphics. No pots, NO soil, roots, rocks, grass, ribbons, paper, wrapping or containers. No bouquet, no loose leaves or additional flowers. NO text, glyphs, digits, UI buttons, lines, shadows outside the objects, background or checkerboard. Use genuine transparent alpha between and around all three flowers.
```

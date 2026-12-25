# Иконки панели Лесной лавки

Встроенный ImageGen создал квадратный атлас 1254 × 1254 пикселя с прозрачным фоном. Первый образец — [Лесная лавка](forest.png), второй — кадр на 01:00,225 из предоставленного ролика Cooking Madness. Для иконок выбраны цветы и материалы лавки, яркие блики и чёткие силуэты, различимые на маленьком экране.

## Файлы и параметры экспорта

Я разделил атлас в Chrome Canvas по четырём квадратам со стороной 627 пикселей. Для каждого рисунка вычислил прямоугольник по пикселям с альфа-каналом выше 5 из 255. Уменьшил рисунки с сохранением пропорций и выровнял по центру прозрачных холстов 256 × 256. Длинная сторона рисунка занимает 248 пикселей. Качество сглаживания высокое, формат WebP, качество экспорта 0,96.

Координаты в таблице указаны от верхнего левого угла в порядке x, y, ширина, высота.

| Файл | В исходном атласе | В файле игры |
| --- | --- | --- |
| [Список заказов](../../src/art/orders.webp) | 49, 19, 519, 601 | 21, 4, 214, 248 |
| [Подарок](../../src/art/gift.webp) | 633, 28, 590, 576 | 4, 7, 248, 242 |
| [Настройки](../../src/art/gear.webp) | 37, 653, 552, 565 | 7, 4, 242, 248 |
| [Букет](../../src/art/bouquet.webp) | 635, 633, 570, 600 | 10, 4, 236, 248 |

## Проверка

Я повторно открыл файлы в Chrome через Playwright. У всех четырёх иконок полностью прозрачный периметр, у шестерни прозрачное центральное отверстие. Проверил в отдельном окне иконки шириной 50 пикселей поверх иллюстрации и на кремовом и синем фоне, а также шириной 32 пикселя на зелёном фоне. Тень для этой проверки добавлена через CSS. В самих файлах нет подложек и подписей.

## Запрос к ImageGen

```text
Use case: style-transfer. Asset type: a single perfectly square transparent sprite atlas for the top bar and side controls of the Little Bloom flower shop game, exactly four original painted item illustrations. Image 1 is the forest flower shop art for the tulips, daisy, lavender, materials and light. Image 2 is a style reference for bold casual game item rendering at small sizes. Replace both scenes and all their controls with the four NEW designs below.

Layout is critical. Use an invisible 2 by 2 square grid. Exactly one isolated item completely centered in each quadrant at (25%,25%), (75%,25%), (25%,75%), (75%,75%) respectively. Each item occupies 80-85% of its cell in its largest dimension. Consistent visual weight, fully separated by transparent gutters. All four entire objects must fit without any clipping. Use genuine transparency in all empty space including holes and between elements.

TOP LEFT: a cheerful wooden orders clipboard, tilted slightly clockwise, with a large shiny turquoise metal clip and a thick ivory page. Two short tan horizontal bars to suggest a list, a single huge vivid lime green check mark and one little coral red tulip with two leaves attached to the lower-right corner. Keep this simple and bold.
TOP RIGHT: a very charming little treasure chest as a gift, turquoise enamel with broad polished gold trim, one luminous golden five-point star as the central clasp on the front and an oversized glossy hot pink ribbon bow on its rounded lid. Make it glint at a few of the edges with tiny white highlight glints painted ON the material.
BOTTOM LEFT: a chunky pearly white SILVER settings gear with eight short rounded teeth, a thick shiny yellow gold central hub surrounding a clean transparent center hole. Viewed frontally with just enough dimensional sides visible to show thickness and pale blue shadows. One gear only.
BOTTOM RIGHT: a cheerful little upright florist bouquet in light cream folded paper, tied with a generous vibrant turquoise ribbon bow. A big sculptural white daisy with a sunny gold center, two coral-red tulips, two short spires of purple lavender, fresh green leaves, like the flowers in the first reference.

Polished hand-painted casual mobile game icon artwork, luminous saturated colors, small crisp highlights painted onto the curved bevels, rounded dimensional shapes, rich shadows in local colors, sunlight from upper left. Strong silhouettes, playful proportions and broad simple forms easily recognizable at 50 pixels. No hard black outlines, no flat vector graphics or photorealism. Each object alone. NO text, glyphs, letters or numbers. No labels, backgrounds, badges, frames, border strokes, backing discs, button bases, panels, arrows, scene elements, loose decorations, halos, shadows outside the objects, watermarks or checkerboards.
```

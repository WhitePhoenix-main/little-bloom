# Цветы в лотках у прилавка

Встроенный ImageGen создал лист из четырёх лотков на прозрачном фоне. Ракурс и освещение взяты из кадра прилавка в предоставленном ролике. Образцами сортов послужили игровые [ромашка](../../src/art/desk-daisy.webp), [тюльпан](../../src/art/desk-tulip.webp) и [лаванда](../../src/art/desk-lavender.webp).

## Экспорт

В Chrome через Canvas из листа 1536 × 1024 вырезаны четыре области по 750 × 484. Отсчёт от левого верхнего угла исходного листа. Все лотки уменьшены до 372 × 240 с сохранением прозрачности и сжаты в WebP с качеством 0,90. Передняя кромка находится на одной высоте во всех вариантах.

| Спрайт | Начало области, x и y | Размер в байтах |
|---|---|---|
| [Белые ромашки](../../src/art/stock-daisy.webp) | 9, 5 | 32 604 |
| [Красные тюльпаны](../../src/art/stock-tulip.webp) | 777, 5 | 31 154 |
| [Лаванда](../../src/art/stock-lavender.webp) | 9, 517 | 34 438 |
| [Пустой лоток](../../src/art/stock-empty.webp) | 777, 517 | 19 998 |

## Запрос для листа

```text
Use case: stylized-concept. A landscape 3:2 transparent mobile game sprite sheet with four original flower counter ingredients in a 2 by 2 grid. Reference 1 is for the EXACT camera angle, lighting, and painting technique of the little OPEN INGREDIENT TRAYS with lemons and vegetables in the bottom row of its screen. Create NEW matching inventory for a florist game. Images 2, 3, 4 indicate flower species and their colors.
Draw four separate shallow rectangular florist supply trays of identical size, shape and perspective seen from a high angle looking down into each at 60 degrees from horizontal. Long front edges parallel to the bottom of the sheet, centered directly in front of camera with no sideways rotation. Front lip thin and back slightly narrower. Wide, horizontal, individual sprite width:height around 1.55:1. Luminous honey wood with a fine metallic teal rim with pale glints and softly rounded corners. All four are the very same tray.
TOP LEFT: one overflowing handful of 5-7 big freshly cut white daisies with plump petals and round golden honey-yellow centers facing up towards us, cushioned by glossy fresh green leaves, fills entire open tray.
TOP RIGHT: one tray overflowing with 6 luscious scarlet RED tulip blooms, distinct oval cups of overlapping petals, crisp broad spring green leaves, blooms facing upwards and towards us at slightly varied angles.
BOTTOM LEFT: one tray overflowing with rich violet purple lavender flower spikes. Clearly readable large individual purple spires with highlights on fresh flowers, nested on fresh lush green foliage.
BOTTOM RIGHT: the identical tray completely empty and clean with visible smooth warm wooden floor, no leaves, no flowers, no other contents.
Flowers lie low WITHIN the trays and are big, succulent and abundant like the food in image 1, highly readable when small. No potted plants standing up, no soil or growing plants. Glossy hand-painted casual game technique, rich dimensional light and occlusion, warm sunny light from upper left, subtle colored reflected light, lush vivid saturation, clean crisp painterly edge detail, professionally illustrated objects.
Strict 2×2 layout: each tray fully visible inside its quadrant including all four corners, no overlaps or clipping. Very clear TRANSPARENT margins and transparent gutters between sprites, leave 5% breathing room on every edge. True alpha transparency. No background, no cast shadows outside trays, no outlines around silhouettes, no labels, no UI, no lettering, no icons, no food, no tools, no tabletop, no people, no counter, no flowerpots, no buckets.
```

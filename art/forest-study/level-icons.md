# Значки целей уровня

Встроенный ImageGen создал за один запрос горизонтальный прозрачный атлас 1774 × 887 пикселей. Для освещения, цвета и объёма использованы два образца из игры — [монета](../../src/art/coin.webp) и [солнце](../../src/art/sun.webp).

## Файлы игры

Оба файла имеют прозрачный фон и размер 192 × 192 пикселя. В таблице приведены координаты для повторного экспорта из того же атласа. Каждая четвёрка чисел означает x, y, ширину и высоту в пикселях. Координаты отсчитываются от верхнего левого угла.

| Цель | Рисунок | Область атласа | Область в WebP |
| --- | --- | --- | --- |
| [Чаевые](../../src/art/level-tip.webp) | Малиновое сердце с монеткой | 77, 152, 732, 635 | 3, 15, 186, 161 |
| [Серия выдач](../../src/art/level-combo.webp) | Пламя с золотой молнией | 997, 78, 658, 732 | 12, 3, 167, 186 |

Для каждого рисунка я определил границы по пикселям со значением альфа-канала выше 5 из 255, добавил по четыре пикселя для сохранения полупрозрачных краёв и уменьшил изображение в Chrome Canvas с высоким качеством сглаживания. Качество экспорта WebP — 0,96.

## Проверка

Я повторно открыл файлы в Chrome через Playwright. У каждого значка один связный силуэт при том же пороге прозрачности, без отдельно стоящих пикселей. До ближайшего края холста остаются три пикселя. Внешний периметр полностью прозрачен. Для проверки читаемости я разместил значки рядом с букетом, монетой и солнцем при ширине 36 пикселей на светлом и тёмном фоне и 56 пикселей на светлом фоне. Проверка проводилась отдельно от интерфейса уровня.

## Запрос к ImageGen

```text
Use case: style-transfer. Asset type: a single, horizontal 2:1 TRANSPARENT atlas of exactly two original, highly legible, playful level-goal icons for the flower shop game Little Bloom. Image 1 is the style and material reference for a little embossed coin, and Image 2 is a style reference for softly painted glossy volume and light only. Replace the subjects with the following two new icons.

Use a wide rectangular canvas with two equal square cells side by side. There is NO visible grid. Put the center of the first icon at x=25% y=50% and the second at x=75% y=50%. Keep each complete silhouette absolutely inside its own half, with generous clear margins at every edge. Each icon fills 80 percent of its cell in its largest dimension. The two icons must have equal visual weight and plenty of empty transparent space between them.

LEFT HALF — TIPS. A big puffy glossy heart, vivid raspberry red with bright pink upper highlights, broad rounded lobes, one simple heart silhouette. A single small golden coin, front facing with one embossed five-point gold star like image 1, overlaps its lower-right edge. The coin is only 38 percent of the heart's width. The heart dominates. No face or other markings.

RIGHT HALF — COMBO. One compact, upright, plump, sculpted fire emblem, bright vermilion red and vivid orange with three soft flame tips, with one large, chunky golden-yellow lightning bolt inset at its center, making one unified symbol of speed. An amber shaded edge around the lightning separates the bright yellow bolt from the rich orange-red flame. Broad and legible, nearly as wide as tall. No detached sparks, digits or other marks.

Match the delightful polished painted casual game icons provided. Soft dimensional sculpted forms with warm directional light from upper left, clean bright soft highlights, saturated local colors and subtly darker lower edges. Bold shapes instantly readable at 36 px. No faces, letters, text, watermarks, numbers, bonus signs, circles or bases behind the icons, rings, external outlines, frames, shadows outside the objects, auras, floating particles, scenery, floor, background or checkerboard. All pixels outside the objects must have genuine transparent alpha.
```

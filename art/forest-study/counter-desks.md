# Столешницы цветочной лавки

Для общего ракурса и плотности предметов использован кадр Cooking Madness из видео владельца на отметке 02:13,70. Для иллюстрации сделана схема разметки с двумя рабочими местами и боковыми ячейками. Столешницу подготовил встроенный ImageGen. Кадр из видео в сборку игры не входит.

| Вариант | Исходный холст | WebP в игре | Раскладка |
| --- | --- | --- | --- |
| [Широкий](../../src/art/counter-wide.webp) | 2216 × 709 | 2039 × 652 | Бумага слева, ленты справа, касса и ножницы между подносами |

При экспорте Chrome уменьшил иллюстрацию целиком через Canvas с высоким качеством сглаживания. Значение качества WebP равно 0,94. Координаты предметов задаёт [counterFrame](../../src/counter-frame.ts). Верхняя кромка закрывает нижнюю часть фигур покупателей. К подносам привязаны тени, подсветка, анимация и зоны для касания.

[Букеты](bunches.md) · [Ящики цветов](stock-boxes.md) · [Бумага и ленты](paper-rack.md) · [Касса и ножницы](counter-items.md) · [Проверка в Chrome](../../tests/counter.mjs)

## Запрос для широкого экрана

```text
Use case: style-transfer. Deliver one extremely wide 3.125:1 rectangular edge-to-edge 2D game background asset for the WORKTOP ONLY, like a panoramic crop of the lower part of a mobile restaurant game. Image ONE is my mandatory flat layout template. Repaint it entirely with the premium richly painted art style and oblique overhead counter perspective of image TWO, the video screenshot. Keep the exact spatial layout and top-down angle of image ONE to the pixel: each interactive item goes in its assigned location later. No room, no people, no interface, no lettering. Do not copy the flat graphic style of image one. Use the tactile playful substance from the workstation in image two, with chunky bevels, crisp rounded golden edge lights, directional contact shadows and hand-painted highlights, warm terracotta shadows, colourful clean medium-contrast material textures. This is a polished professional flower shop time-management game's workstation. Very important: it is a close-up of the counter from edge to edge, no margins or surrounding backdrop at all.

Visual details from left to right within the first image template:
- At the far LEFT EDGE, a glimpse of a tall purple brass and glass dispenser holding curled kraft paper tubes, cut off by the edge. At the far RIGHT EDGE a glimpse of a pretty blue glass water reservoir with brass spout, mostly cut off. Behind the worktop a very thin dark steel and gold rail flush with the TOP edge.
- Two long recessed side stations on the counter, in strong one-point perspective following the template. The LEFT board is plum with gold trim and three vertically stacked EMPTY coral-lined shallow recessed rectangular compartments. RIGHT is dark cobalt with gold trim and three vertically stacked EMPTY turquoise-lined shallow rectangular compartments. Bevelled dividers and little brass screws. Each compartment is EMPTY, a softly shaded inset. No supplies, no paper, no ribbons in them.
- Cream stone countertop. Just inside the left and right boards, two large square rounded ivory serving trays exactly like the empty dishes of picture 2, taking up all the white areas in image one. Both have thick butter yellow and gold rims, recessed fine grooves, creamy white shaded enamel with a tiny simple gold sprout emblem stamped in the center. NOTHING ELSE on either plate!
- In the two green slots behind the plates, TWO narrow deep metal ingredient bins full of lush bright green florist foliage. One holds big glossy green eucalyptus leaves with clusters of tiny white baby's breath sprigs tucked at one side, other holds fern leaves with tiny blue forget-me-nots tucked on one side. Make these look like the rich green lush lettuce tray from image two, dimensional piles of leaves with bright highlights, individually clear. No food.
- EXACTLY in the middle a vertical rich honey maple wood chopping board with a thick beveled end, subtle straight grain like the center board in image two. Its top half is EMPTY wood for a cash register to be added later. Its bottom half has an EMPTY folded checkered teal and light turquoise work cloth as shown, for placing shears later. The whole front lip of the stone counter and wooden board, thick and dimensional, is visible precisely along the very bottom edge of the image.
No other elements. No food, utensils, scissors, register, ribbons or UI. No text. All plates & all 6 pockets must remain empty. Premium detailed 2D hand-painted casual game illustration. 3.125:1 ultra-wide horizontal composition directly matching first image.
```

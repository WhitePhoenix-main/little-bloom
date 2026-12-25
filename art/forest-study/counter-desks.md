# Столешницы цветочной лавки

Для общего ракурса и плотности предметов использован кадр Cooking Madness из видео владельца на отметке 02:13,70. Для первой иллюстрации сделана схема разметки с двумя рабочими местами и боковыми ячейками. Для второй разметка перестроена под портретный экран. Обе иллюстрации выполнены встроенным ImageGen. Кадр из видео в сборку игры не входит.

| Вариант | Исходный холст | WebP в игре | Раскладка |
| --- | --- | --- | --- |
| [Широкий](../../src/art/counter-wide.webp) | 2216 × 709 | 2039 × 652 | Бумага слева, ленты справа, касса и ножницы между подносами |
| [Узкий](../../src/art/counter-phone.webp) | 1512 × 1040 | 1134 × 780 | Подносы сверху, две строки ячеек внизу слева, ножницы и касса справа |

При экспорте Chrome уменьшил каждую иллюстрацию целиком через Canvas с высоким качеством сглаживания. Значение качества WebP равно 0,94. Координаты предметов задаёт [counterFrame](../../src/counter.ts). Верхняя кромка закрывает нижнюю часть фигур покупателей. К подносам привязаны тени, подсветка, анимация и зоны для касания.

[Букеты](bunches.md) · [Ящики цветов](stock-boxes.md) · [Бумага и ленты](paper-rack.md) · [Касса и ножницы](counter-items.md) · [Игра в Chrome](../../qa/workbench/REPORT.md)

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

## Запрос для телефона

```text
Use case: style-transfer. This is a viewport adaptation of my workbench for a narrower screen. Output a 1.455:1 landscape edge-to-edge rectangular crop, EXACTLY the relative sizes and positions of the flat mockup in the first image. Repaint the FIRST image template in the exact detailed and highly polished style of the SECOND image of my flower shop game counter. Keep every element and material from image two but spatially reorganized EXACTLY according to the first image. Do not copy the flat graphic style of image one. Preserve the oblique perspective, warm contact shadows and hand-painted highlights from image two. This is a playable asset and positioning within image ONE is critical.

TOP half: behind a thin steel-and-gold top rail as in image 2, cream stone tabletop, two big EMPTY creamy enamel serving plates with rounded corners, two gold grooved rims and gold sprout logo stamp taking up most of the top half. Thin maple wood plank between them, no markings. At very far edges, narrow metallic cut off bins full of eucalyptus leaves, ferns, tiny forget-me-nots and baby's breath sprigs.
LOWER half: honey maple chopping board across the whole width with a thick edge along bottom of image. On left 55% of this wood, a tidy rectangular station with SIX EMPTY slots in a grid of 2 horizontal rows of three. Three coral coloured recessed slots with brass borders on purple stand and directly BELOW three turquoise recessed slots on dark blue stand. On the lower right, 2 vertical rectangles side by side exactly where they are marked in image one. The turquoise rectangle is a folded checkered teal and light turquoise work cloth. The last orange rectangle on the lower right is EMPTY maple cutting board with smooth, shiny straight wood grain. The top of all surfaces must be kept clear for gameplay.
No food, no tools, no scissors, no register, no ribbons, no text, creatures or interface. No other objects. No people, no background, no space around the table. Preserve the bold dimensional game art of image 2.
```

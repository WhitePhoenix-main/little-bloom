# Иконки Лесной лавки

Я использовал встроенный ImageGen с прозрачным фоном. Образцом для цвета, света и материалов послужила [иллюстрация Лесной лавки](forest.png). За один запрос получился квадратный атлас 1254 × 1254 пикселя из девяти рисунков.

## Файлы игры

В таблице сохранён порядок рисунков в исходном атласе.

| Слева | В центре | Справа |
| --- | --- | --- |
| [Кубок](../../src/art/tasks.webp) | [Альбом](../../src/art/album.webp) | [Ящик с инструментами](../../src/art/upgrades.webp) |
| [Солнце](../../src/art/sun.webp) | [Карта](../../src/art/map.webp) | [Монета](../../src/art/coin.webp) |
| [Росток](../../src/art/garden.webp) | [Корзина](../../src/art/basket.webp) | [Замок](../../src/art/lock.webp) |

Я разделил атлас в Canvas, сохранил пропорции и прозрачность каждого рисунка. Размер файла на экране задаёт интерфейс. У всех девяти изображений холст 256 × 256 пикселей, длинная сторона рисунка занимает примерно 244 пикселя. Формат WebP, качество экспорта 0,95.

После экспорта я повторно открыл файлы в Chrome, проверил прозрачность крайних пикселей и центровку с точностью до одного пикселя. Отдельно посмотрел, как рисунки выглядят при ширине 32, 48 и 80 пикселей на светлом, тёмном и зелёном фоне.

## Запрос к ImageGen

```text
Use case: style-transfer. Asset type: a single square sprite atlas with a transparent background for the forest location of Little Bloom, a flower shop game. Adapt the supplied forest illustration's painting technique, color, lighting, daisy, tulips and materials to nine individual game icon drawings on this sheet. Replace the landscape and characters entirely with the following isolated items. No environment.

Layout is critical. Perfect square canvas, uniform invisible 3 by 3 grid of equal square cells, aligned row and column centers at 1/6, 3/6 and 5/6 of canvas. One fully contained icon centered in each cell. Each icon fills 80 percent of its cell in its largest dimension. Consistent visual weight, generous transparent gaps at every cell edge, clean silhouette, no overlaps, no clipping. Output genuine transparent alpha including the space inside handles. No checkerboard, gridlines, tiles or colored backdrop.

Top row, left to right:
1. A bright yellow-gold trophy cup with two loop handles, a raised golden five-point star, short red ribbons and a small dark wood base.
2. A closed thick turquoise book slightly tilted with an ivory page block, a little red ribbon bookmark, gold corner fittings and one huge sculpted white daisy with a golden center on the teal front cover, just like the shop's daisy.
3. A compact honey-colored wooden gardener's toolbox holding a silver hand trowel and garden fork. A large bold lime-green upward arrow, clearly outlined in dark green and pointing straight up, is prominently attached to the front for upgrades.

Middle row, left to right:
4. A cheerful round golden sun with a cute smiling face, little dark eyes, rosy cheeks and short chunky triangular yellow-orange rays.
5. A folded light parchment map with green land, a turquoise river and one bright red location pin with a round cutout in it.
6. One thick, round, highly polished yellow-gold coin facing us almost frontally with a raised large five-point star and beveled rim.

Bottom row, left to right:
7. A single vibrant green two-leaf sprout growing from dark soil in a terracotta flowerpot with a thick rolled lip.
8. A little honey wicker basket with an arch handle, filled with a bunch of coral-pink tulips and green leaves like the bouquet in the bear's paws.
9. One chunky golden closed padlock with a gold arch and a big dark keyhole.

Polished hand-painted casual mobile game artwork, premium vivid colors and rounded dimensional shapes, warm directional light from upper left, distinct crisp painted material highlights, rich shaded edges in local colors. Make shapes bold and very legible at 32-80 pixels. No hard black outlines, no flat vector graphics, no photographic texture. Each object alone, NO text, numbers, letters, labels, UI panels, frames, background discs, halos, sparkles, loose decorative elements, drop shadows or floor shadows. Keep all pixels outside the objects transparent.
```

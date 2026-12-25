# Подход к прилавку

ImageGen получил [портреты из архива владельца](customers.png) и [ракурсы ухода](inbetweens.png). В [исходном листе входа](arrival.png) размером 1536 × 1024 четыре ряда по шесть положений. При подходе слева направо игра проходит ракурсы в обратном порядке с дополнительными промежуточными положениями, затем показывает исходный портрет с живой мимикой. Для правого подноса отражается весь персонаж. [Записи из браузера](../../../qa/guests/REPORT.md) показывают результат в игре.

[Упаковщик](../../../tools/customer-turns.mjs) привязывает каждый рисунок к центру воротника и совмещает концы шарфа Енота с плечом на последних кадрах. Для пересборки четырёх текстур из корня игры выполните `node tools/customer-turns.mjs`. В левых и правых поворотах видны разные щёки. Первые четыре строки WebP содержат 36 положений ухода, остальные четыре содержат 36 положений входа. Размер ячейки составляет 250 × 335 пикселей.

[Фронтальный кадр](../../../tools/customer-fronts.mjs) собирается в Chrome из тех же слоёв лица и одежды, что используются при приветствии. [Координаты глаз, носа, щёк и ушей](../../../tools/customer-guides.mjs) указаны в ячейке шириной 200 условных единиц. Для каждой пары соседних видов [код сборки](../../../tools/customer-orbit.mjs) один раз строит общую поверхность по глубине и контурам. На эту поверхность проецируются оба рисунка. Путь между положениями учитывает смещение глаз, носа и ушей. Ускорение и торможение уже заложены в ракурсы при сборке. Число положений задаёт `frames` в [turns.json](turns.json). Игра выбирает ракурс по времени, лапки двигаются отдельно.

## Запрос ImageGen для выбранного листа

```text
Use case: identity-preserve. Production 2D game character animation sprite sheet for Little Bloom. Create a landscape rectangular transparent PNG, aspect ratio 3:2, a clean regular grid of SIX columns and FOUR rows, 24 independent cutouts. Both references depict the exact same four customers. Image 1 shows the character designs and their natural poses. Image 2 shows the style and matching turnarounds in the OPPOSITE direction. For the new sheet turn the characters to the RIGHT side of the image. ALL NOSES POINT RIGHT. Do not copy the direction in the second image. Draw the other cheek. Preserve all character-specific asymmetries. Each row repeats one character at six progressively different angles. Spacing is even, ample transparent gaps between all silhouettes. Every character is fully visible including ears and hat, no overlap or cropping.
From left column to right column:
1. Near-front view just 12 degrees turned towards the right edge, nose just right of center, both eyes fully shown.
2. 25 degrees facing RIGHT, both eyes visible.
3. Three-quarter view 39 degrees RIGHT, far eye narrower.
4. 54 degrees RIGHT, thin far eye.
5. Nearly in profile, 72 degrees towards the RIGHT edge, just one eye.
6. Exact full right-facing 90 degree profile. Only one eye, nose protrudes from the outer RIGHT edge of face, looking horizontal to the right, whole chest rotated to the right.
Same character size throughout each row, upright head, level camera, constant lighting and expressions. Gigantic soft round head sitting directly on very small fully dressed torso like image 2. Bust ending just above waist with straight flat bottom. No arms, no hands or paws, no bouquets, no lettering or gutters drawn. Tiny shoulders visible. No other objects. Match the reference's hand painted matte soft fur gradients and warm colors with no outline.
Row 1: the cream bunny with long pink ears and creamy curl. Daisies on the ear on the LEFT of the picture, always visible as the head rotates to the right. Brown eyes with lashes and closed smile, red kerchief with gold daisy clasp, yellow vest.
Row 2: gray raccoon, dark brown mask and cream cheeks, brown eyes, tuft, friendly open smile, teal scarf with mustard suspenders.
Row 3: caramel brown bear with top curl, brown eyes, round cream muzzle and brown nose, small friendly closed smile. Red bowtie, royal blue waistcoat, white shirt.
Row 4: white kitten with red round glasses, teal eyes, purple beret with a white daisy on the RIGHT of the image that recedes behind the head during the turn, purple bow and yellow dress, small open smile.
Landscape. Six across, four rows. Again all faces look to the RIGHT, never to the left.
```

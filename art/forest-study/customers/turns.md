# Разворот покупателей

Исходник для ImageGen — [портреты из архива владельца](customers.png). Результат — [turns.png](turns.png), 1024 × 1536. Слева направо идут три ракурса ухода. Это иллюстрации для текстуры, а не кадры игры. Команда `node tools/customer-turns.mjs` подготавливает четыре текстуры WebP для игры. Код задаёт опорные точки, поворот, движение и направление выхода.

## Запрос ImageGen

```text
Use case: identity-preserve. Asset type: one production 2D game character rotation texture atlas for Little Bloom, transparent PNG.
Input Image 1: the owner's original atlas and identity/style reference. Repaint these exact same four mascots in side views as an animation turntable. The output is ONE tall rectangular SPRITE SHEET with a very regular grid, exactly 3 columns and 4 rows (12 closely matched isolated sprites). No words or markings, no panel lines, transparent gutters. All twelve must be complete, upright, centered, evenly spaced in their own equal cells, ample clearance above and around all ears. Same head scale across a row, fixed camera. Waist-up bust, a very big head directly seated on the very small fully clothed torso as in the input. All the way down to the waist, flat bottom cut. Only head plus dressed body. Omit paws, arms and hands completely, since the arms are separate game layers. No props, bouquets or background. Absolutely no visible neck gap.
Each row shows the SAME animal three times, progressively turning toward the LEFT EDGE of the image. Left column 35 degree three-quarter view looking left, both eyes visible. Middle column 62 degree near side view looking left, only a sliver of the far eye. Right column EXACT 90 degree strict left facing profile with ONLY ONE EYE VISIBLE and nose sticking out of the LEFT silhouette. In that column, the snout and entire chest point horizontally left, the back on the right, one cheek visible. Their gaze follows the nose left. Consistent happy friendly small smile. Body turns along with the head; each is one whole character.
Row 1 cream bunny with tall pink inner ears, curly forelock, group of white daisies tucked at base of ear, red kerchief with gold daisy clasp and marigold yellow vest.
Row 2 grey raccoon with cream cheeks, dark raccoon mask, swept hair and teal scarf tied behind, golden strap suspenders, light chest.
Row 3 caramel brown bear with the same tuft, round ears, cream muzzle and brown nose, white shirt, royal blue waistcoat, red bow tie.
Row 4 white kitten in purple beret with white daisy, pink round wire glasses with a single lens in strict profile, purple bow and yellow dress.
Match the input illustration exactly, soft dimensional airbrushed matte velvety textures with warm soft color gradients, large expressive eyes and the same facial proportions. Absolutely no outlines, no outlines around cells, no cast shadows. Each sprite should be independent and easy to slice out with alpha, no overlap. Camera perpendicular to the grid. Portrait format, 3 columns by 4 rows.
```

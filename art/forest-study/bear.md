# Мишка у Лесной лавки

Образец внешности и позы — [утверждённая иллюстрация Лесной лавки](forest.png). Встроенный ImageGen создал цельный корпус мишки с букетом по этой иллюстрации. Для головы и моргания подошли левые верхние части двух ранее созданных листов. Изображения для игры сжаты в WebP с сохранением прозрачности через Canvas в Chrome при качестве 0,91.

| Файл | Содержимое |
|---|---|
| [bear-body.webp](../../src/art/bear-body.webp) | 480 × 543. Корпус в фартуке, обе лапки, букет и ноги образуют единое изображение. |
| [bear.webp](../../src/art/bear.webp) | 448 × 448. Голова с открытыми глазами. |
| [bear-blink.webp](../../src/art/bear-blink.webp) | 448 × 448. Голова с закрытыми глазами. При моргании видна только область век. |

[Разметка](../../src/forest-bear.ts) собирает персонажа внутри контейнера `.forest-host` с пропорцией 11 к 12. [Стили](../../src/forest-bear.css) плавно поворачивают голову вокруг основания шеи и слегка приподнимают на вдохе. Обе лапки держат тюльпаны перед собой. Лапки и букет движутся вместе с картой и сохраняют положение относительно фартука. При системном сокращении движения мишка стоит с открытыми глазами.

## Запрос для цельного корпуса с тюльпанами

```text
Use case: precise-object-edit. Make a single truly transparent 2D rigging piece for a mobile game from this reference. Isolate the florist bear from the front of the store, recreate ONLY his complete BODY FROM THE NECK DOWN, leaving his separate head for a later animation layer. Preserve exactly the pose, proportions, stance, colors, style, 3/4 angle and perspective of this bear. The body includes TWO short legs with both feet firmly planted, BOTH arms and BOTH paws holding the same bouquet together, and the 3 coral tulips in green leaves and folded white wrapping paper that they are holding, all as ONE connected sprite. No head, no face, no ears, no other parts: instead of the head leave a short rounded solid brown neck for connecting to the separate head later. The bear wears that same mint green apron with pocket and bow tied on the left of the image. Keep the clean streamlined shape and size of the original bear's body. Small, adorable round brown bear paws with smooth soft shapes, both together gently cradling the single bouquet in front of the body to the right of the neck as in the reference. The near forearm in front of the apron goes to the right towards the flower stems. The farther paw cups the far side of the bouquet. No separate digits, no human hands, no fingers, no visible joints between shoulder and torso. Point the tulips diagonally to the right as in reference, so they clear the blank space where the head will be. Keep the bouquet close to the body but keep the space directly above the neck clear.
Paint the single rigging piece large, centered, completely inside the canvas, with precise crisp edges, small transparent margins. Warm cinnamon-brown fur with gentle highlights and smooth illustrated casual game style matching the supplied image. No harsh outlines, no outlines of white, no ground, no ground shadow, no scene, no white background, no text, no drawing guides, no shop, no accessories apart from this apron and the one bouquet he's holding.
```

## Запрос для исходного листа с головой

В игре используется только верхняя левая четверть этого листа.

```text
Use case: stylized-concept.
Create a transparent PNG 2D rigging character PARTS SHEET for animation, using image 1 as the precise character and rendering reference. Isolate ONLY the cheerful smiling brown bear florist standing outside the shop. Match that character's proportions, cinnamon-brown fur with gentle warm highlights, expressive brown eyes looking slightly up and to the right, pink ear interiors, light tan muzzle, joyful open-mouthed smile, dark shiny nose, little tuft of hair, bright mint green apron with pocket and bow, small coral tulip bouquet in folded cream paper. Match image 1 exactly in painterly high-end casual game style, clean soft dimensional shading, sunlight from upper left.
Deliver FOUR separate complete cutout animation parts arranged in a precise 2×2 square grid on a TRULY TRANSPARENT background. NO complete character, no scene, no shadows on ground, no white contour, no text, no marks, no drawn grid, no touching or overlap. Leave a transparent gutter at the horizontal and vertical midlines, safe clear margins around every piece.
TOP LEFT ONLY: the bear's big smiling HEAD, including ears and hair tuft, turned 3/4 toward viewer's RIGHT like the original. Complete bottom edge under chin. No neck, arms or body.
TOP RIGHT ONLY: the headless armless bear's torso standing in 3/4 view toward viewer's RIGHT, wearing mint apron with neat pocket, waist tie and bow on viewer's LEFT. Include both short brown legs and paws planted on the ground, full body from neck to toes, small rounded neck stump for attaching head. No head, arms or flowers on body.
BOTTOM LEFT ONLY: the bear's detached short chubby brown arm raised in a friendly wave, palm toward the viewer, small cute paw pads and rounded cartoon digits. Complete round shoulder end at bottom right of the part, paw at top left.
BOTTOM RIGHT ONLY: a separate upright small bouquet of 3 coral tulips in folded ivory white paper with green leaves, held by ONE detached short brown bear arm, paw visibly grasping stems in front of bouquet. The round upper arm ends on the LEFT edge of this piece, with elbow pointing slightly down and hand to the RIGHT gripping the bouquet as in reference. Flowers point up and to the right. No body.
All four disconnected parts, clean alpha transparency, ready to rig in a game.
```

## Запрос для моргания

Входом послужил первый лист с прозрачным фоном.

```text
Use case: precise-object-edit. Make only one tiny change to image 1, the 2×2 transparent bear animation sprite sheet. Close BOTH eyes on the smiling bear head in the upper left quadrant for one animation blink, replacing the open eyes with happy gently closed curved dark eyelids. Keep the nose, brows, cheeks, smile, all features, position and silhouette of the face EXACTLY in place at pixel precision so the eyelids can be used as an animation overlay. Retain all other pixels unchanged, do not move or scale or re-render any part of the animal. All four parts must be identical to original except the closed eyes. Keep transparent background, no additional elements.
```

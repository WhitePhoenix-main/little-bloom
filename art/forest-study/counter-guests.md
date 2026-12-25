# Покупатели у прилавка

[Кадры Little Bloom и запись из браузера](../../qa/guests/REPORT.md) · [Четыре покупателя в ожидании](../../qa/guests/resting.png)

## Материалы владельца

В архиве Little_Bloom_Customers.zip находились [четыре портрета на прозрачном фоне](customers/customers.png), [границы и точки опоры](customers/customers.json) и [пример сцены](customers/counter-concept.png). В игре используются портреты и координаты. Пример сцены показывает расположение лапок и масштаб персонажей у стойки. В игре одновременно ждут до четырёх покупателей. У каждого своя карточка. Букеты собираются на одном общем подносе, второй доступен через улучшения.

[Упаковка портретов](../../tools/customer-atlas.mjs) сохраняет каждый прямоугольник в WebP с прозрачностью без изменения масштаба. Для повторной упаковки из корня проекта выполните `node tools/customer-atlas.mjs`. Готовые файлы входят в автономную сборку.

| Гость | Точка опоры внутри кадра в пикселях | Жест |
| --- | --- | --- |
| [Зайка](../../src/art/customer-bunny.webp) | 272, 614 | Машет одной лапкой дважды, второй раз ниже |
| [Енот](../../src/art/customer-raccoon.webp) | 272, 612 | Поочерёдно приподнимает лапки и переносит вес |
| [Мишка](../../src/art/customer-bear.webp) | 280, 567 | Опускает взгляд и кланяется с опорой на обе лапки |
| [Лея](../../src/art/customer-leya.webp) | 272, 567 | Подмигивает и складывает лапки под бантом |

## Анимация в игре

[Сборка персонажа](../../src/scene/guest.ts) переводит исходные координаты в систему прилавка. Масштаб `counter.guests.artScale` одинаковый у всех четырёх. Рисунок разворачивается в сторону середины лавки при смене места. [Одежда](../../src/scene/guest-clothes.ts) заканчивается за стойкой, а кончики лап видны поверх края.

[Зазоры у карточек](../../qa/guests/REPORT.md) учитывают направление рисунка. В `counter.framing.orderFit` первая величина в каждой паре относится к местам слева, вторая к местам справа. `before` и `own` задают отступы от точки опоры в единицах размера покупателя, `tip` задаёт длину указателя как долю ширины карточки. `balanceHeight` и `balanceRange` регулируют движение плеч при наклоне головы в единицах исходного рисунка.

Стойка скрывает ноги. [Расчёт шага](../../src/scene/guest-walk.ts) связывает перемещение вдоль неё с высотой плеч и наклоном корпуса. В каждой точке опоры скорость согласована с соседним шагом. Гость останавливается у подноса и начинает обратный путь из покоя. Для движения головы, ушей и кончиков ушей используется тот же шаг с разными задержками. При повороте экрана меняется длина пути в пикселях, а фаза шага сохраняется.

В [настройках походки](../../BALANCE.json) `counter.guests.walk` параметр `carry` задаёт долю скорости в момент опоры, `rise` и `sink` задают вертикальный ход, `sway` отвечает за перенос веса. Пара `plantPaws` определяет, на каком отрезке подхода лапки опускаются к стойке. При уходе `carryLift` поднимает узел банта вместе с обеими лапками. [Запись из игры](../../qa/guests/walk.mp4) показывает оба направления.

[Голова](../../src/scene/guest-face.ts) поворачивается у воротника. Чёлка, очки и головные уборы двигаются вместе с ней. [Взгляд и веки](../../src/scene/guest-features.ts) двигаются в границах глаз исходного портрета.

Для [подхода к прилавку](../../qa/guests/compare-turns.mp4) использованы [шесть исходных ракурсов](customers/arrival.png) каждого гостя со стороны другой щеки и [фронтальный портрет из игры](../../tools/customer-fronts.mjs). По ним [скрипт проекции](../../tools/customer-orbit.mjs) строит последовательность из 36 положений от портрета до профиля. [Описание сборки и запрос для исходного листа](customers/arrival.md). При ходьбе запястья двигаются вперёд и назад в противофазе. У стойки сначала поднимается ближняя лапка, затем дальняя. Её задняя и передняя части повторяют одно движение у плеча.

Для [разворота к выходу](../../qa/guests/compare-turns.mp4) ImageGen подготовил [по три основных ракурса](customers/turns.png) и [по четыре дополнительных](customers/inbetweens.png) по портретам из архива владельца. Сохранены [первый запрос](customers/turns.md) и [запрос на промежуточные ракурсы](customers/inbetweens.md). Команда `node tools/customer-turns.mjs` совмещает воротник с портретом и рассчитывает по 36 положений для входа и ухода. Для каждого персонажа создаётся одна текстура WebP из восьми рядов по девять кадров. Отражение применяется один раз ко всему покупателю в зависимости от стороны прилавка.

[Движение корпуса](../../src/scene/guest-turn.ts) рассчитывается от талии. [Код показа профиля](../../src/scene/guest-profile.ts) совмещает каждый рисунок с движущимся воротником. Голова, шея и одежда находятся в одном слое вплоть до края рукавов. Верхушки ушей следуют за шагом с запаздыванием. Ниже рукавов узкая полоса ткани продолжается до кромки прилавка. Узел банта движется вперёд по дуге вместе с запястьями. На дальней лапке постепенно сужается видимая часть пальцев.

[Ушки](../../src/scene/guest-ears.ts) используют тот же портрет. Для каждого уха задана линия над местом крепления. Она проходит выше чёлки, цветов или края берета. Вдоль линии координаты шерсти сохраняются при любом наклоне. Полосы рисунка немного перекрываются, чтобы при уменьшении на телефоне не просвечивал фон. У Зайки отдельно движется верхняя часть уха. Вторая линия изгиба следует за первой. В [игровой записи](../../qa/guests/ears.mp4) видно, как после прыжка кончики догоняют движение у основания.

У [бровей](../../src/scene/guest-brows.ts) сохранены разная длина и наклон с исходного рисунка. Под подвижной бровью исходный штрих закрыт градиентом в цвет шерсти. У Леи дальняя бровь скрыта беретом и оправой. Веки образуют общий контур, который ограничивает видимую часть белка и радужки. Ресницы движутся с верхним веком. При подмигивании и повороте головы всё движение глаз Леи остаётся внутри линз. [Запись из игры](../../qa/guests/eyes.mp4) показывает в том числе перевод взгляда с прилавка на цветы.

[Рот всех четырёх покупателей](../../src/scene/guest-mouth.ts) привязан к точке под носом на исходном листе. Мягкая заливка цвета шерсти закрывает прежнюю улыбку. Размеры левой и правой половин учитывают поворот мордочки. Уголки остаются на щеках, пока нижняя губа опускается, а язычок виден только внутри открытого рта. [Кадры до изменения](../../qa/guests/expressions-before-mouth.png) и [текущая мимика](../../qa/guests/expressions.png) сняты в Chrome.

[Движение](../../src/scene/guest-motion.ts) использует игровые часы. [У каждого гостя свой жест](../../qa/guests/greetings.mp4). За движение лапок, головы и плеч при входе отвечает [расчёт позы](../../src/scene/guest-greeting.ts). Параметры жестов находятся в `counter.guests.greetings`, координаты лапок в покое задаёт `counter.guests.paws` в [BALANCE.json](../../BALANCE.json).

[Ожидание](../../qa/guests/waiting.mp4) зависит от времени у стойки и оставшихся чаевых. У Зайки и Леи одна из лапок остаётся на дереве. Енот наклоняется к соседу, а Мишка вздыхает с опорой на обе лапки. [Код жестов](../../src/scene/guest-waiting.ts) смещает плечи отдельно от точек опоры. Край банта Леи исключён из контура пальцев, чтобы при наклоне к лапке он оставался на платье. Подкладка рукава Мишки перекрывает край шерсти и при поднятых плечах.

[Лапка](../../src/scene/guest-arms.ts) сохраняет весь сгиб и пальцы исходного рисунка. Два перекрывающихся участка одной текстуры поворачиваются и перемещаются вместе. Плечо проходит позади одежды, пальцы видны поверх неё. Одно и то же преобразование применяется к обоим участкам даже при повороте экрана. На [крупных планах из игры](../../qa/guests/compact-detail.png) видны приветствие и захват букета каждым гостем.

При [выдаче букета](../../qa/guests/joy.mp4) пальцы оказываются перед обёрткой ещё до того, как цветы поднимаются с подноса. Обе кисти продолжают брать текстуру из [листа своего персонажа](../../src/scene/guest-paint.ts). Узел банта расположен в точке (49, 91) на рисунке букета. Лапки охватывают бумагу с двух сторон от узла и следуют за его поворотом. Для покупателя справа учитывается зеркальное отражение персонажа. При наклоне букета [код движения](../../src/scene/guest-motion.ts) компенсирует сдвиг основания так, чтобы поворот происходил вокруг узла банта.

[Радость после получения букета](../../src/scene/guest-joy.ts) начинается в конце передачи. Зайка подпрыгивает, Енот подмигивает и показывает цветы, Мишка смеётся, Лея прижимает букет к щеке. Движения головы, плеч и букета синхронизированы с выражением мордочки. Темп и амплитуду каждого движения задают параметры `counter.guests.joy` в [BALANCE.json](../../BALANCE.json). [Сравнение с предыдущей версией](../../qa/guests/joy-compare.mp4).

## Архив прежней версии с раздельными текстурами

[Прежние приветствия](../../qa/guests/before-atlas.png) · [Прежняя мимика](../../qa/guests/expressions-before-atlas.png)

Встроенный ImageGen подготовил три листа по кадрам и портретам Little Bloom. [Исходники и полные запросы](guest-textures/README.md). В предоставленном ролике Cooking Madness изучались жесты, вход сбоку и силуэты у стойки.

Команда `node tools/guest-textures.mjs` из корня проекта позволяет заново собрать архивные атласы из исходников. [Скрипт](../../tools/guest-textures.mjs) упаковывает детали и области носа и улыбки с прежних портретов в Chrome. На каждого гостя получается один WebP размером 672 × 704 с сохранением прозрачности и качеством 0,93.

[Зайка](../../src/art/visitor-bunny.webp) · [Енот](../../src/art/visitor-raccoon.webp) · [Мишка](../../src/art/visitor-bear.webp) · [Лея](../../src/art/visitor-lea.webp)

[Координаты](../../src/art/guest-parts.json) были общими для четырёх персонажей. Область верхней части пиджака находится внутри рукава. Зайка и Лея используют одно и то же место на разных листах для поднятой лапки и очков.

## Архив первой версии

Встроенный ImageGen создал лист из четырёх персонажей на прозрачном фоне. Образец рисовки — [портрет мишки у Лесной лавки](../../src/art/bear.webp). У каждого покупателя свободны обе лапки. Нижний край одежды уходит за столешницу.

В Chrome через Canvas из исходного листа 1086 × 1448 вырезаны четыре области и уменьшены с сохранением пропорций. Сохранены WebP с прозрачностью, качество 0,91. Координаты отсчитаны от левого верхнего угла листа.

| Гость | Начало области, x и y | Размер на листе | Размер в файле |
|---|---|---|---|
| [Зайка](../../src/art/guest-bunny.webp) | 61, 2 | 424 × 712 | 288 × 484 |
| [Енот](../../src/art/guest-raccoon.webp) | 546, 123 | 514 × 591 | 351 × 404 |
| [Мишка](../../src/art/guest-bear.webp) | 34, 782 | 484 × 651 | 318 × 428 |
| [Лея](../../src/art/guest-lea.webp) | 586, 723 | 432 × 710 | 294 × 484 |

## Запрос для листа

```text
Use case: stylized-concept.
Create a 2 by 2 transparent game character sprite sheet with four original portrait sprites of friendly animal customers at a woodland flower shop. Use input image 1 as the EXACT rendering and character style reference, matching the smooth airbrushed volumes, warm rim light from the upper left, restrained painted fur detailing, cute proportions and large glossy expressive eyes with tiny white gleams of the brown bear. All characters are different customers, not shopkeepers. No aprons.
Strict layout: an upright portrait-format sheet, two equal rows by two equal columns. In EACH cell one complete isolated animal bust, FRONTAL view, facing and looking straight into the camera at eye level. Show from the very top of the ears down to the waist. End each bust with a level horizontal cut across the waist just BELOW its two little arms. All four have the same scale of oversize round head and small upper torso, gentle welcoming smile, bright OPEN eyes and direct eye contact with viewer, and exactly TWO small rounded fluffy front paws raised slightly apart at the lower chest facing each other ready to receive flowers. Keep both paws on each animal fully in frame, empty with a small gap between paws, naturally attached to shoulders, smooth rounded shape. No objects in paws. No waving, no human fingers, no legs or feet. Keep ALL ears complete. Empty transparent gutters between sprites vertically and horizontally. No overlap. Leave narrow empty transparent margins on all sides.
TOP LEFT: a warm cream bunny with natural upright pink-lined ears, chestnut eyes, a tiny forelock, coral red neckerchief with a small yellow daisy fastener and a golden ochre waistcoat.
TOP RIGHT: a silver-grey raccoon with little round ears, dark mask markings, white cheeks, a tiny spiky silver forelock, an ocean teal scarf and light saffron suspenders.
BOTTOM LEFT: a younger cinnamon brown bear cub customer, soft large round ears, light tan muzzle, little tuft of hair, wearing denim blue dungarees over a butter yellow shirt. No apron.
BOTTOM RIGHT: a snow white rabbit girl with pink-lined upright ears, pretty satin raspberry pink bow at the base of one ear, expressive blue eyes, a violet dress with white scalloped collar.
Professional 2.5D hand-painted casual game illustration. Simple softly shaded shapes, vibrant saturated colors, crisp clean silhouettes, bright cheerful warmth, readable when small. Genuinely transparent alpha background. Nothing else. No floor, shadow on ground, scenery, counter, furniture, props, panels, letters, grid lines, outlines or sticker borders.
```

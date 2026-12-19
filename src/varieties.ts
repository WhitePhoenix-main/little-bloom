import { tr } from './i18n'
import { genes, greenhouse } from './nursery'
type Label = [string, string]
const labels: Label[] = [
  ['Лютик', 'Buttercup'],
  ['Лимонка', 'Lemon Drop'],
  ['Мак', 'Poppy'],
  ['Сакура', 'Cherry Blossom'],
  ['Лазурь', 'Azure'],
  ['Незабудка', 'Forget-me-not'],
  ['Черничка', 'Blueberry'],
  ['Лунная роса', 'Moon Dew'],
  ['Медовая чаша', 'Honeycup'],
  ['Лимонный лёд', 'Lemon Ice'],
  ['Кораллик', 'Coral Bell'],
  ['Розовый иней', 'Rose Frost'],
  ['Синяя птица', 'Bluebird'],
  ['Капель', 'Dewdrop'],
  ['Сливовый шёлк', 'Plum Silk'],
  ['Аметист', 'Amethyst'],
  ['Подсолнух', 'Sunflower'],
  ['Искра', 'Spark'],
  ['Алый закат', 'Scarlet Sunset'],
  ['Северная роза', 'Polar Rose'],
  ['Морская звезда', 'Sea Star'],
  ['Снежинка', 'Snowflake'],
  ['Лунная астра', 'Moon Aster'],
  ['Звездоцвет', 'Starbloom'],
]
const notes: Label[] = [
  ['Буся принесла его с Ромашкового луга.', 'Busya brought it from Daisy Meadow.'],
  ['На рассвете бледнеет до цвета лимонада.', 'Turns pale as lemonade at dawn.'],
  ['Краской из лепестков енот рисует маяки.', 'Raccoon paints lighthouses with its petals.'],
  ['Ветер кружит лепестки в вишнёвом саду.', 'Its petals swirl over the cherry trees.'],
  ['Синие лепестки пахнут тёплыми вафлями.', 'Blue petals with a warm waffle scent.'],
  ['Утята прячут в ней бирюзовые камешки.', 'Ducklings hide turquoise pebbles here.'],
  ['Её часто путают с начинкой для пирога.', 'Often mistaken for pie filling.'],
  ['В середине мерцает осколок луны.', 'A tiny moon shard shines in the centre.'],
  ['Шмели прилетают сюда завтракать.', 'A favourite breakfast stop for bees.'],
  ['В чашечке даже летом хрустит льдинка.', 'A sliver of ice rattles inside, even in summer.'],
  ['Цвет парусов с лесной пристани.', 'The colour of sails at the forest dock.'],
  ['Первый снег всегда тает на нём последним.', 'Always the last to lose its cap of snow.'],
  ['Лепестки складываются, как крылья.', 'Its petals fold like wings.'],
  ['Собирает утреннюю росу для синичек.', 'Holds morning dew for little birds.'],
  ['Вечером темнеет до цвета спелой сливы.', 'Deepens to ripe plum as dusk falls.'],
  ['Огранка серединки видна даже в сумерках.', 'Its facets sparkle even at dusk.'],
  ['Считает солнечные часы на тыквенной грядке.', 'Keeps time among the pumpkins.'],
  ['Пчёлы видят его с другого берега.', 'Bees spot this one from across the lake.'],
  ['Раскрывает лучи, когда солнце садится.', 'Spreads its rays at sunset.'],
  ['Любит морозные узоры на стекле.', 'Loves the frost patterns on the glass.'],
  ['Растёт у самых брызг прибоя.', 'Grows at the edge of the surf.'],
  ['Летом напоминает о зимних каникулах.', 'A reminder of snowy holidays in summer.'],
  ['Светлячки слетаются на медовый запах.', 'Fireflies gather around its honey scent.'],
  ['В мятных кристаллах отражаются созвездия.', 'Constellations shine in the mint crystals.'],
]
export const variety = (id: number) => tr(...labels[id])
export const note = (id: number) => tr(...notes[id])
export const traitName = (k: number) => [tr('Форма', 'Shape'), tr('Цвет', 'Colour'), tr('Аромат', 'Scent')][k]
export function details(id: number) {
  const [s, c, a] = genes(id)
  return [
    [tr('Круг', 'Round'), tr('Чаша', 'Cup'), tr('Звезда', 'Star')][s],
    [tr('Золото', 'Gold'), tr('Коралл', 'Coral'), tr('Небо', 'Sky'), tr('Фиалка', 'Violet')][c],
    [tr('Мёд', 'Honey'), tr('Мята', 'Mint')][a],
  ]
}

const petals = ['#ffbf29', '#ff6275', '#47bcf4', '#a474ee']
export function blossom(id: number) {
  const [s, c, a] = genes(id)
  const n = s === 0 ? 7 : 9
  const shape =
    s === 0 ? '<ellipse cx="24" cy="12" rx="7.5" ry="10"/>' : '<path d="M24 1Q36 17 24 24Q12 17 24 1Z"/>'
  const head =
    s === 1
      ? '<path d="M5 8Q16 10 18 15Q22 6 24 4Q29 9 31 16Q38 9 43 8Q45 40 24 40Q3 40 5 8Z"/><path d="M6 14Q24 22 32 38M42 14Q26 20 18 37" stroke="#fff9" stroke-width="2" fill="none"/>'
      : Array.from(
          { length: n },
          (_, i) => '<g transform="rotate(' + (i * 360) / n + ' 24 24)">' + shape + '</g>',
        ).join('')
  return (
    '<svg class="bloom-icon" viewBox="0 0 48 48" aria-hidden="true"><g fill="' +
    petals[c] +
    '" stroke="#823b3440" stroke-width="1">' +
    head +
    '</g><g transform="translate(0 ' +
    (s === 1 ? -2 : 0) +
    ')" stroke-width="2">' +
    (a
      ? '<path d="M24 12 35 24 24 36 13 24Z" fill="#6ef4cd" stroke="#28887b"/>'
      : '<circle cx="24" cy="24" r="10" fill="#ffdb4f" stroke="#cc772b"/>') +
    '<ellipse cx="21" cy="21" rx="3.3" ry="2.1" fill="#fff9d9"/></g></svg>'
  )
}

const tales = [
  [
    'Венок для зайки',
    'Bunny’s wreath',
    'Зайка сплетёт венок для сестры. Она любит цветы с запахом мёда.',
    'Bunny is weaving a wreath for his sister. She loves honey scents.',
    'Первая петелька|Шёлковый узел|Ушки в цветах|Лента для сестры|Примерка у ручья',
    'First loop|Silk knot|Flowery ears|Sister’s ribbon|Streamside fitting',
  ],
  [
    'Краски енота',
    'Raccoon’s paints',
    'Енот пишет картину на стене лавки. Каждая краска начинается с лепестка.',
    'Raccoon is painting a mural. Each colour starts with a petal.',
    'Набросок|Отражение|Рамка из листьев|Тени под клёном|Открытие выставки',
    'Sketch|Reflections|Leaf border|Maple shadows|Opening night',
  ],
  [
    'Семейный чай',
    'Family tea',
    'Мишка ищет похожие друг на друга цветы для семейного сервиза.',
    'Little Bear wants matching flowers for a family tea set.',
    'Блюдце|Чайник|Фарфоровая пара|Гости на веранде|Общий стол',
    'Saucer|Teapot|Porcelain pair|Guests on the porch|Family table',
  ],
  [
    'Почта у озера',
    'Lake mail',
    'Почтальон передаёт цветы с одной лодки на другую. Продолжите эстафету.',
    'The postman passes flowers between boats. Keep the relay going.',
    'Первая лодка|Письмо с пристани|Через заводь|Остров чаек|Последний паром',
    'First boat|Dock letter|Across the bay|Gull Island|Last ferry',
  ],
  [
    'Солнечные часы',
    'Sundial',
    'Полевые часы меняют подсветку стола. Следите за очередью признаков.',
    'A sundial changes the light on the bench. Follow the rotating traits.',
    'Рассвет|Утренняя тень|Полдень|Косой луч|Золотой час',
    'Dawn|Morning shade|Noon|Slanting light|Golden hour',
  ],
  [
    'Свадьба у мельницы',
    'Mill wedding',
    'Два шмеля женятся у мельницы. Им нужны букеты для всех гостей.',
    'Two bumblebees are getting married. Make bouquets for the guests.',
    'Приглашения|Петлички|Арка|Букет невесты|Танец под дождём',
    'Invitations|Buttonholes|Arch|Bridal bouquet|Rain dance',
  ],
  [
    'Лесные бусы',
    'Forest beads',
    'Белочка нанизывает на нить бутоны. Каждый должен напоминать соседний.',
    'Squirrel strings buds on a thread. Each one should resemble its neighbour.',
    'Первая бусина|Медная нить|Янтарь|Подвеска|Ожерелье',
    'First bead|Copper thread|Amber|Pendant|Necklace',
  ],
  [
    'Яблочная ярмарка',
    'Apple fair',
    'Барсук меняет узоры на лотках вслед за солнцем. Помогите ему выдержать стиль.',
    'Badger changes his stall with the light. Help him keep the style consistent.',
    'У ворот|Яблочная лавка|Карусель|Цветочные весы|Праздничная площадь',
    'At the gate|Apple stall|Carousel|Flower scales|Market square',
  ],
  [
    'Маяк для утят',
    'Duckling beacon',
    'Утята сбились с пути в тумане. Проложите цепочку цветочных огней.',
    'Ducklings are lost in the mist. Light a chain of flower beacons.',
    'Первый луч|Жёлтый буй|Камыши|Помост|Все дома',
    'First ray|Yellow buoy|Reeds|Landing|Home safe',
  ],
  [
    'Домик на ветвях',
    'Tree house',
    'Синички украшают гнёзда цветами одного семейства. Передавайте им новые бутоны.',
    'The birds want related flowers in their nests. Pass each new bud along.',
    'У корней|Лестница|Нижняя ветка|Окошко|Гнездо у неба',
    'Roots|Ladder|Low branch|Window|Sky nest',
  ],
  [
    'Ночная регата',
    'Night regatta',
    'Капитан ведёт лодки мимо фонариков. Помогите украсить паруса до старта.',
    'The captain guides the boats past the lanterns. Decorate their sails.',
    'Вымпелы|Фонари|Стартовая лента|Большой парус|Кубок капитана',
    'Pennants|Lanterns|Start ribbon|Mainsail|Captain’s cup',
  ],
  [
    'Бал светлячков',
    'Firefly ball',
    'Буся собирает цветы для бала. Завершите узор из живых огней под куполом.',
    'Busya needs flowers for the ball. Finish the pattern of living lights.',
    'Звёздный вход|Лунная дорожка|Круг танца|Крылья Буси|Сияющий купол',
    'Star gate|Moon path|Dance circle|Busya’s wings|Glowing dome',
  ],
]
export const tale = (i: number) => tr(tales[i][0], tales[i][1])
export const letter = (i: number) => tr(tales[i][2], tales[i][3])
export function orderName(i: number) {
  const n = greenhouse.tasksPerStory,
    t = tales[Math.floor(i / n)]
  return tr(t[4], t[5]).split('|')[i % n]
}
const gifts: Label[] = [
  ['Ромашка на горшке', 'Daisy emblem'],
  ['Садовые инструменты', 'Garden tools'],
  ['Божьи коровки', 'Ladybirds'],
  ['Цветущий плющ', 'Flowering ivy'],
  ['Узор на горшках', 'Painted pots'],
  ['Мятная лейка', 'Mint watering can'],
  ['Клетчатая дорожка', 'Checked runner'],
  ['Солнечные плоды', 'Sun fruit'],
  ['Парные фонарики', 'Twin lanterns'],
  ['Золотая кайма', 'Gold trim'],
  ['Гирлянда огоньков', 'String lights'],
  ['Крылатая медаль', 'Winged medal'],
]
export const rewardName = (i: number) => tr(...gifts[i])

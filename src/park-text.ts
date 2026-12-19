import { tr } from './i18n'
import { parks, seasonOf, type Metric } from './park-levels'
import { faces } from './mail-text'
export const parkTitle = () => tr('Парк четырёх сезонов', 'Four Seasons Park')
export const seasons = (s: number) => tr('Весна|Лето|Осень|Зима', 'Spring|Summer|Autumn|Winter').split('|')[s]
export const district = (i: number) => tr(...parks[i].title)
export const seasonName = (i: number) => seasons(seasonOf(i))
export const quest = (b: number) => tr('Проект ', 'Design ') + (b ? 'B' : 'A')
export const feature = (i: number) =>
  tr(
    'Ластик|Дорожка|Клумба|Дерево|Скамейка|Пруд|Фонарь|Чайная|Мост|Фонтан|Улей|Перенос',
    'Eraser|Path|Flowers|Tree|Bench|Pond|Lamp|Tea room|Bridge|Fountain|Hive|Move',
  ).split('|')[i]
export const palette = (s: number) => tr('Коралл|Мята|Сирень', 'Coral|Mint|Lilac').split('|')[s]
export const visitors = (i: number, b: number) => faces[(i + b + 2) % 3]
const requests: [string, string][] = [
  [
    'Я впервые в парке! Пусть от входа к воротам меня ведут цветы.',
    'It’s my first visit! Let flowers lead the way to the gate.',
  ],
  [
    'Хочется поговорить с другом через дорожку, под деревьями.',
    'I want to sit across the path from my friend, under the trees.',
  ],
  [
    'Отдохнём в тени. Если рядом будут цветы, тем лучше.',
    'Let’s rest in the shade. I’d love a hint of flowers, too.',
  ],
  [
    'У сирени над прудом собираются бабочки. Посадим клумбы у воды?',
    'Butterflies gather near the pond. Give them flowers by the water.',
  ],
  [
    'Двум пчелиным семьям нужны лужайки. Ульи могут делить цветы.',
    'Two bee families need a home. They can share their flowers.',
  ],
  [
    'Посидим у цветочной ленты. Пусть рядом поселятся пчёлы.',
    'I’d love a seat by a ribbon of flowers, with bees nearby.',
  ],
  [
    'Проведи меня к обоим выходам мимо цветущих берегов.',
    'Take me past the riverside flowers on my way to both exits.',
  ],
  [
    'Наши пасечники хотят ходить друг к другу по разным мостам.',
    'Our beekeepers would love a choice of bridges to cross.',
  ],
  ['Жара! Хочу отдохнуть у воды в тени деревьев.', 'It’s hot! I’d like to rest by the water in the shade.'],
  [
    'Добавим к реке два пруда и устроим прохладную прогулку.',
    'Let’s add two ponds to the river for a refreshing stroll.',
  ],
  [
    'После чаепития хочется поболтать, глядя друг на друга.',
    'After tea, let’s sit facing each other and have a chat.',
  ],
  [
    'Откроем две чайные. Пахнет цветами, а вечером зажгутся огни.',
    'Two tea rooms, fragrant flowers and lights for the evening.',
  ],
  [
    'Послушаем фонтан со скамеек. К нему нужно подойти с трёх сторон.',
    'Let’s sit and hear the fountain. Leave paths on three sides.',
  ],
  [
    'Хочу обойти фонтан по кругу, а потом заглянуть на чай.',
    'I’d like to walk around the fountain, then stop for tea.',
  ],
  [
    'После двух переправ нас ждёт чай и отдых у воды.',
    'After two crossings I’d like tea and a seat by the water.',
  ],
  [
    'Проложи три переправы, чтобы можно было выбирать путь к пасеке.',
    'Build three crossings so we can take different routes to the hives.',
  ],
  [
    'Хочу пройти по прямой аллее среди разноцветных крон.',
    'I’d love a straight avenue with a canopy of many colours.',
  ],
  [
    'Пусть деревья стоят группами, а под ними будут скамейки.',
    'Plant trees in groups with seats in their shade.',
  ],
  [
    'Ярмарка груш! Нужны две чайные с садом и местами для гостей.',
    'It’s the pear fair! Give both tea rooms an orchard and seats.',
  ],
  [
    'Привези три улья в рощу. Для них нужна сплошная полоса цветов.',
    'Bring three hives to the grove and plant flowers together.',
  ],
  ['Пора зажигать фонари у двух переправ через реку.', 'Time to light the riverside on a two-bridge walk.'],
  ['Хочу увидеть отражения огней в пруду со скамейки.', 'Let’s watch the lights in the pond from a bench.'],
  [
    'Соберём друзей вокруг фонтана. Нужны две пары скамеек.',
    'Let’s meet around the fountain. We’ll need two pairs of benches.',
  ],
  [
    'На двух площадях бьют фонтаны. Хочется согреться чаем.',
    'Fountains play in both squares. Let’s find a warm tea room.',
  ],
  [
    'Устрой вечернюю прогулку под заснеженными кронами.',
    'Give us an evening walk under snow-covered branches.',
  ],
  [
    'Длинная аллея и скамейки в свете фонарей. Можно остаться до вечера!',
    'A long avenue and seats in the lamplight. We could stay till dusk!',
  ],
  [
    'На льду мерцают огни. Где сесть, чтобы разглядеть их поближе?',
    'Lights shimmer on the ice. Where could we sit for a closer look?',
  ],
  [
    'Разбудим заснеженный сад клумбами на берегу и домиками для пчёл.',
    'Wake up the snowy garden with waterside flowers and bee houses.',
  ],
  [
    'Почтальонам нужны три тёплые остановки и освещённые развилки.',
    'Give our postal crew three warm stops and well-lit paths.',
  ],
  [
    'От большой площади к воротам проведём две прямые аллеи.',
    'Let’s lead two straight avenues out from the big square.',
  ],
  [
    'По обоим берегам пойдут гости. Пусть им светят огни чайных.',
    'Visitors are coming from both banks. Show them the lights of the tea rooms.',
  ],
  [
    'Обойдём фонтан, перейдём по мостам и встретим сияние у воды.',
    'Let’s circle the fountain, cross the bridges and see the aurora by the water.',
  ],
]
export const wish = (i: number, b: number) => tr(...requests[i * 2 + b])
// A short counter label and the exact local condition used by the inspector.
const metrics: Record<Metric, [string, string, string, string]> = {
  beds: ['Клумбы', 'Beds', 'Рядом с дорожкой или воротами по стороне.', 'Share an edge with a path or gate.'],
  seats: [
    'Скамейки',
    'Benches',
    'Поверните коврик к дорожке или воротам вплотную.',
    'Face the mat towards an adjacent path or gate.',
  ],
  trees: ['Деревья', 'Trees', 'По стороне от дорожки или ворот.', 'Beside a path or gate, along an edge.'],
  hues: [
    'Цвета клумб',
    'Bed colours',
    'Меняйте цвет клумб у пути. Каждый цвет считается один раз.',
    'Vary beds along the path. Each colour counts once.',
  ],
  colours: [
    'Цвета крон',
    'Tree colours',
    'Разные варианты деревьев у пути. Выберите цвет под палитрой.',
    'Use different tree styles along the path. Tap a swatch.',
  ],
  garden: [
    'Цветник',
    'Border',
    'Клумба у пути рядом с другой клумбой.',
    'A roadside bed next to another flower bed.',
  ],
  grove: ['Роща', 'Grove', 'Дерево у пути рядом с другим деревом.', 'A roadside tree next to another tree.'],
  shade: ['В тени', 'Shade', 'Скамейка у пути рядом с деревом.', 'A usable bench next to a tree.'],
  perfume: ['У цветов', 'Fragrance', 'Скамейка у пути рядом с клумбой.', 'A usable bench next to flowers.'],
  view: ['У воды', 'Waterside', 'Скамейка у пути рядом с водой.', 'A usable bench next to water.'],
  shore: [
    'Цветы у воды',
    'Water garden',
    'Клумба у пути рядом с водой.',
    'A roadside flower bed next to water.',
  ],
  hives: [
    'Пасеки',
    'Apiaries',
    'Улей у пути рядом с двумя или более клумбами. Клумбы можно делить.',
    'A hive by a path with at least two nearby beds. Hives can share beds.',
  ],
  tea: [
    'Чайные',
    'Tea rooms',
    'Коврик смотрит на соседнюю дорожку или ворота.',
    'Face the mat towards an adjacent path or gate.',
  ],
  picnic: [
    'У чайной',
    'Tea seats',
    'Скамейка у пути не дальше двух клеток от работающей чайной.',
    'Usable seats within two squares of an open tea room.',
  ],
  orchard: [
    'Сад у чайной',
    'Orchard',
    'Дерево у пути не дальше двух клеток от чайной с доступом.',
    'Roadside trees within two squares of an open tea room.',
  ],
  lakes: [
    'Пруды',
    'Ponds',
    'Пруд у дорожки или ворот. Река и фонтан не считаются прудами.',
    'A pond beside a path or gate. Rivers and fountains are separate.',
  ],
  cool: [
    'Прохлада',
    'Cool paths',
    'Клетка дорожки или моста рядом с водой.',
    'A path or bridge tile next to water.',
  ],
  lamps: [
    'Фонари',
    'Lamps',
    'Ставьте фонари по стороне от дорожек или ворот.',
    'Place lamps along the edge of a path or gate.',
  ],
  lit: [
    'Светлый путь',
    'Lit path',
    'Клетка пути или моста рядом с фонарём у пути. Ворота не считаются.',
    'Path or bridge tiles near a roadside lamp. Gates do not count.',
  ],
  warm: [
    'Под огнями',
    'Lit seats',
    'Скамейка у пути рядом с фонарём, который стоит у пути.',
    'A usable bench next to a roadside lamp.',
  ],
  winter: [
    'Кроны в свете',
    'Lit trees',
    'Дерево у пути рядом с фонарём у пути.',
    'A roadside tree next to a roadside lamp.',
  ],
  beacons: ['Огни у воды', 'Reflections', 'Фонарь у пути рядом с водой.', 'A roadside lamp next to water.'],
  plaza: [
    'Площади',
    'Squares',
    'Путь примыкает к фонтану хотя бы с трёх сторон.',
    'A fountain with paths on at least three sides.',
  ],
  bridges: [
    'Мосты',
    'Bridges',
    'Поставьте мост на реке и подведите дорожки к обоим концам настила.',
    'Place a bridge on a river and connect paths to both ends.',
  ],
  pair: [
    'Пары скамеек',
    'Face to face',
    'Две скамейки смотрят друг на друга через одну клетку пути.',
    'Two benches facing one another across a single path tile.',
  ],
  ring: [
    'Круг у фонтана',
    'Loop',
    'Замкните кольцо дорожек вокруг фонтана. В углах дорожки тоже нужны.',
    'Enclose a fountain in a loop of paths. Fill the corners too.',
  ],
  avenue: [
    'Аллеи',
    'Avenues',
    'Четыре и более клеток прямого пути в ряд, включая ворота. Вся прямая считается один раз.',
    'At least four straight path tiles in a row, including gates. Each straight counts once.',
  ],
  junction: [
    'Развилки',
    'Junctions',
    'Клетка пути с тремя или четырьмя выходами.',
    'A path tile with three or four connected neighbours.',
  ],
}
export const label = (k: Metric) => tr(metrics[k][0], metrics[k][1])
export const explain = (k: Metric) => tr(metrics[k][2], metrics[k][3])
export const toolsFor: Record<Metric, number[]> = {
  beds: [2],
  trees: [3],
  seats: [4],
  hues: [2],
  garden: [2],
  shade: [4, 3],
  shore: [2, 5],
  hives: [10, 2],
  grove: [3],
  view: [4, 5],
  tea: [7],
  picnic: [4, 7],
  cool: [5, 1],
  lamps: [6],
  lit: [6, 1],
  plaza: [9, 1],
  bridges: [8, 1],
  pair: [4],
  ring: [9, 1],
  avenue: [1],
  warm: [4, 6],
  colours: [3],
  orchard: [3, 7],
  junction: [1],
  lakes: [5],
  beacons: [6, 5],
  perfume: [4, 2],
  winter: [3, 6],
}

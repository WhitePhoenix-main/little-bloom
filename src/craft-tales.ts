import { tr } from './i18n'

type Line = [ru: string, en: string]
type Fork = {
  label: Line
  wish: Line
  start: Line
  change: Line
  resolution: Line
  fair: Line
  goodbye: Line
}
type Tale = {
  hero: Line
  title: Line
  intro: Line
  question: Line
  // The visitor is the previous artisan. Lea stays for her own fourth order too.
  visit: [Line, Line]
  trouble: Line
  forks: [Fork, Fork]
}

const tales: Tale[] = [
  {
    hero: ['Лея', 'Lea'],
    title: ['За калиткой', 'Beyond the gate'],
    intro: [
      'Уже неделю киваю соседям из сада. А как их зовут, спросить стесняюсь.',
      'I’ve been waving at my neighbours all week. I’m too shy to ask their names.',
    ],
    question: [
      'Пригласить всех в сад или самой пойти знакомиться? Ой, у меня уже уши порозовели!',
      'Should I invite everyone over or go and say hello? Oh, my ears are turning pink!',
    ],
    visit: [
      [
        'Под аркой познакомились два шмеля. А теперь вместе плетут венок!',
        'Two bumblebees just met under the arch. Now they’re weaving a wreath together!',
      ],
      [
        'Подпишу каждый букет. Вдруг кто-то стесняется спросить, как меня зовут?',
        'I’ll tuck a note into each bouquet. Someone else might be too shy to ask my name.',
      ],
    ],
    trouble: [
      'У калитки кто-то ждёт меня с цветами. От волнения я даже забыла, как здороваться!',
      'Someone’s at the gate with flowers for me. Oh dear, how do you say hello again?',
    ],
    forks: [
      {
        label: ['Венки на арках', 'Garden wreaths'],
        wish: [
          'Повешу на арки венки. По ним соседи найдут дорогу в мой сад.',
          'I’ll hang wreaths on the arches to lead my neighbours to the garden.',
        ],
        start: [
          'Одну ромашку из венка заложу за ухо. Пусть гости сразу видят, кто их встречает.',
          'I’ll tuck a daisy from the wreath behind my ear so everyone can spot their host.',
        ],
        change: [
          'Под первой аркой уже играют в прятки. Попросили ещё венок. Спрятать в нём хвост!',
          'They’re playing hide-and-seek by the arch. One more wreath to hide a tail in!',
        ],
        resolution: [
          'Я шевельнула ушами, гость махнул беретом. Так и здороваемся теперь под аркой!',
          'I wiggled my ears. He waved his beret. That’s how we say hello under the arch now!',
        ],
        fair: [
          'Украсим венками вход на ярмарку. Я встречу гостей. Смотри, как ловко шевелятся уши!',
          'Let’s put wreaths at the fair gates. I’ll welcome everyone. Watch these ears go!',
        ],
        goodbye: [
          'Ни разу сегодня не прошла под аркой без объятий. А ведь я никого здесь не знала!',
          'A hug every time I walked under an arch today. To think I didn’t know a soul here!',
        ],
      },
      {
        label: ['Букеты соседям', 'Doorstep bouquets'],
        wish: [
          'Навещу каждого соседа с букетом. Вдруг кто-нибудь позовёт на чай?',
          'I’ll take a bouquet to every neighbour. Maybe someone will invite me in for tea?',
        ],
        start: [
          'До первой двери семь прыжков. Букет под мышку, ушки торчком… Иду!',
          'Seven hops to the first door. Bouquet tucked under my arm, ears up… Here goes!',
        ],
        change: [
          'Сказала «Я Лея» так тихо, что меня назвали Лилией. Зато букету обрадовались!',
          'I said “I’m Lea” so softly they called me Lily. They loved the bouquet though!',
        ],
        resolution: [
          'У нас с гостем одинаковые букеты! Как же мы хохотали! Кстати, его зовут Руди.',
          'We handed each other identical bouquets and burst out laughing! His name is Rudy.',
        ],
        fair: [
          'Отнесу букеты всем, кто впервые на ярмарке. Своё имя теперь говорю громко и чётко!',
          'I’ll take bouquets to everyone new at the fair. I say my name loud and clear now!',
        ],
        goodbye: [
          'Пока разносила букеты, меня семь раз позвали на чай. Пойдём со мной?',
          'Seven invitations to tea just from handing out bouquets. Will you come with me?',
        ],
      },
    ],
  },
  {
    hero: ['Руди', 'Rudy'],
    title: ['Чья это лапка?', 'Whose little print?'],
    intro: [
      'Опять нарисовал маяк. Хочу устроить выставку, а на всех картинах одно и то же!',
      'Another lighthouse. I want to put on a show, but all my paintings look the same!',
    ],
    question: [
      'А что, если дать каждому соседу что-нибудь дорисовать? С чего начнём?',
      'What if every neighbour added something to my pictures? Where shall we start?',
    ],
    visit: [
      [
        'Руди нарисовал нашу арку. Отнесу ему венок, пусть и у него дверь расцветёт!',
        'Rudy painted our arch. I’ll take him a wreath so his door can look just as lovely.',
      ],
      [
        'Руди прислал мне рисунок. Соберём букет точь-в-точь как на картинке и отнесём ему?',
        'Rudy sent me a drawing. Let’s take him a bouquet just like the one in his picture.',
      ],
    ],
    trouble: [
      'А это что за крошечный след в углу? И ещё один… Чья же это лапка?',
      'What’s this tiny print in the corner? And another one… Who left them?',
    ],
    forks: [
      {
        label: ['Открытки', 'Postcards'],
        wish: [
          'Отправлю соседям открытки с половинкой рисунка. Пусть дорисуют и пришлют обратно.',
          'I’ll post half a picture to each neighbour. They can finish it and write back.',
        ],
        start: [
          'Слева на открытке маяк. А справа… Вот бы заглянуть в почтовый ящик завтра!',
          'A lighthouse on the left. On the right… Oh, to peek inside tomorrow’s mailbox!',
        ],
        change: [
          'Лея вернула открытку. Маяк теперь торчит из головы кита, как фонтан!',
          'Lea sent her card back. My lighthouse is spouting from the top of a whale!',
        ],
        resolution: [
          'За открыткой приплыл утёнок, а на лапках краска! Выдам художнику личную кисть.',
          'A duckling swam over for a card. Paint on both feet! This artist deserves a brush.',
        ],
        fair: [
          'На ярмарке нарисую гостя на открытке. А на обороте он нарисует меня!',
          'I’ll draw each visitor to the fair on a postcard. They’ll draw me on the back!',
        ],
        goodbye: [
          'Знаешь, как утёнок нарисовал меня на открытке? Огромный берет и две лапки.',
          'Guess how the duckling drew me on his card. One enormous beret and two little feet.',
        ],
      },
      {
        label: ['Узоры на стене', 'Wall patterns'],
        wish: [
          'Начну узор на стене лавки. Оставлю прохожим краску и кисточки.',
          'I’ll start a pattern on the shop wall and leave paints and brushes for passers-by.',
        ],
        start: [
          'Первый завиток сделаю алым, как мак из оранжереи. Кому передать кисть?',
          'One curl as red as a poppy from the greenhouse. Who wants the brush next?',
        ],
        change: [
          'К завитку пририсовали полоски. Ба, мой хвост! Разве он такой пушистый?',
          'Someone put stripes on my curl. Hang on, that’s my tail! Is it really that fluffy?',
        ],
        resolution: [
          'Застал утёнка по колено в краске. Доверю ему всю кайму вдоль стены!',
          'Caught a duckling knee-deep in paint. He’s in charge of the whole border now!',
        ],
        fair: [
          'На ярмарке утёнок покажет, как рисовать лапками. Запасёмся краской!',
          'Our duckling’s teaching foot painting at the fair. We’ll need plenty of paint!',
        ],
        goodbye: [
          'Видишь, к концу стены следы становятся крупнее? Пока мы рисовали, художник подрос!',
          'See how the prints get bigger along the wall? The little artist grew as we painted!',
        ],
      },
    ],
  },
  {
    hero: ['Ника', 'Nika'],
    title: ['Танец ветра', 'Wind dance'],
    intro: [
      'Мой друг ни минуты не сидит на месте. Вот и сейчас утащил мою выкройку!',
      'My friend can’t sit still for a second. There he goes with my sewing pattern!',
    ],
    question: [
      'Мой друг ветер чудесно танцует. Как бы показать его танец всей улице?',
      'My friend the wind is a fine dancer. How can we show the street his dance?',
    ],
    visit: [
      [
        'Ника пришила к моей открытке крошечный карман. Нарисую для него целую семью мышей!',
        'Nika sewed a pocket on my card. I’ll draw a whole family of mice to fit!',
      ],
      [
        'Ника печатает мой узор на ткани. Обменяю краску на берет для утёнка!',
        'Nika’s printing my pattern on cloth. I’ll trade paint for a duckling-sized beret!',
      ],
    ],
    trouble: [
      'Зрители расселись, а ветер уснул! Придётся выйти первой. Ох, как коленки дрожат…',
      'A full house and the wind’s asleep! I’ll go first. My knees are wobbling…',
    ],
    forks: [
      {
        label: ['Ленты', 'Ribbons'],
        wish: [
          'Подвесим длинные ленты у мельницы. Ветер будет закручивать их в спирали.',
          'Let’s hang long ribbons by the mill. The wind will twirl them into spirals.',
        ],
        start: [
          'Отмерим ленты от кончика носа до кончиков ушей. Ушки тяну во-от так высоко!',
          'Measure from my nose to the tips of my ears. I can stretch them way up here!',
        ],
        change: [
          'Ветер заплёл ленты в косу. Расплетаю, а он тут же завязывает мне на ушах банты!',
          'The wind braided the ribbons. As fast as I undo them he ties bows on my ears!',
        ],
        resolution: [
          'Взяла ленты за кончики и закружилась. Ветер проснулся и подхватил их разом!',
          'I took the ribbons and spun round. The wind woke up and caught every one!',
        ],
        fair: [
          'Устроим на ярмарке танец с лентами. Тем, кто стесняется, я первая подам лапу.',
          'Let’s have a ribbon dance at the fair. I’ll hold paws with anyone who’s shy.',
        ],
        goodbye: [
          'Ветер вернул мою выкройку. Всю в дырочках! Пожалуй, сошью по ней кружевную ленту.',
          'The wind brought my pattern back. Full of holes! I’ll use it to make a lace ribbon.',
        ],
      },
      {
        label: ['Флажки', 'Flags'],
        wish: [
          'Протянем между крышами флажки. По ним даже с причала будет видно, куда дует ветер.',
          'Flags between the roofs will show which way the wind blows, even from the pier.',
        ],
        start: [
          'Первый флажок повешу над окошком. Надо же как-то объяснить ветру, что делать!',
          'I’ll hang the first flag over my window. Someone has to show the wind what to do!',
        ],
        change: [
          'Малыши повторяют за флажками. Раз, лапки влево! Два, лапки вправо!',
          'The little ones copy the flags. One, paws to the left! Two, paws to the right!',
        ],
        resolution: [
          'Я взмахнула флажком. С крыши мне махнули в ответ. А потом заплясала вся улица!',
          'I waved my flag. One on the roof waved back. Then the whole street began to dance!',
        ],
        fair: [
          'Раздадим флажки малышам на ярмарке. Теперь их очередь вести танец!',
          'Let’s give the little ones flags at the fair. It’s their turn to lead the dance!',
        ],
        goodbye: [
          'Смотри, на самом верху ветер повесил мою выкройку. Теперь это наш главный флаг!',
          'Look! The wind hung my pattern right at the top. That’s our grandest flag now!',
        ],
      },
    ],
  },
  {
    hero: ['Топа', 'Topa'],
    title: ['Глиняный хор', 'The clay choir'],
    intro: [
      'Мои горшки поют, если постучать по ним ложкой. Вот этот попадает в ноты лучше меня.',
      'My pots sing when I tap them with a spoon. This one stays in tune better than I do.',
    ],
    question: [
      'Хочу сыграть бабушкину колыбельную. Какой голос подойдёт моему хору?',
      'I’d love to play Grandma’s lullaby. What sort of voice should we give my choir?',
    ],
    visit: [
      [
        'Топа весь в глине, а ногой так и отбивает такт. Подарю ему ленту на щиколотку!',
        'Topa’s covered in clay but his foot keeps tapping. A ribbon for his ankle!',
      ],
      [
        'Дадим Топе флажок вместо дирижёрской палочки? Сразу видно, когда вступать!',
        'Topa needs a baton. How about a flag? Then everyone can see when to join in.',
      ],
    ],
    trouble: [
      'Как же кончается колыбельная? В детстве я всегда засыпал на одном и том же месте.',
      'How does it end? When I was little I always fell asleep at the same part.',
    ],
    forks: [
      {
        label: ['Звонкие вазы', 'Singing vases'],
        wish: [
          'Налью в каждую вазу разное количество воды. Будут звенеть, как капель.',
          'I’ll fill each vase to a different level. They’ll chime like drops of melting snow.',
        ],
        start: [
          'Эта ваза поёт «ля». Или «лей»? Плесну ещё капельку.',
          'This vase goes “drip”. Can we make it go “drop”? Just a splash more water…',
        ],
        change: [
          'Лея поставила в вазы цветы! Придётся подождать, пока они выпьют пару лишних нот.',
          'Lea put flowers in the vases! Let’s wait till they drink up a few spare notes.',
        ],
        resolution: [
          'Я сыграл на вазах начало, а бабушка допела конец. Теперь я знаю, где спит луна!',
          'Grandma sang along to my vases, right to the end. Now I know where the moon sleeps!',
        ],
        fair: [
          'На ярмарке разрешу каждому настроить по вазе. Кто возьмёт самую большую лейку?',
          'Everyone can tune a vase at the fair. Who wants the biggest watering can?',
        ],
        goodbye: [
          'Уложил бабушку спать под звон ваз. А где спит луна? В кармане у ночи, конечно.',
          'My vases sang Grandma to sleep. The moon? It sleeps in the pocket of the night.',
        ],
      },
      {
        label: ['Изразцы', 'Musical tiles'],
        wish: [
          'Выложу изразцы в ряд и сыграю мелодию двумя деревянными ложками.',
          'I’ll line up the tiles and play them with two wooden spoons.',
        ],
        start: [
          'Синие изразцы будут петь низко, жёлтые высоко. Так и запомню, куда стучать!',
          'Blue tiles for low notes, yellow for high. That way I’ll know where to tap!',
        ],
        change: [
          'Руди записал мелодию цветными точками. Смотри, я уже играю с листа!',
          'Rudy wrote my tune down in coloured dots. Look, I can read music now!',
        ],
        resolution: [
          'Бабушка доиграла на изразцах последний куплет. А я и не знал, что там про меня!',
          'Grandma played the last verse on the tiles. I never knew it was about me!',
        ],
        fair: [
          'На ярмарке устроим концерт на изразцах. Бабушка уже начистила свой лучший половник.',
          'We’ll give a tile concert at the fair. Grandma’s already polished her best ladle.',
        ],
        goodbye: [
          'Бабушка приписала ещё один куплет. Про то, как я вырос и научил петь всю её кухню!',
          'Grandma added a verse about how I grew up and taught her whole kitchen to sing!',
        ],
      },
    ],
  },
  {
    hero: ['Сэм', 'Sam'],
    title: ['Ответный огонёк', 'A wink back'],
    intro: [
      'Каждый вечер подмигиваю городу с маяка. Как думаешь, хоть кто-нибудь замечает?',
      'Every evening I wink at the town from my lighthouse. Do you think anyone notices?',
    ],
    question: [
      'Приглашу соседей на маяк. Чем пометим тропинку от пристани до моей двери?',
      'I’ll invite everyone to the lighthouse. How shall we mark the path from the pier?',
    ],
    visit: [
      [
        'Сэм узнал колыбельную по первым нотам. Отнесу ему на маяк вазу, которая поёт басом.',
        'Sam knew the tune straight away. I’ll bring him a vase with a deep bass voice.',
      ],
      [
        'У Сэма на маяке каждая ступенька скрипит. Добавим изразцы, чтобы лестница заиграла!',
        'Every stair in Sam’s lighthouse creaks. Let’s add tiles so they’ll play a tune!',
      ],
    ],
    trouble: [
      'Спросил, видно ли, как я подмигиваю. Все заговорили разом, ни слова не разобрать!',
      'I asked if they saw my wink. They all spoke at once! I couldn’t hear a word.',
    ],
    forks: [
      {
        label: ['Аромасвечи', 'Scented candles'],
        wish: [
          'Поставлю в лампы душистые свечи. Можно будет идти на запах мяты.',
          'I’ll put scented candles in the lamps. Everyone can follow the scent of mint.',
        ],
        start: [
          'У бабушки на крыльце росла мята. С тех пор этот запах для меня значит «ты дома».',
          'Mint grew on Grandma’s doorstep. That smell has always meant “you’re home” to me.',
        ],
        change: [
          'Гляжу в подзорную трубу, а гости уже у двери! Вели их по тропинке собственные носы.',
          'I had my eye to the telescope when they knocked! Their noses led them here.',
        ],
        resolution: [
          'Дам каждому по свече. Если с берега заметят мой сигнал, пусть зажгут их в окнах.',
          'A candle each. When they see my wink they can light them in their windows.',
        ],
        fair: [
          'Мятные свечи на ярмарке напомнят о доме всем, кто только сошёл с корабля.',
          'Mint candles at the fair will help new arrivals feel at home.',
        ],
        goodbye: [
          'Вчера подмигнул городу. В окнах зажглись свечи, и мне даже почудился запах мяты.',
          'I winked, candles lit up in the windows and I could almost smell mint.',
        ],
      },
      {
        label: ['Фонари', 'Lanterns'],
        wish: [
          'Развешу фонари на всех поворотах. Гостям будет видна дорога от самой пристани.',
          'I’ll hang lanterns at every bend to light the path all the way from the pier.',
        ],
        start: [
          'Первые фонари повесим пониже. В списке гостей целая семья утят!',
          'Let’s hang the lanterns low. A whole family of ducklings is coming!',
        ],
        change: [
          'Огоньки на берегу, огоньки в воде. А один ныряет! Утёнок ловит отражение.',
          'Lights on land, lights in the water. One dived! A duckling chasing a reflection.',
        ],
        resolution: [
          'Договорились отвечать без слов. Я мигну раз, а с берега дважды мигнут фонарями.',
          'A silent reply! I’ll wink once and they’ll flash their lanterns twice.',
        ],
        fair: [
          'Раздадим фонари на ярмарке. С маяка подам знак, когда пора начинать гулянья!',
          'Let’s hand out lanterns at the fair. I’ll signal when the party starts!',
        ],
        goodbye: [
          'Город мигнул мне дважды. А один фонарь всё мигал и мигал. Утёнок передавал привет!',
          'The town winked twice. One lantern kept blinking. A duckling saying hello!',
        ],
      },
    ],
  },
  {
    hero: ['Бруно', 'Bruno'],
    title: ['Дракон из стружек', 'A wooden dragon'],
    intro: [
      'Под верстаком живёт дракон. Сам выстругал. Крылья есть, а имени пока нет.',
      'A dragon lives under my bench. I carved him. He’s got wings, but no name yet.',
    ],
    question: [
      'Дракону нужна сказка, где можно расправить крылья. Как расскажем её соседям?',
      'My dragon needs a story where he can spread his wings. How shall we tell it?',
    ],
    visit: [
      [
        'У Бруно в мастерской пахнет только стружкой. Отнесу ему душистые свечи.',
        'Bruno’s workshop smells of wood shavings. I’ll bring him scented candles.',
      ],
      [
        'Бруно вырезает крошечные чешуйки. Подарю ему фонарь, пусть побережёт глаза.',
        'Bruno’s carving tiny scales. I’ll bring a lantern so he won’t strain his eyes.',
      ],
    ],
    trouble: [
      'Завтра знакомить дракона со всей улицей. А я так и зову его «эй, ты, хвостатый»…',
      'Tomorrow the whole street meets my dragon. I still call him “Hey, Tails”…',
    ],
    forks: [
      {
        label: ['Вывески', 'Painted signs'],
        wish: [
          'Распишу вывески. От двери к двери можно будет читать сказку по картинкам.',
          'I’ll paint a chapter on each sign. Read the story as you walk from door to door.',
        ],
        start: [
          'На первой вывеске дракон вылупится из огромного тюльпана. Лея уже одобрила эскиз!',
          'On the first sign the dragon hatches from a giant tulip. Lea’s approved the sketch!',
        ],
        change: [
          'На второй вывеске он чихнул и опалил хвост. Руди пририсовал маленький дымок.',
          'On the next sign he singed his tail with a sneeze. Rudy added a puff of smoke.',
        ],
        resolution: [
          'Дети увидели дымок и зовут дракона Дымком! Вырежу имя на последней вывеске.',
          'The kids named him Puff after the smoke! I’ll carve his name on the last sign.',
        ],
        fair: [
          'Ещё одна вывеска, и Дымок долетит до ярмарки. Нарисую ему целую гору пряников!',
          'One more sign and Puff’s at the fair. I’ll paint him a pile of gingerbread!',
        ],
        goodbye: [
          'Думал, сказке конец. А дети уже рисуют для Дымка новую главу!',
          'I thought that was the end. The children are drawing Puff’s next adventure!',
        ],
      },
      {
        label: ['Театр кукол', 'Puppet theatre'],
        wish: [
          'Смастерю кукольный театр. Дракон сыграет самого себя, а соседи помогут с голосами.',
          'I’ll build a puppet theatre. The dragon plays himself. Neighbours do the voices!',
        ],
        start: [
          'Пока примерю на себя роль тучи. Я здорово гремлю, когда чихаю от опилок!',
          'I’ll try out for the part of the cloud. My sawdust sneezes make splendid thunder!',
        ],
        change: [
          'На репетиции дракон запутался в занавесе. Ника сшила ему из лоскутка красный плащ.',
          'Our dragon got tangled in the curtain. Nika sewed him a red cape from a scrap.',
        ],
        resolution: [
          'Взмахнул дракон плащом и стал Огоньком! Дети из зала подсказали имя для афиши.',
          'He flicked his cape to cries of “Spark!” Now his name can go on the poster.',
        ],
        fair: [
          'Откроем на ярмарке второй театр. Огонёк научит малышей играть драконов!',
          'A second theatre at the fair! Spark can teach the little ones to play dragons!',
        ],
        goodbye: [
          'На поклон вышло столько драконов, что пришлось занять всю улицу!',
          'So many dragons came out to take a bow that they filled the whole street!',
        ],
      },
    ],
  },
]

const fork = (hero: number, choice: number) => tales[hero].forks[choice]
export const heroName = (hero: number) => tr(...tales[hero].hero)
export const taleName = (hero: number) => tr(...tales[hero].title)
export const forkName = (hero: number, choice: number) => tr(...fork(hero, choice).label)
export const forkText = (hero: number, choice: number) => tr(...fork(hero, choice).wish)
export const farewell = (hero: number, choice: number) => tr(...fork(hero, choice).goodbye)

export function taleLine(chapter: number, episode: number, choice: number) {
  const tale = tales[chapter]
  if (episode === 0) return tr(...tale.intro)
  if (episode === 4) return tr(...tale.trouble)
  if (choice < 0) return tr(...tale.question)
  if (episode === 3) return tr(...tale.visit[choice])
  const branch = fork(chapter, choice)
  if (episode === 1) return tr(...branch.start)
  if (episode === 2) return tr(...branch.change)
  if (episode === 5) return tr(...branch.resolution)
  return tr(...branch.fair)
}

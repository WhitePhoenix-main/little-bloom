import { tr } from '../i18n'
import { campaign, config } from './catalog'

// Titles and focuses in Russian come from the supplied campaign. Each shift
// gets its own short line, including during rehearsals and intermissions.
type ChapterEntry = [string, string, ...[string, string][]]
const book: Record<number, ChapterEntry> = {
  1: [
    'A Bouquet for Bunny',
    'Daisies and deliveries',
    [
      'Лея заглянула первой. Для начала возьми ромашку из ведра.',
      'Lea is our first visitor. Pick a daisy from the bucket.',
    ],
  ],
  2: [
    'Two Ribbons',
    'Two ribbon colours',
    ['Мама любит красный бант, а мне бы розовый!', 'Mum loves red bows. Could I have a pink one?'],
  ],
  3: [
    'The First Tulips',
    'Tulips',
    [
      'На солнечной опушке раскрылись первые тюльпаны.',
      'The first tulips have opened in the sunny clearing.',
    ],
  ],
  4: [
    'A Duet',
    'Mixed bouquets',
    [
      'Утёнок принёс два цветка. Поместятся в одну обёртку?',
      'Duckling brought two flowers. Will they fit in one wrap?',
    ],
  ],
  5: [
    'Morning Bells',
    'Fast deliveries',
    [
      'Когда прозвенит колокольчик, за цветами придёт весь лес.',
      'Once the bell rings, the whole forest will come for flowers.',
    ],
    [
      'Лея принесла бабушкины семена. Скоро заглянем в сад!',
      'Lea brought seeds from her grandma. Soon we can visit the garden!',
    ],
  ],
  6: [
    'Sunset Colours',
    'New wrapping paper',
    [
      'Облака порозовели. Вот бы найти бумагу им в тон!',
      'The clouds are turning pink. Can we find paper to match?',
    ],
  ],
  7: [
    'An Armful of Flowers',
    'More than one stem of a kind',
    ['Белочка просит две ромашки в одной обёртке.', 'Squirrel would like two daisies in a single wrap.'],
    [
      'К вечеру расцвели и тюльпаны. Берём сразу по два.',
      'The tulips are open too. Let’s pick them in pairs.',
    ],
  ],
  8: [
    'A Little Leaf',
    'Charms',
    [
      'У Леи на фартуке листочек. Такой же приколем к букету.',
      'Lea wears a leaf charm on her apron. Let’s add one to a bouquet.',
    ],
  ],
  9: [
    'Three Neighbours',
    'Three guests at a time',
    ['Рик позвал друзей. Места хватит всем троим.', 'Rik brought his friends. There’s room for all three.'],
    [
      'Рик собирает гостей на чай. Кто спешит больше всех?',
      'Rik is gathering everyone for tea. Who is in a hurry?',
    ],
  ],
  10: [
    'Tea with Lea',
    'Gifts under the apple tree',
    [
      'Под яблоней уже накрыт стол. Осталось расставить цветы.',
      'The table under the apple tree is set. Only flowers are missing.',
    ],
    [
      'Над чашкой Леи жужжит Буся. Похоже, хочет помогать!',
      'Busya is buzzing over Lea’s cup. She wants to help!',
    ],
  ],
  11: [
    'Lavender in the Air',
    'Lavender',
    [
      'Белочка прячет веточки лаванды между полотенцами.',
      'Squirrel tucks lavender sprigs between her towels.',
    ],
  ],
  12: [
    'Lilac Pairs',
    'Two lavender stems',
    [
      'Марта выбирает цветы для свадебной арки. Попробуем две веточки.',
      'Marta is choosing flowers for the wedding arch. Let’s try two sprigs.',
    ],
    [
      'Для другой стороны арки Марте нужна веточка лаванды.',
      'Marta needs one lavender sprig for the other side of the arch.',
    ],
  ],
  13: [
    'Three Colours',
    'Three species',
    [
      'Один цветок из каждого ведра. Получится пёстрое трио!',
      'One flower from each bucket makes a colourful trio.',
    ],
    ['Для витрины Рик выбрал ромашку и лаванду.', 'Rik chose a daisy and lavender for his window display.'],
  ],
  14: [
    'Visitors from the Grove',
    'Two bouquets for one guest',
    [
      'Белочка готовит подарки для близнецов. У неё две карточки.',
      'Squirrel has two tickets, one for each of the twins.',
    ],
    [
      'Первый подарок уже готов? Остальные можно выдать позже.',
      'One gift ready? The others can wait their turn.',
    ],
  ],
  15: [
    'Florists’ Contest',
    'Bouquet shapes',
    [
      'Флора рисует облака. Повторим их силуэт цветами.',
      'Flora paints clouds. Let’s echo their shape with flowers.',
    ],
    [
      'Ветер гонит облака над поляной. Успеем за ними?',
      'The clouds are racing over the meadow. Can we keep up?',
    ],
    [
      'Последний штрих, и Флора нарисует букет победителя.',
      'One last touch before Flora paints the winning bouquet.',
    ],
  ],
  16: [
    'A Touch of Green',
    'New details',
    [
      'На холсте Флоры между листьями спряталось сердечко.',
      'A tiny heart peeks through the leaves in Flora’s painting.',
    ],
  ],
  17: [
    'Three Windows',
    'Watching three patience bars',
    [
      'У арки три дорожки. По каждой уже кто-то идёт.',
      'Three paths lead to the arch. Someone is coming down each one.',
    ],
    [
      'Утята промокли. Соберём им букеты, пока не озябли.',
      'The ducklings got wet. Let’s finish before they catch a chill.',
    ],
  ],
  18: [
    'Three Couriers',
    'Splitting deliveries',
    [
      'Рик развозит заказы частями. Готовый букет можно отдать сразу.',
      'Rik makes separate trips. Hand over each bouquet as it’s ready.',
    ],
    [
      'Белочка заберёт подарки для дальней опушки.',
      'Squirrel will take the gifts to the far side of the woods.',
    ],
  ],
  19: [
    'Lush Bouquets',
    'Four stems',
    ['Подойдёт ли для арки букет из четырёх цветов?', 'Would four flowers make a good spray for the arch?'],
    [
      'Флора пробует поменять местами крупные и мелкие цветы.',
      'Flora swaps the large blooms and the small ones.',
    ],
  ],
  20: [
    'Rik’s Fair',
    'Waves of customers',
    ['Рик развесил над прилавками золотые ленты.', 'Rik has hung golden ribbons above the stalls.'],
    [
      'На площади заиграли скрипки. Гости идут целыми семьями.',
      'Fiddles fill the square. Whole families are arriving.',
    ],
    ['До закрытия ярмарки осталось раздать последние подарки.', 'A few gifts remain before the fair closes.'],
  ],
  21: [
    'By the Arch',
    'A quiet shift',
    [
      'На скамейке у арки тихо. Марта примеряет свадебный венок.',
      'Marta is trying on her wedding wreath on a quiet bench.',
    ],
  ],
  22: [
    'Matching Gifts',
    'Gifts in pairs',
    [
      'Для свидетелей нужны парные подарки. Начнём с двух дуэтов.',
      'The witnesses need matching gifts. Two duets to start.',
    ],
    ['Лея оставила на каждом свёртке крошечную записку.', 'Lea tucked a tiny note into every parcel.'],
  ],
  23: [
    'Summer Shower',
    'Stock and queues',
    ['Пока идёт дождь, все спрятались у прилавка.', 'Everyone is sheltering from the rain at the counter.'],
    [
      'С веток ещё капает, а дорожка опять полна гостей.',
      'The branches are still dripping, but the path is busy again.',
    ],
    [
      'Флора заметила радугу. Успеем до заката!',
      'Flora spotted a rainbow. There’s still time before sunset!',
    ],
  ],
  24: [
    'Wedding Rehearsal',
    'A five-stem wedding bouquet',
    [
      'Марта выбрала пышное облако с сердечком. Запомним его для свадьбы.',
      'Marta chose a Cloud bouquet with a heart charm. Remember it for the wedding.',
    ],
  ],
  25: [
    'Marta’s Forest Wedding',
    'Guests, arch and bride',
    [
      'Лея встречает гостей у лесной тропинки. Каждому по цветку!',
      'Lea greets the guests by the forest path. A flower for everyone!',
    ],
    [
      'Марта просит украсить арку. Солнце уже над поляной.',
      'Marta asks us to dress the arch. The sun is high over the clearing.',
    ],
    [
      'А вот и невеста. Последнее облако сегодня для Марты.',
      'Here comes the bride. Today’s last cloud is for Marta.',
    ],
  ],
  26: [
    'By the Water',
    'Water lilies',
    [
      'Оли встречает нас у причала. На воде качаются кувшинки.',
      'Oli welcomes us at the pier. Water lilies bob on the lake.',
    ],
  ],
  27: [
    'The First Boats',
    'Irises',
    [
      'У зарослей ириса утята спускают на воду бумажные лодочки.',
      'The ducklings launch paper boats by the irises.',
    ],
  ],
  28: [
    'River Breeze',
    'Two species',
    [
      'Марта привезла свадебную фотографию и пустую вазу.',
      'Marta brought a wedding photo and an empty vase.',
    ],
    ['Ветер понесёт лодку Оли к дальнему берегу.', 'The breeze will carry Oli’s boat to the far shore.'],
  ],
  29: [
    'From the Shore',
    'Orders in pairs',
    ['Утята дарят цветы обоим родителям.', 'The ducklings want flowers for both parents.'],
    ['В лодке Оли осталось место для нескольких пар.', 'Oli’s boat has room for a few more pairs.'],
  ],
  30: [
    'A Welcome at the Pier',
    'Arrivals by boat',
    ['Рик машет с берега. Первая лодка уже у причала!', 'Rik waves from shore. The first boat has docked!'],
    [
      'На рейде ждут ещё две лодки. Оли зажигает сигнальный огонь.',
      'Two more boats are waiting. Oli lights the signal lamp.',
    ],
  ],
  31: [
    'Blue Forget-Me-Nots',
    'Forget-me-nots',
    ['Оли нашёл у старой мельницы голубую полянку.', 'Oli found a patch of blue by the old mill.'],
  ],
  32: [
    'River Gifts',
    'Three species',
    [
      'Флора предлагает обернуть речные цветы перламутром.',
      'Flora suggests a pearly wrap for the river flowers.',
    ],
    [
      'На воде три следа. Это утята плывут за подарками.',
      'Three ripples cross the lake. Ducklings on their way for gifts.',
    ],
  ],
  33: [
    'Still Waters',
    'A quiet shift',
    [
      'В заводи так тихо, что слышно, как шуршит бумага.',
      'It’s so quiet in the inlet we can hear the paper rustle.',
    ],
  ],
  34: [
    'A Large Delivery',
    'Three bouquets for one guest',
    [
      'Рик привёз три пустые корзины. Каждой нужен букет.',
      'Rik brought three empty baskets. Each needs a bouquet.',
    ],
    [
      'Белочка знает короткую дорогу от причала к мельнице.',
      'Squirrel knows a shortcut from the pier to the mill.',
    ],
  ],
  35: [
    'The Old Mill',
    'Managing the buckets',
    [
      'Оли чистит желоб. До первой воды бережём запас.',
      'Oli is clearing the channel. Keep an eye on our stock.',
    ],
    [
      'Вода уже у колеса. Осталось поправить лопасти.',
      'The water has reached the wheel. Just a few paddles to mend.',
    ],
    [
      'Колесо тронулось! Мельница поможет пополнять вёдра.',
      'The wheel is turning! The mill will help refill our buckets.',
    ],
  ],
  36: [
    'Fresh Water',
    'Extra watering',
    [
      'Слышишь плеск? Это мельница пополняет запас цветов.',
      'Hear that splash? The mill is restocking our flowers.',
    ],
  ],
  37: [
    'Patterns on the Water',
    'Layered combinations',
    [
      'Флора рисует бабочку на лепестке. Добавим такую же брошь.',
      'Flora paints a butterfly on a petal. Let’s use a matching charm.',
    ],
    [
      'Марта хочет букет с узором, как круги на воде.',
      'Marta wants a bouquet that echoes ripples on the lake.',
    ],
  ],
  38: [
    'Family Gathering',
    'Family orders',
    [
      'За одним столом сегодня соберётся вся семья Марты.',
      'Marta’s whole family will share one table today.',
    ],
    ['Лея принесла подарки даже самым маленьким.', 'Lea brought presents even for the little ones.'],
  ],
  39: [
    'Boats Full of Gifts',
    'Large and small bouquets',
    ['На нос маленькой лодки хватит одного цветка.', 'One flower will dress the bow of a little boat.'],
    [
      'Баржа Рика подойдёт следом. На ней поместится целый сад!',
      'Rik’s barge is next. A whole garden would fit on it!',
    ],
  ],
  40: [
    'Floating Market',
    'Groups and cascading shapes',
    [
      'У моста расцвёл водопад из цветов. Попробуем новую форму.',
      'A cascade of flowers spills over the bridge. Let’s try a new shape.',
    ],
    ['Флора ловит на холсте блеск белой ленты.', 'Flora is painting the glint of a white ribbon.'],
    [
      'На рынке гаснут огни. Рик заберёт последние заказы.',
      'The market lights are fading. Rik will take the last orders.',
    ],
  ],
  41: [
    'Fisher’s Morning',
    'A quiet shift',
    [
      'Оли закинул удочку. Пока ждём улова, соберём цветы.',
      'Oli has cast a line. Let’s gather flowers while we wait.',
    ],
  ],
  42: [
    'Pearly Ribbons',
    'Ribbon details',
    ['Даже у похожих букетов Флоры разные банты.', 'Even Flora’s matching bouquets have different bows.'],
    [
      'Лента в клюве утёнка переливается, как рыбья чешуя.',
      'The ribbon in Duckling’s beak shimmers like fish scales.',
    ],
  ],
  43: [
    'Island Guests',
    'Up to six bouquets at once',
    [
      'С островов пришли три лодки. У каждого гостя свой список.',
      'Three boats from the islands. Each visitor has a list.',
    ],
    ['Рик везёт цветы на остров с маяком.', 'Rik is taking flowers to the lighthouse island.'],
    ['Лея встречает последнюю лодку у причала.', 'Lea is meeting the last boat at the pier.'],
  ],
  44: [
    'Moon on the Water',
    'A signature sample',
    [
      'Флора выбрала жемчужную бумагу для лунного водопада.',
      'Flora chose pearl paper for a moonlit cascade.',
    ],
  ],
  45: [
    'The Great Regatta',
    'Waves of boats',
    ['Оли поднял флажок. Первые экипажи на старте!', 'Oli raised the flag. The first crews are ready!'],
    ['Рик хочет вручить цветы и гребцам, и рулевым.', 'Rik wants flowers for the rowers and the helmsfolk.'],
    [
      'Утята плывут за победителями до самого причала.',
      'The ducklings follow the winners all the way to the pier.',
    ],
  ],
  46: [
    'A Warm Evening',
    'Festive recipes',
    [
      'Марта позвала всех погреться у костра на берегу.',
      'Marta has invited everyone to a bonfire on the shore.',
    ],
  ],
  47: [
    'Paper Lights',
    'Charms',
    [
      'Утята учатся крепить фонарики маленькими брошками.',
      'The ducklings are learning to fasten lanterns with tiny charms.',
    ],
    ['Оли проверит каждый фонарик перед темнотой.', 'Oli will check each lantern before dark.'],
  ],
  48: [
    'The Last Boat',
    'Keeping pace',
    [
      'У причала только одна лодка. Успеем погрузить подарки?',
      'Only one boat is left. Can we load the gifts in time?',
    ],
    [
      'Белочка считает свёртки. В каждом свой цветок.',
      'Squirrel is counting the parcels. Each holds a flower.',
    ],
    ['Рик придержит трап для последнего курьера.', 'Rik will hold the gangplank for the last courier.'],
  ],
  49: [
    'Light on the Water',
    'A dress rehearsal',
    ['Флора примеряет цветы к борту праздничной лодки.', 'Flora is fitting flowers along the festival boat.'],
    ['Оли выбрал золотой бант для главного фонаря.', 'Oli chose a gold bow for the main lantern.'],
  ],
  50: [
    'Lantern Festival',
    'Boats, visitors and the centrepiece',
    [
      'Утята расставляют маленькие лодочки у берега.',
      'The ducklings are lining up little boats by the shore.',
    ],
    ['Рик встречает гостей с обоих берегов.', 'Rik is greeting friends from both shores.'],
    [
      'Оли зажигает главный фонарь. Добавим к нему каскад цветов.',
      'Oli lights the great lantern. A cascade of flowers will complete it.',
    ],
  ],
  51: [
    'The Eastern Gate',
    'Peonies',
    ['Мэй приоткрыла ворота. У ступеней расцвели пионы.', 'Mei opens the gate. Peonies bloom by the steps.'],
  ],
  52: [
    'Golden Chrysanthemums',
    'Chrysanthemums',
    ['Мэй заваривает чай с лепестками хризантем.', 'Mei is brewing tea with chrysanthemum petals.'],
    ['Лея нашла брошь в виде звезды для чайного домика.', 'Lea found a star charm for the tea house.'],
  ],
  53: [
    'The Tea House',
    'New wrapping paper',
    ['Мэй раскладывает персиковую бумагу рядом с чашками.', 'Mei sets out peach paper beside the cups.'],
  ],
  54: [
    'Silk Ribbons',
    'Intricate bows',
    ['Кисть Флоры повторяет изгиб шёлковой ленты.', 'Flora traces a silk ribbon with her brush.'],
    ['Рик сверяет банты при свете фонаря.', 'Rik checks the bows by lantern light.'],
  ],
  55: [
    'The Master Florist',
    'Precision',
    ['Мэй показывает, как аккуратно сложить уголки бумаги.', 'Mei shows us how to fold the corners neatly.'],
    ['В мастерской уже разложили серебряные ленты.', 'Silver ribbons lie ready in the workshop.'],
    [
      'Последняя проверка мастера, и мастерская откроется!',
      'One last test from the master before the workshop opens!',
    ],
  ],
  56: [
    'A Delicate Camellia',
    'Camellias',
    ['Мэй срезала первую камелию до восхода солнца.', 'Mei picked the first camellia before sunrise.'],
  ],
  57: [
    'Morning Tea',
    'Automatic finishing',
    ['Лея удивлена. Кто успел повязать этот бант?', 'Lea looks surprised. Who tied that bow so quickly?'],
    [
      'Мэй подсказывает, что мастерская ждёт однозначного заказа.',
      'Mei says the workshop waits for an unambiguous match.',
    ],
  ],
  58: [
    'Silk Patterns',
    'Finishing touches',
    ['Флора подбирает броши к узорам на шёлке.', 'Flora matches each charm to a pattern on the silk.'],
    ['Марта просит украсить стол к вечернему чаю.', 'Marta asks us to decorate the table for evening tea.'],
  ],
  59: [
    'Paired Arrangements',
    'Only the ribbons differ',
    [
      'У Мэй два одинаковых свёртка. Различить их можно по банту.',
      'Mei has two identical wraps. The bows will tell them apart.',
    ],
    [
      'Флора поменяла ленты местами. Посмотри на карточки ещё раз.',
      'Flora swapped the ribbons. Take another look at the tickets.',
    ],
  ],
  60: [
    'Tea Ceremony',
    'Accuracy and streaks',
    ['Мэй ставит чашки в ряд. Каждой полагается цветок.', 'Mei lines up the cups. Each one needs a flower.'],
    [
      'Теперь черёд гостей. Осторожно с тонким фарфором.',
      'Time for the guests. Take care with the delicate china.',
    ],
    [
      'Чай заварился. Успеем раздать подарки, пока он горячий.',
      'Tea is ready. Let’s hand out the gifts while it’s hot.',
    ],
  ],
  61: [
    'Petal Path',
    'A quiet shift',
    ['Лея идёт по лепесткам и тихонько напевает.', 'Lea hums softly as she walks over the petals.'],
  ],
  62: [
    'Gifts from the Palace',
    'Long orders',
    ['Рик привёз список длиннее своей тележки.', 'Rik has a list longer than his cart.'],
    ['Мэй отправит подарки во все дворцовые залы.', 'Mei will send gifts to every hall in the palace.'],
  ],
  63: [
    'Messengers',
    'Several groups at once',
    ['Оли сошёл на берег вместе с посланниками.', 'Oli came ashore with the messengers.'],
    ['Лея прикрепляет к каждому свёртку имя получателя.', 'Lea labels every parcel with a name.'],
    ['Рик развозит последние подарки по мостикам.', 'Rik takes the last gifts across the little bridges.'],
  ],
  64: [
    'By the Pond',
    'A peaceful shift',
    ['В пруду Мэй распустилась первая водяная лилия.', 'The first water lily has opened in Mei’s pond.'],
  ],
  65: [
    'Imperial Exhibition',
    'A symmetrical arrangement',
    [
      'Мэй учит собирать корону. В центре самый заметный цветок.',
      'Mei shows us a crown. The middle bloom takes centre stage.',
    ],
    ['Флора оттеняет края короны золотистой бумагой.', 'Flora frames the crown with light gold paper.'],
    [
      'Для главного зала Мэй выбрала корону из пяти стеблей.',
      'Mei chose a five-stem crown for the great hall.',
    ],
  ],
  66: [
    'Golden Petals',
    'Festive wrapping',
    [
      'Флора ловит отблески золотой бумаги на лепестках.',
      'Flora paints the gold paper’s glow on the petals.',
    ],
  ],
  67: [
    'The Red Bridge',
    'Timed groups',
    [
      'Оли ждёт у моста. Скоро по нему пройдёт процессия.',
      'Oli waits by the bridge. The procession is due any minute.',
    ],
    ['Рик успеет перейти мост, если мы поторопимся.', 'Rik can still cross the bridge if we hurry.'],
  ],
  68: [
    'Garden Visitors',
    'Old friends',
    ['Белочка принесла орешки с родной опушки.', 'Squirrel brought nuts from our old clearing.'],
    ['Марта принесла альбом со свадебными фотографиями.', 'Marta brought her wedding album.'],
    [
      'Утята показывают, как плыли на празднике фонариков.',
      'The ducklings reenact their lantern festival voyage.',
    ],
  ],
  69: [
    'Moon Pavilion',
    'Layered bouquets',
    ['Мэй собирает цветы для пяти окон павильона.', 'Mei needs flowers for the pavilion’s five windows.'],
    ['Флора рисует букет на фоне полной луны.', 'Flora is painting a bouquet against the full moon.'],
  ],
  70: [
    'Flower Parade',
    'A procession of guests',
    ['Рик возглавит парад с тележкой цветов.', 'Rik will lead the parade with his flower cart.'],
    ['Мэй раздаёт гостям памятные брошки.', 'Mei gives each guest a keepsake charm.'],
    ['Оли приведёт к финишу лодку, полную цветов.', 'Oli will bring a boat full of flowers to the finish.'],
  ],
  71: [
    'A Letter from Marta',
    'Marta’s requests',
    [
      'В письме Марта просит повторить её свадебное облако.',
      'Marta wrote to ask for a bouquet like her wedding cloud.',
    ],
    [
      'Для подруг Марта выбрала ещё несколько пышных форм.',
      'Marta chose a few more full arrangements for her friends.',
    ],
  ],
  72: [
    'Old Friends',
    'Visitors from every chapter',
    [
      'Лея собирает всех друзей под цветущей сакурой.',
      'Lea gathers all our friends under the cherry blossoms.',
    ],
    [
      'Рик принёс вывеску для будущей лавки. Как её назовём?',
      'Rik brought a sign for our new shop. What shall we call it?',
    ],
  ],
  73: [
    'A Thousand Petals',
    'A master challenge',
    [
      'Мэй принесла самые сложные образцы из мастерской.',
      'Mei brought the workshop’s most intricate designs.',
    ],
    ['Флора развешивает эскизы над рабочим столом.', 'Flora hangs her sketches above the worktable.'],
    [
      'Рик успеет собрать выставку до открытия сада?',
      'Can Rik finish the exhibition before the garden opens?',
    ],
  ],
  74: [
    'The Final Rehearsal',
    'A sample for the finale',
    [
      'Мэй предлагает выбрать любимую форму для праздника.',
      'Mei suggests choosing a favourite shape for the festival.',
    ],
    [
      'Флора оставила образец. Завтра придумаем свой букет.',
      'Flora left a sample. Tomorrow we’ll design our own bouquet.',
    ],
  ],
  75: [
    'Garden in Bloom',
    'Forest, lake, east and your own design',
    [
      'Начнём у яблони. Лея уже сплела венок для новой лавки.',
      'We begin by the apple tree. Lea made a wreath for our new shop.',
    ],
    [
      'У мельницы Оли приготовил фонари для дороги на восток.',
      'At the mill, Oli has lanterns ready for the road east.',
    ],
    [
      'Мэй оставила место на витрине. Последний букет будет твоим.',
      'Mei left a space in the window. The final bouquet is yours.',
    ],
  ],
}

export function levelTitle(n: number) {
  return tr(campaign[n - 1].titleRu, book[n][0])
}

export function focus(n: number) {
  return tr(campaign[n - 1].focusRu, book[n][1])
}

export function story(n: number, part = 0) {
  const [ru, en] = book[n][part + 2] as [string, string]
  return tr(ru, en)
}

export function storyLead(n: number, part = 0) {
  const id = campaign[n - 1].shifts[part].id
  return config.queues[id as keyof typeof config.queues].lead
}

export function period(n: number, part = 0) {
  const total = campaign[n - 1].shifts.length
  return total === 1 ? 'day' : part === 0 ? 'morning' : part === total - 1 ? 'evening' : 'day'
}

export function periodName(n: number, part = 0) {
  switch (period(n, part)) {
    case 'morning':
      return tr('Утро', 'Morning')
    case 'day':
      return tr('День', 'Day')
    case 'evening':
      return tr('Вечер', 'Evening')
  }
}

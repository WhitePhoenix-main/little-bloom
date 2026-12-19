import { tr } from './i18n'
import { svg } from './ui'
import { mailRules } from './mail-rules'

const names = (ru: string, en: string) => (i: number) => tr(ru, en).split('|')[i]
export const port = names('Почта|Сад|Пасека|Маяк|Печь|Мельница|Порт', 'Post|Garden|Hives|Light|Kiln|Mill|Hub')
export const archipelago = names(
  'Цветочные бухты|Медовые рифы|Янтарные фьорды|Лунные острова',
  'Blossom Bays|Honey Reefs|Amber Fjords|Moon Isles',
)
export const jobName = names(
  'Первое письмо|Две ленты|Тяжёлый ящик|Первые мели|Хрупкий рейс|Сладкая почта|Пересадка|За отмелью|Глиняный берег|Пчелиный вальс|Быстрая вода|Медовая ярмарка|Осенняя связь|Боковой ветер|Узкий пролив|Между скал|Праздник у печи|Золотые волны|Ночная смена|В свете фар|Звёздный мост|Огни гавани|Встречный рейс|Лунный экспресс',
  'First Letter|Two Ribbons|Heavy Crate|First Shoals|Handle with Care|Sweet Post|The Transfer|Past the Bar|Clay Coast|Bee Waltz|Swift Waters|Honey Fair|Autumn Mail|Crosswind|The Narrows|Rocky Strait|Kiln Festival|Golden Waves|Night Shift|Guiding Light|Star Bridge|Harbor Lights|Passing Ships|Moon Express',
)
export const captain = names('Мишка|Енот|Зайка', 'Bear|Raccoon|Bunny')
export const kindName = names('Письмо|Букет|Ваза|Ящик', 'Letter|Bouquet|Vase|Crate')
export const tideName = (phase: number) => (phase ? tr('Прилив', 'High tide') : tr('Отлив', 'Low tide'))
export const mailName = () => tr('Почта островов', 'Island Post')
export const captainNote = (c: number) =>
  [
    tr('Грузчик · вместимость +', 'Porter · capacity +') + mailRules.bearBonus,
    tr('Упаковщик · волны безопасны для груза', 'Packer · protects cargo in rough seas'),
    tr('Лоцман · проходит при любой воде за доплату +', 'Pilot · crosses closed lanes for +') +
      mailRules.pilotFee,
  ][c]
export const parcels = [
  svg(
    '<rect x="3" y="9" width="42" height="31" rx="6" fill="#ffffec" stroke="#a76436" stroke-width="2.7"/><path d="M5 36L24 22 43 36M4 13L24 28 44 13" fill="#fff0bd" stroke="#bc7649" stroke-width="2.7"/><circle cx="24" cy="27" r="6.5" fill="#f25749"/><circle cx="23" cy="26" r="3" fill="#ffb28e"/>',
  ),
  svg(
    '<path fill="#48974b" d="M24 45L1 15Q19 11 25 29Q32 17 47 17Z"/><circle cx="13" cy="17" r="10" fill="#ee5658"/><circle cx="34" cy="18" r="10" fill="#ff984b"/><circle cx="24" cy="11" r="10" fill="#d681e4"/><circle cx="24" cy="11" r="4" fill="#ffef82"/><path d="M7 23L24 31 43 23 30 47H19Z" fill="#f1b668"/><path d="M15 36H34" stroke="#f05538" stroke-width="5"/>',
  ),
  svg(
    '<path d="M16 7Q21 14 13 20C2 30 11 44 21 45H27C37 44 46 30 35 20Q27 14 32 7Z" stroke="#335eab" stroke-width="2.7" fill="#7cd5ec"/><path d="M10 28L17 34 24 28 31 34 39 28" fill="none" stroke="#fffeda" stroke-width="5"/><rect x="12" y="2" width="24" height="8" rx="4" fill="#507cca"/>',
  ),
  svg(
    '<rect x="4" y="7" width="40" height="36" rx="5" fill="#e99d5d" stroke="#99552c" stroke-width="3"/><path stroke="#b86937" stroke-width="3" d="M6 19H42M6 31H42"/><path stroke="#ffe0a0" stroke-width="6" d="M12 8V42M36 8V42"/><circle cx="12" cy="14" r="2" fill="#ad6132"/><circle cx="36" cy="36" r="2" fill="#ad6132"/>',
  ),
]
const muzzle =
  '<ellipse cx="24" cy="34" rx="10" ry="7" fill="#ffefd7"/><g fill="#402a21"><circle cx="15" cy="27" r="3.1"/><circle cx="33" cy="27" r="3.1"/><ellipse cx="24" cy="31" rx="3.4" ry="2.3"/></g><path d="M20 35Q24 39 28 35" fill="none" stroke="#6b3924" stroke-width="1.7" stroke-linecap="round"/>'
export const faces = [
  svg(
    '<g fill="#b46730"><circle cx="10" cy="12" r="8"/><circle cx="38" cy="12" r="8"/></g><ellipse cx="24" cy="26" rx="21" ry="19" fill="#e59a50"/>' +
      muzzle,
  ),
  svg(
    '<path d="M5 19L4 2Q17 4 24 12Q30 4 44 2L43 19Z" fill="#655250"/><ellipse cx="24" cy="26" rx="22" ry="18" fill="#ab9c96"/><path d="M2 32Q8 14 24 24Q40 14 46 32Q37 40 24 36Q10 40 2 32" fill="#756260"/>' +
      muzzle,
  ),
  svg(
    '<path d="M16 27Q4 1 11 4Q15 4 19 24M29 24Q33 4 37 4Q44 1 32 27" fill="#f29881" stroke="#edba90" stroke-width="6"/><ellipse cx="24" cy="30" rx="19" ry="15" fill="#ffc996"/>' +
      muzzle,
  ),
]
export const anchor = svg(
  '<g stroke="#24718e" stroke-width="4" stroke-linejoin="round" fill="none"><circle cx="24" cy="9" r="6"/><path d="M24 15V43M12 20H36M6 28Q24 57 42 28M4 36L5 27 14 31M44 36L43 27 34 31"/></g>',
)
export const compass = svg(
  '<circle cx="24" cy="24" r="22" fill="#eba348"/><circle cx="24" cy="24" r="18" fill="#fff7df"/><path fill="#1288a4" d="M34 10L28 28 14 38 20 21Z"/><path fill="#ee554a" d="M34 10L28 28 20 21Z"/><circle cx="24" cy="24" r="3" fill="white"/>',
)
export const wave = svg(
  '<path fill="#2c9dcf" d="M2 32Q13 30 19 16Q29 -3 46 17Q31 12 35 26Q39 34 46 33Q31 48 2 40Z"/><path fill="none" stroke="#8feaff" stroke-width="4" d="M8 35Q19 35 24 22"/>',
)
export const clock = svg(
  '<circle fill="#fffced" stroke="#d0853b" stroke-width="4" cx="24" cy="24" r="20"/><path d="M24 10V25L34 30" stroke="#a35930" stroke-linecap="round" fill="none" stroke-width="4"/>',
)
export const fuel = svg(
  '<path d="M3 32L8 16L22 11L33 2L36 12L45 16L36 23L35 29L39 35L27 45L12 42Z" fill="#f6ad47"/><path d="M6 30L15 34L19 24L27 26L30 15L41 17" stroke="#fff3ae" fill="none" stroke-width="5"/>',
)

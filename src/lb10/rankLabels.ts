import { materialArt } from './art/draw'
import { tr } from '../i18n'
import { reputationRewards } from './pavilion'

function prizes() {
  return {
    sign: [
      tr('Вывеска', 'Sign'),
      tr(
        'Над прилавком появится резная вывеска. Нажмите на название в окне лавки, чтобы сменить надпись.',
        'Your shop name hangs above the counter on a carved sign. Tap the name in My shop to change it.',
      ),
    ],
    boxes: [
      tr('Цветочные ящики', 'Flower boxes'),
      tr(
        'На подоконниках вашей лавки зацветут два ящика с яркими цветами.',
        'Two colorful flower boxes bloom beside your shop windows.',
      ),
    ],
    lanterns: [
      tr('Фонари', 'Lanterns'),
      tr(
        'Под потолком зажгутся фонари. Цвет огоньков зависит от выбранного стиля.',
        'Lanterns light up the shop. The trim you choose sets the color of their glow.',
      ),
    ],
    signature: [
      tr('Фирменная бумага', 'Signature paper'),
      tr(
        'Новая бумага появится в редакторе и на прилавке. Под вывеской можно заметить образцы.',
        'Find this new wrap in the editor and at the counter. Look for its swatches below your sign.',
      ),
    ],
    gold: [
      tr('Золотая лента', 'Golden ribbon'),
      tr(
        'Праздничный бант украсит вывеску. Золотой рулон для букетов открывается раньше, в лесной лавке.',
        'A golden bow adorns your sign. The gold ribbon roll for bouquets is available earlier in the Forest shop.',
      ),
    ],
    arch: [
      tr('Арка', 'Arch'),
      tr(
        'Арка обрамит окна лавки. Она останется на месте при смене оформления.',
        'An arch frames the shop windows and stays in place when you switch styles.',
      ),
    ],
    canopy: [
      tr('Навес', 'Canopy'),
      tr(
        'Над витриной появится полосатый навес. Для каждой отделки подобрана своя расцветка.',
        'A striped canopy shades the display. Each trim has its own colors.',
      ),
    ],
    counter: [
      tr('Прилавок', 'Counter'),
      tr(
        'Края прилавка украсят декоративные вставки в тон выбранной ткани.',
        'Your counter gains decorative inlays that match your chosen cloth.',
      ),
    ],
    emblem: [
      tr('Эмблема', 'Emblem'),
      tr(
        'Золотая эмблема украсит лавку. Добавьте её как брошь в редакторе фирменных букетов.',
        'Display a golden emblem in your shop and pin it to bouquets in the signature editor.',
      ),
    ],
  }
}
export const rankName = (index: number) => prizes()[reputationRewards[index]][0]
export const rankDescription = (index: number) => prizes()[reputationRewards[index]][1]
export const reputationBadge = () => '<i class="pic rep-badge">' + materialArt('charm', 'emblem') + '</i>'

import type { SeasonPark } from './park'
// A development-only playthrough. Use the same legal edits as a real visitor.
const layouts = [
  'A`AAAAANYAAANAAA{M^AAAAAA',
  'AOOOAeMMA^yANOuAAANhAAAAAeAAAA',
  'MOMAAAMA»bAAOa¾AAAAMNNMA]AAAMAAAAA]A',
  'AAAAA`ANAsA[AAOOM¥MNAANuA_AAAOZAAAAAA\\AA\\A',
  'AA{MAAAAhMAAAAzNAAAN¥MjAAMAnAAAMAAAA',
  'AA{AuAAAANAAArMAAAAMMAAAAMAAAAOMNMA',
  'AAArqAAONNNAAMxAAAAOAAAN­MAAAMNOAAA',
  'AAAOAAAAAANvAAAAANN¦AAO¦MyAAAOAroAAAN¦OAAAAAAAAA',
  'AAAAAOAAAAA|ONAAAAAnNAAAAAmOoAmAroNAMMOOOA',
  'AzAAAAA NAAAAAOAAhAONMNAAwfwnAAAAAAAAAAAA',
  'AMNMNMAwAyMAAAAAA¡£AAAANMOAAAMNAAAAAAAAA',
  'AAzAuAjAAhMqANAMONNMOAN¯MwoAANNOAAAAAAOAAAAAhAAAA',
  'AAAAgAnOMONAAANAAAAoMtqANAAMMONA',
  'AAtAAANOAAqAAOAAONAAM¥MOAAAOAwAAAAMAAAAAA¥OAAA',
  'AAANNAAAAMAwAAAONMAA OAONAANtAOAAOAAwAAAAAAA',
  'ANAMMAAON¤NyAOAAwAAMAAAAzOAAAAAANAAOAAAO¤OA',
]
export function openExhibition(park: SeasonPark) {
  for (const [i, row] of layouts.entries()) {
    if (!park.select(i)) throw Error('Locked plot in festival preview')
    Array.from(row).forEach((ch, j) => {
      const n = ch.charCodeAt(0) - 65
      if (n >= 12 && !park.edit(j, Math.floor(n / 12), Math.floor(n / 3) % 4, n % 3))
        throw Error('Invalid preview layout')
    })
    if (!park.open()) throw Error('Unfinished preview park')
  }
}

import daisy from './art/welcome-daisy.svg?inline'

// The lettering follows the same arch as the two gold seams.
export function welcomeRibbon(title: string) {
  return `<svg viewBox="0 0 840 188" aria-hidden="true">
    <defs>
      <linearGradient id="wr-fold">
        <stop stop-color="#ff7529"/><stop offset=".18" stop-color="#f53a0e"/>
        <stop offset=".52" stop-color="#cf1d08"/><stop offset=".86" stop-color="#8f0b0b"/>
        <stop offset="1" stop-color="#b3180a"/>
      </linearGradient>
      <linearGradient id="wr-face" x2="0" y2="1">
        <stop stop-color="#ff9151"/><stop offset=".16" stop-color="#ff4c1b"/>
        <stop offset=".48" stop-color="#f32a0f"/><stop offset=".85" stop-color="#c00c0e"/>
        <stop offset="1" stop-color="#f03a17"/>
      </linearGradient>
      <linearGradient id="wr-gloss">
        <stop stop-color="#861009"/><stop offset=".042" stop-color="#ff8341"/>
        <stop offset=".1" stop-color="#ec240d"/><stop offset=".48" stop-color="#ff953a" stop-opacity=".14"/>
        <stop offset=".9" stop-color="#df1806"/><stop offset=".96" stop-color="#ff7335"/>
        <stop offset="1" stop-color="#8a0d08"/>
      </linearGradient>
      <linearGradient id="wr-seam">
        <stop stop-color="#f5801c"/><stop offset=".18" stop-color="#fff3a2"/>
        <stop offset=".39" stop-color="#ffc030"/><stop offset=".72" stop-color="#fff593"/>
        <stop offset="1" stop-color="#ff8d24"/>
      </linearGradient>
      <linearGradient id="wr-letters" x2="0" y2="1">
        <stop stop-color="#fff"/><stop offset=".6" stop-color="#fff9cd"/>
        <stop offset="1" stop-color="#ffd765"/>
      </linearGradient>
      <g id="wr-tail">
        <path d="M142 179Q93 153 15 176Q4 179 9 166L29 121L8 92Q3 83 14 80Q75 59 145 81Z"
          fill="url(#wr-fold)" stroke="#922214" stroke-width="4"/>
        <path d="M13 86Q63 65 134 83M12 171Q77 148 140 173" stroke="url(#wr-seam)" stroke-width="4" fill="none"/>
        <path d="M80 139Q81 153 119 155Q144 157 142 179Q161 170 150 113Z" fill="#880813" stroke="#ad1d0a" stroke-width="3"/>
        <path d="M136 167Q139 146 99 143Q121 141 134 146Z" fill="#5d070e"/>
      </g>
      <g id="wr-flowers">
        <path d="M82 106Q18 89 58 26Q103 59 82 106M82 106Q25 124 17 81Q49 71 82 106"
          stroke="#625118" stroke-width="4" fill="#78af0d"/>
        <path d="M79 94Q58 75 58 31Q87 60 79 94M66 103Q36 101 20 82Q40 77 66 103" fill="#bcf339"/>
        <path d="M79 95L61 43M67 103L28 85" stroke="#e0fb68" stroke-width="3"/>
        <image href="${daisy}" width="88" height="88" x="48" y="58"/>
      </g>
      <path id="wr-cloth" d="M78 61Q76 40 112 34Q420 -17 728 34Q764 40 762 61L757 140Q757 125 724 122Q420 80 116 122Q83 125 83 140Z"/>
      <path id="wr-arch" d="M90 105Q420 50 750 105"/>
    </defs>
    <use href="#wr-tail"/><use href="#wr-tail" transform="translate(840 0) scale(-1 1)"/>
    <use href="#wr-cloth" y="4" fill="#9b1405" stroke="#9b1405" stroke-width="7" stroke-linejoin="round"/>
    <use href="#wr-cloth" fill="url(#wr-face)"/>
    <use href="#wr-cloth" fill="url(#wr-gloss)" opacity=".64"/>
    <path d="M81 63Q81 43 114 38Q420 -12 726 38Q759 43 759 63M85 132Q87 121 116 118Q420 75 724 118Q753 121 755 132"
      stroke="url(#wr-seam)" stroke-width="4" fill="none"/>
    <path d="M115 44Q328 7 541 26Q295 18 115 44" fill="#fff2aa" opacity=".8"/>
    <use href="#wr-flowers"/><use href="#wr-flowers" transform="translate(840 0) scale(-1 1)"/>
    <text text-anchor="middle" font-size="${title.length > 10 ? 56 : 65}" fill="url(#wr-letters)"
      paint-order="stroke" stroke="#b12508" stroke-linejoin="round" stroke-width="4"
      style="filter:drop-shadow(0 4px 1px #8e1809)"><textPath href="#wr-arch" startOffset="50%">${title}</textPath></text>
  </svg>`
}

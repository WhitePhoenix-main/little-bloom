const badge = (body: string) =>
  `<svg viewBox="0 0 72 72" aria-hidden="true" stroke="#883924" stroke-width="2.8" stroke-linejoin="round" stroke-linecap="round">${body}</svg>`
export const sun = badge(`
<path fill="#ffc625" stroke="#e17b14" d="M36 2L44 11L56 8L58 21L70 26L64 36L70 48L56 51L54 64L43 61L35 70L27 61L15 64L14 52L2 46L8 36L2 26L14 21L15 9L28 11Z"/>
<circle cx="36" cy="36" r="22" fill="#ffef5c" stroke="#fff9ba" stroke-width="3"/><path d="M17 37Q37 60 55 35Q53 56 36 56Q18 55 17 37" stroke="none" fill="#ffba21"/>
<path d="M28 34V36M44 34V36M31 42Q36 47 41 42" stroke="#873d16" fill="none" stroke-width="3.6"/><path d="M23 27Q26 21 34 21" stroke="#fff" stroke-width="4" fill="none"/>`)
export const cup = badge(`
<path d="M17 15H5Q2 36 26 40M54 15H67Q70 36 46 40" fill="none" stroke-width="8"/>
<path d="M17 15H5Q3 35 26 40M54 15H67Q70 35 46 40" fill="none" stroke-width="4" stroke="#ffda38"/>
<path fill="#ffb919" d="M14 10H58Q55 40 41 44L43 54H50V62H21V54H29L31 44Q14 39 14 10Z"/>
<path fill="#ffe44b" stroke="none" d="M17 12H54Q54 31 37 37Q20 38 17 12"/>
<rect fill="#ffdc27" x="10" y="6" width="52" height="9" rx="4"/>
<path d="M16 9H49" stroke="#fffcbe" stroke-width="3"/>
<path d="M36 15L40 23L49 24L42 30L44 39L36 34L28 39L30 30L23 24L32 23Z" fill="#fffdb1" stroke="#ee841a"/>
<rect x="17" y="55" width="38" height="11" rx="4" fill="#e06936"/><path d="M29 60H43" stroke="#ffdd70" stroke-width="5"/>`)
export const album = badge(`
<g transform="rotate(-12 36 36)"><rect x="12" y="9" width="47" height="56" rx="7" fill="#ffeabe"/>
<path d="M20 5H56Q61 5 61 11V54H18Q12 54 12 60V13Q12 5 20 5Z" fill="#48ccc6"/>
<path d="M21 7V53" stroke="#137395" stroke-width="4"/>
<path d="M28 10H54" stroke="#a9fff1" stroke-width="4"/>
<path d="M48 54H56V68L52 64L48 68Z" fill="#fb5c67"/>
<g fill="#fff4cc" stroke="#f59f52" stroke-width="1.5">
${Array.from({ length: 6 }, (_, i) => `<ellipse cx="40" cy="20" rx="6" ry="9" transform="rotate(${i * 60} 40 30)"/>`).join('')}</g>
<circle cx="40" cy="30" r="7" stroke="#e18418" fill="#ffe430"/></g>`)
export const equipment = badge(`
<path d="M17 8L27 39L19 44L6 15Z" fill="#82e6e3"/><path d="M49 10L37 39L43 41L57 11Z" fill="#aadce5"/>
<path d="M39 34Q31 22 42 13L49 6L53 11L48 19L56 23L63 15Q71 32 51 39L41 58L27 51Z" fill="#edf6fa" stroke="#4d5473"/>
<path d="M4 35L35 25L67 35L60 60L34 68L11 60Z" fill="#ce6726"/>
<path d="M4 35L34 44L67 35L64 45L34 53L8 46Z" fill="#ffcb5c"/>
<path d="M34 53V67M15 52L26 55" stroke="#ffb63f"/>
<path d="M36 39V8M26 18L36 7L46 18" stroke-width="13" fill="none" stroke="#156441"/>
<path d="M36 39V8M26 18L36 7L46 18" stroke-width="8" fill="none" stroke="#bdfa45"/>`)
export const padlock = badge(`
<path d="M19 31V21A17 17 0 0 1 53 21V31" stroke="#fff9d6" fill="none" stroke-width="9"/>
<rect x="10" y="28" width="52" height="38" rx="10" fill="#fff7d1" stroke="none"/>
<path d="M36 46V54" stroke="#85658d" stroke-width="7"/><circle cx="36" cy="44" r="6" stroke="none" fill="#85658d"/>`)
export const star = badge(
  `<path d="M36 4Q39 4 41 9L48 22L65 25Q71 26 67 32L55 45L57 61Q58 67 51 64L36 57L20 65Q14 67 15 61L17 45L5 32Q1 26 7 25L24 22L31 9Q33 4 36 4Z" fill="#ffbd18" stroke="#e57e13"/><path d="M10 29L27 26L36 8L42 31L23 43Z" stroke="none" fill="#ffe947"/><path d="M29 23L35 12" stroke="#fffde0" stroke-width="4"/>`,
)

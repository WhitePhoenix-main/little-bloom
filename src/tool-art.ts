import type { ToolAction } from './florist-tools'

// The pictures on the grab handle also serve as small gift tags in the order sample.
const leaf =
  '<path fill="#7cca37" stroke="#318045" d="M7 39Q-2 12 41 5Q44 44 7 39Z"/><path d="M6 42 32 16M19 29V19M19 29H30" fill="none" stroke="#fcffb1"/>'
const bloom =
  '<path stroke="#488544" stroke-width="5" d="M24 18V41"/><path fill="#73c929" stroke="#439841" d="M24 38Q21 23 4 25Q6 39 24 38Q27 25 43 23Q44 37 24 38Z"/><path fill="#ff736e" stroke="#cf4562" d="M9 10 18 14 24 4 30 14 39 9Q41 29 24 29Q8 28 9 10Z"/>'
const art: Record<ToolAction, string> = {
  leaf,
  shell:
    '<path fill="#ffa1a6" stroke="#c5565e" d="M22 40 4 24Q0 15 9 15Q8 6 16 8Q23-2 30 8Q39 5 39 15Q49 15 44 24L27 40Z"/><path d="M12 18 22 36 18 11M36 17 26 36 30 11" stroke="#fff1d2" fill="none"/><circle fill="#fff9d6" cx="24" cy="36" r="7"/>',
  bee: '<path fill="#eaffff" stroke="#73b4c6" d="M24 22C-1 16 11-7 24 16C38-7 49 16 24 22Z"/><ellipse fill="#ffbf18" stroke="#874733" cx="24" cy="28" rx="20" ry="13"/><path d="M15 19V37M25 18V38" stroke="#874733" stroke-width="5"/><circle fill="#582c21" cx="36" cy="25" r="2.6"/>',
  crystal:
    '<path d="M4 19 13 7H35L44 19 24 43Z" stroke="#6b47cf" fill="#b172ff"/><path fill="#e0edff" d="M4 19H44L24 42 14 7 33 7 24 42Z"/><path d="M16 19 24 7 32 19 24 41Z" fill="#7ecafd"/>',
  drop: '<path fill="#27c4f6" stroke="#1573c6" d="M24 4Q57 43 24 44Q-9 43 24 4Z"/><path d="M14 30Q14 25 19 20" fill="none" stroke="white" stroke-width="5"/>',
  letter:
    '<rect x="3" y="9" width="42" height="31" rx="5" fill="#fff2ca" stroke="#b36129"/><path d="M5 13 24 26 43 13M7 36 20 24M41 36 28 24" fill="none" stroke="#dc994b"/><circle cx="24" cy="25" r="7" fill="#ff5465"/>',
  seal: '<circle cx="24" cy="24" r="20" fill="#e73464" stroke="#b72548"/><circle cx="24" cy="24" r="14" stroke="#ff9e7b" fill="none"/><path fill="#ffe478" d="M24 34C-2 13 25 11 24 21C29 8 49 20 24 34"/>',
  clover:
    '<path fill="#40bb63" stroke="#128452" d="M24 23C-17 23 20-16 24 22C26-16 65 21 25 24C65 26 29 64 24 26C17 64-16 26 24 23Z"/><circle cx="24" cy="24" r="5" fill="#ffee72"/>',
  star: '<path fill="#ffd529" stroke="#e37814" d="M24 3 31 16 46 19 35 30 37 44 24 37 10 44 13 30 2 19 17 16Z"/><path stroke="#924c1e" d="M19 22V25M29 22V25"/>',
  acorn:
    '<g transform="rotate(24 24 24)"><path d="M22 11Q18 7 24 3" fill="none" stroke="#674022" stroke-width="4"/><path d="M10 19Q9 37 24 44Q39 37 38 19" fill="#ed9636" stroke="#b65c24"/><path d="M6 22Q5 9 23 9Q42 9 42 22Q24 27 6 22Z" fill="#99522c" stroke="#6b351c"/><path d="M15 16 17 18M23 15 25 17M31 15 33 17M16 28 18 32" stroke="#ffe2a3" stroke-width="3"/></g>',
  mushroom:
    '<path d="M18 22Q16 31 13 38Q15 45 24 44Q33 45 35 38L29 21Z" fill="#ffdfa1" stroke="#a15b29"/><path d="M3 25C8-2 40-2 45 25Q44 32 24 28Q4 32 3 25Z" fill="#ff4f44" stroke="#bf2e24"/><g fill="#fffadc"><circle cx="23" cy="12" r="4.3"/><circle cx="13" cy="22" r="3.6"/><circle cx="34" cy="20" r="4.6"/></g>',
  fish: '<path d="M15 22 3 13Q7 24 3 36L15 29Q27 42 45 24Q31 5 15 22Z" fill="#ff9334" stroke="#d35727"/><path d="M23 16Q18 23 23 32M31 16Q25 23 31 32" fill="none" stroke="#fff9cd" stroke-width="4.5"/><circle cx="37" cy="22" r="2.8" fill="#582c28"/>',
  anchor:
    '<g fill="none" stroke="#2262af" stroke-width="5"><circle cx="24" cy="9" r="5"/><path d="M24 15V41M13 19H35M7 29Q24 52 41 29"/></g><path fill="#2262af" d="M2 23 16 28 5 36ZM46 23 32 28 43 36Z"/><circle cx="24" cy="19" r="4" fill="#ffbd30"/>',
  butterfly:
    '<path d="M24 24C1-12-5 24 13 27C-2 39 15 50 24 29C33 50 50 39 35 27C53 24 47-12 24 24Z" fill="#ba70ff" stroke="#7b41bf"/><path d="M21 19 17 9M27 19 31 9" stroke="#5d325e"/><g fill="#ffe397"><circle cx="12" cy="17" r="4.5"/><circle cx="36" cy="17" r="4.5"/></g><ellipse cx="24" cy="25" rx="4" ry="12" fill="#703066"/>',
  ladybug:
    '<g fill="#452239"><circle cx="24" cy="12" r="10"/><path d="M19 11 13 3M29 11 35 3" stroke="#452239"/></g><ellipse cx="24" cy="27" rx="18" ry="17" fill="#fa4448" stroke="#922039"/><path d="M24 11V44" stroke="#542132"/><g fill="#452239"><circle cx="16" cy="21" r="4"/><circle cx="32" cy="21" r="4"/><circle cx="15" cy="32" r="3.6"/><circle cx="33" cy="32" r="3.6"/></g>',
  cactus:
    '<path d="M19 42V32Q5 32 5 20V16C5 10 13 10 13 16V21Q13 24 19 24V10C19 1 30 1 30 10V28Q36 28 36 23V19C36 13 44 14 44 19V24Q44 36 30 36V42Z" fill="#57cb69" stroke="#148750"/><path d="M24 15V36" stroke="#c9f768"/><path fill="#fc4784" d="M21 9 15 4 22 5 26 0 29 5 35 4 29 11Z"/>',
  sun: '<path stroke="#f08a0b" stroke-width="5" d="M24 3V45M3 24H45M9 9 39 39M9 39 39 9"/><circle cx="24" cy="24" r="14.6" fill="#ffda26" stroke="#e97911"/><path stroke="#903a1c" fill="none" d="M19 21V23M29 21V23M20 28Q24 32 28 28"/>',
  lotus:
    '<path d="M24 41Q5 40 2 21Q14 19 24 29Q34 19 46 21Q43 40 24 41Z" fill="#ff619e" stroke="#bd3173"/><path d="M24 37Q8 23 24 4Q40 23 24 37Z" fill="#ffb5d7" stroke="#d94b99"/><path d="M24 37Q10 33 10 14Q23 19 24 37Q38 33 38 14Q25 19 24 37Z" fill="#ff85ba" stroke="#dc4f89"/><circle cx="24" cy="33" r="4.4" fill="#ffdf4f"/>',
  frog: '<path d="M8 19C1 1 26 2 21 15H27C22 2 47 1 40 19C56 48-8 48 8 19Z" fill="#81d947" stroke="#268445"/><g fill="#fff"><circle cx="14" cy="15" r="6"/><circle cx="34" cy="15" r="6"/></g><g fill="#473031"><circle cx="14" cy="15" r="3.5"/><circle cx="34" cy="15" r="3.5"/></g><path d="M15 28Q24 35 33 28" stroke="#26583f" fill="none"/><path d="M8 25H13M35 25H40" stroke="#ff8a80" stroke-width="4"/>',
  feather:
    '<path d="M12 37C7 17 23 4 43 4Q43 18 36 23L28 24 33 27Q26 37 12 37Z" fill="#47c8fa" stroke="#3474c3"/><path d="M13 36 35 12 23 20 21 14Q10 22 13 36Z" fill="#aff7ff"/><path d="M5 43 34 14" stroke="#2563b6" stroke-width="3.5"/>',
  postage:
    '<g transform="rotate(-10 24 24)"><rect x="7" y="5" width="34" height="38" rx="4" fill="#fff6d5" stroke="#ce4471" stroke-width="4" stroke-dasharray="3 4"/><rect x="11" y="9" width="26" height="30" rx="2" fill="#ec4989"/><path d="M24 34C-2 14 21 10 24 19C27 10 50 14 24 34" fill="#fff2b0"/></g>',
  button:
    '<circle cx="24" cy="24" r="20" fill="#49d6c3" stroke="#168788"/><circle cx="24" cy="24" r="15" fill="#28b7b0" stroke="#a3ffe6"/><g fill="#13566b"><circle cx="19" cy="19" r="3.5"/><circle cx="29" cy="19" r="3.5"/><circle cx="19" cy="29" r="3.5"/><circle cx="29" cy="29" r="3.5"/></g>',
  thread:
    '<g transform="rotate(24 24 24)"><rect x="11" y="9" width="26" height="30" rx="5" fill="#ad67fa" stroke="#7743be"/><path stroke="#e9baff" d="M13 18 35 14M13 25 35 21M13 32 35 28"/><path stroke="#bc6c29" fill="#ffcd74" d="M7 5H41V12H7ZM7 36H41V43H7Z"/></g>',
  kite: '<path d="M21 32Q28 44 39 43" fill="none" stroke="#8d4a2e"/><path fill="#f34170" d="M27 34 37 38 29 45Z"/><path d="M22 3 39 15 22 36 5 15Z" stroke="#1857bc" fill="#399cfb"/><path fill="#ffda38" d="M22 3V15H39L22 36V15H5Z"/><path d="M22 5V34M8 15H36" stroke="#fffde3"/>',
  maple:
    '<path fill="#ff7931" stroke="#c74019" d="M24 3 30 16 35 12 33 23 44 19 42 27 46 29 33 35 34 39 24 36 14 39 15 35 2 29 6 27 4 19 15 23 13 12 18 16Z"/><path d="M24 44V17M15 26 24 32 33 26" stroke="#97381b" fill="none"/>',
  balloon:
    '<path d="M24 33Q34 36 24 44" fill="none" stroke="#983858"/><path d="M20 37 24 29 29 37Z" fill="#e51e5b"/><path fill="#ff4d83" stroke="#c7225c" d="M24 34C4 33 3 3 24 3C45 3 44 33 24 34Z"/><path d="M15 17Q15 12 21 10" stroke="#ffe7eb" stroke-width="4.6" fill="none"/>',
  moon: '<path d="M29 4C-7-2 0 57 40 38C21 33 18 16 29 4Z" fill="#9273fa" stroke="#6534c5"/><path fill="#ffc60d" stroke="#ec8905" d="M37 9 39 16 46 19 39 21 37 28 34 21 28 19 34 16Z"/><circle cx="15" cy="20" r="3.6" fill="#d9b6ff"/>',
  sprigs: leaf + '<path d="M22 42Q22 26 43 25Q46 42 22 42" stroke="#307e31" fill="#30bc72"/>',
  bloom,
  bunch:
    '<g transform="translate(-2 9) rotate(-23 26 33) scale(.8)">' +
    bloom +
    '</g><g transform="translate(12 5) rotate(24 22 30) scale(.78)">' +
    bloom +
    '</g>' +
    bloom,
  mix: '<path d="M5 20Q25-13 43 20" fill="none" stroke="#995128"/><circle cx="13" cy="16" r="8" fill="#ff7083"/><circle cx="25" cy="14" r="9" fill="#fff1aa"/><circle cx="37" cy="16" r="7" fill="#9d69f9"/><path d="M4 21H44L38 42H10Z" fill="#f3a332" stroke="#b86e23"/><path d="M6 25H42M10 33H38" stroke="#ffeaa8"/>',
  press:
    '<path d="M6 30H42V40H6Z" fill="#ffba52" stroke="#9c511b"/><path fill="#ff7867" stroke="#ac482e" d="M19 29V21C1-3 47-3 29 21V29Z"/><path d="M7 44H41" stroke="#e4525c"/>',
  knot: '<path fill="#f94872" stroke="#c92b55" d="M24 23 33 44 25 41 20 44 24 23C-3-7-4 49 24 23C54 50 51-6 24 23Z"/><circle fill="#ffda40" cx="24" cy="23" r="7"/>',
}
export function toolArt(action: ToolAction) {
  return (
    '<svg viewBox="0 0 48 48" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">' +
    art[action] +
    '</svg>'
  )
}
